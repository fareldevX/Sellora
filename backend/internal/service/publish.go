package service

import (
	"context"
	"errors"
	"fmt"
	"math/rand"
	"path/filepath"
	"strings"
	"time"

	"sellora/api/internal/models"
	"sellora/api/internal/social"
)

type PublishResult struct {
	PostID int64  `json:"post_id"`
	Status string `json:"status"`
	Remote string `json:"remote_post_id"`
	Error  string `json:"error,omitempty"`
}

func (s *Service) maxRetries() int {
	if s.Cfg.PublishMaxRetries > 0 {
		return s.Cfg.PublishMaxRetries
	}
	return 3
}

// idemKey = post + jadwal + platform: satu konten hanya boleh sukses sekali.
func (s *Service) idemKey(p models.Post) string {
	return fmt.Sprintf("post-%d-%s-%s", p.ID, p.ScheduledAt, p.Platform)
}

// releaseStale memulihkan post 'publishing' yang lock-nya >5 menit (worker mati).
func (s *Service) releaseStale() error {
	cutoff := time.Now().UTC().Add(-5 * time.Minute).Format(time.RFC3339)
	_, err := s.Store.DB.Exec(`UPDATE content_posts SET status = ?, locked_at = '', updated_at = ?
		WHERE status = ? AND locked_at != '' AND locked_at < ?`,
		models.StatusScheduled, now(), models.StatusPublishing, cutoff)
	return err
}

// claim: atomic claim (UPDATE bersyarat); rows=1 berarti worker ini pemilik post.
func (s *Service) claim(postID int64, from string) (bool, error) {
	res, err := s.Store.DB.Exec(`UPDATE content_posts SET status = ?, locked_at = ?, attempts = attempts + 1, updated_at = ?
		WHERE id = ? AND status = ?`, models.StatusPublishing, now(), now(), postID, from)
	if err != nil {
		return false, err
	}
	n, _ := res.RowsAffected()
	return n == 1, nil
}

// PublishDue mengambil post scheduled yang jatuh tempo (usaha VERIFIED) lalu
// mempublikasikannya satu per satu.
func (s *Service) PublishDue(ctx context.Context, limit int) ([]PublishResult, error) {
	if limit <= 0 {
		limit = 10
	}
	if err := s.releaseStale(); err != nil {
		return nil, err
	}
	t := now()
	rows, err := s.Store.DB.Query(`SELECT p.id FROM content_posts p JOIN businesses b ON b.id = p.business_id
		WHERE p.status = ? AND p.scheduled_at != '' AND p.scheduled_at <= ?
			AND (p.next_retry_at = '' OR p.next_retry_at <= ?)
			AND LOWER(b.verification_status) = ?
		ORDER BY p.scheduled_at LIMIT ?`, models.StatusScheduled, t, t, models.VerificationVerified, limit)
	if err != nil {
		return nil, err
	}
	ids := []int64{}
	for rows.Next() {
		var id int64
		if err := rows.Scan(&id); err != nil {
			rows.Close()
			return nil, err
		}
		ids = append(ids, id)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return nil, err
	}

	results := []PublishResult{}
	for _, id := range ids {
		ok, err := s.claim(id, models.StatusScheduled)
		if err != nil {
			return results, err
		}
		if !ok {
			continue // worker lain sudah ambil
		}
		results = append(results, s.publishClaimed(ctx, id, "system", false))
	}
	return results, nil
}

// publishClaimed menjalankan publikasi untuk post yang sudah diklaim
// (status 'publishing'). manual=true → gagal langsung FAILED (tanpa backoff).
func (s *Service) publishClaimed(ctx context.Context, postID int64, actor string, manual bool) PublishResult {
	out := PublishResult{PostID: postID}
	post, err := s.GetPost(postID)
	if err != nil {
		out.Status, out.Error = models.StatusFailed, err.Error()
		return out
	}
	key := s.idemKey(post)
	// Retry manual / publish ulang dari failed: pakai key baru supaya tidak
	// bentrok dengan log lama dan provider non-idempoten tidak dobel posting.
	if strings.HasPrefix(post.IdempotencyKey, "manual-") {
		key = post.IdempotencyKey
	}
	_, _ = s.Store.DB.Exec(`UPDATE content_posts SET idempotency_key = ? WHERE id = ?`, key, postID)

	// Idempotency: kalau kombinasi ini sudah sukses, jangan kirim ulang.
	var prev string
	if err := s.Store.DB.QueryRow(`SELECT published_external_id FROM social_publish_logs
		WHERE idempotency_key = ? AND status = 'success' LIMIT 1`, key).Scan(&prev); err == nil {
		_ = s.markPosted(postID, prev, key)
		_ = s.writePublishLog(post, "skipped", post.Attempts, key, 0, "", prev, "skip: idempotency key sudah sukses")
		_ = s.addLog(postID, actor, models.StatusPublishing, models.StatusPosted, "skip: konten sudah pernah terkirim")
		out.Status, out.Remote = models.StatusPosted, prev
		return out
	}

	if err := s.validateReady(post); err != nil {
		return s.failPublish(post, actor, manual, key, 400, err.Error(), "validasi konten", true)
	}

	acct, token, aerr := s.socialAccountFor(post.BusinessID, post.Platform)
	if aerr != nil && !errors.Is(aerr, ErrNotFound) {
		return s.failPublish(post, actor, manual, key, 500, aerr.Error(), "akun medsos", true)
	}
	// Akun harus berstatus connected; token kosong/kedaluwarsa dibiarkan lolos
	// ke adapter (mode mock tak butuh token) tapi akun putus ditolak di sini.
	if acct.ID != 0 && acct.Status != "connected" && s.Cfg.PublishMode == "live" {
		return s.failPublish(post, actor, manual, key, 401,
			"Akun "+post.Platform+" belum terhubung atau perlu ditautkan ulang (buka Kelola Akun)", "akun medsos", true)
	}
	imageRel := post.PosterPath
	if imageRel == "" && post.ProductID != nil {
		if product, err := s.GetProduct(*post.ProductID); err == nil {
			imageRel = product.PhotoPath
		}
	}
	imageURL := ""
	if imageRel != "" {
		imageURL = s.publicMediaURL(strings.TrimPrefix(imageRel, "/"))
	}
	req := social.PublishRequest{
		PostID:         post.ID,
		Platform:       post.Platform,
		Caption:        strings.TrimSpace(post.Caption + "\n\n" + post.Hashtags),
		ImagePath:      filepath.Join(s.Cfg.DataDir, filepath.FromSlash(imageRel)),
		ImageURL:       imageURL,
		AccessToken:    token,
		ExternalID:     acct.ExternalAccountID,
		Handle:         acct.AccountHandle,
		TokenExpiresAt: acct.TokenExpiresAt,
		IdempotencyKey: key,
	}

	pctx, cancel := context.WithTimeout(ctx, 30*time.Second)
	defer cancel()
	res, perr := s.Publisher.Publish(pctx, req)
	if perr != nil {
		code := res.ResponseCode
		permanent := true
		var se *social.Error
		if errors.As(perr, &se) {
			if se.Code != 0 {
				code = se.Code
			}
			if se.IsAuthExpired() {
				s.markSocialAccountExpired(post.BusinessID, post.Platform)
				permanent = true
			} else if se.IsTransient() {
				permanent = false
			}
		}
		return s.failPublish(post, actor, manual, key, code, perr.Error(), res.Summary, permanent)
	}

	if err := s.markPosted(postID, res.ExternalID, key); err != nil {
		out.Status, out.Error = models.StatusFailed, err.Error()
		return out
	}
	_ = s.writePublishLog(post, "success", post.Attempts, key, res.ResponseCode, "", res.ExternalID, res.Summary)
	_ = s.addLog(postID, actor, models.StatusPublishing, models.StatusPosted, "publikasi sukses ("+s.Publisher.Name()+")")
	out.Status, out.Remote = models.StatusPosted, res.ExternalID
	return out
}

// failPublish menerapkan retry policy: error transient (429/5xx/timeout) memakai
// backoff eksponensial + jitter sampai max_retries; error permanen/auth langsung FAILED.
func (s *Service) failPublish(post models.Post, actor string, manual bool, key string, code int, msg, summary string, permanent bool) PublishResult {
	attempts := post.Attempts
	if attempts <= 0 {
		attempts = 1
	}
	max := post.MaxRetries
	if max <= 0 {
		max = s.maxRetries()
	}
	out := PublishResult{PostID: post.ID, Error: msg}

	if !manual && !permanent && attempts < max {
		backoff := time.Duration(s.Cfg.RetryBaseSeconds) * time.Second * time.Duration(1<<(attempts-1))
		if backoff > time.Hour {
			backoff = time.Hour
		}
		// Jitter 0..25% biar banyak post gagal tidak retry serempak.
		if extra := backoff / 4; extra > 0 {
			backoff += time.Duration(rand.Int63n(int64(extra) + 1))
		}
		next := time.Now().UTC().Add(backoff).Format(time.RFC3339)
		_, _ = s.Store.DB.Exec(`UPDATE content_posts SET status = ?, error_message = ?, next_retry_at = ?, locked_at = '', updated_at = ?
			WHERE id = ?`, models.StatusScheduled, msg, next, now(), post.ID)
		_ = s.addLog(post.ID, actor, models.StatusPublishing, models.StatusScheduled,
			fmt.Sprintf("gagal (percobaan %d/%d), coba lagi %s: %s", attempts, max, next, msg))
		out.Status = models.StatusScheduled
	} else {
		_, _ = s.Store.DB.Exec(`UPDATE content_posts SET status = ?, error_message = ?, next_retry_at = '', locked_at = '', updated_at = ?
			WHERE id = ?`, models.StatusFailed, msg, now(), post.ID)
		_ = s.addLog(post.ID, actor, models.StatusPublishing, models.StatusFailed,
			fmt.Sprintf("gagal permanen (percobaan %d/%d): %s", attempts, max, msg))
		out.Status = models.StatusFailed
	}
	_ = s.writePublishLog(post, "failed", attempts, key, code, msg, "", summary)
	return out
}

func (s *Service) markPosted(postID int64, externalID, key string) error {
	_, err := s.Store.DB.Exec(`UPDATE content_posts SET status = ?, remote_post_id = ?, posted_at = ?,
		error_message = '', next_retry_at = '', locked_at = '', idempotency_key = ?, updated_at = ? WHERE id = ?`,
		models.StatusPosted, externalID, now(), key, now(), postID)
	return err
}

func (s *Service) writePublishLog(post models.Post, status string, attemptNo int, key string, code int, errMsg, externalID, summary string) error {
	mode := strings.TrimSpace(s.Cfg.PublishMode)
	if mode == "" {
		mode = "mock"
	}
	_, err := s.Store.DB.Exec(`INSERT INTO social_publish_logs
		(post_id, business_id, platform, publish_mode, attempt_no, idempotency_key, status, request_summary, response_code, error_message, published_external_id, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		post.ID, post.BusinessID, post.Platform, mode, attemptNo, key, status, summary, code, errMsg, externalID, now())
	return err
}

// PublishNow = tombol "Publish Now (Mock/Test)"; tidak menunggu jadwal.
func (s *Service) PublishNow(ctx context.Context, postID int64, actor string) (models.Post, error) {
	post, err := s.GetPost(postID)
	if err != nil {
		return models.Post{}, err
	}
	if err := s.requireVerified(post.BusinessID); err != nil {
		return models.Post{}, err
	}
	switch post.Status {
	case models.StatusApproved, models.StatusScheduled, models.StatusFailed:
	default:
		return models.Post{}, fmt.Errorf("%w: post berstatus %s belum bisa dipublikasikan", ErrInvalid, post.Status)
	}
	if post.Status == models.StatusFailed {
		freshKey := "manual-" + randomName() + "-" + post.Platform
		_, _ = s.Store.DB.Exec(`UPDATE content_posts SET idempotency_key = ? WHERE id = ?`, freshKey, postID)
	}
	ok, err := s.claim(postID, post.Status)
	if err != nil {
		return models.Post{}, err
	}
	if !ok {
		return models.Post{}, fmt.Errorf("%w: post sedang diproses", ErrInvalid)
	}
	s.publishClaimed(ctx, postID, actorOr(actor), true)
	return s.GetPost(postID)
}

// RetryPost mengembalikan post FAILED ke antrean (worker ambil di tick berikut).
func (s *Service) RetryPost(postID int64, actor string) (models.Post, error) {
	post, err := s.GetPost(postID)
	if err != nil {
		return models.Post{}, err
	}
	if err := s.requireVerified(post.BusinessID); err != nil {
		return models.Post{}, err
	}
	if post.Status != models.StatusFailed {
		return models.Post{}, fmt.Errorf("%w: hanya post failed yang bisa di-retry (status: %s)", ErrInvalid, post.Status)
	}
	if _, err := s.Store.DB.Exec(`UPDATE content_posts SET status = ?, attempts = 0, next_retry_at = '', error_message = '',
		locked_at = '', idempotency_key = ?, updated_at = ? WHERE id = ?`,
		models.StatusScheduled, "manual-"+randomName()+"-"+post.Platform, now(), postID); err != nil {
		return models.Post{}, err
	}
	if err := s.addLog(postID, actorOr(actor), models.StatusFailed, models.StatusScheduled, "retry manual"); err != nil {
		return models.Post{}, err
	}
	return s.GetPost(postID)
}

// ListPostPublishLogs = riwayat percobaan kirim milik satu post.
func (s *Service) ListPostPublishLogs(postID int64) ([]models.PublishLog, error) {
	return s.queryPublishLogs(`WHERE post_id = ?`, []any{postID}, 50)
}

// ListPublishLogs = riwayat publish satu usaha (0 = semua, untuk super admin).
func (s *Service) ListPublishLogs(businessID int64, limit int) ([]models.PublishLog, error) {
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	if businessID > 0 {
		return s.queryPublishLogs(`WHERE business_id = ?`, []any{businessID}, limit)
	}
	return s.queryPublishLogs(``, nil, limit)
}

func (s *Service) queryPublishLogs(where string, args []any, limit int) ([]models.PublishLog, error) {
	q := `SELECT id, post_id, business_id, platform, publish_mode, attempt_no, idempotency_key, status, request_summary,
		response_code, error_message, published_external_id, created_at FROM social_publish_logs ` + where +
		` ORDER BY id DESC LIMIT ?`
	rows, err := s.Store.DB.Query(q, append(args, limit)...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []models.PublishLog{}
	for rows.Next() {
		var l models.PublishLog
		if err := rows.Scan(&l.ID, &l.PostID, &l.BusinessID, &l.Platform, &l.PublishMode, &l.AttemptNo, &l.IdempotencyKey,
			&l.Status, &l.RequestSummary, &l.ResponseCode, &l.ErrorMessage, &l.PublishedExternalID, &l.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, l)
	}
	return out, rows.Err()
}

// PublishQueue = ringkasan antrean untuk dashboard admin.
type PublishQueue struct {
	Due                int    `json:"due"`         // scheduled yang sudah jatuh tempo
	Scheduled          int    `json:"scheduled"`   // total scheduled
	Publishing         int    `json:"publishing"`  // sedang dikirim
	Failed24h          int    `json:"failed_24h"`  // gagal permanen 24 jam terakhir
	Posted24h          int    `json:"posted_24h"`  // sukses 24 jam terakhir
	PublishMode        string `json:"publish_mode"`
	PublicMediaBaseURL string `json:"public_media_base_url"`
	MediaHTTPSOK       bool   `json:"media_https_ok"`
	MetaGraphVersion   string `json:"meta_graph_version"`
}

func (s *Service) PublishQueueSummary() (PublishQueue, error) {
	q := PublishQueue{
		PublishMode:        s.Cfg.PublishMode,
		PublicMediaBaseURL: s.Cfg.EffectivePublicMediaBaseURL(),
		MediaHTTPSOK:       s.Cfg.IsMediaHTTPS(),
		MetaGraphVersion:   s.Cfg.GraphVersion,
	}
	t := now()
	since := time.Now().UTC().Add(-24 * time.Hour).Format(time.RFC3339)
	if err := s.Store.DB.QueryRow(`SELECT
		COALESCE(SUM(CASE WHEN status = 'scheduled' AND scheduled_at != '' AND scheduled_at <= ? THEN 1 ELSE 0 END), 0),
		COALESCE(SUM(CASE WHEN status = 'scheduled' THEN 1 ELSE 0 END), 0),
		COALESCE(SUM(CASE WHEN status = 'publishing' THEN 1 ELSE 0 END), 0)
		FROM content_posts`, t).Scan(&q.Due, &q.Scheduled, &q.Publishing); err != nil {
		return q, err
	}
	if err := s.Store.DB.QueryRow(`SELECT
		COALESCE(SUM(CASE WHEN status = 'failed' AND updated_at >= ? THEN 1 ELSE 0 END), 0),
		COALESCE(SUM(CASE WHEN status = 'posted' AND posted_at >= ? THEN 1 ELSE 0 END), 0)
		FROM content_posts`, since, since).Scan(&q.Failed24h, &q.Posted24h); err != nil {
		return q, err
	}
	return q, nil
}
