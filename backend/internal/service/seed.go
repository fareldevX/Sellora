package service

import (
	"context"
	"image"
	"image/color"
	"image/png"
	"os"
	"path/filepath"

	"sellora/api/internal/models"
)

// DemoPassword adalah password login admin untuk usaha contoh hasil seed.
const DemoPassword = "demo123"

type demoMenu struct {
	Name        string
	Price       int
	Description string
	Color       color.RGBA
}

// EnsureDemoSeed mengisi 1 UMKM F&B contoh (6 menu + foto placeholder + 2 promo tayang)
// kalau tabel businesses masih kosong. Idempoten: tidak menimpa data yang sudah ada.
func (s *Service) EnsureDemoSeed(ctx context.Context) error {
	var count int
	if err := s.Store.DB.QueryRow(`SELECT COUNT(*) FROM businesses`).Scan(&count); err != nil {
		return err
	}
	if count > 0 {
		return nil
	}

	menus := []demoMenu{
		{"Nasi Jamblang Komplit", 15000, "Nasi bungkus daun jamblang, lauk pilih sendiri", color.RGBA{180, 83, 9, 255}},
		{"Sate Ayam Bumbu Kacang", 20000, "10 tusuk sate ayam dengan bumbu kacang", color.RGBA{146, 64, 14, 255}},
		{"Mie Koclok Tegal", 12000, "Mie kuah kental dengan ayam suwir", color.RGBA{161, 98, 7, 255}},
		{"Es Teh Manis Jumbo", 5000, "Teh tubruk dingin ukuran besar", color.RGBA{15, 118, 110, 255}},
		{"Kopi Jahe Rempah", 8000, "Kopi robusta dengan jahe bakar", color.RGBA{120, 53, 15, 255}},
		{"Paket Hemat Keluarga", 45000, "4 nasi jamblang + 2 es teh manis", color.RGBA{76, 29, 149, 255}},
	}

	business, err := s.CreateBusiness(models.Business{
		Name:            "Warung Bu Sri",
		Category:        "Kuliner",
		City:            "Tegal",
		Description:     "Warung nasi tradisional khas Tegal, buka setiap hari.",
		Address:         "Jl. Gajah Mada No. 12, Kejambon, Tegal Timur",
		OpenHours:       "Setiap hari 08.00 - 21.00",
		Tone:            "santai",
		WhatsApp:        "6281234567890",
		Slug:            "warung-bu-sri",
		BrandColor:      "#4c1d95",
		IsDirectoryVisible: true,
	})
	if err != nil {
		return err
	}
	if err := s.SetPassword(business.ID, DemoPassword); err != nil {
		return err
	}
	// CreateBusiness belum menulis slug/brand_color, jadi simpan ulang lewat UpdateBusiness.
	business.Slug = "warung-bu-sri"
	business.BrandColor = "#4c1d95"
	business.IsDirectoryVisible = true
	business.Address = "Jl. Gajah Mada No. 12, Kejambon, Tegal Timur"
	business.OpenHours = "Setiap hari 08.00 - 21.00"
	if _, err := s.UpdateBusiness(business.ID, business); err != nil {
		return err
	}
	if _, err := s.SetVerification(business.ID, models.VerificationVerified, "seed", ""); err != nil {
		return err
	}
	if _, err := s.AddSocialAccount(business.ID, models.SocialAccount{
		Platform: "instagram", AccountHandle: "@warungbusri", ExternalAccountID: "178414000",
	}, "tok-mock"); err != nil {
		return err
	}
	// Link WhatsApp demo sudah terverifikasi (nomor sama dengan businesses.whatsapp).
	ts := now()
	if _, err := s.Store.DB.Exec(`INSERT OR IGNORE INTO whatsapp_links
		(business_id, phone_e164, status, verify_code, notify_approval, verified_at, created_at, updated_at)
		VALUES (?, ?, ?, '', 1, ?, ?, ?)`, business.ID, normalizePhoneID(business.WhatsApp), WALinkVerified, ts, ts, ts); err != nil {
		return err
	}

	for i, menu := range menus {
		rel := "uploads/seed-menu-" + itoa(i+1) + ".png"
		if err := writePlaceholderPhoto(filepath.Join(s.Cfg.DataDir, filepath.FromSlash(rel)), menu.Color); err != nil {
			return err
		}
		if _, err := s.CreateProduct(business.ID, models.Product{
			Name:        menu.Name,
			Price:       menu.Price,
			Description: menu.Description,
			PhotoPath:   rel,
		}); err != nil {
			return err
		}
	}

	posts, err := s.GenerateSchedule(business.ID, 7, "instagram", "")
	if err != nil {
		return err
	}
	// Dua draf pertama langsung disetujui lalu dipublikasikan (dry-run) supaya
	// direktori publik sudah ada contoh promo.
	for i, post := range posts {
		if i >= 2 {
			break
		}
		if _, err := s.Approve(post.ID, "seed", "seed demo"); err != nil {
			return err
		}
		if _, err := s.PublishNow(ctx, post.ID, "seed"); err != nil {
			return err
		}
	}
	return s.seedPendingDemo()
}

// seedPendingDemo mengisi 1 UMKM contoh berstatus PENDING (buat uji antrean verifikasi).
func (s *Service) seedPendingDemo() error {
	menus := []demoMenu{
		{"Es Kopi Susu Gula Aren", 18000, "Kopi susu dengan gula aren asli", color.RGBA{120, 53, 15, 255}},
		{"Roti Bakar Coklat Keju", 15000, "Roti bakar tebal isi coklat dan keju", color.RGBA{161, 98, 7, 255}},
	}
	business, err := s.CreateBusiness(models.Business{
		Name:        "Kedai Kopi Pelangi",
		Category:    "Minuman",
		City:        "Tegal",
		Description: "Kedai kopi kecil dengan menu kopi susu dan roti bakar.",
		Address:     "Jl. AIP Muthahar No. 5, Tegal",
		OpenHours:   "Setiap hari 15.00 - 23.00",
		Tone:        "santai",
		WhatsApp:    "081298765432",
		Slug:        "kedai-kopi-pelangi",
		BrandColor:  "#0f766e",
	})
	if err != nil {
		return err
	}
	if err := s.SetPassword(business.ID, DemoPassword); err != nil {
		return err
	}
	business.Slug = "kedai-kopi-pelangi"
	business.BrandColor = "#0f766e"
	business.Address = "Jl. AIP Muthahar No. 5, Tegal"
	business.OpenHours = "Setiap hari 15.00 - 23.00"
	if _, err := s.UpdateBusiness(business.ID, business); err != nil {
		return err
	}
	for i, menu := range menus {
		rel := "uploads/seed-pending-menu-" + itoa(i+1) + ".png"
		if err := writePlaceholderPhoto(filepath.Join(s.Cfg.DataDir, filepath.FromSlash(rel)), menu.Color); err != nil {
			return err
		}
		if _, err := s.CreateProduct(business.ID, models.Product{
			Name:        menu.Name,
			Price:       menu.Price,
			Description: menu.Description,
			PhotoPath:   rel,
		}); err != nil {
			return err
		}
	}
	return nil
}

func itoa(n int) string {
	if n < 10 {
		return string(rune('0' + n))
	}
	return string(rune('0'+n/10)) + string(rune('0'+n%10))
}

// writePlaceholderPhoto membuat PNG 480x360 gradasi sederhana sebagai foto contoh.
func writePlaceholderPhoto(path string, base color.RGBA) error {
	const w, h = 480, 360
	img := image.NewRGBA(image.Rect(0, 0, w, h))
	for y := 0; y < h; y++ {
		for x := 0; x < w; x++ {
			shade := 0.75 + 0.35*float64(x)/float64(w)
			img.SetRGBA(x, y, color.RGBA{
				R: uint8(clamp(float64(base.R) * shade)),
				G: uint8(clamp(float64(base.G) * shade)),
				B: uint8(clamp(float64(base.B) * shade)),
				A: 255,
			})
		}
	}
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return err
	}
	f, err := os.Create(path)
	if err != nil {
		return err
	}
	defer f.Close()
	return png.Encode(f, img)
}

func clamp(v float64) float64 {
	if v > 255 {
		return 255
	}
	if v < 0 {
		return 0
	}
	return v
}
