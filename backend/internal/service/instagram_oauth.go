package service

import (
	"bytes"
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"

	"sellora/api/internal/aivault"
	"sellora/api/internal/models"
)

// OAuth "Instagram API with Instagram Login": pemilik UMKM login langsung di
// Instagram (tanpa Facebook Page), Sellora dapat token long-lived 60 hari.
const (
	igAuthorizeDefault = "https://www.instagram.com/oauth/authorize"
	igTokenDefault     = "https://api.instagram.com/oauth/access_token"
	igGraphDefault     = "https://graph.instagram.com"

	igScope              = "instagram_business_basic,instagram_business_content_publish"
	igStateTTL           = 10 * time.Minute
	igRefreshWindow      = 7 * 24 * time.Hour
	igFallbackExpiresSec = 60 * 24 * 3600
)

// IGEndpoints bisa dioverride saat uji (httptest).
type IGEndpoints struct {
	Authorize string
	Token     string
	Graph     string
}

func (e IGEndpoints) authorize() string {
	if v := strings.TrimSpace(e.Authorize); v != "" {
		return v
	}
	return igAuthorizeDefault
}

func (e IGEndpoints) token() string {
	if v := strings.TrimSpace(e.Token); v != "" {
		return v
	}
	return igTokenDefault
}

func (e IGEndpoints) graph() string {
	if v := strings.TrimSpace(e.Graph); v != "" {
		return strings.TrimRight(v, "/")
	}
	return igGraphDefault
}

// IGConfigured true kalau App ID + App Secret Meta sudah diisi.
func (s *Service) IGConfigured() bool {
	return strings.TrimSpace(s.Cfg.MetaAppID) != "" && strings.TrimSpace(s.Cfg.MetaAppSecret) != ""
}

// IGConnectURL membuat state anti-CSRF (terikat business_id + user, sekali
// pakai, TTL 10 menit) lalu mengembalikan URL otorisasi Instagram.
func (s *Service) IGConnectURL(businessID int64, userID string) (string, error) {
	if !s.IGConfigured() {
		return "", fmt.Errorf("%w: META_APP_ID / META_APP_SECRET belum diisi di .env", ErrInvalid)
	}
	state := igRandomState()
	exp := time.Now().UTC().Add(igStateTTL).Format(time.RFC3339)
	if _, err := s.Store.DB.Exec(`INSERT INTO oauth_states (state, business_id, user_id, expires_at, created_at)
		VALUES (?, ?, ?, ?, ?)`, state, businessID, userID, exp, now()); err != nil {
		return "", err
	}
	_, _ = s.Store.DB.Exec(`DELETE FROM oauth_states WHERE expires_at < ?`, now())

	q := url.Values{}
	q.Set("client_id", s.Cfg.MetaAppID)
	q.Set("redirect_uri", s.Cfg.EffectiveIGRedirectURI())
	q.Set("response_type", "code")
	q.Set("scope", igScope)
	q.Set("state", state)
	return s.IG.authorize() + "?" + q.Encode(), nil
}

// IGConnectCallback menukar code -> token short-lived -> long-lived, mengambil
// profil IG, lalu menyimpan akun instagram berstatus connected.
func (s *Service) IGConnectCallback(ctx context.Context, state, code, errParam string) (models.SocialAccount, error) {
	if strings.TrimSpace(errParam) != "" {
		return models.SocialAccount{}, fmt.Errorf("%w: otorisasi Instagram dibatalkan (%s)", ErrInvalid, strings.TrimSpace(errParam))
	}
	state, code = strings.TrimSpace(state), strings.TrimSpace(code)
	if state == "" || code == "" {
		return models.SocialAccount{}, fmt.Errorf("%w: parameter state dan code wajib ada", ErrInvalid)
	}
	var bizID int64
	var expiresAt string
	err := s.Store.DB.QueryRow(`SELECT business_id, expires_at FROM oauth_states WHERE state = ?`, state).Scan(&bizID, &expiresAt)
	if errors.Is(err, sql.ErrNoRows) {
		return models.SocialAccount{}, fmt.Errorf("%w: state tidak dikenal atau sudah dipakai", ErrInvalid)
	}
	if err != nil {
		return models.SocialAccount{}, err
	}
	// Sekali pakai: hapus sebelum menukar code.
	_, _ = s.Store.DB.Exec(`DELETE FROM oauth_states WHERE state = ?`, state)
	if t, perr := time.Parse(time.RFC3339, expiresAt); perr != nil || t.Before(time.Now()) {
		return models.SocialAccount{}, fmt.Errorf("%w: state kedaluwarsa, ulangi Hubungkan ke Instagram", ErrInvalid)
	}
	if !s.IGConfigured() {
		return models.SocialAccount{}, fmt.Errorf("%w: META_APP_ID / META_APP_SECRET belum diisi di .env", ErrInvalid)
	}

	short, err := s.igExchangeCode(ctx, code)
	if err != nil {
		return models.SocialAccount{}, err
	}
	long, expiresIn, err := s.igLongLived(ctx, short)
	if err != nil {
		return models.SocialAccount{}, err
	}
	igID, username, err := s.igMe(ctx, long)
	if err != nil {
		return models.SocialAccount{}, err
	}
	if expiresIn <= 0 {
		expiresIn = igFallbackExpiresSec
	}
	exp := time.Now().UTC().Add(time.Duration(expiresIn) * time.Second).Format(time.RFC3339)
	return s.AddSocialAccount(bizID, models.SocialAccount{
		Platform:          "instagram",
		AccountHandle:     "@" + username,
		ExternalAccountID: igID,
		TokenExpiresAt:    exp,
	}, long)
}

// RefreshExpiringTokens memperpanjang token Instagram long-lived yang sisa
// masa berlakunya < 7 hari. Dipanggil worker tiap siklus.
func (s *Service) RefreshExpiringTokens(ctx context.Context) int {
	rows, err := s.Store.DB.Query(`SELECT id, token_encrypted, token_expires_at FROM social_accounts
		WHERE platform = 'instagram' AND status = 'connected' AND token_encrypted != '' AND token_expires_at != ''`)
	if err != nil {
		return 0
	}
	type cand struct {
		id  int64
		enc string
		exp string
	}
	var list []cand
	for rows.Next() {
		var c cand
		if err := rows.Scan(&c.id, &c.enc, &c.exp); err == nil {
			list = append(list, c)
		}
	}
	rows.Close()

	refreshed := 0
	for _, c := range list {
		t, perr := time.Parse(time.RFC3339, c.exp)
		if perr != nil || time.Until(t) > igRefreshWindow {
			continue
		}
		tok, derr := aivault.Open(s.AI.key(), c.enc)
		if derr != nil {
			continue
		}
		newTok, expiresIn, rerr := s.igRefresh(ctx, tok)
		if rerr != nil {
			s.Logger.Printf("refresh token instagram akun %d gagal: %v", c.id, rerr)
			// Token sudah tidak bisa dipakai → minta login ulang.
			_, _ = s.Store.DB.Exec(`UPDATE social_accounts SET status = 'needs_reauth', updated_at = ? WHERE id = ?`, now(), c.id)
			continue
		}
		sealed, serr := aivault.Seal(s.AI.key(), newTok)
		if serr != nil {
			continue
		}
		if expiresIn <= 0 {
			expiresIn = igFallbackExpiresSec
		}
		exp := time.Now().UTC().Add(time.Duration(expiresIn) * time.Second).Format(time.RFC3339)
		if _, uerr := s.Store.DB.Exec(`UPDATE social_accounts SET token_encrypted = ?, token_expires_at = ?, updated_at = ? WHERE id = ?`,
			sealed, exp, now(), c.id); uerr == nil {
			refreshed++
			s.Logger.Printf("token instagram akun %d diperpanjang sampai %s", c.id, exp)
		}
	}
	return refreshed
}

// ---------- panggilan HTTP ke Instagram ----------

func (s *Service) igClient() *http.Client { return &http.Client{Timeout: 20 * time.Second} }

func (s *Service) igExchangeCode(ctx context.Context, code string) (string, error) {
	form := url.Values{}
	form.Set("client_id", s.Cfg.MetaAppID)
	form.Set("client_secret", s.Cfg.MetaAppSecret)
	form.Set("grant_type", "authorization_code")
	form.Set("redirect_uri", s.Cfg.EffectiveIGRedirectURI())
	form.Set("code", code)
	var out struct {
		AccessToken string `json:"access_token"`
		ErrorMsg    string `json:"error_message"`
		ErrorType   string `json:"error_type"`
	}
	if err := s.igJSON(ctx, http.MethodPost, s.IG.token(), form, nil, &out); err != nil {
		return "", err
	}
	if strings.TrimSpace(out.AccessToken) == "" {
		return "", fmt.Errorf("%w: Instagram tidak mengembalikan access_token (%s)", ErrInvalid, firstNonEmpty(out.ErrorMsg, out.ErrorType, "tanpa pesan"))
	}
	return out.AccessToken, nil
}

func (s *Service) igLongLived(ctx context.Context, shortToken string) (string, int, error) {
	q := url.Values{}
	q.Set("grant_type", "ig_exchange_token")
	q.Set("client_secret", s.Cfg.MetaAppSecret)
	q.Set("access_token", shortToken)
	var out struct {
		AccessToken string `json:"access_token"`
		ExpiresIn   int    `json:"expires_in"`
	}
	if err := s.igJSON(ctx, http.MethodGet, s.IG.graph()+"/access_token", q, nil, &out); err != nil {
		return "", 0, err
	}
	if strings.TrimSpace(out.AccessToken) == "" {
		return "", 0, fmt.Errorf("%w: gagal menukar token long-lived Instagram", ErrInvalid)
	}
	return out.AccessToken, out.ExpiresIn, nil
}

func (s *Service) igMe(ctx context.Context, token string) (string, string, error) {
	q := url.Values{}
	q.Set("fields", "user_id,username")
	q.Set("access_token", token)
	var raw map[string]any
	if err := s.igJSON(ctx, http.MethodGet, s.igVersionURL("/me"), q, nil, &raw); err != nil {
		return "", "", err
	}
	// Bentuk jawaban bisa object langsung atau dibungkus {"data":[...]}.
	if arr, ok := raw["data"].([]any); ok && len(arr) > 0 {
		if m, ok := arr[0].(map[string]any); ok {
			raw = m
		}
	}
	igID := asString(raw["user_id"])
	if igID == "" {
		igID = asString(raw["id"])
	}
	username := asString(raw["username"])
	if igID == "" || username == "" {
		return "", "", fmt.Errorf("%w: profil Instagram tidak lengkap (user_id/username kosong)", ErrInvalid)
	}
	return igID, username, nil
}

func (s *Service) igRefresh(ctx context.Context, token string) (string, int, error) {
	q := url.Values{}
	q.Set("grant_type", "ig_refresh_token")
	q.Set("access_token", token)
	var out struct {
		AccessToken string `json:"access_token"`
		ExpiresIn   int    `json:"expires_in"`
	}
	if err := s.igJSON(ctx, http.MethodGet, s.IG.graph()+"/refresh_access_token", q, nil, &out); err != nil {
		return "", 0, err
	}
	if strings.TrimSpace(out.AccessToken) == "" {
		return "", 0, fmt.Errorf("%w: refresh token Instagram tidak mengembalikan access_token", ErrInvalid)
	}
	return out.AccessToken, out.ExpiresIn, nil
}

func (s *Service) igVersionURL(path string) string {
	v := strings.TrimSpace(s.Cfg.GraphVersion)
	if v == "" {
		v = "v21.0"
	}
	return s.IG.graph() + "/" + v + path
}

// igJSON memanggil endpoint Instagram lalu decode JSON ke out.
func (s *Service) igJSON(ctx context.Context, method, endpoint string, query url.Values, body url.Values, out any) error {
	u := endpoint
	if len(query) > 0 {
		u += "?" + query.Encode()
	}
	var reader io.Reader
	if body != nil {
		reader = strings.NewReader(body.Encode())
	}
	req, err := http.NewRequestWithContext(ctx, method, u, reader)
	if err != nil {
		return err
	}
	if body != nil {
		req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	}
	resp, err := s.igClient().Do(req)
	if err != nil {
		return fmt.Errorf("Instagram tidak bisa dihubungi: %w", err)
	}
	defer resp.Body.Close()
	raw, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if resp.StatusCode/100 != 2 {
		// Pesan error Meta dipotong; token tidak pernah ikut di pesan.
		msg := strings.TrimSpace(string(raw))
		if len(msg) > 200 {
			msg = msg[:200]
		}
		return fmt.Errorf("Instagram API %d: %s", resp.StatusCode, msg)
	}
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.UseNumber() // user_id IG 17 digit: jangan lewat float64 (presisi hilang)
	if err := dec.Decode(out); err != nil {
		return fmt.Errorf("jawaban Instagram tidak bisa dibaca: %w", err)
	}
	return nil
}

func igRandomState() string {
	buf := make([]byte, 24)
	_, _ = rand.Read(buf)
	return hex.EncodeToString(buf)
}

func asString(v any) string {
	switch t := v.(type) {
	case string:
		return strings.TrimSpace(t)
	case json.Number:
		return t.String()
	case float64:
		return fmt.Sprintf("%.0f", t)
	default:
		return ""
	}
}

func firstNonEmpty(vals ...string) string {
	for _, v := range vals {
		if strings.TrimSpace(v) != "" {
			return v
		}
	}
	return ""
}
