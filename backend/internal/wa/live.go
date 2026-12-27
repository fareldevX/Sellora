package wa

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

// metaNotifier: WhatsApp Cloud API (Meta Graph).
// POST https://graph.facebook.com/<ver>/<phone_number_id>/messages
type metaNotifier struct{ cfg Config }

func (m *metaNotifier) Mode() string { return "live" }

func (m *metaNotifier) Send(ctx context.Context, req Request) (Result, error) {
	if strings.TrimSpace(m.cfg.PhoneID) == "" || strings.TrimSpace(m.cfg.Token) == "" {
		return Result{}, &Error{Code: 401, Message: "WA_MODE=live tapi WA_PHONE_NUMBER_ID / WA_ACCESS_TOKEN belum diisi"}
	}
	if strings.TrimSpace(req.To) == "" {
		return Result{}, &Error{Code: 400, Message: "nomor tujuan kosong"}
	}
	payload := map[string]any{
		"messaging_product": "whatsapp",
		"recipient_type":    "individual",
		"to":                req.To,
	}
	if strings.TrimSpace(req.MediaURL) != "" {
		payload["type"] = "image"
		payload["image"] = map[string]any{"link": req.MediaURL, "caption": req.Body}
	} else {
		payload["type"] = "text"
		payload["text"] = map[string]any{"preview_url": false, "body": req.Body}
	}
	raw, _ := json.Marshal(payload)
	base := strings.TrimRight(m.cfg.BaseURL, "/")
	if base == "" {
		base = "https://graph.facebook.com"
	}
	url := fmt.Sprintf("%s/%s/%s/messages", base, m.cfg.GraphVersion, m.cfg.PhoneID)
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(raw))
	if err != nil {
		return Result{}, err
	}
	httpReq.Header.Set("Authorization", "Bearer "+m.cfg.Token)
	httpReq.Header.Set("Content-Type", "application/json")

	client := &http.Client{Timeout: 15 * time.Second}
	resp, err := client.Do(httpReq)
	if err != nil {
		return Result{}, &Error{Code: 504, Message: "gagal menghubungi Meta: " + err.Error()}
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if resp.StatusCode >= 300 {
		msg := fmt.Sprintf("Meta Graph balas %d", resp.StatusCode)
		var parsed struct {
			Error struct {
				Message string `json:"message"`
				Code    int    `json:"code"`
			} `json:"error"`
		}
		if json.Unmarshal(body, &parsed) == nil && parsed.Error.Message != "" {
			msg += ": " + parsed.Error.Message
		}
		return Result{ResponseCode: resp.StatusCode, Summary: truncate(string(body), 160)}, &Error{Code: resp.StatusCode, Message: msg}
	}
	var out struct {
		Messages []struct {
			ID string `json:"id"`
		} `json:"messages"`
	}
	_ = json.Unmarshal(body, &out)
	id := ""
	if len(out.Messages) > 0 {
		id = out.Messages[0].ID
	}
	summary := strings.TrimSpace(req.Body)
	if len(summary) > 160 {
		summary = summary[:160] + "…"
	}
	return Result{MessageID: id, ResponseCode: resp.StatusCode, Summary: summary}, nil
}

func truncate(s string, n int) string {
	s = strings.TrimSpace(s)
	if len(s) > n {
		return s[:n] + "…"
	}
	return s
}
