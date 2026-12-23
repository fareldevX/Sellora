// Package render menyusun poster dari template + foto asli produk.
// Mock menghasilkan SVG lokal; foto ditempel, bukan digenerate ulang.
package render

import (
	"bytes"
	"context"
	"encoding/base64"
	"fmt"
	"html"
	"os"
	"path/filepath"
	"strings"
	"text/template"
)

type Request struct {
	Layout       string
	BusinessName string
	Hook         string
	ProductName  string
	Price        string
	Hashtags     string
	PhotoFile    string
	BgColor      string
	TextColor    string
}

type Renderer interface {
	Render(ctx context.Context, req Request, outPath string) error
}

type Mock struct{}

type view struct {
	W, H       int
	Request
	PhotoURI string
	TitleY   int
	HookY    int
	PriceY   int
	TagsY    int
}

var svgTemplate = template.Must(template.New("poster").Parse(`<svg xmlns="http://www.w3.org/2000/svg" width="{{.W}}" height="{{.H}}" viewBox="0 0 {{.W}} {{.H}}">
  <rect width="{{.W}}" height="{{.H}}" fill="{{.BgColor}}"/>
  {{if .PhotoURI}}<image href="{{.PhotoURI}}" x="120" y="120" width="{{.W}}" height="640" preserveAspectRatio="xMidYMid slice" rx="32"/>{{end}}
  <text x="120" y="{{.TitleY}}" font-family="Segoe UI, Arial, sans-serif" font-size="64" font-weight="700" fill="{{.TextColor}}">{{.BusinessName}}</text>
  <text x="120" y="{{.HookY}}" font-family="Segoe UI, Arial, sans-serif" font-size="44" fill="{{.TextColor}}">{{.Hook}}</text>
  <text x="120" y="{{.PriceY}}" font-family="Segoe UI, Arial, sans-serif" font-size="52" font-weight="700" fill="{{.TextColor}}">{{.Price}}</text>
  <text x="120" y="{{.TagsY}}" font-family="Segoe UI, Arial, sans-serif" font-size="28" fill="{{.TextColor}}" opacity="0.8">{{.Hashtags}}</text>
</svg>
`))

func (Mock) Render(_ context.Context, req Request, outPath string) error {
	if req.BgColor == "" {
		req.BgColor = "#4c1d95"
	}
	if req.TextColor == "" {
		req.TextColor = "#ffffff"
	}

	v := view{W: 1080, H: 1080, Request: req}
	if req.Layout == "story" {
		v.W, v.H = 1080, 1920
	}
	v.TitleY = 840
	v.HookY = 910
	v.PriceY = 980
	v.TagsY = 1040
	if req.Layout == "story" {
		v.TitleY, v.HookY, v.PriceY, v.TagsY = 900, 970, 1040, 1100
	}

	v.BusinessName = html.EscapeString(req.BusinessName)
	v.Hook = html.EscapeString(req.Hook)
	v.Price = html.EscapeString(req.Price)
	v.Hashtags = html.EscapeString(req.Hashtags)

	uri, err := photoDataURI(req.PhotoFile)
	if err != nil {
		return err
	}
	v.PhotoURI = uri

	var buf bytes.Buffer
	if err := svgTemplate.Execute(&buf, v); err != nil {
		return fmt.Errorf("susun svg: %w", err)
	}

	if err := os.MkdirAll(filepath.Dir(outPath), 0o755); err != nil {
		return fmt.Errorf("buat folder poster: %w", err)
	}
	if err := os.WriteFile(outPath, buf.Bytes(), 0o644); err != nil {
		return fmt.Errorf("tulis poster: %w", err)
	}
	return nil
}

// New memilih renderer. Selain "mock" belum ada implementasi lain.
func New(provider string) Renderer {
	_ = provider
	return Mock{}
}

func photoDataURI(path string) (string, error) {
	if strings.TrimSpace(path) == "" {
		return "", nil
	}
	data, err := os.ReadFile(path)
	if err != nil {
		if os.IsNotExist(err) {
			return "", nil
		}
		return "", fmt.Errorf("baca foto produk: %w", err)
	}
	mime := "image/jpeg"
	if strings.HasSuffix(strings.ToLower(path), ".png") {
		mime = "image/png"
	}
	if strings.HasSuffix(strings.ToLower(path), ".webp") {
		mime = "image/webp"
	}
	if strings.HasSuffix(strings.ToLower(path), ".svg") {
		mime = "image/svg+xml"
	}
	return "data:" + mime + ";base64," + base64.StdEncoding.EncodeToString(data), nil
}
