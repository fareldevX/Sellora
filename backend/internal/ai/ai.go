// Package ai adalah penghasil draf konten (ContentGeneratorService).
// Mode mock dipakai kalau AI_MODE=mock atau LLM_API_KEY kosong; mode live
// memanggil endpoint /chat/completions kompatibel OpenAI (Gemini / OpenRouter)
// dengan structured output JSON + validasi + retry.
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

const (
	ContentPromo        = "PROMO"
	ContentHighlight    = "HIGHLIGHT"
	ContentStorytelling = "STORYTELLING"
	ContentTips         = "TIPS"
)

// ContentTypes adalah jenis konten yang diputar Mock tiap hari.
var ContentTypes = []string{ContentPromo, ContentHighlight, ContentStorytelling, ContentTips}

// ProductRef adalah menu terpilih yang boleh direkomendasikan AI.
type ProductRef struct {
	ID          int64
	Name        string
	Price       int
	Description string
	Promo       bool
}

// Request adalah konteks yang dibaca ContentGeneratorService.
type Request struct {
	BusinessName string
	Category     string
	City         string
	Tone         string
	Unique       string // keunikan toko (dari deskripsi profil)
	Products     []ProductRef
	StartDate    time.Time // tanggal mulai jadwal (untuk Plan)
	Days         int       // jumlah slot yang diminta (untuk Plan; 1-7)
	Day          time.Time // tanggal slot (untuk Generate tunggal)
	DayIndex     int       // urutan hari 1..7
	Variant      int       // 0 = normal; >0 = regenerate, minta sudut pandang lain
}

// Draft adalah satu slot konten siap simpan ke content_posts.
type Draft struct {
	DayIndex             int    `json:"day_offset"` // 0-6, offset dari tanggal mulai
	PostTime             string `json:"scheduled_time"`
	ContentType          string `json:"content_type"`
	Hook                 string `json:"hook_headline"`
	SubHeadline          string `json:"sub_headline"`
	BadgeText            string `json:"badge_text"`
	Caption              string `json:"caption"`
	Hashtags             string `json:"hashtags"`
	LocalMoment          string `json:"local_moment"`
	RecommendedProductID int64  `json:"recommended_product_id"`
}

// Visual mengembalikan teks poster: hook di baris pertama, sub-headline (kalau ada) di bawahnya.
func (d Draft) Visual() string {
	if strings.TrimSpace(d.SubHeadline) == "" {
		return d.Hook
	}
	return d.Hook + "\n" + d.SubHeadline
}

// Generator adalah kontrak ContentGeneratorService.
type Generator interface {
	Generate(ctx context.Context, req Request) (Draft, error)
	Plan(ctx context.Context, req Request) ([]Draft, error)
	Mode() string
}

// ---------- Mock ----------

// Mock menghasilkan draf deterministik dari data produk dan hari.
type Mock struct{}

func (Mock) Mode() string { return "mock" }

func (Mock) Plan(_ context.Context, req Request) ([]Draft, error) {
	days := clampDays(req.Days)
	out := make([]Draft, 0, days)
	for i := 0; i < days; i++ {
		d, err := (Mock{}).Generate(context.Background(), Request{
			BusinessName: req.BusinessName,
			Category:     req.Category,
			City:         req.City,
			Tone:         req.Tone,
			Unique:       req.Unique,
			Products:     req.Products,
			Day:          req.StartDate.AddDate(0, 0, i),
			DayIndex:     i + 1,
		})
		if err != nil {
			return nil, err
		}
		d.DayIndex = i
		out = append(out, d)
	}
	return out, nil
}

func (Mock) Generate(_ context.Context, req Request) (Draft, error) {
	moment := LocalMoment(req.Day)
	ctype := contentType(req.DayIndex + req.Variant)
	postTime := "11:30"
	if req.DayIndex%2 == 0 {
		postTime = "17:00"
	}

	product := pickProduct(req.Products, req.DayIndex-1+req.Variant)
	name := ""
	price := 0
	if product != nil {
		name = product.Name
		price = product.Price
	}

	offset := req.DayIndex - 1
	if offset < 0 {
		offset = 0
	}
	d := Draft{
		DayIndex:             offset,
		PostTime:             postTime,
		ContentType:          ctype,
		LocalMoment:          moment,
		Hashtags:             hashtags(req, name),
		RecommendedProductID: productID(product),
	}

	switch ctype {
	case ContentPromo:
		d.BadgeText = "PROMO"
		d.Hook = fmt.Sprintf("%s mulai %s", name, priceText(price))
		d.SubHeadline = "Harga spesial hari ini"
		d.Caption = strings.Join([]string{
			fmt.Sprintf("%s di %s lagi promo.", name, displayName(req.BusinessName)),
			priceSentence(price),
			"Stok terbatas, order sekarang sebelum kehabisan.",
			"Chat WhatsApp kami untuk pesan.",
		}, " ")
	case ContentHighlight:
		d.BadgeText = "Best Seller"
		d.Hook = fmt.Sprintf("Kenalan sama %s", name)
		d.SubHeadline = priceSentence(price)
		d.Caption = strings.Join([]string{
			fmt.Sprintf("%s jadi favorit di %s.", name, displayName(req.BusinessName)),
			priceSentence(price),
			momentSentence(moment),
			"Tulis di kolom komentar kalau mau kami bahas menu lain.",
		}, " ")
	case ContentStorytelling:
		d.BadgeText = "Cerita Kami"
		d.Hook = fmt.Sprintf("Cerita di balik %s", name)
		d.SubHeadline = "Dibuat segar tiap hari"
		d.Caption = strings.Join([]string{
			fmt.Sprintf("Setiap pagi kami siapkan %s untuk pelanggan %s.", name, displayName(req.BusinessName)),
			"Resepnya simpel, bahannya segar, dimasak hari itu juga.",
			"Yuk mampir, kami tunggu.",
		}, " ")
	default: // TIPS
		d.BadgeText = "Tips"
		d.Hook = fmt.Sprintf("Tips menikmati %s", name)
		d.SubHeadline = moment
		d.Caption = strings.Join([]string{
			fmt.Sprintf("Biar makin nikmat, nikmati %s selagi hangat.", name),
			momentSentence(moment),
			"Simpan postingan ini buat nanti.",
			"Order lewat WhatsApp, tinggal chat.",
		}, " ")
	}
	return d, nil
}

func clampDays(days int) int {
	if days < 1 {
		return 1
	}
	if days > 7 {
		return 7
	}
	return days
}

func pickProduct(products []ProductRef, index int) *ProductRef {
	if len(products) == 0 {
		return nil
	}
	if index < 0 {
		index = 0
	}
	p := products[index%len(products)]
	return &p
}

func productID(p *ProductRef) int64 {
	if p == nil {
		return 0
	}
	return p.ID
}

func contentType(dayIndex int) string {
	if dayIndex < 1 {
		return ContentTypes[0]
	}
	return ContentTypes[(dayIndex-1)%len(ContentTypes)]
}

// ---------- Live (OpenAI-compatible: Gemini / OpenRouter / OpenAI) ----------

// OpenAI memanggil endpoint /chat/completions yang kompatibel OpenAI.
// Gemini dipakai lewat https://generativelanguage.googleapis.com/v1beta/openai
type OpenAI struct {
	APIKey  string
	Model   string
	BaseURL string
	Client  *http.Client
	// Opsional, diisi dari ai_routing_policies saat lewat AiGatewayService.
	Temperature float64
	MaxTokens   int
	TimeoutMS   int
}

func (o OpenAI) Mode() string { return "live" }

// HTTPError adalah balasan non-2xx dari provider LLM (dipakai gateway untuk
// memutuskan key perlu di-cooldown atau tidak).
type HTTPError struct {
	Code int
	Body string
}

func (e *HTTPError) Error() string {
	return fmt.Sprintf("LLM menolak (%d): %s", e.Code, e.Body)
}

// Retryable: 429 / 5xx / timeout = salah key atau provider sedang sibuk,
// jadi gateway pindah key / fallback provider.
func Retryable(err error) bool {
	if err == nil {
		return false
	}
	var he *HTTPError
	if errors.As(err, &he) {
		return he.Code == 429 || he.Code >= 500
	}
	if errors.Is(err, context.DeadlineExceeded) {
		return true
	}
	var te interface{ Timeout() bool }
	return errors.As(err, &te) && te.Timeout()
}

// Ping uji koneksi key: 1 panggilan chat sangat pendek, balik teks jawaban.
func (o OpenAI) Ping(ctx context.Context) (string, error) {
	if strings.TrimSpace(o.APIKey) == "" {
		return "", errors.New("API key kosong")
	}
	client := o.Client
	if client == nil {
		timeout := time.Duration(o.TimeoutMS) * time.Millisecond
		if timeout <= 0 {
			timeout = 15 * time.Second
		}
		client = &http.Client{Timeout: timeout}
	}
	payload := map[string]any{
		"model":      o.modelName(),
		"messages":   []map[string]string{{"role": "user", "content": "ping, balas satu kata: ok"}},
		"max_tokens": 5,
	}
	return o.post(ctx, client, o.baseName(), payload)
}

func (o OpenAI) baseName() string {
	base := strings.TrimRight(strings.TrimSpace(o.BaseURL), "/")
	if base == "" {
		base = "https://generativelanguage.googleapis.com/v1beta/openai"
	}
	return base
}

func (o OpenAI) modelName() string {
	model := strings.TrimSpace(o.Model)
	if model == "" {
		if strings.Contains(o.baseName(), "generativelanguage.googleapis.com") {
			return "gemini-2.0-flash"
		}
		return "gpt-4o-mini"
	}
	return model
}

func (o OpenAI) Plan(ctx context.Context, req Request) ([]Draft, error) {
	days := clampDays(req.Days)
	req.Days = days
	raw, err := o.complete(ctx, planSchema(days), systemBase, planUserPrompt(req))
	if err != nil {
		return nil, err
	}
	var parsed struct {
		Items []Draft `json:"items"`
	}
	if err := json.Unmarshal([]byte(raw), &parsed); err != nil {
		return nil, fmt.Errorf("isi konten LLM bukan JSON valid: %w", err)
	}
	if len(parsed.Items) == 0 {
		return nil, errors.New("LLM tidak mengembalikan slot konten")
	}
	out := make([]Draft, 0, days)
	for i, d := range parsed.Items {
		if i >= days {
			break
		}
		if strings.TrimSpace(d.Hook) == "" {
			return nil, errors.New("LLM tidak mengisi hook_headline")
		}
		slotDay := req.StartDate.AddDate(0, 0, i)
		out = append(out, normalize(d, req, i, slotDay))
	}
	return out, nil
}

func (o OpenAI) Generate(ctx context.Context, req Request) (Draft, error) {
	raw, err := o.complete(ctx, slotSchema(), systemBase, singleUserPrompt(req))
	if err != nil {
		return Draft{}, err
	}
	var d Draft
	if err := json.Unmarshal([]byte(raw), &d); err != nil {
		return Draft{}, fmt.Errorf("isi konten LLM bukan JSON valid: %w", err)
	}
	if strings.TrimSpace(d.Hook) == "" {
		return Draft{}, errors.New("LLM tidak mengisi hook_headline")
	}
	day := req.Day
	if day.IsZero() {
		day = time.Now()
	}
	return normalize(d, req, 0, day), nil
}

// complete memanggil LLM dengan structured output, retry sampai 3 kali kalau
// respons bukan JSON valid. Pesan koreksi dikirim di percobaan berikut.
func (o OpenAI) complete(ctx context.Context, schema map[string]any, system, user string) (string, error) {
	if strings.TrimSpace(o.APIKey) == "" {
		return "", errors.New("LLM_API_KEY belum diisi")
	}
	base := o.baseName()
	model := o.modelName()
	client := o.Client
	if client == nil {
		timeout := time.Duration(o.TimeoutMS) * time.Millisecond
		if timeout <= 0 {
			timeout = 60 * time.Second
		}
		client = &http.Client{Timeout: timeout}
	}

	messages := []map[string]string{
		{"role": "system", "content": system},
		{"role": "user", "content": user},
	}
	var lastErr error
	for attempt := 0; attempt < 3; attempt++ {
		payload := map[string]any{
			"model":    model,
			"messages": messages,
			"response_format": map[string]any{
				"type":        "json_schema",
				"json_schema": map[string]any{"name": "content_slot", "strict": true, "schema": schema},
			},
		}
		if o.Temperature > 0 {
			payload["temperature"] = o.Temperature
		}
		if o.MaxTokens > 0 {
			payload["max_tokens"] = o.MaxTokens
		}
		raw, err := o.post(ctx, client, base, payload)
		if err != nil {
			// Error jaringan / HTTP bukan masalah format: jangan ulang.
			return "", err
		}
		if json.Valid([]byte(raw)) {
			return raw, nil
		}
		lastErr = errors.New("isi konten LLM bukan JSON valid")
		messages = append(messages,
			map[string]string{"role": "assistant", "content": raw},
			map[string]string{"role": "user", "content": "JSON tidak valid. Balas ulang HANYA JSON sesuai skema, tanpa penjelasan."},
		)
	}
	return "", fmt.Errorf("LLM gagal setelah 3 percobaan: %w", lastErr)
}

func (o OpenAI) post(ctx context.Context, client *http.Client, base string, payload map[string]any) (string, error) {
	body, err := json.Marshal(payload)
	if err != nil {
		return "", err
	}
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, base+"/chat/completions", bytes.NewReader(body))
	if err != nil {
		return "", err
	}
	httpReq.Header.Set("Content-Type", "application/json")
	httpReq.Header.Set("Authorization", "Bearer "+o.APIKey)

	resp, err := client.Do(httpReq)
	if err != nil {
		return "", fmt.Errorf("panggil LLM: %w", err)
	}
	defer resp.Body.Close()

	raw, err := io.ReadAll(io.LimitReader(resp.Body, 2<<20))
	if err != nil {
		return "", err
	}
	if resp.StatusCode >= 300 {
		return "", &HTTPError{Code: resp.StatusCode, Body: strings.TrimSpace(string(raw))}
	}

	var parsed struct {
		Choices []struct {
			Message struct {
				Content string `json:"content"`
			} `json:"message"`
		} `json:"choices"`
	}
	if err := json.Unmarshal(raw, &parsed); err != nil {
		return "", fmt.Errorf("respons LLM bukan JSON: %w", err)
	}
	if len(parsed.Choices) == 0 {
		return "", errors.New("LLM tidak mengembalikan pilihan")
	}
	return strings.TrimSpace(parsed.Choices[0].Message.Content), nil
}

// normalize merapikan draf: enum jenis konten, jam valid, hook maks 8 kata, produk valid.
func normalize(d Draft, req Request, index int, day time.Time) Draft {
	d.ContentType = normalizeType(d.ContentType)
	if d.ContentType == "" {
		d.ContentType = contentType(index + 1)
	}
	if d.PostTime != "11:30" && d.PostTime != "17:00" {
		d.PostTime = "11:30"
		if index%2 == 1 {
			d.PostTime = "17:00"
		}
	}
	d.DayIndex = index
	if strings.TrimSpace(d.LocalMoment) == "" {
		d.LocalMoment = LocalMoment(day)
	}
	if strings.TrimSpace(d.Hashtags) == "" {
		d.Hashtags = hashtags(req, "")
	}
	d.Hook = limitWords(strings.TrimSpace(d.Hook), 8)
	d.SubHeadline = strings.TrimSpace(d.SubHeadline)
	d.BadgeText = strings.TrimSpace(d.BadgeText)
	d.Caption = strings.TrimSpace(d.Caption)
	if d.RecommendedProductID <= 0 {
		d.RecommendedProductID = productID(pickProduct(req.Products, index))
	}
	return d
}

func normalizeType(value string) string {
	v := strings.ToUpper(strings.TrimSpace(value))
	v = strings.NewReplacer(" ", "_", "-", "_").Replace(v)
	switch v {
	case ContentPromo, "PROMOSI":
		return ContentPromo
	case ContentHighlight, "HIGHLIGHT_MENU", "MENU_HIGHLIGHT":
		return ContentHighlight
	case ContentStorytelling, "STORY":
		return ContentStorytelling
	case ContentTips, "TIP":
		return ContentTips
	}
	return ""
}

func limitWords(text string, max int) string {
	fields := strings.Fields(text)
	if len(fields) <= max {
		return text
	}
	return strings.Join(fields[:max], " ")
}

// ---------- prompt & skema ----------

func slotProperties(offsetEnum []int) map[string]any {
	return map[string]any{
		"day_offset":             map[string]any{"type": "integer", "enum": offsetEnum},
		"scheduled_time":         map[string]any{"type": "string", "enum": []string{"11:30", "17:00"}},
		"content_type":           map[string]any{"type": "string", "enum": ContentTypes},
		"hook_headline":          map[string]any{"type": "string"},
		"sub_headline":           map[string]any{"type": "string"},
		"badge_text":             map[string]any{"type": "string"},
		"caption":                map[string]any{"type": "string"},
		"hashtags":               map[string]any{"type": "string"},
		"local_moment":           map[string]any{"type": "string"},
		"recommended_product_id": map[string]any{"type": "integer"},
	}
}

var slotRequired = []string{"day_offset", "scheduled_time", "content_type", "hook_headline",
	"sub_headline", "badge_text", "caption", "hashtags", "local_moment", "recommended_product_id"}

func slotSchema() map[string]any {
	return map[string]any{
		"type":                 "object",
		"properties":           slotProperties([]int{0}),
		"required":             slotRequired,
		"additionalProperties": false,
	}
}

func planSchema(days int) map[string]any {
	enum := make([]int, 0, days)
	for i := 0; i < days; i++ {
		enum = append(enum, i)
	}
	return map[string]any{
		"type": "object",
		"properties": map[string]any{
			"items": map[string]any{
				"type":     "array",
				"minItems": days,
				"maxItems": days,
				"items": map[string]any{
					"type":                 "object",
					"properties":           slotProperties(enum),
					"required":             slotRequired,
					"additionalProperties": false,
				},
			},
		},
		"required":             []string{"items"},
		"additionalProperties": false,
	}
}

const systemBase = "Kamu adalah copywriter media sosial untuk UMKM Indonesia. " +
	"Balas HANYA JSON sesuai skema, tanpa penjelasan. Bahasa Indonesia santai, jujur, tanpa clickbait berlebihan. " +
	"hook_headline maksimal 8 kata (teks besar poster), sub_headline pendek, badge_text pendek (misal \"Best Seller\", \"Hemat 20%\"), " +
	"caption lengkap dengan call to action ke WhatsApp/lokasi toko dan hashtag lokal. " +
	"recommended_product_id WAJIB salah satu id dari daftar produk."

func profileBlock(req Request) string {
	var b strings.Builder
	fmt.Fprintf(&b, "Profil usaha:\n- Nama: %s\n- Kategori: %s\n- Area: %s\n- Tone of voice: %s\n", req.BusinessName, req.Category, req.City, req.Tone)
	if strings.TrimSpace(req.Unique) != "" {
		fmt.Fprintf(&b, "- Keunikan toko: %s\n", req.Unique)
	}
	if len(req.Products) == 0 {
		b.WriteString("- Produk: (belum ada data produk)\n")
	} else {
		b.WriteString("Daftar menu/produk:\n")
		for _, p := range req.Products {
			promo := ""
			if p.Promo {
				promo = " [PROMO]"
			}
			fmt.Fprintf(&b, "- id=%d | %s | Rp%d | %s%s\n", p.ID, p.Name, p.Price, p.Description, promo)
		}
	}
	return b.String()
}

func timeBlock(start time.Time, day time.Time) string {
	lines := []string{"Konteks waktu:"}
	if !start.IsZero() {
		lines = append(lines, "- Tanggal mulai jadwal: "+start.Format("2006-01-02")+" ("+start.Weekday().String()+")")
	}
	if !day.IsZero() {
		lines = append(lines,
			"- Tanggal slot: "+day.Format("2006-01-02")+" ("+day.Weekday().String()+")",
			"- Momen lokal: "+LocalMoment(day),
			"- Tema mingguan: "+weeklyTheme(day))
	}
	return strings.Join(lines, "\n")
}

func planUserPrompt(req Request) string {
	days := clampDays(req.Days)
	return fmt.Sprintf("%s%s\nBuat rencana konten %d hari mulai %s.\n"+
		"Kembalikan tepat %d item dengan day_offset 0..%d, putar content_type PROMO, HIGHLIGHT, STORYTELLING, TIPS, "+
		"pilih recommended_product_id dari daftar produk dan variasikan antar hari. "+
		"scheduled_time pilih 11:30 atau 17:00.",
		profileBlock(req), timeBlock(req.StartDate, req.StartDate), days,
		req.StartDate.Format("2006-01-02"), days, days-1)
}

func singleUserPrompt(req Request) string {
	day := req.Day
	if day.IsZero() {
		day = time.Now()
	}
	hint := ""
	if req.Variant > 0 {
		hint = fmt.Sprintf(" Ini regenerate ke-%d: pakai sudut pandang dan kalimat pembuka yang berbeda dari versi sebelumnya.", req.Variant)
	}
	return fmt.Sprintf("%s%s\nBuat 1 slot konten untuk hari ke-%d. Jenis konten yang disarankan: %s. day_offset = 0.%s",
		profileBlock(req), timeBlock(time.Time{}, day), req.DayIndex, contentType(req.DayIndex+req.Variant), hint)
}

// New memilih generator: mode live + API key = panggil LLM, selain itu Mock.
func New(mode, provider, apiKey, model, baseURL string) Generator {
	if strings.ToLower(strings.TrimSpace(mode)) != "live" || strings.TrimSpace(apiKey) == "" {
		return Mock{}
	}
	base := strings.TrimSpace(baseURL)
	if base == "" && strings.Contains(strings.ToLower(provider), "gemini") {
		base = "https://generativelanguage.googleapis.com/v1beta/openai"
	}
	return OpenAI{APIKey: apiKey, Model: model, BaseURL: base}
}

// LocalMoment memilih momen lokal sederhana berdasarkan tanggal.
func LocalMoment(day time.Time) string {
	switch {
	case day.IsZero():
		return "momen harian"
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

func weeklyTheme(day time.Time) string {
	switch day.Weekday() {
	case time.Monday:
		return "semangat awal minggu"
	case time.Wednesday:
		return "tengah minggu, teman kerja"
	case time.Friday:
		return "Jumat berkah"
	case time.Saturday, time.Sunday:
		return "akhir pekan keluarga"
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

func hashtags(req Request, productName string) string {
	parts := []string{"#umkm", "#kulinerlokal"}
	if req.City != "" {
		parts = append(parts, "#"+slug(req.City))
	}
	if productName != "" {
		parts = append(parts, "#"+slug(productName))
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
