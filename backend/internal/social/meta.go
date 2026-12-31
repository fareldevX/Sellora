package social

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"net/url"
	"strings"
	"time"
)

// MetaGraphPublisherAdapter = adapter Meta Graph API (Instagram Business/Creator
// 2-step container flow + Facebook Page /photos atau /feed), mendukung mode
// dry_run (validasi & simulasi log) maupun live.
type MetaGraphPublisherAdapter struct {
	Version            string
	BaseURL            string // override untuk uji; default https://graph.facebook.com
	PublicMediaBaseURL string // wajib HTTPS di mode live
	DryRun             bool
	Client             *http.Client
	PollInterval       time.Duration // jeda cek status container IG (default 1s)
	PollMaxAttempts    int           // maksimal polling status container IG (default 5)
	Logger             *log.Logger
}

// MetaGraph dipertahankan sebagai alias untuk kompatibilitas.
type MetaGraph = MetaGraphPublisherAdapter

func (m *MetaGraphPublisherAdapter) Name() string {
	if m.DryRun {
		return "dry_run"
	}
	return "meta"
}

func (m *MetaGraphPublisherAdapter) version() string {
	if v := strings.TrimSpace(m.Version); v != "" {
		return v
	}
	return "v21.0"
}

// baseFor memilih host Graph sesuai platform: akun yang ditautkan lewat
// "Instagram Login" memakai graph.instagram.com, Facebook Page tetap
// graph.facebook.com. BaseURL (uji) selalu menang.
func (m *MetaGraphPublisherAdapter) baseFor(platform string) string {
	if b := strings.TrimSpace(m.BaseURL); b != "" {
		return strings.TrimRight(b, "/")
	}
	if platform == "instagram" {
		return "https://graph.instagram.com"
	}
	return "https://graph.facebook.com"
}

func (m *MetaGraphPublisherAdapter) client() *http.Client {
	if m.Client != nil {
		return m.Client
	}
	return &http.Client{Timeout: 25 * time.Second}
}

func (m *MetaGraphPublisherAdapter) pollInterval() time.Duration {
	if m.PollInterval > 0 {
		return m.PollInterval
	}
	return time.Second
}

func (m *MetaGraphPublisherAdapter) pollMaxAttempts() int {
	if m.PollMaxAttempts > 0 {
		return m.PollMaxAttempts
	}
	return 5
}

func (m *MetaGraphPublisherAdapter) Publish(ctx context.Context, req PublishRequest) (Result, error) {
	modeLabel := "live"
	if m.DryRun {
		modeLabel = "dry_run"
	}
	summary := fmt.Sprintf("meta publish (%s) platform=%s post=%d key=%s", modeLabel, req.Platform, req.PostID, req.IdempotencyKey)

	if err := ctx.Err(); err != nil {
		return Result{ResponseCode: 0, Summary: summary}, &Error{Code: 504, Transient: errors.Is(err, context.DeadlineExceeded), Message: fmt.Sprintf("konteks dibatalkan: %v", err)}
	}

	platform := strings.ToLower(strings.TrimSpace(req.Platform))
	if platform != "instagram" && platform != "facebook" {
		return Result{ResponseCode: 400, Summary: summary}, newErr(400, "platform %q tidak didukung Meta Graph", req.Platform)
	}
	// Token kosong = akun belum tertaut → 401, dicek sebelum validasi lain
	// supaya pemilik langsung diarahkan menautkan ulang akun.
	if !m.DryRun && strings.TrimSpace(req.AccessToken) == "" {
		return Result{ResponseCode: 401, Summary: summary}, newErr(401, "token akun Meta belum diisi (status akun disconnected)")
	}
	// Token kedaluwarsa juga dicek lebih awal (akun tidak bisa dipakai kirim apa pun).
	if strings.TrimSpace(req.TokenExpiresAt) != "" {
		if t, err := time.Parse(time.RFC3339, req.TokenExpiresAt); err == nil && t.Before(time.Now()) {
			return Result{ResponseCode: 401, Summary: summary}, newErr(401, "token akun Meta kedaluwarsa (%s)", req.TokenExpiresAt)
		}
	}
	if strings.TrimSpace(req.ExternalID) == "" {
		return Result{ResponseCode: 400, Summary: summary}, newErr(400, "external_account_id (IG user id / FB page id) belum diisi")
	}
	if strings.TrimSpace(req.Caption) == "" {
		return Result{ResponseCode: 400, Summary: summary}, newErr(400, "caption wajib diisi")
	}

	// Validasi URL media bila ada (dan wajib untuk Instagram).
	imgURL := strings.TrimSpace(req.ImageURL)
	if platform == "instagram" && imgURL == "" {
		return Result{ResponseCode: 400, Summary: summary}, newErr(400, "image_url publik wajib untuk Instagram (set PUBLIC_MEDIA_BASE_URL)")
	}
	if imgURL != "" {
		parsed, err := url.ParseRequestURI(imgURL)
		if err != nil || parsed.Scheme == "" || parsed.Host == "" {
			return Result{ResponseCode: 400, Summary: summary}, newErr(400, "image_url tidak valid: %q", imgURL)
		}
		if !m.DryRun && !strings.EqualFold(parsed.Scheme, "https") {
			return Result{ResponseCode: 400, Summary: summary}, newErr(400, "PUBLIC_MEDIA_BASE_URL wajib HTTPS di mode live (saat ini: %s)", imgURL)
		}
	}
	if !m.DryRun && strings.TrimSpace(m.PublicMediaBaseURL) != "" && !strings.HasPrefix(strings.ToLower(strings.TrimSpace(m.PublicMediaBaseURL)), "https://") {
		return Result{ResponseCode: 400, Summary: summary}, newErr(400, "PUBLIC_MEDIA_BASE_URL wajib HTTPS di mode live")
	}

	if m.DryRun {
		endpoint := "/" + req.ExternalID + "/feed"
		if platform == "facebook" && imgURL != "" {
			endpoint = "/" + req.ExternalID + "/photos"
		} else if platform == "instagram" {
			endpoint = "/" + req.ExternalID + "/media -> /" + req.ExternalID + "/media_publish"
		}
		simID := fmt.Sprintf("dryrun-%s-%d-%d", platform, req.PostID, time.Now().UnixNano()%1_000_000)
		return Result{
			ExternalID:   simID,
			ResponseCode: 200,
			Summary:      fmt.Sprintf("dry_run simulation (not live): version=%s endpoint=%s image_url=%s key=%s", m.version(), endpoint, imgURL, req.IdempotencyKey),
		}, nil
	}

	switch platform {
	case "instagram":
		return m.publishInstagram(ctx, req, summary)
	case "facebook":
		return m.publishFacebook(ctx, req, summary)
	default:
		return Result{ResponseCode: 400, Summary: summary}, newErr(400, "platform %q tidak didukung Meta Graph", req.Platform)
	}
}

func (m *MetaGraphPublisherAdapter) publishInstagram(ctx context.Context, req PublishRequest, summary string) (Result, error) {
	base := m.baseFor("instagram")
	container, code, err := m.post(ctx, base, "/"+req.ExternalID+"/media", url.Values{
		"image_url":    {req.ImageURL},
		"caption":      {req.Caption},
		"access_token": {req.AccessToken},
	})
	if err != nil {
		return Result{ResponseCode: code, Summary: summary}, err
	}
	creationID, _ := container["id"].(string)
	if strings.TrimSpace(creationID) == "" {
		return Result{ResponseCode: 502, Summary: summary}, newErr(502, "Meta Graph IG /media tidak mengembalikan creation_id")
	}

	if err := m.waitForIGContainer(ctx, base, creationID, req.AccessToken); err != nil {
		code := 502
		var se *Error
		if errors.As(err, &se) && se.Code != 0 {
			code = se.Code
		}
		return Result{ResponseCode: code, Summary: summary + " container=" + creationID}, err
	}

	pub, code, err := m.post(ctx, base, "/"+req.ExternalID+"/media_publish", url.Values{
		"creation_id":  {creationID},
		"access_token": {req.AccessToken},
	})
	if err != nil {
		return Result{ResponseCode: code, Summary: summary + " container=" + creationID}, err
	}
	mediaID, _ := pub["id"].(string)
	if strings.TrimSpace(mediaID) == "" {
		return Result{ResponseCode: 502, Summary: summary + " container=" + creationID}, newErr(502, "Meta Graph IG /media_publish tidak mengembalikan id")
	}
	return Result{ExternalID: mediaID, ResponseCode: 200, Summary: summary + " container=" + creationID}, nil
}

// waitForIGContainer memeriksa status container IG bila masih IN_PROGRESS.
func (m *MetaGraphPublisherAdapter) waitForIGContainer(ctx context.Context, base, creationID, accessToken string) error {
	for attempt := 0; attempt < m.pollMaxAttempts(); attempt++ {
		res, code, err := m.get(ctx, base, "/"+creationID, url.Values{
			"fields":       {"status_code,status"},
			"access_token": {accessToken},
		})
		if err != nil {
			// Jika endpoint status tidak tersedia di mock sederhana (404/405), lanjut ke media_publish.
			if code == http.StatusNotFound || code == http.StatusMethodNotAllowed {
				return nil
			}
			return err
		}
		statusCode, _ := res["status_code"].(string)
		switch strings.ToUpper(strings.TrimSpace(statusCode)) {
		case "", "FINISHED", "PUBLISHED":
			return nil
		case "ERROR", "EXPIRED":
			detail, _ := res["status"].(string)
			if detail == "" {
				detail = statusCode
			}
			return newErr(400, "container IG gagal (%s)", detail)
		case "IN_PROGRESS":
			if attempt+1 >= m.pollMaxAttempts() {
				return &Error{Code: 504, Transient: true, Message: "container IG masih IN_PROGRESS setelah batas tunggu"}
			}
			select {
			case <-ctx.Done():
				return &Error{Code: 504, Transient: errors.Is(ctx.Err(), context.DeadlineExceeded), Message: fmt.Sprintf("menunggu container IG dibatalkan: %v", ctx.Err())}
			case <-time.After(m.pollInterval()):
			}
		default:
			return nil
		}
	}
	return nil
}

func (m *MetaGraphPublisherAdapter) publishFacebook(ctx context.Context, req PublishRequest, summary string) (Result, error) {
	form := url.Values{
		"message":      {req.Caption},
		"access_token": {req.AccessToken},
	}
	path := "/" + req.ExternalID + "/feed"
	if strings.TrimSpace(req.ImageURL) != "" {
		path = "/" + req.ExternalID + "/photos"
		form.Set("url", req.ImageURL)
	}
	res, code, err := m.post(ctx, m.baseFor("facebook"), path, form)
	if err != nil {
		return Result{ResponseCode: code, Summary: summary + " endpoint=" + path}, err
	}
	postID, _ := res["post_id"].(string)
	if strings.TrimSpace(postID) == "" {
		postID, _ = res["id"].(string)
	}
	if strings.TrimSpace(postID) == "" {
		return Result{ResponseCode: 502, Summary: summary + " endpoint=" + path}, newErr(502, "Meta Graph FB tidak mengembalikan id/post_id")
	}
	return Result{ExternalID: postID, ResponseCode: 200, Summary: summary + " endpoint=" + path}, nil
}

func (m *MetaGraphPublisherAdapter) post(ctx context.Context, base, path string, form url.Values) (map[string]any, int, error) {
	endpoint := base + "/" + m.version() + path
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, strings.NewReader(form.Encode()))
	if err != nil {
		return nil, 0, err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	return m.doJSON(req)
}

func (m *MetaGraphPublisherAdapter) get(ctx context.Context, base, path string, query url.Values) (map[string]any, int, error) {
	endpoint := base + "/" + m.version() + path + "?" + query.Encode()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return nil, 0, err
	}
	return m.doJSON(req)
}

func (m *MetaGraphPublisherAdapter) doJSON(req *http.Request) (map[string]any, int, error) {
	resp, err := m.client().Do(req)
	if err != nil {
		transient := errors.Is(err, context.DeadlineExceeded)
		var netErr net.Error
		if errors.As(err, &netErr) && netErr.Timeout() {
			transient = true
		}
		if errors.Is(err, context.Canceled) {
			transient = false
		}
		return nil, 504, &Error{
			Code:      504,
			Transient: transient,
			Message:   fmt.Sprintf("Meta Graph tidak bisa dihubungi: %v", err),
		}
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	out := map[string]any{}
	_ = json.Unmarshal(body, &out)
	if resp.StatusCode/100 != 2 {
		return nil, resp.StatusCode, parseMetaError(resp.StatusCode, out, body)
	}
	return out, resp.StatusCode, nil
}

func parseMetaError(statusCode int, out map[string]any, rawBody []byte) *Error {
	var msg string
	var metaCode, subcode int
	if e, ok := out["error"].(map[string]any); ok {
		msg, _ = e["message"].(string)
		if c, ok := e["code"].(float64); ok {
			metaCode = int(c)
		}
		if sc, ok := e["error_subcode"].(float64); ok {
			subcode = int(sc)
		}
	}
	if msg == "" {
		msg = strings.TrimSpace(string(rawBody))
	}
	errObj := &Error{
		Code:        statusCode,
		MetaCode:    metaCode,
		MetaSubcode: subcode,
		Message:     fmt.Sprintf("Meta Graph %d (code=%d): %s", statusCode, metaCode, msg),
	}
	errObj.Transient = errObj.IsTransient()
	return errObj
}
