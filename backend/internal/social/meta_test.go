package social

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

func TestNewAdapterModes(t *testing.T) {
	if New(Config{Mode: "mock"}).Name() != "mock" {
		t.Fatal("mode mock harus Mock")
	}
	if New(Config{Mode: "dry_run"}).Name() != "dry_run" {
		t.Fatal("mode dry_run harus MetaGraphPublisherAdapter (dry_run)")
	}
	if New(Config{Mode: "live"}).Name() != "meta" {
		t.Fatal("mode live harus MetaGraphPublisherAdapter (meta)")
	}
	if New(Config{Mode: "meta"}).Name() != "meta" {
		t.Fatal("alias meta harus MetaGraphPublisherAdapter (meta)")
	}
}

func TestMetaDryRunSimulation(t *testing.T) {
	adapter := New(Config{
		Mode:               "dry_run",
		GraphVersion:       "v21.0",
		PublicMediaBaseURL: "http://localhost:3000",
	})
	res, err := adapter.Publish(context.Background(), PublishRequest{
		PostID:         12,
		Platform:       "instagram",
		Caption:        "Promo makan siang",
		ImageURL:       "http://localhost:3000/posters/post-12.png",
		ExternalID:     "17841400000000001",
		IdempotencyKey: "post-12-sched-instagram",
	})
	if err != nil {
		t.Fatalf("dry_run harus sukses: %v", err)
	}
	if !strings.HasPrefix(res.ExternalID, "dryrun-instagram-12-") {
		t.Fatalf("external_id dry_run tidak sesuai: %q", res.ExternalID)
	}
	if !strings.Contains(res.Summary, "dry_run simulation (not live)") {
		t.Fatalf("summary harus menandai simulasi dry_run: %q", res.Summary)
	}
}

func TestMetaLiveRequiresHTTPS(t *testing.T) {
	adapter := &MetaGraphPublisherAdapter{
		Version:            "v21.0",
		PublicMediaBaseURL: "http://localhost:3000",
		DryRun:             false,
	}
	_, err := adapter.Publish(context.Background(), PublishRequest{
		PostID:      1,
		Platform:    "instagram",
		Caption:     "Promo",
		ImageURL:    "http://localhost:3000/posters/p1.png",
		AccessToken: "tok",
		ExternalID:  "1784",
	})
	var se *Error
	if !errors.As(err, &se) || se.Code != 400 || se.IsTransient() {
		t.Fatalf("harus 400 permanent error karena bukan HTTPS, dapat: %v", err)
	}
}

func TestMetaFacebookPhotosAndFeedSuccess(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if err := r.ParseForm(); err != nil {
			t.Fatal(err)
		}
		switch r.URL.Path {
		case "/v21.0/page_123/photos":
			if r.Form.Get("url") == "" || r.Form.Get("message") == "" || r.Form.Get("access_token") != "fb_tok" {
				w.WriteHeader(http.StatusBadRequest)
				return
			}
			_ = json.NewEncoder(w).Encode(map[string]any{"id": "photo_1", "post_id": "page_123_987"})
		case "/v21.0/page_123/feed":
			if r.Form.Get("message") == "" || r.Form.Get("access_token") != "fb_tok" {
				w.WriteHeader(http.StatusBadRequest)
				return
			}
			_ = json.NewEncoder(w).Encode(map[string]any{"id": "page_123_654"})
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer srv.Close()

	adapter := &MetaGraphPublisherAdapter{
		Version:            "v21.0",
		BaseURL:            srv.URL,
		PublicMediaBaseURL: "https://media.sellora.test",
		Client:             srv.Client(),
	}

	// Dengan gambar -> /{page_id}/photos
	res, err := adapter.Publish(context.Background(), PublishRequest{
		PostID:      1,
		Platform:    "facebook",
		Caption:     "Menu baru!",
		ImageURL:    "https://media.sellora.test/posters/post-1.png",
		AccessToken: "fb_tok",
		ExternalID:  "page_123",
	})
	if err != nil {
		t.Fatalf("FB photos harus sukses: %v", err)
	}
	if res.ExternalID != "page_123_987" {
		t.Fatalf("harus ambil post_id asli, dapat %q", res.ExternalID)
	}

	// Tanpa gambar -> /{page_id}/feed
	resFeed, err := adapter.Publish(context.Background(), PublishRequest{
		PostID:      2,
		Platform:    "facebook",
		Caption:     "Promo teks saja",
		AccessToken: "fb_tok",
		ExternalID:  "page_123",
	})
	if err != nil {
		t.Fatalf("FB feed harus sukses: %v", err)
	}
	if resFeed.ExternalID != "page_123_654" {
		t.Fatalf("harus ambil id feed asli, dapat %q", resFeed.ExternalID)
	}
}

func TestMetaInstagramTwoStepSuccess(t *testing.T) {
	var statusCalls atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case r.Method == http.MethodPost && r.URL.Path == "/v21.0/ig_555/media":
			_ = r.ParseForm()
			if r.Form.Get("image_url") != "https://media.sellora.test/posters/ig-1.png" || r.Form.Get("caption") == "" {
				w.WriteHeader(http.StatusBadRequest)
				return
			}
			_ = json.NewEncoder(w).Encode(map[string]any{"id": "creation_777"})
		case r.Method == http.MethodGet && r.URL.Path == "/v21.0/creation_777":
			n := statusCalls.Add(1)
			if n == 1 {
				_ = json.NewEncoder(w).Encode(map[string]any{"id": "creation_777", "status_code": "IN_PROGRESS"})
				return
			}
			_ = json.NewEncoder(w).Encode(map[string]any{"id": "creation_777", "status_code": "FINISHED"})
		case r.Method == http.MethodPost && r.URL.Path == "/v21.0/ig_555/media_publish":
			_ = r.ParseForm()
			if r.Form.Get("creation_id") != "creation_777" {
				w.WriteHeader(http.StatusBadRequest)
				return
			}
			_ = json.NewEncoder(w).Encode(map[string]any{"id": "ig_media_888"})
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer srv.Close()

	adapter := &MetaGraphPublisherAdapter{
		Version:            "v21.0",
		BaseURL:            srv.URL,
		PublicMediaBaseURL: "https://media.sellora.test",
		Client:             srv.Client(),
		PollInterval:       5 * time.Millisecond,
		PollMaxAttempts:    3,
	}

	res, err := adapter.Publish(context.Background(), PublishRequest{
		PostID:      10,
		Platform:    "instagram",
		Caption:     "Kopi susu gula aren",
		ImageURL:    "https://media.sellora.test/posters/ig-1.png",
		AccessToken: "ig_tok",
		ExternalID:  "ig_555",
	})
	if err != nil {
		t.Fatalf("IG 2-step harus sukses: %v", err)
	}
	if res.ExternalID != "ig_media_888" {
		t.Fatalf("harus kembalikan media id final, dapat %q", res.ExternalID)
	}
	if statusCalls.Load() != 2 {
		t.Fatalf("harus cek status container 2 kali (IN_PROGRESS -> FINISHED), dapat %d", statusCalls.Load())
	}
}

func TestMetaErrorClassification429And190(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/v21.0/rate_limit/photos":
			w.WriteHeader(http.StatusTooManyRequests)
			_ = json.NewEncoder(w).Encode(map[string]any{
				"error": map[string]any{"message": "Application request limit reached", "code": 4},
			})
		case "/v21.0/expired_tok/photos":
			w.WriteHeader(http.StatusBadRequest)
			_ = json.NewEncoder(w).Encode(map[string]any{
				"error": map[string]any{"message": "Error validating access token", "code": 190, "error_subcode": 463},
			})
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer srv.Close()

	adapter := &MetaGraphPublisherAdapter{
		Version:            "v21.0",
		BaseURL:            srv.URL,
		PublicMediaBaseURL: "https://media.sellora.test",
		Client:             srv.Client(),
	}

	_, err429 := adapter.Publish(context.Background(), PublishRequest{
		PostID: 1, Platform: "facebook", Caption: "hi", ImageURL: "https://media.sellora.test/p.png",
		AccessToken: "tok", ExternalID: "rate_limit",
	})
	var se *Error
	if !errors.As(err429, &se) || !se.IsTransient() || se.IsAuthExpired() {
		t.Fatalf("429 harus transient dan bukan auth expired, dapat: %+v", se)
	}

	_, err190 := adapter.Publish(context.Background(), PublishRequest{
		PostID: 2, Platform: "facebook", Caption: "hi", ImageURL: "https://media.sellora.test/p.png",
		AccessToken: "tok", ExternalID: "expired_tok",
	})
	if !errors.As(err190, &se) || !se.IsAuthExpired() || se.IsTransient() {
		t.Fatalf("190 harus auth expired dan bukan transient, dapat: %+v", se)
	}
}
