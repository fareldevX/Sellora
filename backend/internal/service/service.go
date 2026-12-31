// Package service memegang semua aturan bisnis Sellora MVP.
// Dipakai bersama oleh HTTP API dan worker auto-post.
package service

import (
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"errors"
	"fmt"
	"log"
	"path/filepath"
	"strings"
	"time"

	"sellora/api/internal/ai"
	"sellora/api/internal/config"
	"sellora/api/internal/models"
	"sellora/api/internal/aivault"
	"sellora/api/internal/render"
	"sellora/api/internal/social"
	"sellora/api/internal/store"
	"sellora/api/internal/wa"
)

var (
	ErrNotFound = errors.New("data tidak ditemukan")
	ErrInvalid  = errors.New("input tidak valid")
	ErrForbidden = errors.New("akses ditolak")
)

type Service struct {
	Cfg       config.Config
	Store     *store.Store
	AI        *aiGateway
	Renderer  render.Renderer
	Publisher social.Publisher
	WA        wa.Notifier
	IG        IGEndpoints // endpoint OAuth Instagram (default = Instagram Login resmi; di-override saat uji)
	Logger    *log.Logger
}

func New(cfg config.Config, st *store.Store, logger *log.Logger) *Service {
	if logger == nil {
		logger = log.Default()
	}
	// Mode mock WA hanya boleh di APP_ENV=dev; di luar itu paksa live
	// (tanpa WA_TOKEN pengiriman akan gagal, bukan diam-diam sukses palsu).
	if cfg.WAMode == "mock" && cfg.AppEnv != "dev" {
		logger.Printf("wa: WA_MODE=mock ditolak karena APP_ENV=%s (bukan dev); dipaksa live", cfg.AppEnv)
		cfg.WAMode = "live"
	}
	s := &Service{
		Cfg:       cfg,
		Store:     st,
		Renderer:  render.New(cfg.MediaProvider),
		Publisher: social.New(social.Config{
			Mode:               cfg.PublishMode,
			LatencyMS:          cfg.PublishLatencyMS,
			ForceFailRate:      cfg.ForceFailRate,
			GraphVersion:       cfg.GraphVersion,
			PublicMediaBaseURL: cfg.EffectivePublicMediaBaseURL(),
			Logger:             logger,
		}),
		WA: wa.New(wa.Config{
			Mode:         cfg.WAMode,
			LatencyMS:    cfg.WALatencyMS,
			PhoneID:      cfg.WAPhoneID,
			Token:        cfg.WAToken,
			GraphVersion: cfg.WAGraphVer,
			Logger:       logger,
		}),
		Logger:    logger,
	}
	// AI gateway baca provider/key/routing dari DB (fallback .env lalu Mock).
	s.AI = newAIGateway(s)
	return s
}

func now() string { return time.Now().UTC().Format(time.RFC3339) }

// thisMonth dipakai hitungan statistik bulan berjalan (format YYYY-MM, zona Jakarta).
func thisMonth() string { return time.Now().In(jakartaZone()).Format("2006-01") }

// mediaURL: berkas di posters/ disajikan route /posters (bukan /media) supaya
// /media cukup menyajikan uploads/ dan DB/vault tidak pernah ikut tersaji.
func (s *Service) mediaURL(rel string) string {
	if rel == "" {
		return ""
	}
	rel = strings.TrimPrefix(rel, "/")
	if strings.HasPrefix(rel, "posters/") {
		return s.Cfg.PublicBaseURL + "/posters/" + strings.TrimPrefix(rel, "posters/")
	}
	// /media di-mount ke DATA_DIR/uploads, jadi prefix "uploads/" dibuang.
	rel = strings.TrimPrefix(rel, "uploads/")
	return s.Cfg.PublicBaseURL + "/media/" + rel
}

// MediaURL dipakai handler HTTP untuk URL publik file upload/poster.
func (s *Service) MediaURL(rel string) string { return s.mediaURL(rel) }

// publicMediaURL memakai PUBLIC_MEDIA_BASE_URL (fallback PUBLIC_BASE_URL)
// untuk URL gambar yang dikirim ke Meta Graph API / dry_run.
func (s *Service) publicMediaURL(rel string) string {
	if rel == "" {
		return ""
	}
	base := s.Cfg.EffectivePublicMediaBaseURL()
	rel = strings.TrimPrefix(rel, "/")
	if strings.HasPrefix(rel, "posters/") {
		return base + "/posters/" + strings.TrimPrefix(rel, "posters/")
	}
	rel = strings.TrimPrefix(rel, "uploads/")
	return base + "/media/" + rel
}

// ---------- businesses ----------

func (s *Service) CreateBusiness(in models.Business) (models.Business, error) {
	in.Name = strings.TrimSpace(in.Name)
	if in.Name == "" {
		return models.Business{}, fmt.Errorf("%w: name wajib diisi", ErrInvalid)
	}
	if in.Tone == "" {
		in.Tone = "ramah"
	}
	ts := now()
	slug := slugify(in.Slug)
	if slug == "" {
		slug = slugify(in.Name)
	}
	if in.BrandColor == "" {
		in.BrandColor = "#4c1d95"
	}
	// Usaha baru default tampil di direktori publik.
	show := 1
	res, err := s.Store.DB.Exec(`INSERT INTO businesses
		(name, category, city, description, address, open_hours, tone, whatsapp, slug, brand_color, logo_path,
		is_directory_visible, verification_status, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
		in.Name, in.Category, in.City, in.Description, in.Address, in.OpenHours, in.Tone, in.WhatsApp, slug,
		in.BrandColor, in.LogoPath, show, ts, ts)
	if err != nil {
		return models.Business{}, err
	}
	id, _ := res.LastInsertId()
	return s.GetBusiness(id)
}

const businessColumns = `id, name, category, city, description, tone, whatsapp, slug, address, open_hours,
	brand_color, logo_path, is_directory_visible, verification_status, verified_at, verified_by, rejection_reason,
	created_at, updated_at`

func (s *Service) scanBusiness(row scanner) (models.Business, error) {
	var b models.Business
	var show int
	err := row.Scan(&b.ID, &b.Name, &b.Category, &b.City, &b.Description, &b.Tone, &b.WhatsApp,
		&b.Slug, &b.Address, &b.OpenHours, &b.BrandColor, &b.LogoPath, &show, &b.VerificationStatus,
		&b.VerifiedAt, &b.VerifiedBy, &b.RejectionReason, &b.CreatedAt, &b.UpdatedAt)
	if err != nil {
		return models.Business{}, err
	}
	b.IsDirectoryVisible = show != 0
	b.LogoURL = s.mediaURL(b.LogoPath)
	return b, nil
}

func (s *Service) GetBusiness(id int64) (models.Business, error) {
	b, err := s.scanBusiness(s.Store.DB.QueryRow(`SELECT `+businessColumns+` FROM businesses WHERE id = ?`, id))
	if errors.Is(err, sql.ErrNoRows) {
		return models.Business{}, ErrNotFound
	}
	return b, err
}

func (s *Service) ListBusinesses() ([]models.Business, error) {
	rows, err := s.Store.DB.Query(`SELECT ` + businessColumns + ` FROM businesses ORDER BY id DESC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []models.Business{}
	for rows.Next() {
		b, err := s.scanBusiness(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, b)
	}
	return out, rows.Err()
}

// ---------- products ----------

func (s *Service) CreateProduct(businessID int64, in models.Product) (models.Product, error) {
	if _, err := s.GetBusiness(businessID); err != nil {
		return models.Product{}, err
	}
	in.Name = strings.TrimSpace(in.Name)
	if in.Name == "" {
		return models.Product{}, fmt.Errorf("%w: name wajib diisi", ErrInvalid)
	}
	if in.Price < 0 {
		return models.Product{}, fmt.Errorf("%w: price tidak boleh negatif", ErrInvalid)
	}
	// Menu dari dashboard langsung approved; menu kiriman WhatsApp masuk need_review.
	review := "approved"
	if in.ReviewStatus == "need_review" {
		review = "need_review"
	}
	res, err := s.Store.DB.Exec(`INSERT INTO products (business_id, name, price, description, photo_path, review_status, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?)`, businessID, in.Name, in.Price, in.Description, in.PhotoPath, review, now())
	if err != nil {
		return models.Product{}, err
	}
	id, _ := res.LastInsertId()
	p, err := s.GetProduct(id)
	if err != nil {
		return p, err
	}
	p.PhotoURL = s.mediaURL(p.PhotoPath)
	return p, nil
}

const productColumns = `id, business_id, name, price, description, photo_path, available, review_status, created_at`

func (s *Service) scanProduct(row scanner) (models.Product, error) {
	var p models.Product
	var available int
	if err := row.Scan(&p.ID, &p.BusinessID, &p.Name, &p.Price, &p.Description, &p.PhotoPath, &available, &p.ReviewStatus, &p.CreatedAt); err != nil {
		return models.Product{}, err
	}
	p.Available = available != 0
	p.PhotoURL = s.mediaURL(p.PhotoPath)
	return p, nil
}

func (s *Service) GetProduct(id int64) (models.Product, error) {
	p, err := s.scanProduct(s.Store.DB.QueryRow(`SELECT `+productColumns+` FROM products WHERE id = ?`, id))
	if errors.Is(err, sql.ErrNoRows) {
		return models.Product{}, ErrNotFound
	}
	return p, err
}

func (s *Service) ListProducts(businessID int64) ([]models.Product, error) {
	rows, err := s.Store.DB.Query(`SELECT `+productColumns+` FROM products WHERE business_id = ? ORDER BY id`, businessID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []models.Product{}
	for rows.Next() {
		p, err := s.scanProduct(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	return out, rows.Err()
}

// ---------- templates ----------

func (s *Service) ListTemplates() ([]models.Template, error) {
	rows, err := s.Store.DB.Query(`SELECT id, code, name, layout, bg_color, text_color FROM content_templates ORDER BY id`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []models.Template{}
	for rows.Next() {
		var t models.Template
		if err := rows.Scan(&t.ID, &t.Code, &t.Name, &t.Layout, &t.BgColor, &t.TextColor); err != nil {
			return nil, err
		}
		out = append(out, t)
	}
	return out, rows.Err()
}

func (s *Service) templateByCode(code string) (models.Template, error) {
	var t models.Template
	var err error
	if strings.TrimSpace(code) == "" {
		err = s.Store.DB.QueryRow(`SELECT id, code, name, layout, bg_color, text_color FROM content_templates ORDER BY id LIMIT 1`).
			Scan(&t.ID, &t.Code, &t.Name, &t.Layout, &t.BgColor, &t.TextColor)
	} else {
		err = s.Store.DB.QueryRow(`SELECT id, code, name, layout, bg_color, text_color FROM content_templates WHERE code = ?`, code).
			Scan(&t.ID, &t.Code, &t.Name, &t.Layout, &t.BgColor, &t.TextColor)
	}
	if errors.Is(err, sql.ErrNoRows) {
		return models.Template{}, ErrNotFound
	}
	return t, err
}

// ---------- social accounts ----------

func (s *Service) AddSocialAccount(businessID int64, in models.SocialAccount, accessToken string) (models.SocialAccount, error) {
	platform := strings.ToLower(strings.TrimSpace(in.Platform))
	if platform != "instagram" && platform != "facebook" {
		return models.SocialAccount{}, fmt.Errorf("%w: platform harus instagram atau facebook", ErrInvalid)
	}
	if _, err := s.GetBusiness(businessID); err != nil {
		return models.SocialAccount{}, err
	}
	expiresAt, err := normalizeTokenExpiry(in.TokenExpiresAt)
	if err != nil {
		return models.SocialAccount{}, err
	}
	enc := ""
	if tok := strings.TrimSpace(accessToken); tok != "" {
		v, err := aivault.Seal(s.AI.key(), tok)
		if err != nil {
			return models.SocialAccount{}, err
		}
		enc = v
	}
	// Jika update tanpa mengirim token baru, pertahankan status token yang sudah ada.
	hasExistingToken := false
	if enc == "" {
		var tokenStatus string
		_ = s.Store.DB.QueryRow(`SELECT CASE WHEN token_encrypted != '' THEN 'tersimpan' ELSE 'kosong' END
			FROM social_accounts WHERE business_id = ? AND platform = ?`, businessID, platform).Scan(&tokenStatus)
		hasExistingToken = tokenStatus == "tersimpan"
	}
	// Mode mock/dry_run boleh tanpa token; mode live wajib token.
	status := "connected"
	if enc == "" && !hasExistingToken && strings.EqualFold(s.Cfg.PublishMode, "live") {
		status = "disconnected"
	}
	if expiresAt != "" {
		if t, perr := time.Parse(time.RFC3339, expiresAt); perr == nil && t.Before(time.Now()) {
			status = "expired"
		}
	}
	ts := now()
	_, err = s.Store.DB.Exec(`INSERT INTO social_accounts
		(business_id, platform, account_handle, external_account_id, token_encrypted, token_expires_at, status, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
		ON CONFLICT (business_id, platform) DO UPDATE SET
			account_handle = excluded.account_handle,
			external_account_id = excluded.external_account_id,
			token_encrypted = CASE WHEN excluded.token_encrypted != '' THEN excluded.token_encrypted ELSE social_accounts.token_encrypted END,
			token_expires_at = excluded.token_expires_at,
			status = excluded.status,
			updated_at = excluded.updated_at`,
		businessID, platform, strings.TrimSpace(in.AccountHandle), strings.TrimSpace(in.ExternalAccountID),
		enc, expiresAt, status, ts, ts)
	if err != nil {
		return models.SocialAccount{}, err
	}
	return s.socialAccount(businessID, platform)
}

func normalizeTokenExpiry(raw string) (string, error) {
	v := strings.TrimSpace(raw)
	if v == "" {
		return "", nil
	}
	if t, err := time.Parse(time.RFC3339, v); err == nil {
		return t.UTC().Format(time.RFC3339), nil
	}
	for _, layout := range []string{"2006-01-02T15:04", "2006-01-02"} {
		if t, err := time.ParseInLocation(layout, v, jakartaZone()); err == nil {
			if layout == "2006-01-02" {
				t = t.Add(23*time.Hour + 59*time.Minute + 59*time.Second)
			}
			return t.UTC().Format(time.RFC3339), nil
		}
	}
	return "", fmt.Errorf("%w: format token_expires_at harus RFC3339 atau YYYY-MM-DD", ErrInvalid)
}

func (s *Service) markSocialAccountExpired(businessID int64, platform string) {
	_, _ = s.Store.DB.Exec(`UPDATE social_accounts SET status = 'expired', updated_at = ?
		WHERE business_id = ? AND platform = ?`, now(), businessID, strings.ToLower(strings.TrimSpace(platform)))
}

const accountColumns = `id, business_id, platform, account_handle, external_account_id, status, token_expires_at, created_at, updated_at,
	CASE WHEN token_encrypted != '' THEN 'tersimpan' ELSE 'kosong' END`

func (s *Service) scanAccount(row scanner) (models.SocialAccount, error) {
	var a models.SocialAccount
	if err := row.Scan(&a.ID, &a.BusinessID, &a.Platform, &a.AccountHandle, &a.ExternalAccountID,
		&a.Status, &a.TokenExpiresAt, &a.CreatedAt, &a.UpdatedAt, &a.TokenStatus); err != nil {
		return models.SocialAccount{}, err
	}
	a.Status = effectiveAccountStatus(a)
	return a, nil
}

// effectiveAccountStatus: token kedaluwarsa → expired (walau status DB connected).
func effectiveAccountStatus(a models.SocialAccount) string {
	if a.Status == "connected" && strings.TrimSpace(a.TokenExpiresAt) != "" {
		if t, err := time.Parse(time.RFC3339, a.TokenExpiresAt); err == nil && t.Before(time.Now()) {
			return "expired"
		}
	}
	return a.Status
}

func (s *Service) socialAccount(businessID int64, platform string) (models.SocialAccount, error) {
	a, err := s.scanAccount(s.Store.DB.QueryRow(`SELECT `+accountColumns+` FROM social_accounts
		WHERE business_id = ? AND platform = ?`, businessID, platform))
	if errors.Is(err, sql.ErrNoRows) {
		return models.SocialAccount{}, ErrNotFound
	}
	return a, err
}

// socialAccountFor mengambil akun + token terdekripsi untuk worker publish.
// Akun belum terdaftar → ErrNotFound (mock tetap jalan tanpa token).
func (s *Service) socialAccountFor(businessID int64, platform string) (models.SocialAccount, string, error) {
	var a models.SocialAccount
	var enc string
	err := s.Store.DB.QueryRow(`SELECT id, business_id, platform, account_handle, external_account_id, status,
		token_expires_at, created_at, updated_at, token_encrypted,
		CASE WHEN token_encrypted != '' THEN 'tersimpan' ELSE 'kosong' END
		FROM social_accounts WHERE business_id = ? AND platform = ?`, businessID, platform).
		Scan(&a.ID, &a.BusinessID, &a.Platform, &a.AccountHandle, &a.ExternalAccountID, &a.Status,
			&a.TokenExpiresAt, &a.CreatedAt, &a.UpdatedAt, &enc, &a.TokenStatus)
	if errors.Is(err, sql.ErrNoRows) {
		return models.SocialAccount{}, "", ErrNotFound
	}
	if err != nil {
		return models.SocialAccount{}, "", err
	}
	a.Status = effectiveAccountStatus(a)
	if enc == "" {
		return a, "", nil
	}
	tok, err := aivault.Open(s.AI.key(), enc)
	if err != nil {
		return a, "", fmt.Errorf("token akun %s tidak bisa didekripsi: %w", a.Platform, err)
	}
	return a, tok, nil
}

// ---------- uploads ----------

// SaveUpload menyimpan berkas ke DATA_DIR/uploads dan mengembalikan path relatif.
func (s *Service) SaveUpload(ext string, data []byte) (string, error) {
	ext = strings.ToLower(ext)
	switch ext {
	case ".jpg", ".jpeg", ".png", ".webp", ".svg":
	default:
		return "", fmt.Errorf("%w: ekstensi gambar tidak didukung", ErrInvalid)
	}
	if len(data) == 0 {
		return "", fmt.Errorf("%w: berkas kosong", ErrInvalid)
	}
	if len(data) > 5<<20 {
		return "", fmt.Errorf("%w: berkas lebih dari 5MB", ErrInvalid)
	}

	name := randomName() + ext
	if err := writeFile(filepath.Join(s.Cfg.UploadsDir(), name), data); err != nil {
		return "", err
	}
	return "uploads/" + name, nil
}

func randomName() string {
	buf := make([]byte, 8)
	_, _ = rand.Read(buf)
	return hex.EncodeToString(buf)
}

// ---------- posts ----------

func (s *Service) GenerateSchedule(businessID int64, days int, platform, templateCode string) ([]models.Post, error) {
	if err := s.requireVerified(businessID); err != nil {
		return nil, err
	}
	if days < 1 || days > 31 {
		return nil, fmt.Errorf("%w: days harus 1-31", ErrInvalid)
	}
	if platform == "" {
		platform = "instagram"
	}
	business, err := s.GetBusiness(businessID)
	if err != nil {
		return nil, err
	}
	products, err := s.ListProducts(businessID)
	if err != nil {
		return nil, err
	}
	if len(products) == 0 {
		return nil, fmt.Errorf("%w: tambahkan produk dulu sebelum bikin jadwal", ErrInvalid)
	}
	tpl, err := s.templateByCode(templateCode)
	if err != nil {
		return nil, err
	}

	// 1 panggilan LLM = 1 kuota, berapa pun jumlah slot yang dihasilkan.
	if err := s.checkAIQuota(businessID, 1); err != nil {
		return nil, err
	}

	ctx := context.Background()
	out := []models.Post{}
	start := time.Now().AddDate(0, 0, 1)

	// Satu panggilan LLM untuk seluruh rentang (structured output: array day_offset 0..6).
	drafts, err := s.AI.Plan(ctx, ai.Request{
		BusinessName: business.Name,
		Category:     business.Category,
		City:         business.City,
		Tone:         business.Tone,
		Unique:       business.Description,
		Products:     productRefs(products),
		StartDate:    start,
		Days:         days,
	})
	if err != nil {
		s.logAIUsage(businessID, "schedule", false, err.Error())
		return nil, err
	}

	byID := map[int64]models.Product{}
	for _, p := range products {
		byID[p.ID] = p
	}

	for i, draft := range drafts {
		day := start.AddDate(0, 0, i)
		dayIndex := i + 1
		product, ok := byID[draft.RecommendedProductID]
		if !ok {
			product = products[i%len(products)]
		}

		slot := slotTime(draft.PostTime)
		planned := time.Date(day.Year(), day.Month(), day.Day(), slot.Hour(), slot.Minute(), 0, 0, time.Local).
			UTC().Format(time.RFC3339)

		ts := now()
		res, err := s.Store.DB.Exec(`INSERT INTO content_posts
			(business_id, product_id, template_id, platform, hook, caption, hashtags, local_moment,
			 day_index, post_time, content_type, visual_text, badge_text, scheduled_at, status, created_at, updated_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			businessID, product.ID, tpl.ID, platform, draft.Hook, draft.Caption, draft.Hashtags, draft.LocalMoment,
			dayIndex, draft.PostTime, draft.ContentType, draft.SubHeadline, draft.BadgeText, planned, models.StatusDraft, ts, ts)
		if err != nil {
			return nil, err
		}
		postID, _ := res.LastInsertId()

		post, err := s.GetPost(postID)
		if err != nil {
			return nil, err
		}
		posterRel, err := s.renderPoster(ctx, post, tpl)
		if err != nil {
			return nil, err
		}
		if err := s.updatePoster(postID, posterRel); err != nil {
			return nil, err
		}
		if err := s.addLog(postID, "ai", "", models.StatusDraft, "draf dibuat AI ("+s.AI.Mode()+")"); err != nil {
			return nil, err
		}
		fresh, err := s.GetPost(postID)
		if err != nil {
			return nil, err
		}
		out = append(out, fresh)
	}

	s.logAIUsage(businessID, "schedule", true, fmt.Sprintf("%d slot", len(drafts)))
	// Best-effort: kirim konten siap tinjau paling awal ke WhatsApp terverifikasi.
	s.NotifyPendingApproval(context.Background(), businessID)
	return out, nil
}

// renderPoster menggambar poster dari data post + template, memakai foto asli produk.
// Mengembalikan path relatif poster.
func (s *Service) renderPoster(ctx context.Context, post models.Post, tpl models.Template) (string, error) {
	business, err := s.GetBusiness(post.BusinessID)
	if err != nil {
		return "", err
	}
	photoFile := ""
	if post.ProductID != nil {
		if product, err := s.GetProduct(*post.ProductID); err == nil && product.PhotoPath != "" {
			photoFile = filepath.Join(s.Cfg.DataDir, filepath.FromSlash(product.PhotoPath))
		}
	}
	price := ""
	badge := post.BadgeText
	if badge == "" {
		badge = post.ContentType
	}
	if post.ProductID != nil {
		if product, err := s.GetProduct(*post.ProductID); err == nil {
			price = rupiahText(product.Price)
		}
	}
	// Harga sudah disebut di hook/sub-headline -> jangan gambar dua kali.
	if strings.Contains(post.Hook+post.VisualText, "Rp") {
		price = ""
	}
	rel := fmt.Sprintf("posters/post-%d.png", post.ID)
	err = s.Renderer.Render(ctx, render.Request{
		TemplateCode: tpl.Code,
		Layout:       tpl.Layout,
		BusinessName: business.Name,
		Badge:        badge,
		Headline:     post.Hook,
		SubHeadline:  post.VisualText,
		Price:        price,
		Hashtags:     post.Hashtags,
		PhotoFile:    photoFile,
		BgColor:      tpl.BgColor,
		TextColor:    tpl.TextColor,
		BrandColor:   business.BrandColor,
	}, filepath.Join(s.Cfg.DataDir, filepath.FromSlash(rel)))
	if err != nil {
		return "", err
	}
	return rel, nil
}

// slotTime membaca jam_posting "HH:MM"; kalau tidak valid pakai 11:30.
func slotTime(value string) time.Time {
	parsed, err := time.Parse("15:04", strings.TrimSpace(value))
	if err != nil {
		parsed, _ = time.Parse("15:04", "11:30")
	}
	return parsed
}

func (s *Service) updatePoster(postID int64, rel string) error {
	_, err := s.Store.DB.Exec(`UPDATE content_posts SET poster_path = ?, rendered_poster_url = ?, updated_at = ? WHERE id = ?`,
		rel, s.mediaURL(rel), now(), postID)
	return err
}

const postColumns = `id, business_id, product_id, template_id, platform, hook, caption, hashtags, local_moment,
	day_index, post_time, content_type, visual_text,
	scheduled_at, status, poster_path, rendered_poster_url, badge_text, remote_post_id, error_message,
	attempts, max_retries, next_retry_at, posted_at, idempotency_key,
	show_on_directory, hidden_from_directory, created_at, updated_at`

type scanner interface{ Scan(dest ...any) error }

func (s *Service) scanPost(row scanner) (models.Post, error) {
	var p models.Post
	var productID, templateID sql.NullInt64
	var show, hidden int
	err := row.Scan(&p.ID, &p.BusinessID, &productID, &templateID, &p.Platform, &p.Hook, &p.Caption,
		&p.Hashtags, &p.LocalMoment, &p.DayIndex, &p.PostTime, &p.ContentType, &p.VisualText,
		&p.ScheduledAt, &p.Status, &p.PosterPath, &p.RenderedPosterURL, &p.BadgeText, &p.RemotePostID,
		&p.ErrorMessage, &p.Attempts, &p.MaxRetries, &p.NextRetryAt, &p.PostedAt, &p.IdempotencyKey,
		&show, &hidden, &p.CreatedAt, &p.UpdatedAt)
	if err != nil {
		return models.Post{}, err
	}
	if productID.Valid {
		v := productID.Int64
		p.ProductID = &v
	}
	if templateID.Valid {
		v := templateID.Int64
		p.TemplateID = &v
	}
	p.ShowOnDirectory = show != 0
	p.HiddenFromDirectory = hidden != 0
	p.PosterURL = s.mediaURL(p.PosterPath)
	return p, nil
}

func (s *Service) GetPost(id int64) (models.Post, error) {
	p, err := s.scanPost(s.Store.DB.QueryRow(`SELECT `+postColumns+` FROM content_posts WHERE id = ?`, id))
	if errors.Is(err, sql.ErrNoRows) {
		return models.Post{}, ErrNotFound
	}
	return p, err
}

func (s *Service) ListPosts(businessID int64, status string) ([]models.Post, error) {
	query := `SELECT ` + postColumns + ` FROM content_posts WHERE 1 = 1`
	args := []any{}
	if businessID > 0 {
		query += ` AND business_id = ?`
		args = append(args, businessID)
	}
	if status != "" {
		query += ` AND status = ?`
		args = append(args, status)
	}
	query += ` ORDER BY id DESC`

	rows, err := s.Store.DB.Query(query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []models.Post{}
	for rows.Next() {
		p, err := s.scanPost(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	return out, rows.Err()
}

// Approve: draft -> approved.
func (s *Service) Approve(postID int64, actor, note string) (models.Post, error) {
	post, err := s.GetPost(postID)
	if err != nil {
		return models.Post{}, err
	}
	if err := s.requireVerified(post.BusinessID); err != nil {
		return models.Post{}, err
	}
	if post.Status != models.StatusDraft {
		return models.Post{}, fmt.Errorf("%w: hanya draf yang bisa di-approve (status: %s)", ErrInvalid, post.Status)
	}
	if err := s.validateReady(post); err != nil {
		return models.Post{}, err
	}
	if err := s.setStatus(postID, models.StatusApproved, "", ""); err != nil {
		return models.Post{}, err
	}
	if err := s.addLog(postID, actorOr(actor), models.StatusDraft, models.StatusApproved, note); err != nil {
		return models.Post{}, err
	}
	return s.GetPost(postID)
}

// SchedulePost: approved -> scheduled.
func (s *Service) SchedulePost(postID int64, scheduledAt time.Time, actor, note string) (models.Post, error) {
	locked, err := s.GetPost(postID)
	if err != nil {
		return models.Post{}, err
	}
	if err := s.requireVerified(locked.BusinessID); err != nil {
		return models.Post{}, err
	}
	post, err := s.GetPost(postID)
	if err != nil {
		return models.Post{}, err
	}
	if post.Status != models.StatusApproved {
		return models.Post{}, fmt.Errorf("%w: hanya post approved yang bisa dijadwalkan (status: %s)", ErrInvalid, post.Status)
	}
	if err := s.validateReady(post); err != nil {
		return models.Post{}, err
	}
	when := ""
	if scheduledAt.IsZero() {
		// Tanpa jam baru: pakai slot hasil rencana AI (hari_ke + jam_posting).
		if strings.TrimSpace(post.ScheduledAt) == "" {
			return models.Post{}, fmt.Errorf("%w: scheduled_at wajib diisi (post belum punya jadwal, pilih tanggal & jam dulu)", ErrInvalid)
		}
		when = post.ScheduledAt
	} else {
		when = scheduledAt.UTC().Format(time.RFC3339)
	}
	if _, err := s.Store.DB.Exec(`UPDATE content_posts SET status = ?, scheduled_at = ?, updated_at = ? WHERE id = ?`,
		models.StatusScheduled, when, now(), postID); err != nil {
		return models.Post{}, err
	}
	if err := s.addLog(postID, actorOr(actor), models.StatusApproved, models.StatusScheduled, note); err != nil {
		return models.Post{}, err
	}
	return s.GetPost(postID)
}

func (s *Service) setStatus(postID int64, status, remoteID, errMsg string) error {
	if remoteID != "" {
		_, err := s.Store.DB.Exec(`UPDATE content_posts SET status = ?, remote_post_id = ?, updated_at = ? WHERE id = ?`,
			status, remoteID, now(), postID)
		return err
	}
	if errMsg != "" {
		_, err := s.Store.DB.Exec(`UPDATE content_posts SET status = ?, error_message = ?, updated_at = ? WHERE id = ?`,
			status, errMsg, now(), postID)
		return err
	}
	_, err := s.Store.DB.Exec(`UPDATE content_posts SET status = ?, updated_at = ? WHERE id = ?`, status, now(), postID)
	return err
}

func (s *Service) addLog(postID int64, actor, from, to, note string) error {
	_, err := s.Store.DB.Exec(`INSERT INTO approval_logs (post_id, actor, from_status, to_status, note, created_at)
		VALUES (?, ?, ?, ?, ?, ?)`, postID, actor, from, to, note, now())
	return err
}

func (s *Service) ListLogs(postID int64) ([]models.ApprovalLog, error) {
	if _, err := s.GetPost(postID); err != nil {
		return nil, err
	}
	rows, err := s.Store.DB.Query(`SELECT id, post_id, actor, from_status, to_status, note, created_at
		FROM approval_logs WHERE post_id = ? ORDER BY id`, postID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []models.ApprovalLog{}
	for rows.Next() {
		var l models.ApprovalLog
		if err := rows.Scan(&l.ID, &l.PostID, &l.Actor, &l.FromStatus, &l.ToStatus, &l.Note, &l.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, l)
	}
	return out, rows.Err()
}

func actorOr(actor string) string {
	if strings.TrimSpace(actor) == "" {
		return "owner"
	}
	return actor
}
