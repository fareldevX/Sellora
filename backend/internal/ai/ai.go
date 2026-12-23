// Package ai adalah penghasil draf konten (hook, caption, hashtag).
// MVP memakai Mock agar alur bisa dites tanpa API key berbayar.
package ai

import (
	"context"
	"fmt"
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
}

type Draft struct {
	Hook        string
	Caption     string
	Hashtags    string
	LocalMoment string
}

type Generator interface {
	Generate(ctx context.Context, req Request) (Draft, error)
}

// Mock menghasilkan draf deterministik dari data produk dan hari.
type Mock struct{}

func (Mock) Generate(_ context.Context, req Request) (Draft, error) {
	moment := LocalMoment(req.Day)
	hook := fmt.Sprintf("%s %s, %s", hookPrefix(req.Tone), req.ProductName, priceText(req.Price))

	caption := strings.Join([]string{
		fmt.Sprintf("%s hadir lagi di %s.", req.ProductName, displayName(req.BusinessName)),
		priceSentence(req.Price),
		momentSentence(moment),
		"Order sekarang, tinggal chat WhatsApp kami.",
	}, " ")

	hashtags := hashtags(req)

	return Draft{Hook: hook, Caption: caption, Hashtags: hashtags, LocalMoment: moment}, nil
}

// New memilih generator sesuai provider. Provider selain "mock" belum ada.
//
// ponytail: baru mock; tambah adapter LLM saat kunci API sudah tersedia.
func New(provider, apiKey, model, baseURL string) Generator {
	if provider == "" || provider == "mock" {
		return Mock{}
	}
	return unavailable{provider: provider}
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

func hookPrefix(tone string) string {
	switch strings.ToLower(tone) {
	case "santai":
		return "Penasaran?"
	case "formal":
		return "Tersedia"
	default:
		return "Lagi dicari?"
	}
}

func priceText(price int) string {
	if price <= 0 {
		return "harga ramah kantong"
	}
	return "cuma Rp" + thousand(price)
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
