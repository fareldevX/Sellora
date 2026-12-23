// Package ai adalah penghasil draf konten (hook, caption, hashtag, teks visual).
// Default Mock agar alur bisa dites tanpa API key; provider openai-compatible
// (OpenAI / Gemini lewat endpoint kompatibel) memakai structured JSON output.
package ai

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

type Request struct {
	BusinessName string
	Category     string
	City         string
	Tone         string
	ProductName  string
	Price        int
	Day          time.Time
	DayIndex     int
}

type Draft struct {
	DayIndex    int    `json:"day_index"`
	PostTime    string `json:"jam_posting"`
	ContentType string `json:"jenis_konten"`
	Hook        string `json:"hook_headline"`
	Caption     string `json:"caption_text"`
	Hashtags    string `json:"hashtags"`
	LocalMoment string `json:"local_moment"`
	VisualText  string `json:"visual_text"`
}

type Generator interface {
	Generate(ctx context.Context, req Request) (Draft, error)
}

// ContentTypes adalah jenis konten yang diputar Mock tiap hari.
var ContentTypes = []string{"Promo", "Menu Highlight", "Storytelling", "Tips"}

// Mock menghasilkan draf deterministik dari data produk dan hari.
type Mock struct{}

func (Mock) Generate(_ context.Context, req Request) (Draft, error) {
	moment := LocalMoment(req.Day)
	ctype := contentType(req.DayIndex)
	postTime := "11:30"
	if req.DayIndex%2 == 0 {
		postTime = "17:00"
	}

	d := Draft{
		DayIndex:    req.DayIndex,
		PostTime:    postTime,
		ContentType: ctype,
		LocalMoment: moment,
		Hashtags:    hashtags(req),
	}

	switch ctype {
	case "Promo":
		d.Hook = fmt.Sprintf("%s %s cuma %s", promoPrefix(req.Tone), req.ProductName, priceText(req.Price))
		d.Caption = strings.Join([]string{
			fmt.Sprintf("%s di %s lagi promo.", req.ProductName, displayName(req.BusinessName)),
			priceSentence(req.Price),
			"Stok terbatas, order sekarang sebelum kehabisan.",
			"Chat WhatsApp kami untuk pesan.",
		}, " ")
		d.VisualText = fmt.Sprintf("PROMO %s\n%s", req.ProductName, priceText(req.Price))
	case "Menu Highlight":
		d.Hook = fmt.Sprintf("Kenalan sama %s", req.ProductName)
		d.Caption = strings.Join([]string{
			fmt.Sprintf("%s jadi favorit di %s.", req.ProductName, displayName(req.BusinessName)),
			priceSentence(req.Price),
			momentSentence(moment),
			"Tulis di kolom komentar kalau mau kami bahas menu lain.",
		}, " ")
		d.VisualText = fmt.Sprintf("%s\n%s", req.ProductName, priceText(req.Price))
	case "Storytelling":
		d.Hook = fmt.Sprintf("Cerita di balik %s", req.ProductName)
		d.Caption = strings.Join([]string{
			fmt.Sprintf("Setiap pagi kami siapkan %s untuk pelanggan %s.", req.ProductName, displayName(req.BusinessName)),
			"Resepnya simpel, bahannya segar, dimasak hari itu juga.",
			"Yuk mampir, kami tunggu.",
		}, " ")
		d.VisualText = fmt.Sprintf("Cerita hari ini\n%s", req.ProductName)
	default: // Tips
		d.Hook = fmt.Sprintf("Tips menikmati %s", req.ProductName)
		d.Caption = strings.Join([]string{
			fmt.Sprintf("Biar makin nikmat, nikmati %s selagi hangat.", req.ProductName),
			momentSentence(moment),
			"Simpan postingan ini buat nanti.",
			"Order lewat WhatsApp, tinggal chat.",
		}, " ")
		d.VisualText = fmt.Sprintf("Tips\n%s", req.ProductName)
	}

	return d, nil
}

func contentType(dayIndex int) string {
	if dayIndex < 1 {
		return ContentTypes[0]
	}
	return ContentTypes[(dayIndex-1)%len(ContentTypes)]
}

func promoPrefix(tone string) string {
	switch strings.ToLower(tone) {
	case "santai":
		return "Gaskeun,"
	case "promosional":
		return "Diskon hari ini:"
	default:
		return "Penasaran?"
	}
}

// OpenAI memanggil endpoint /chat/completions yang kompatibel OpenAI.
// Gemini bisa dipakai lewat https://generativelanguage.googleapis.com/v1beta/openai
type OpenAI struct {
	APIKey  string
	Model   string
	BaseURL string
	Client  *http.Client
}

func (o OpenAI) Generate(ctx context.Context, req Request) (Draft, error) {
	if strings.TrimSpace(o.APIKey) == "" {
		return Draft{}, errors.New("LLM_API_KEY belum diisi")
	}
	base := strings.TrimRight(strings.TrimSpace(o.BaseURL), "/")
	if base == "" {
		base = "https://api.openai.com/v1"
	}
	model := strings.TrimSpace(o.Model)
	if model == "" {
		model = "gpt-4o-mini"
	}
	client := o.Client
	if client == nil {
		client = &http.Client{Timeout: 45 * time.Second}
	}

	prompt := fmt.Sprintf("Buat satu rencana konten media sosial untuk UMKM.\n"+
		"Nama usaha: %s\nKategori: %s\nKota: %s\nTone: %s\nProduk: %s\nHarga: %d\n"+
		"Hari ke-%d tanggal %s\nMomen lokal: %s\nJenis konten yang diminta: %s\n"+
		"jam_posting pilih 11:30 atau 17:00. caption_text wajib ada call to action dan hashtag lokal.",
		req.BusinessName, req.Category, req.City, req.Tone, req.ProductName, req.Price,
		req.DayIndex, req.Day.Format("2006-01-02"), LocalMoment(req.Day), contentType(req.DayIndex))

	payload := map[string]any{
		"model": model,
		"messages": []map[string]string{
			{"role": "system", "content": "Kamu asisten konten UMKM Indonesia. Balas hanya JSON sesuai skema."},
			{"role": "user", "content": prompt},
		},
		"response_format": map[string]any{
			"type": "json_schema",
			"json_schema": map[string]any{
				"name":   "content_draft",
				"strict": true,
				"schema": map[string]any{
					"type": "object",
					"properties": map[string]any{
						"day_index":     map[string]any{"type": "integer"},
						"jam_posting":   map[string]any{"type": "string", "enum": []string{"11:30", "17:00"}},
						"jenis_konten":  map[string]any{"type": "string", "enum": ContentTypes},
						"hook_headline": map[string]any{"type": "string"},
						"caption_text":  map[string]any{"type": "string"},
						"hashtags":      map[string]any{"type": "string"},
						"local_moment":  map[string]any{"type": "string"},
						"visual_text":   map[string]any{"type": "string"},
					},
					"required": []string{"day_index", "jam_posting", "jenis_konten", "hook_headline",
						"caption_text", "hashtags", "local_moment", "visual_text"},
					"additionalProperties": false,
				},
			},
		},
	}

	body, err := json.Marshal(payload)
	if err != nil {
		return Draft{}, err
	}

	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, base+"/chat/completions", bytes.NewReader(body))
	if err != nil {
		return Draft{}, err
	}
	httpReq.Header.Set("Content-Type", "application/json")
	httpReq.Header.Set("Authorization", "Bearer "+o.APIKey)

	resp, err := client.Do(httpReq)
	if err != nil {
		return Draft{}, fmt.Errorf("panggil LLM: %w", err)
	}
	defer resp.Body.Close()

	raw, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return Draft{}, err
	}
	if resp.StatusCode >= 300 {
		return Draft{}, fmt.Errorf("LLM menolak (%d): %s", resp.StatusCode, strings.TrimSpace(string(raw)))
	}

	var parsed struct {
		Choices []struct {
			Message struct {
				Content string `json:"content"`
			} `json:"message"`
		} `json:"choices"`
	}
	if err := json.Unmarshal(raw, &parsed); err != nil {
		return Draft{}, fmt.Errorf("respons LLM bukan JSON: %w", err)
	}
	if len(parsed.Choices) == 0 {
		return Draft{}, errors.New("LLM tidak mengembalikan pilihan")
	}

	var draft Draft
	if err := json.Unmarshal([]byte(parsed.Choices[0].Message.Content), &draft); err != nil {
		return Draft{}, fmt.Errorf("isi konten LLM bukan JSON valid: %w", err)
	}
	if draft.DayIndex == 0 {
		draft.DayIndex = req.DayIndex
	}
	if draft.PostTime == "" {
		draft.PostTime = "11:30"
	}
	if draft.ContentType == "" {
		draft.ContentType = contentType(req.DayIndex)
	}
	if draft.LocalMoment == "" {
		draft.LocalMoment = LocalMoment(req.Day)
	}
	if draft.Hashtags == "" {
		draft.Hashtags = hashtags(req)
	}
	return draft, nil
}

// New memilih generator sesuai provider. "openai-compatible" butuh LLM_API_KEY.
func New(provider, apiKey, model, baseURL string) Generator {
	switch provider {
	case "", "mock":
		return Mock{}
	case "openai-compatible", "openai", "gemini":
		return OpenAI{APIKey: apiKey, Model: model, BaseURL: baseURL}
	default:
		return unavailable{provider: provider}
	}
}

type unavailable struct{ provider string }

func (u unavailable) Generate(context.Context, Request) (Draft, error) {
	return Draft{}, fmt.Errorf("provider LLM %q belum diimplementasikan", u.provider)
}

// LocalMoment memilih momen lokal sederhana berdasarkan tanggal.
func LocalMoment(day time.Time) string {
	switch {
	case day.Weekday() == time.Friday:
		return "Jumat berkah"
	case day.Weekday() == time.Saturday || day.Weekday() == time.Sunday:
		return "akhir pekan keluarga"
	case day.Day() >= 25 || day.Day() <= 3:
		return "awal bulan gajian"
	default:
		return "momen harian"
	}
}

func priceText(price int) string {
	if price <= 0 {
		return "harga ramah kantong"
	}
	return "Rp" + thousand(price)
}

func priceSentence(price int) string {
	if price <= 0 {
		return "Harga bisa ditanyakan langsung."
	}
	return "Harganya Rp" + thousand(price) + " saja."
}

func momentSentence(moment string) string {
	if moment == "" {
		return ""
	}
	return "Pas banget buat " + moment + "."
}

func displayName(name string) string {
	if strings.TrimSpace(name) == "" {
		return "toko kami"
	}
	return name
}

func hashtags(req Request) string {
	parts := []string{"#umkm", "#kulinerlokal"}
	if req.City != "" {
		parts = append(parts, "#"+slug(req.City))
	}
	if req.ProductName != "" {
		parts = append(parts, "#"+slug(req.ProductName))
	}
	if req.BusinessName != "" {
		parts = append(parts, "#"+slug(req.BusinessName))
	}
	return strings.Join(parts, " ")
}

func slug(text string) string {
	var b strings.Builder
	for _, r := range strings.ToLower(text) {
		switch {
		case r >= 'a' && r <= 'z', r >= '0' && r <= '9':
			b.WriteRune(r)
		case r == ' ' || r == '-' || r == '_':
			b.WriteRune('_')
		}
	}
	return b.String()
}

func thousand(n int) string {
	s := fmt.Sprintf("%d", n)
	if len(s) <= 3 {
		return s
	}
	var out []byte
	for i, c := range s {
		if i > 0 && (len(s)-i)%3 == 0 {
			out = append(out, '.')
		}
		out = append(out, byte(c))
	}
	return string(out)
}
