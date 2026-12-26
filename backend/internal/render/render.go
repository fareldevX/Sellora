// Package render adalah PosterRendererService: poster hybrid dari foto asli produk
// UMKM + overlay teks hasil AI. 3 template desain: minimal-clean (1:1),
// bold-promo (4:5), warm-culinary (4:5); legacy promo-bold/menu-card/story-flash.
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
	TemplateCode string // minimal-clean | bold-promo | warm-culinary | promo-bold | menu-card | story-flash
	Layout       string // fallback lama: promo | menu | story
	BusinessName string
	Badge        string
	Headline     string
	SubHeadline  string
	Price        string
	Hashtags     string
	PhotoFile    string
	BgColor      string
	TextColor    string
	BrandColor   string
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
	style := strings.TrimSpace(req.TemplateCode)
	if style == "" {
		style = strings.TrimSpace(req.Layout)
	}
	brand := parseColor(req.BrandColor, color.RGBA{76, 29, 149, 255})
	accent := color.RGBA{245, 158, 11, 255}

	var (
		w, h  int
		photo image.Rectangle
	)
	switch style {
	case "bold-promo", "bold":
		w, h = 1080, 1350
		photo = image.Rect(0, 0, w, h)
	case "warm-culinary", "warm":
		w, h = 1080, 1350
		photo = image.Rect(48, 48, w-48, 720)
	case "minimal-clean", "minimal":
		w, h = 1080, 1080
		photo = image.Rect(0, 0, w, 640)
	case "story-flash", "story":
		w, h = 1080, 1920
		photo = image.Rect(0, 0, w, 1180)
	default: // legacy promo-bold / menu-card
		w, h = 1080, 1080
		photo = image.Rect(0, 0, w, 620)
	}

	canvas := image.NewRGBA(image.Rect(0, 0, w, h))
	fill(canvas, image.Rect(0, 0, w, h), parseColor(req.BgColor, brand))
	if err := pastePhoto(canvas, req.PhotoFile, photo); err != nil {
		return err
	}

	switch style {
	case "bold-promo", "bold":
		return finish(canvas, outPath, renderBold(canvas, req, photo, brand, accent))
	case "warm-culinary", "warm":
		return finish(canvas, outPath, renderWarm(canvas, req, photo, brand, accent))
	case "minimal-clean", "minimal":
		return finish(canvas, outPath, renderMinimal(canvas, req, photo, brand, accent))
	default:
		return finish(canvas, outPath, renderLegacy(canvas, req, photo, brand, accent))
	}
}

// renderBold: foto full-bleed + scrim gelap gradien, headline besar putih di bawah.
func renderBold(c *image.RGBA, req Request, photo image.Rectangle, brand, accent color.RGBA) error {
	scrim(c, image.Rect(0, photo.Dy()*40/100, photo.Dx(), photo.Dy()), 215)
	brandBar(c, photo, brand, req.BusinessName)
	badgePill(c, photo.Min.X+48, photo.Min.Y+48, req.Badge, accent)
	return bodyBlock(c, req, blockOpts{
		x: 64, top: 320, bottom: photo.Dy() - 128, width: photo.Dx() - 128,
		color: color.RGBA{255, 255, 255, 255}, accent: accent,
		hookSize: 78, subSize: 42, priceSize: 64, maxLines: 3,
	})
}

// renderWarm: bingkai krem, foto inset, pita brand color di bawah untuk teks.
func renderWarm(c *image.RGBA, req Request, photo image.Rectangle, brand, accent color.RGBA) error {
	fill(c, image.Rect(46, 46, photo.Max.X+2, photo.Max.Y+2), color.RGBA{255, 247, 237, 255})
	scrim(c, image.Rect(photo.Min.X, photo.Max.Y-160, photo.Max.X, photo.Max.Y), 150)
	badgePill(c, photo.Min.X+24, photo.Min.Y+24, req.Badge, accent)
	band := image.Rect(48, photo.Max.Y+32, photo.Max.X, c.Bounds().Dy()-48)
	fill(c, band, brand)
	return bodyBlock(c, req, blockOpts{
		x: 84, top: photo.Max.Y + 90, bottom: c.Bounds().Dy() - 84, width: c.Bounds().Dx() - 168,
		color: color.RGBA{255, 255, 255, 255}, accent: color.RGBA{253, 224, 71, 255},
		hookSize: 68, subSize: 38, priceSize: 56, maxLines: 3,
	})
}

// renderMinimal: latar putih, foto atas, garis aksen brand, teks gelap.
func renderMinimal(c *image.RGBA, req Request, photo image.Rectangle, brand, accent color.RGBA) error {
	fill(c, image.Rect(0, photo.Max.Y, photo.Dx(), photo.Max.Y+10), brand)
	badgePill(c, 48, 48, req.Badge, brand)
	err := bodyBlock(c, req, blockOpts{
		x: 64, top: photo.Max.Y + 40, bottom: c.Bounds().Dy() - 96, width: c.Bounds().Dx() - 128,
		color: color.RGBA{17, 24, 39, 255}, accent: brand,
		hookSize: 62, subSize: 36, priceSize: 52, maxLines: 2,
	})
	if err != nil {
		return err
	}
	nameFace, err := face("bold", 30)
	if err != nil {
		return err
	}
	drawText(c, 64, c.Bounds().Dy()-40, nameFace, color.RGBA{100, 116, 139, 255}, strings.ToUpper(req.BusinessName))
	return nil
}

// renderLegacy: template lama (foto atas, teks di bawah latar template).
func renderLegacy(c *image.RGBA, req Request, photo image.Rectangle, brand, accent color.RGBA) error {
	scrim(c, image.Rect(0, photo.Dy()-140, photo.Dx(), photo.Dy()), 120)
	badgePill(c, 48, 48, req.Badge, accent)
	err := bodyBlock(c, req, blockOpts{
		x: 64, top: photo.Dy() + 30, bottom: c.Bounds().Dy() - 96, width: c.Bounds().Dx() - 128,
		color: parseColor(req.TextColor, color.RGBA{255, 255, 255, 255}), accent: accent,
		hookSize: 60, subSize: 36, priceSize: 50, maxLines: 3,
	})
	if err != nil {
		return err
	}
	nameFace, err := face("bold", 34)
	if err != nil {
		return err
	}
	drawText(c, 64, c.Bounds().Dy()-40, nameFace, color.RGBA{255, 255, 255, 255}, req.BusinessName)
	return nil
}

type blockOpts struct {
	x, top, bottom, width        int
	color, accent                color.RGBA
	hookSize, subSize, priceSize float64
	maxLines                     int
}

// bodyBlock menggambar blok teks dari bawah ke atas (bottom-anchored) supaya
// tidak menabrak pita brand/nama toko: hook (word-wrap), sub-headline, harga, hashtag.
func bodyBlock(c *image.RGBA, req Request, o blockOpts) error {
	hookFace, err := face("bold", o.hookSize)
	if err != nil {
		return err
	}
	subFace, err := face("regular", o.subSize)
	if err != nil {
		return err
	}
	priceFace, err := face("bold", o.priceSize)
	if err != nil {
		return err
	}
	tagFace, err := face("regular", 26)
	if err != nil {
		return err
	}

	hookLines := wrapLimit(hookFace, req.Headline, o.width, o.maxLines)
	subLines := wrapLimit(subFace, req.SubHeadline, o.width, 2)
	tagLines := wrapLimit(tagFace, req.Hashtags, o.width, 1)
	price := strings.TrimSpace(req.Price)

	hookH := int(o.hookSize * 1.2)
	subH := int(o.subSize * 1.3)
	priceH := int(o.priceSize * 1.25)
	tagH := 36

	total := len(hookLines) * hookH
	if len(subLines) > 0 {
		total += 10 + len(subLines)*subH
	}
	if price != "" {
		total += priceH
	}
	if len(tagLines) > 0 {
		total += 14 + len(tagLines)*tagH
	}

	y := o.bottom - total
	if y < o.top {
		y = o.top
	}
	for _, line := range hookLines {
		drawText(c, o.x, y+int(o.hookSize*0.95), hookFace, o.color, line)
		y += hookH
	}
	if len(subLines) > 0 {
		y += 10
		for _, line := range subLines {
			drawText(c, o.x, y+int(o.subSize*0.95), subFace, o.color, line)
			y += subH
		}
	}
	if price != "" {
		drawText(c, o.x, y+int(o.priceSize*0.95), priceFace, o.accent, price)
		y += priceH
	}
	if len(tagLines) > 0 {
		drawText(c, o.x, y+26, tagFace, o.color, tagLines[0])
	}
	return nil
}

func brandBar(c *image.RGBA, photo image.Rectangle, brand color.RGBA, name string) {
	bar := image.Rect(0, photo.Dy()-96, photo.Dx(), photo.Dy())
	fill(c, bar, brand)
	f, err := face("bold", 40)
	if err != nil {
		return
	}
	drawText(c, 64, photo.Dy()-32, f, color.RGBA{255, 255, 255, 255}, strings.ToUpper(name))
}

func badgePill(c *image.RGBA, x, y int, label string, bg color.RGBA) {
	label = strings.ToUpper(strings.TrimSpace(label))
	if label == "" {
		return
	}
	f, err := face("bold", 32)
	if err != nil {
		return
	}
	textW := font.MeasureString(f, label).Ceil()
	box := image.Rect(x, y, x+textW+56, y+66)
	fill(c, box, bg)
	drawText(c, x+28, y+46, f, color.RGBA{17, 24, 39, 255}, label)
}

// scrim menggambar gradien gelap dari alpha 0 di atas sampai maxAlpha di bawah area.
func scrim(c *image.RGBA, area image.Rectangle, maxAlpha uint8) {
	h := area.Dy()
	if h <= 0 {
		return
	}
	for i := 0; i < h; i++ {
		a := uint8(int(maxAlpha) * i / h)
		row := image.Rect(area.Min.X, area.Min.Y+i, area.Max.X, area.Min.Y+i+1)
		over(c, row, color.RGBA{0, 0, 0, a})
	}
}

func over(dst *image.RGBA, area image.Rectangle, col color.RGBA) {
	for y := area.Min.Y; y < area.Max.Y; y++ {
		for x := area.Min.X; x < area.Max.X; x++ {
			if !image.Pt(x, y).In(dst.Bounds()) {
				continue
			}
			br, bg, bb, _ := dst.At(x, y).RGBA()
			alpha := float64(col.A) / 255
			r := uint8(float64(col.R)*alpha + float64(br>>8)*(1-alpha))
			g := uint8(float64(col.G)*alpha + float64(bg>>8)*(1-alpha))
			b := uint8(float64(col.B)*alpha + float64(bb>>8)*(1-alpha))
			dst.SetRGBA(x, y, color.RGBA{r, g, b, 255})
		}
	}
}

func finish(canvas *image.RGBA, outPath string, err error) error {
	if err != nil {
		return err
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

// wrap memecah teks jadi baris sesuai lebar maksimum; teks dengan "\n" dihormati.
func wrap(f font.Face, text string, maxWidth int) []string {
	lines := []string{}
	for _, paragraph := range strings.Split(text, "\n") {
		words := strings.Fields(paragraph)
		if len(words) == 0 {
			continue
		}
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
		lines = append(lines, current)
	}
	return lines
}

// wrapLimit seperti wrap tapi membuang baris berlebih dan memberi "…" di baris terakhir.
func wrapLimit(f font.Face, text string, maxWidth, maxLines int) []string {
	lines := wrap(f, text, maxWidth)
	if maxLines > 0 && len(lines) > maxLines {
		lines = lines[:maxLines]
		lines[maxLines-1] = strings.TrimRight(lines[maxLines-1], " ") + "…"
	}
	return lines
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
