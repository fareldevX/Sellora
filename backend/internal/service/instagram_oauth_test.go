package service

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"sellora/api/internal/models"
)

// fakeIGServer meniru endpoint OAuth + Graph Instagram.
func fakeIGServer(t *testing.T, refreshCalls *int32, failRefresh *int32) *httptest.Server {
	t.Helper()
	mux := http.NewServeMux()
	mux.HandleFunc("/oauth/access_token", func(w http.ResponseWriter, r *http.Request) {
		_ = r.ParseForm()
		if r.Form.Get("code") != "good-code" || r.Form.Get("grant_type") != "authorization_code" {
			http.Error(w, `{"error_message":"kode tidak valid"}`, http.StatusBadRequest)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"access_token":"short-tok","user_id":17841400000000001}`))
	})
	mux.HandleFunc("/access_token", func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Query().Get("grant_type") != "ig_exchange_token" {
			http.Error(w, "bad grant", http.StatusBadRequest)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"access_token":"long-tok","token_type":"bearer","expires_in":5184000}`))
	})
	mux.HandleFunc("/v21.0/me", func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Query().Get("access_token") != "long-tok" {
			http.Error(w, `{"error":{"message":"token salah"}}`, http.StatusUnauthorized)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"data":[{"user_id":"17841400000000001","username":"warungbu"}]}`))
	})
	mux.HandleFunc("/refresh_access_token", func(w http.ResponseWriter, r *http.Request) {
		if atomic.AddInt32(refreshCalls, 1); failRefresh != nil && atomic.LoadInt32(failRefresh) == 1 {
			http.Error(w, `{"error":{"message":"token tidak valid"}}`, http.StatusBadRequest)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"access_token":"refreshed-tok","expires_in":5184000}`))
	})
	srv := httptest.NewServer(mux)
	t.Cleanup(srv.Close)
	return srv
}

func setupIGService(t *testing.T, srv *httptest.Server) (*Service, int64) {
	t.Helper()
	svc, bizID := setupPublishTestService(t, "live", nil)
	svc.Cfg.MetaAppID = "1234567890"
	svc.Cfg.MetaAppSecret = "s3cr3t"
	svc.Cfg.PublicBaseURL = "https://sellora.test"
	svc.IG = IGEndpoints{
		Authorize: srv.URL + "/oauth/authorize",
		Token:     srv.URL + "/oauth/access_token",
		Graph:     srv.URL,
	}
	return svc, bizID
}

func TestIGConnectURLStateAntiCSRF(t *testing.T) {
	srv := fakeIGServer(t, new(int32), nil)
	svc, bizID := setupIGService(t, srv)

	raw, err := svc.IGConnectURL(bizID, "user-1")
	if err != nil {
		t.Fatalf("connect url: %v", err)
	}
	u, err := url.Parse(raw)
	if err != nil {
		t.Fatalf("parse: %v", err)
	}
	q := u.Query()
	if q.Get("response_type") != "code" || q.Get("client_id") != "1234567890" {
		t.Fatalf("query salah: %s", raw)
	}
	if !strings.Contains(q.Get("scope"), "instagram_business_content_publish") {
		t.Fatalf("scope kurang: %s", q.Get("scope"))
	}
	if got := q.Get("redirect_uri"); got != "https://sellora.test/api/v1/admin/social/instagram/callback" {
		t.Fatalf("redirect_uri: %s", got)
	}
	state := q.Get("state")
	if len(state) < 32 {
		t.Fatalf("state terlalu pendek: %q", state)
	}
	var storedBiz int64
	var storedUser string
	if err := svc.Store.DB.QueryRow(`SELECT business_id, user_id FROM oauth_states WHERE state = ?`, state).Scan(&storedBiz, &storedUser); err != nil {
		t.Fatalf("state tidak tersimpan: %v", err)
	}
	if storedBiz != bizID || storedUser != "user-1" {
		t.Fatalf("state terikat ke biz=%d user=%q", storedBiz, storedUser)
	}

	// Tanpa kredensial Meta → harus gagal jelas.
	svc.Cfg.MetaAppID = ""
	if _, err := svc.IGConnectURL(bizID, "user-1"); !errors.Is(err, ErrInvalid) {
		t.Fatalf("tanpa app id harus ErrInvalid, dapat %v", err)
	}
}

func TestIGConnectCallbackSavesAccountOnce(t *testing.T) {
	srv := fakeIGServer(t, new(int32), nil)
	svc, bizID := setupIGService(t, srv)

	raw, err := svc.IGConnectURL(bizID, "user-1")
	if err != nil {
		t.Fatalf("connect url: %v", err)
	}
	u, _ := url.Parse(raw)
	state := u.Query().Get("state")

	acct, err := svc.IGConnectCallback(context.Background(), state, "good-code", "")
	if err != nil {
		t.Fatalf("callback: %v", err)
	}
	if acct.Platform != "instagram" || acct.AccountHandle != "@warungbu" {
		t.Fatalf("akun salah: %+v", acct)
	}
	if acct.ExternalAccountID != "17841400000000001" {
		t.Fatalf("user_id IG hilang presisi: %q", acct.ExternalAccountID)
	}
	if acct.Status != "connected" {
		t.Fatalf("status harus connected, dapat %q", acct.Status)
	}
	exp, err := time.Parse(time.RFC3339, acct.TokenExpiresAt)
	if err != nil || time.Until(exp) < 50*24*time.Hour {
		t.Fatalf("token_expires_at harus ~60 hari, dapat %q (err %v)", acct.TokenExpiresAt, err)
	}
	// Token long-lived tersimpan (bukan short-lived).
	_, token, err := svc.socialAccountFor(bizID, "instagram")
	if err != nil || token != "long-tok" {
		t.Fatalf("token tersimpan = %q (err %v)", token, err)
	}

	// State sekali pakai.
	if _, err := svc.IGConnectCallback(context.Background(), state, "good-code", ""); !errors.Is(err, ErrInvalid) {
		t.Fatalf("state dipakai ulang harus ErrInvalid, dapat %v", err)
	}
	// Code salah.
	raw2, _ := svc.IGConnectURL(bizID, "user-1")
	u2, _ := url.Parse(raw2)
	if _, err := svc.IGConnectCallback(context.Background(), u2.Query().Get("state"), "bad-code", ""); err == nil {
		t.Fatal("code salah harus error")
	}
	// State kedaluwarsa.
	raw3, _ := svc.IGConnectURL(bizID, "user-1")
	u3, _ := url.Parse(raw3)
	_, _ = svc.Store.DB.Exec(`UPDATE oauth_states SET expires_at = ? WHERE state = ?`,
		time.Now().UTC().Add(-time.Minute).Format(time.RFC3339), u3.Query().Get("state"))
	if _, err := svc.IGConnectCallback(context.Background(), u3.Query().Get("state"), "good-code", ""); !errors.Is(err, ErrInvalid) {
		t.Fatalf("state kedaluwarsa harus ErrInvalid, dapat %v", err)
	}
}

func TestRefreshExpiringTokens(t *testing.T) {
	var calls, fail int32 = 0, 0
	srv := fakeIGServer(t, &calls, &fail)
	svc, bizID := setupIGService(t, srv)

	// Akun A: sisa 2 hari → harus di-refresh. Akun B: sisa 50 hari → dilewati.
	soon := time.Now().UTC().Add(48 * time.Hour).Format(time.RFC3339)
	far := time.Now().UTC().Add(50 * 24 * time.Hour).Format(time.RFC3339)
	if _, err := svc.AddSocialAccount(bizID, models.SocialAccount{
		Platform: "instagram", AccountHandle: "@a", ExternalAccountID: "111", TokenExpiresAt: soon,
	}, "tok-a"); err != nil {
		t.Fatalf("akun a: %v", err)
	}
	biz2, err := svc.CreateBusiness(models.Business{Name: "Kedai Dua", Slug: "kedai-dua"})
	if err != nil {
		t.Fatalf("biz2: %v", err)
	}
	if _, err := svc.AddSocialAccount(biz2.ID, models.SocialAccount{
		Platform: "instagram", AccountHandle: "@b", ExternalAccountID: "222", TokenExpiresAt: far,
	}, "tok-b"); err != nil {
		t.Fatalf("akun b: %v", err)
	}

	if n := svc.RefreshExpiringTokens(context.Background()); n != 1 {
		t.Fatalf("harus 1 akun di-refresh, dapat %d (calls=%d)", n, calls)
	}
	var expA string
	if err := svc.Store.DB.QueryRow(`SELECT token_expires_at FROM social_accounts WHERE business_id = ? AND platform = 'instagram'`, bizID).Scan(&expA); err != nil {
		t.Fatalf("baca exp a: %v", err)
	}
	parsedA, perr := time.Parse(time.RFC3339, expA)
	if perr != nil || time.Until(parsedA) < 50*24*time.Hour {
		t.Fatalf("exp a tidak diperpanjang: %s", expA)
	}
	_, tokA, err := svc.socialAccountFor(bizID, "instagram")
	if err != nil || tokA != "refreshed-tok" {
		t.Fatalf("token a = %q (err %v)", tokA, err)
	}

	// Refresh gagal → akun ditandai needs_reauth (minta login ulang).
	atomic.StoreInt32(&fail, 1)
	if _, err := svc.Store.DB.Exec(`UPDATE social_accounts SET token_expires_at = ? WHERE business_id = ? AND platform = 'instagram'`,
		soon, bizID); err != nil {
		t.Fatalf("reset exp: %v", err)
	}
	if n := svc.RefreshExpiringTokens(context.Background()); n != 0 {
		t.Fatalf("refresh gagal tidak boleh dihitung, dapat %d", n)
	}
	var status string
	if err := svc.Store.DB.QueryRow(`SELECT status FROM social_accounts WHERE business_id = ? AND platform = 'instagram'`, bizID).Scan(&status); err != nil {
		t.Fatalf("baca status: %v", err)
	}
	if status != "needs_reauth" {
		t.Fatalf("status harus needs_reauth, dapat %q", status)
	}
}
