package service

import (
	"database/sql"
	"errors"
	"fmt"
	"strings"

	"sellora/api/internal/models"
)

// PublicBusiness adalah data usaha untuk sisi publik (direktori + halaman toko).
type PublicBusiness struct {
	models.Business
	Products []models.Product       `json:"products"`
	Promos   []models.Post          `json:"promos"`
	Accounts []models.SocialAccount `json:"accounts"`
}

// PublicCard adalah kartu usaha di direktori publik.
type PublicCard struct {
	models.Business
	PromoCount int    `json:"promo_count"`
	CoverURL   string `json:"cover_url"`
}

// PublicFilter dipakai pencarian direktori.
type PublicFilter struct {
	Q        string
	Category string
	City     string
}

// promoVisibleSQL = syarat konten tampil di publik (tayang atau ditandai direktori).
const promoVisibleSQL = `cp.hidden_from_directory = 0 AND (cp.status = 'posted' OR cp.show_on_directory = 1)`

// PublicBusinesses mengembalikan usaha yang tampil di direktori publik.
// q mencari di nama usaha, kategori, area, dan nama menu.
func (s *Service) PublicBusinesses(f PublicFilter) ([]PublicCard, error) {
	query := `SELECT ` + businessColumns + `,
		(SELECT COUNT(*) FROM content_posts cp WHERE cp.business_id = businesses.id AND ` + promoVisibleSQL + `) AS promo_count,
		COALESCE(NULLIF(businesses.logo_path, ''), (SELECT p.photo_path FROM products p WHERE p.business_id = businesses.id
			AND p.photo_path != '' AND p.review_status = 'approved' ORDER BY p.id LIMIT 1), '') AS cover_path
		FROM businesses WHERE is_directory_visible = 1 AND verification_status = 'verified'`
	args := []any{}
	if q := strings.TrimSpace(f.Q); q != "" {
		like := "%" + strings.ToLower(q) + "%"
		query += ` AND (LOWER(businesses.name) LIKE ? OR LOWER(businesses.category) LIKE ? OR LOWER(businesses.city) LIKE ?
			OR EXISTS (SELECT 1 FROM products p WHERE p.business_id = businesses.id AND LOWER(p.name) LIKE ?))`
		args = append(args, like, like, like, like)
	}
	if v := strings.TrimSpace(f.Category); v != "" {
		query += ` AND LOWER(businesses.category) = LOWER(?)`
		args = append(args, v)
	}
	if v := strings.TrimSpace(f.City); v != "" {
		query += ` AND LOWER(businesses.city) = LOWER(?)`
		args = append(args, v)
	}
	query += ` ORDER BY promo_count DESC, businesses.name`

	rows, err := s.Store.DB.Query(query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []PublicCard{}
	for rows.Next() {
		var card PublicCard
		var cover string
		var promo int
		err := rows.Scan(&card.ID, &card.Name, &card.Category, &card.City, &card.Description, &card.Tone,
			&card.WhatsApp, &card.Slug, &card.Address, &card.OpenHours, &card.BrandColor, &card.LogoPath,
			&card.IsDirectoryVisible, &card.VerificationStatus, &card.VerifiedAt, &card.VerifiedBy,
			&card.RejectionReason, &card.CreatedAt, &card.UpdatedAt, &promo, &cover)
		if err != nil {
			return nil, err
		}
		card.PromoCount = promo
		card.CoverURL = s.mediaURL(cover)
		out = append(out, card)
	}
	return out, rows.Err()
}

// PosterOrLogoPath memilih gambar untuk meta Open Graph: poster promo terbaru, lalu logo, lalu foto menu.
func (p PublicBusiness) PosterOrLogoPath() string {
	for _, promo := range p.Promos {
		if promo.PosterPath != "" {
			return promo.PosterPath
		}
	}
	if p.LogoPath != "" {
		return p.LogoPath
	}
	for _, product := range p.Products {
		if product.PhotoPath != "" {
			return product.PhotoPath
		}
	}
	return ""
}

// PublicFilters mengembalikan daftar kategori dan area yang tersedia di direktori.
func (s *Service) PublicFilters() (categories []string, cities []string, err error) {
	read := func(col string) ([]string, error) {
		rows, err := s.Store.DB.Query(`SELECT DISTINCT ` + col + ` FROM businesses
			WHERE is_directory_visible = 1 AND verification_status = 'verified' AND ` + col + ` != '' ORDER BY ` + col)
		if err != nil {
			return nil, err
		}
		defer rows.Close()
		out := []string{}
		for rows.Next() {
			var v string
			if err := rows.Scan(&v); err != nil {
				return nil, err
			}
			out = append(out, v)
		}
		return out, rows.Err()
	}
	categories, err = read("category")
	if err != nil {
		return nil, nil, err
	}
	cities, err = read("city")
	if err != nil {
		return nil, nil, err
	}
	return categories, cities, nil
}

// PublicBusinessBySlug mengembalikan profil publik + semua menu (flag tersedia) + promo tayang + akun medsos.
func (s *Service) PublicBusinessBySlug(slug string) (PublicBusiness, error) {
	business, err := s.scanBusiness(s.Store.DB.QueryRow(
		`SELECT `+businessColumns+` FROM businesses WHERE slug = ? AND is_directory_visible = 1 AND verification_status = 'verified'`, slugify(slug)))
	if errors.Is(err, sql.ErrNoRows) {
		return PublicBusiness{}, ErrNotFound
	}
	if err != nil {
		return PublicBusiness{}, err
	}

	products, err := s.ListProducts(business.ID)
	if err != nil {
		return PublicBusiness{}, err
	}
	// Menu habis tetap ditampilkan dengan penanda "habis", yang tersedia naik duluan.
	// Menu kiriman WhatsApp yang belum ditinjau (need_review) tidak tampil publik.
	ordered := make([]models.Product, 0, len(products))
	for _, p := range products {
		if p.Available && p.ReviewStatus != "need_review" {
			ordered = append(ordered, p)
		}
	}
	for _, p := range products {
		if !p.Available && p.ReviewStatus != "need_review" {
			ordered = append(ordered, p)
		}
	}

	rows, err := s.Store.DB.Query(`SELECT `+postColumns+` FROM content_posts cp
		WHERE cp.business_id = ? AND `+promoVisibleSQL+`
		ORDER BY COALESCE(NULLIF(scheduled_at, ''), created_at) DESC LIMIT 12`, business.ID)
	if err != nil {
		return PublicBusiness{}, err
	}
	defer rows.Close()

	promos := []models.Post{}
	for rows.Next() {
		p, err := s.scanPost(rows)
		if err != nil {
			return PublicBusiness{}, err
		}
		promos = append(promos, p)
	}
	if err := rows.Err(); err != nil {
		return PublicBusiness{}, err
	}

	accounts, err := s.ListSocialAccounts(business.ID)
	if err != nil {
		return PublicBusiness{}, err
	}
	return PublicBusiness{Business: business, Products: ordered, Promos: promos, Accounts: accounts}, nil
}

// PublicFeed mengembalikan promo yang sudah tayang atau ditandai tampil di direktori.
func (s *Service) PublicFeed(limit int) ([]models.Post, error) {
	if limit <= 0 || limit > 50 {
		limit = 12
	}
	rows, err := s.Store.DB.Query(`SELECT `+postColumns+` FROM content_posts cp
		WHERE cp.business_id IN (SELECT id FROM businesses WHERE is_directory_visible = 1 AND verification_status = 'verified')
		AND `+promoVisibleSQL+`
		ORDER BY COALESCE(NULLIF(cp.scheduled_at, ''), cp.created_at) DESC LIMIT ?`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []models.Post{}
	for rows.Next() {
		p, err := s.scanPost(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	for i := range out {
		business, err := s.GetBusiness(out[i].BusinessID)
		if err != nil {
			return nil, fmt.Errorf("ambil usaha post %d: %w", out[i].ID, err)
		}
		out[i].BusinessName = business.Name
		out[i].BusinessSlug = business.Slug
	}
	return out, nil
}
