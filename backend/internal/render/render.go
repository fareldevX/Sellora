// Package render menyusun poster dari template + foto asli produk (hybrid):
// foto UMKM ditempel apa adanya, teks overlay digambar di atasnya.
// Implementasi: PNG 1080 px memakai image/draw + golang.org/x/image/font.
package render

import (
	"context"
	"fmt"
	"image"
	"image/color"
	_ "image/jpeg"
	"image/png"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"

	xdraw "golang.org/x/image/draw"
	"golang.org/x/image/font"
	"golang.org/x/image/font/gofont/gobold"
	"golang.org/x/image/font/gofont/goregular"
	"golang.org/x/image/font/opentype"
	"golang.org/x/image/math/fixed"
)

type Request struct {
	Layout       string
	BusinessName string
	Badge        string
	Headline     string
	Subline      string
	Price        string
	Hashtags     string
	PhotoFile    string
	BgColor      string
	TextColor    string
}

type Renderer interface {
	Render(ctx context.Context, req Request, outPath string) error
}

type PNG struct{}

var (
	fontOnce sync.Once
	fonts    map[string]*opentype.Font
	fontErr  error
)

func loadFonts() (map[string]*opentype.Font, error) {
	fontOnce.Do(func() {
		bold, err := opentype.Parse(gobold.TTF)
		if err != nil {
			fontErr = err
			return
		}
		regular, err := opentype.Parse(goregular.TTF)
		if err != nil {
			fontErr = err
			return
		}
		fonts = map[string]*opentype.Font{"bold": bold, "regular": regular}
	})
	return fonts, fontErr
}

func face(kind string, size float64) (font.Face, error) {
	loaded, err := loadFonts()
	if err != nil {
		return nil, err
	}
	return opentype.NewFace(loaded[kind], &opentype.FaceOptions{Size: size, DPI: 72, Hinting: font.HintingFull})
}

func (PNG) Render(_ context.Context, req Request, outPath string) error {
	bg := parseColor(req.BgColor, color.RGBA{76, 29, 149, 255})
	fg := parseColor(req.TextColor, color.RGBA{255, 255, 255, 255})
	accent := parseColor("#f59e0b", color.RGBA{245, 158, 11, 255})

	w, h := 1080, 1080
	photoH := 620
	if req.Layout == "story" {
		h = 1920
		photoH = 1080
	}

	canvas := image.NewRGBA(image.Rect(0, 0, w, h))
	fill(canvas, image.Rect(0, 0, w, h), bg)

	if err := pastePhoto(canvas, req.PhotoFile, image.Rect(0, 0, w, photoH)); err != nil {
		return err
	}

	// Badge jenis konten di pojok kiri atas foto.
	if strings.TrimSpace(req.Badge) != "" {
		badgeFace, err := face("bold", 34)
		if err != nil {
			return err
		}
		label := strings.ToUpper(strings.TrimSpace(req.Badge))
		textW := font.MeasureString(badgeFace, label).Ceil()
		box := image.Rect(48, 48, 48+textW+48, 48+72)
		fill(canvas, box, accent)
		drawText(canvas, 72, 48+50, badgeFace, color.RGBA{17, 24, 39, 255}, label)
	}

	nameFace, err := face("bold", 44)
	if err != nil {
		return err
	}
	headlineFace, err := face("bold", 64)
	if err != nil {
		return err
	}
	bodyFace, err := face("regular", 40)
	if err != nil {
		return err
	}
	priceFace, err := face("bold", 56)
	if err != nil {
		return err
	}
	tagFace, err := face("regular", 28)
	if err != nil {
		return err
	}

	y := photoH + 80
	drawText(canvas, 64, y, nameFace, fg, req.BusinessName)
	y += 60

	for _, line := range wrap(headlineFace, req.Headline, w-128) {
		drawText(canvas, 64, y+60, headlineFace, fg, line)
		y += 76
	}
	if strings.TrimSpace(req.Subline) != "" {
		for _, line := range wrap(bodyFace, req.Subline, w-128) {
			drawText(canvas, 64, y+50, bodyFace, fg, line)
			y += 52
		}
	}
	if strings.TrimSpace(req.Price) != "" {
		y += 20
		drawText(canvas, 64, y+50, priceFace, accent, req.Price)
		y += 60
	}
	if strings.TrimSpace(req.Hashtags) != "" {
		tags := wrap(tagFace, req.Hashtags, w-128)
		ty := h - 40 - len(tags)*38
		for _, line := range tags {
			drawText(canvas, 64, ty+34, tagFace, fg, line)
			ty += 38
		}
	}

	if err := os.MkdirAll(filepath.Dir(outPath), 0o755); err != nil {
		return fmt.Errorf("buat folder poster: %w", err)
	}
	f, err := os.Create(outPath)
	if err != nil {
		return fmt.Errorf("tulis poster: %w", err)
	}
	defer f.Close()
	if err := png.Encode(f, canvas); err != nil {
		return fmt.Errorf("encode poster: %w", err)
	}
	return nil
}

// New memilih renderer. Saat ini hanya PNG lokal (tanpa layanan luar).
func New(provider string) Renderer {
	_ = provider
	return PNG{}
}

func pastePhoto(canvas *image.RGBA, path string, area image.Rectangle) error {
	if strings.TrimSpace(path) == "" {
		fill(canvas, area, color.RGBA{0, 0, 0, 60})
		return nil
	}
	file, err := os.Open(path)
	if err != nil {
		if os.IsNotExist(err) {
			fill(canvas, area, color.RGBA{0, 0, 0, 60})
			return nil
		}
		return fmt.Errorf("baca foto produk: %w", err)
	}
	defer file.Close()

	src, _, err := image.Decode(file)
	if err != nil {
		return fmt.Errorf("decode foto produk: %w", err)
	}
	crop := coverCrop(src.Bounds(), area.Dx(), area.Dy())
	xdraw.ApproxBiLinear.Scale(canvas, area, src, crop, xdraw.Over, nil)
	return nil
}

// coverCrop memilih bagian gambar dengan rasio area tujuan (tanpa distorsi).
func coverCrop(bounds image.Rectangle, targetW, targetH int) image.Rectangle {
	srcW, srcH := bounds.Dx(), bounds.Dy()
	if srcW == 0 || srcH == 0 || targetW == 0 || targetH == 0 {
		return bounds
	}
	srcRatio := float64(srcW) / float64(srcH)
	targetRatio := float64(targetW) / float64(targetH)

	if srcRatio > targetRatio {
		newW := int(float64(srcH) * targetRatio)
		offset := (srcW - newW) / 2
		return image.Rect(bounds.Min.X+offset, bounds.Min.Y, bounds.Min.X+offset+newW, bounds.Max.Y)
	}
	newH := int(float64(srcW) / targetRatio)
	offset := (srcH - newH) / 2
	return image.Rect(bounds.Min.X, bounds.Min.Y+offset, bounds.Max.X, bounds.Min.Y+offset+newH)
}

func fill(dst *image.RGBA, area image.Rectangle, c color.Color) {
	xdraw.Draw(dst, area, image.NewUniform(c), image.Point{}, xdraw.Src)
}

func drawText(dst *image.RGBA, x, y int, f font.Face, c color.Color, text string) {
	d := font.Drawer{
		Dst:  dst,
		Src:  image.NewUniform(c),
		Face: f,
		Dot:  fixed.P(x, y),
	}
	d.DrawString(text)
}

func wrap(f font.Face, text string, maxWidth int) []string {
	words := strings.Fields(text)
	if len(words) == 0 {
		return nil
	}
	lines := []string{}
	current := words[0]
	for _, word := range words[1:] {
		candidate := current + " " + word
		if font.MeasureString(f, candidate).Ceil() > maxWidth {
			lines = append(lines, current)
			current = word
			continue
		}
		current = candidate
	}
	return append(lines, current)
}

func parseColor(hex string, fallback color.RGBA) color.RGBA {
	hex = strings.TrimPrefix(strings.TrimSpace(hex), "#")
	if len(hex) != 6 {
		return fallback
	}
	v, err := strconv.ParseUint(hex, 16, 32)
	if err != nil {
		return fallback
	}
	return color.RGBA{R: uint8(v >> 16), G: uint8(v >> 8 & 0xff), B: uint8(v & 0xff), A: 255}
}
