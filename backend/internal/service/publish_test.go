package service

import (
	"context"
	"encoding/json"
	"io"
	"log"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"sellora/api/internal/config"
	"sellora/api/internal/models"
	"sellora/api/internal/social"
	"sellora/api/internal/store"
)

func setupPublishTestService(t *testing.T, mode string, srv *httptest.Server) (*Service, int64) {
	t.Helper()
	dir := t.TempDir()
	dbPath := filepath.Join(dir, "test.db")
	st, err := store.Open(dbPath)
	if err != nil {
		t.Fatalf("open db: %v", err)
	}
	t.Cleanup(func() { _ = st.Close() })

	cfg := config.Config{
		AppEnv:             "dev",
		DataDir:            dir,
		DBPath:             dbPath,
		PublicBaseURL:      "http://localhost:3000",
		PublicMediaBaseURL: "https://media.sellora.test",
		AIVaultSecret:      "0123456789abcdef0123456789abcdef",
		PublishMode:        mode,
		PublishMaxRetries:  3,
		RetryBaseSeconds:   1,
		GraphVersion:       "v21.0",
	}
	svc := New(cfg, st, log.New(io.Discard, "", 0))
	if srv != nil && mode == "live" {
		svc.Publisher = &social.MetaGraphPublisherAdapter{
			Version:            "v21.0",
			BaseURL:            srv.URL,
			PublicMediaBaseURL: cfg.EffectivePublicMediaBaseURL(),
			Client:             srv.Client(),
			PollInterval:       5 * time.Millisecond,
			PollMaxAttempts:    3,
		}
	}

	biz, err := svc.CreateBusiness(models.Business{Name: "Warung Test", Slug: "warung-test"})
	if err != nil {
		t.Fatalf("create business: %v", err)
	}
	if _, err := svc.SetVerification(biz.ID, models.VerificationVerified, "admin", "ok"); err != nil {
		t.Fatalf("verify business: %v", err)
	}
	return svc, biz.ID
}

func insertDuePost(t *testing.T, svc *Service, bizID int64, platform string) int64 {
	t.Helper()
	// validateReady mensyaratkan file poster ada di disk; siapkan fixture-nya.
	posterDir := filepath.Join(svc.Cfg.DataDir, "posters")
	if err := os.MkdirAll(posterDir, 0o755); err != nil {
		t.Fatalf("mkdir posters: %v", err)
	}
	if err := os.WriteFile(filepath.Join(posterDir, "test.png"), []byte("png"), 0o644); err != nil {
		t.Fatalf("write poster fixture: %v", err)
	}
	past := time.Now().UTC().Add(-2 * time.Minute).Format(time.RFC3339)
	res, err := svc.Store.DB.Exec(`INSERT INTO content_posts
		(business_id, platform, hook, caption, hashtags, post_time, poster_path, scheduled_at, status, max_retries, created_at, updated_at)
		VALUES (?, ?, 'Promo', 'Diskon hari ini', '#umkm', '11:00', 'posters/test.png', ?, 'scheduled', 3, ?, ?)`,
		bizID, platform, past, past, past)
	if err != nil {
		t.Fatalf("insert post: %v", err)
	}
	id, _ := res.LastInsertId()
	return id
}

func TestSocialTokenEncryptedAtRestAndDecryptedInWorker(t *testing.T) {
	svc, bizID := setupPublishTestService(t, "dry_run", nil)
	secretTok := "EAAG_super_secret_token_value"

	acct, err := svc.AddSocialAccount(bizID, models.SocialAccount{
		Platform:          "facebook",
		AccountHandle:     "Warung Test Page",
		ExternalAccountID: "page_99",
		TokenExpiresAt:    time.Now().UTC().Add(24 * time.Hour).Format(time.RFC3339),
	}, secretTok)
	if err != nil {
		t.Fatalf("add social account: %v", err)
	}
	if acct.TokenStatus != "tersimpan" {
		t.Fatalf("token_status harus tersimpan, dapat %q", acct.TokenStatus)
	}

	var storedEnc string
	if err := svc.Store.DB.QueryRow(`SELECT token_encrypted FROM social_accounts WHERE id = ?`, acct.ID).Scan(&storedEnc); err != nil {
		t.Fatal(err)
	}
	if storedEnc == "" || strings.Contains(storedEnc, secretTok) {
		t.Fatalf("token di DB harus terenkripsi, dapat %q", storedEnc)
	}

	_, dec, err := svc.socialAccountFor(bizID, "facebook")
	if err != nil || dec != secretTok {
		t.Fatalf("dekripsi server gagal: got=%q err=%v", dec, err)
	}
}

func TestPublishDueFacebookAndInstagramAndLogs(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case r.Method == http.MethodPost && r.URL.Path == "/v21.0/fb_page_1/photos":
			_ = json.NewEncoder(w).Encode(map[string]any{"post_id": "fb_page_1_42"})
		case r.Method == http.MethodPost && r.URL.Path == "/v21.0/ig_user_1/media":
			_ = json.NewEncoder(w).Encode(map[string]any{"id": "ig_cont_1"})
		case r.Method == http.MethodGet && r.URL.Path == "/v21.0/ig_cont_1":
			_ = json.NewEncoder(w).Encode(map[string]any{"id": "ig_cont_1", "status_code": "FINISHED"})
		case r.Method == http.MethodPost && r.URL.Path == "/v21.0/ig_user_1/media_publish":
			_ = json.NewEncoder(w).Encode(map[string]any{"id": "ig_post_99"})
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer srv.Close()

	svc, bizID := setupPublishTestService(t, "live", srv)
	if _, err := svc.AddSocialAccount(bizID, models.SocialAccount{
		Platform: "facebook", AccountHandle: "FB", ExternalAccountID: "fb_page_1",
	}, "fb_tok"); err != nil {
		t.Fatal(err)
	}
	if _, err := svc.AddSocialAccount(bizID, models.SocialAccount{
		Platform: "instagram", AccountHandle: "@ig", ExternalAccountID: "ig_user_1",
	}, "ig_tok"); err != nil {
		t.Fatal(err)
	}

	fbID := insertDuePost(t, svc, bizID, "facebook")
	igID := insertDuePost(t, svc, bizID, "instagram")

	results, err := svc.PublishDue(context.Background(), 10)
	if err != nil {
		t.Fatalf("PublishDue gagal: %v", err)
	}
	if len(results) != 2 {
		t.Fatalf("harus memproses 2 post, dapat %d", len(results))
	}

	fbPost, _ := svc.GetPost(fbID)
	igPost, _ := svc.GetPost(igID)
	if fbPost.Status != models.StatusPosted || fbPost.RemotePostID != "fb_page_1_42" {
		t.Fatalf("FB post tidak sesuai: %+v", fbPost)
	}
	if igPost.Status != models.StatusPosted || igPost.RemotePostID != "ig_post_99" {
		t.Fatalf("IG post tidak sesuai: %+v", igPost)
	}

	logs, err := svc.ListPublishLogs(bizID, 10)
	if err != nil || len(logs) != 2 {
		t.Fatalf("harus ada 2 publish logs, dapat %d err=%v", len(logs), err)
	}
	if logs[0].PublishMode != "live" {
		t.Fatalf("publish_mode di log harus live, dapat %q", logs[0].PublishMode)
	}
}

func TestPublishDue429RetryAnd190Expired(t *testing.T) {
	var fbAttempts atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/v21.0/fb_retry/photos":
			if fbAttempts.Add(1) == 1 {
				w.WriteHeader(http.StatusTooManyRequests)
				_ = json.NewEncoder(w).Encode(map[string]any{"error": map[string]any{"message": "Rate limit", "code": 4}})
				return
			}
			_ = json.NewEncoder(w).Encode(map[string]any{"post_id": "fb_ok_after_retry"})
		case "/v21.0/ig_expired/media":
			w.WriteHeader(http.StatusBadRequest)
			_ = json.NewEncoder(w).Encode(map[string]any{"error": map[string]any{"message": "Token expired", "code": 190}})
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer srv.Close()

	svc, bizID := setupPublishTestService(t, "live", srv)
	if _, err := svc.AddSocialAccount(bizID, models.SocialAccount{
		Platform: "facebook", AccountHandle: "FB", ExternalAccountID: "fb_retry",
	}, "fb_tok"); err != nil {
		t.Fatal(err)
	}
	if _, err := svc.AddSocialAccount(bizID, models.SocialAccount{
		Platform: "instagram", AccountHandle: "@ig", ExternalAccountID: "ig_expired",
	}, "ig_tok_old"); err != nil {
		t.Fatal(err)
	}

	fbID := insertDuePost(t, svc, bizID, "facebook")
	igID := insertDuePost(t, svc, bizID, "instagram")

	if _, err := svc.PublishDue(context.Background(), 10); err != nil {
		t.Fatal(err)
	}

	// 429 harus masuk antrean retry (scheduled + next_retry_at terisi).
	fbPost, _ := svc.GetPost(fbID)
	if fbPost.Status != models.StatusScheduled || fbPost.Attempts != 1 || fbPost.NextRetryAt == "" {
		t.Fatalf("FB 429 harus dijadwalkan ulang, dapat: %+v", fbPost)
	}

	// 190 harus langsung FAILED tanpa buang retry, dan akun menjadi expired.
	igPost, _ := svc.GetPost(igID)
	if igPost.Status != models.StatusFailed || igPost.Attempts != 1 {
		t.Fatalf("IG 190 harus langsung FAILED, dapat: %+v", igPost)
	}
	igAcct, err := svc.socialAccount(bizID, "instagram")
	if err != nil || igAcct.Status != "expired" {
		t.Fatalf("akun IG harus berstatus expired setelah error 190, dapat: %+v err=%v", igAcct, err)
	}

	// Simulasikan waktu retry FB tiba -> percobaan ke-2 sukses.
	_, _ = svc.Store.DB.Exec(`UPDATE content_posts SET next_retry_at = '' WHERE id = ?`, fbID)
	if _, err := svc.PublishDue(context.Background(), 10); err != nil {
		t.Fatal(err)
	}
	fbPost, _ = svc.GetPost(fbID)
	if fbPost.Status != models.StatusPosted || fbPost.RemotePostID != "fb_ok_after_retry" {
		t.Fatalf("FB percobaan ke-2 harus sukses, dapat: %+v", fbPost)
	}

	// RetryPost manual pada IG post yang failed harus membuat idempotency_key baru.
	oldKey := igPost.IdempotencyKey
	retried, err := svc.RetryPost(igID, "owner")
	if err != nil {
		t.Fatalf("RetryPost gagal: %v", err)
	}
	if retried.Status != models.StatusScheduled || retried.Attempts != 0 || retried.IdempotencyKey == oldKey || !strings.HasPrefix(retried.IdempotencyKey, "manual-") {
		t.Fatalf("RetryPost harus reset attempts dan perbarui idempotency_key, dapat: %+v", retried)
	}
}
