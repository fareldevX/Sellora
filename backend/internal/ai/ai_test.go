package ai

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func testRequest() Request {
	return Request{
		BusinessName: "Warung Bu Sri",
		Category:     "Kuliner",
		City:         "Tegal",
		Tone:         "santai",
		Products: []ProductRef{
			{ID: 11, Name: "Nasi Jamblang", Price: 12000, Description: "pedas"},
			{ID: 12, Name: "Es Teh", Price: 4000, Description: "segar"},
		},
		StartDate: time.Date(2026, 12, 28, 0, 0, 0, 0, time.UTC),
		Days:      3,
		Day:       time.Date(2026, 12, 28, 0, 0, 0, 0, time.UTC),
		DayIndex:  1,
	}
}

// TestMockPlan memastikan mock menghasilkan day_offset 0..n-1 dan produk valid.
func TestMockPlan(t *testing.T) {
	drafts, err := (Mock{}).Plan(context.Background(), testRequest())
	if err != nil {
		t.Fatalf("Plan: %v", err)
	}
	if len(drafts) != 3 {
		t.Fatalf("jumlah slot = %d, mau 3", len(drafts))
	}
	for i, d := range drafts {
		if d.DayIndex != i {
			t.Errorf("slot %d day_offset = %d", i, d.DayIndex)
		}
		if d.Hook == "" || d.Caption == "" || d.BadgeText == "" {
			t.Errorf("slot %d kurang field: %+v", i, d)
		}
		if d.RecommendedProductID != 11 && d.RecommendedProductID != 12 {
			t.Errorf("slot %d produk = %d", i, d.RecommendedProductID)
		}
	}
}

// TestOpenAIPlanRetry: respons pertama bukan JSON, kedua JSON valid -> sukses.
func TestOpenAIPlanRetry(t *testing.T) {
	calls := 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		body, _ := io.ReadAll(r.Body)
		if !strings.Contains(string(body), "json_schema") {
			t.Errorf("payload tanpa response_format json_schema")
		}
		content := "ini bukan json"
		if calls > 1 {
			content = `{"items":[` +
				`{"day_offset":0,"scheduled_time":"11:30","content_type":"promo","hook_headline":"Satu dua tiga empat lima enam tujuh delapan sembilan","sub_headline":"sub","badge_text":"PROMO","caption":"cap","hashtags":"#a","local_moment":"m","recommended_product_id":12},` +
				`{"day_offset":1,"scheduled_time":"17:00","content_type":"HIGHLIGHT","hook_headline":"H2","sub_headline":"s2","badge_text":"Best Seller","caption":"c2","hashtags":"#b","local_moment":"m","recommended_product_id":11},` +
				`{"day_offset":2,"scheduled_time":"11:30","content_type":"TIPS","hook_headline":"H3","sub_headline":"s3","badge_text":"Tips","caption":"c3","hashtags":"#c","local_moment":"m","recommended_product_id":11}]}`
		}
		resp := map[string]any{"choices": []map[string]any{{"message": map[string]string{"content": content}}}}
		_ = json.NewEncoder(w).Encode(resp)
	}))
	defer server.Close()

	gen := OpenAI{APIKey: "uji", Model: "m", BaseURL: server.URL, Client: server.Client()}
	drafts, err := gen.Plan(context.Background(), testRequest())
	if err != nil {
		t.Fatalf("Plan: %v", err)
	}
	if calls != 2 {
		t.Errorf("jumlah panggilan = %d, mau 2 (retry sekali)", calls)
	}
	if len(drafts) != 3 {
		t.Fatalf("slot = %d", len(drafts))
	}
	if drafts[0].ContentType != ContentPromo {
		t.Errorf("content_type belum dinormalisasi: %q", drafts[0].ContentType)
	}
	if words := strings.Fields(drafts[0].Hook); len(words) != 8 {
		t.Errorf("hook tidak dipotong 8 kata: %q", drafts[0].Hook)
	}
	if drafts[1].RecommendedProductID != 11 {
		t.Errorf("produk slot 1 = %d", drafts[1].RecommendedProductID)
	}
}

// TestNewMode: mode mock / key kosong selalu Mock; live + key -> OpenAI.
func TestNewMode(t *testing.T) {
	if _, ok := New("mock", "gemini", "key", "", "").(Mock); !ok {
		t.Error("mode mock harus Mock")
	}
	if _, ok := New("live", "gemini", "", "", "").(Mock); !ok {
		t.Error("tanpa API key harus fallback Mock")
	}
	gen, ok := New("live", "gemini", "key", "", "").(OpenAI)
	if !ok {
		t.Fatal("mode live harus OpenAI")
	}
	if !strings.Contains(gen.BaseURL, "generativelanguage") {
		t.Errorf("baseURL gemini = %q", gen.BaseURL)
	}
}

func TestRetryable(t *testing.T) {
	if !Retryable(&HTTPError{Code: 429, Body: "rate"}) {
		t.Fatal("429 harus retryable")
	}
	if !Retryable(&HTTPError{Code: 503}) {
		t.Fatal("503 harus retryable")
	}
	if Retryable(&HTTPError{Code: 401}) {
		t.Fatal("401 bukan retryable (key salah, cooldown tidak membantu)")
	}
	if !Retryable(context.DeadlineExceeded) {
		t.Fatal("timeout harus retryable")
	}
	if Retryable(nil) {
		t.Fatal("nil bukan retryable")
	}
}
