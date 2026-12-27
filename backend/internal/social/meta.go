package social

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/url"
	"strings"
	"time"
)

// MetaGraph = adapter Meta Graph API (Instagram feed + Facebook Page photo).
// Guard token kosong/kedaluwarsa menghasilkan Error 401, bukan panic.
type MetaGraph struct {
	Version string
	BaseURL string // override untuk uji; default https://graph.facebook.com
	Client  *http.Client
	Logger  *log.Logger
}

func (m *MetaGraph) Name() string { return "meta" }

func (m *MetaGraph) version() string {
	if v := strings.TrimSpace(m.Version); v != "" {
		return v
	}
	return "v21.0"
}

func (m *MetaGraph) base() string {
	if b := strings.TrimSpace(m.BaseURL); b != "" {
		return strings.TrimRight(b, "/")
	}
	return "https://graph.facebook.com"
}

func (m *MetaGraph) client() *http.Client {
	if m.Client != nil {
		return m.Client
	}
	return &http.Client{Timeout: 25 * time.Second}
}

func (m *MetaGraph) Publish(ctx context.Context, req PublishRequest) (Result, error) {
	summary := fmt.Sprintf("meta publish platform=%s post=%d key=%s", req.Platform, req.PostID, req.IdempotencyKey)
	if strings.TrimSpace(req.AccessToken) == "" {
		return Result{ResponseCode: 401, Summary: summary}, newErr(401, "token akun Meta belum diisi (status akun disconnected)")
	}
	if strings.TrimSpace(req.TokenExpiresAt) != "" {
		if t, err := time.Parse(time.RFC3339, req.TokenExpiresAt); err == nil && t.Before(time.Now()) {
			return Result{ResponseCode: 401, Summary: summary}, newErr(401, "token akun Meta kedaluwarsa (%s)", req.TokenExpiresAt)
		}
	}
	if strings.TrimSpace(req.ExternalID) == "" {
		return Result{ResponseCode: 400, Summary: summary}, newErr(400, "external_account_id (IG user id / FB page id) belum diisi")
	}

	switch strings.ToLower(req.Platform) {
	case "instagram":
		return m.publishInstagram(ctx, req, summary)
	case "facebook":
		return m.publishFacebook(ctx, req, summary)
	default:
		return Result{ResponseCode: 400, Summary: summary}, newErr(400, "platform %q tidak didukung Meta Graph", req.Platform)
	}
}

func (m *MetaGraph) publishInstagram(ctx context.Context, req PublishRequest, summary string) (Result, error) {
	if strings.TrimSpace(req.ImageURL) == "" {
		return Result{ResponseCode: 400, Summary: summary}, newErr(400, "image_url publik wajib untuk Instagram (set PUBLIC_BASE_URL yang bisa diakses internet)")
	}
	container, code, err := m.post(ctx, "/"+req.ExternalID+"/media", url.Values{
		"image_url":    {req.ImageURL},
		"caption":      {req.Caption},
		"access_token": {req.AccessToken},
	})
	if err != nil {
		return Result{ResponseCode: code, Summary: summary}, err
	}
	id, _ := container["id"].(string)
	pub, code, err := m.post(ctx, "/"+req.ExternalID+"/media_publish", url.Values{
		"creation_id":  {id},
		"access_token": {req.AccessToken},
	})
	if err != nil {
		return Result{ResponseCode: code, Summary: summary}, err
	}
	mediaID, _ := pub["id"].(string)
	return Result{ExternalID: "ig:" + mediaID, ResponseCode: 200, Summary: summary + " container=" + id}, nil
}

func (m *MetaGraph) publishFacebook(ctx context.Context, req PublishRequest, summary string) (Result, error) {
	form := url.Values{
		"message":      {req.Caption},
		"access_token": {req.AccessToken},
	}
	switch {
	case strings.TrimSpace(req.ImageURL) != "":
		form.Set("url", req.ImageURL)
	default:
		return Result{ResponseCode: 400, Summary: summary}, newErr(400, "image_url publik wajib untuk Facebook")
	}
	res, code, err := m.post(ctx, "/"+req.ExternalID+"/photos", form)
	if err != nil {
		return Result{ResponseCode: code, Summary: summary}, err
	}
	postID, _ := res["post_id"].(string)
	if postID == "" {
		postID, _ = res["id"].(string)
	}
	return Result{ExternalID: "fb:" + postID, ResponseCode: 200, Summary: summary}, nil
}

func (m *MetaGraph) post(ctx context.Context, path string, form url.Values) (map[string]any, int, error) {
	endpoint := m.base() + "/" + m.version() + path
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, strings.NewReader(form.Encode()))
	if err != nil {
		return nil, 0, err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	resp, err := m.client().Do(req)
	if err != nil {
		return nil, 0, newErr(504, "Meta Graph tidak bisa dihubungi: %v", err)
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	out := map[string]any{}
	_ = json.Unmarshal(body, &out)
	if resp.StatusCode/100 != 2 {
		msg := ""
		if e, ok := out["error"].(map[string]any); ok {
			msg, _ = e["message"].(string)
		}
		if msg == "" {
			msg = strings.TrimSpace(string(body))
		}
		return nil, resp.StatusCode, newErr(resp.StatusCode, "Meta Graph %d: %s", resp.StatusCode, msg)
	}
	return out, resp.StatusCode, nil
}
