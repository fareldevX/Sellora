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
	Products []models.Product `json:"products"`
	Promos   []models.Post    `json:"promos"`
}

// PublicBusinesses mengembalikan usaha yang tampil di direktori publik.
func (s *Service) PublicBusinesses() ([]models.Business, error) {
	rows, err := s.Store.DB.Query(`SELECT ` + businessColumns + ` FROM businesses
		WHERE show_on_directory = 1 ORDER BY name`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []models.Business{}
	for rows.Next() {
		b, err := s.scanBusiness(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, b)
	}
	return out, rows.Err()
}

// PublicBusinessBySlug mengembalikan profil publik + menu tersedia + promo tayang.
func (s *Service) PublicBusinessBySlug(slug string) (PublicBusiness, error) {
	business, err := s.scanBusiness(s.Store.DB.QueryRow(
		`SELECT `+businessColumns+` FROM businesses WHERE slug = ? AND show_on_directory = 1`, slugify(slug)))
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
	available := []models.Product{}
	for _, p := range products {
		if p.Available {
			available = append(available, p)
		}
	}

	rows, err := s.Store.DB.Query(`SELECT `+postColumns+` FROM content_posts
		WHERE business_id = ? AND (status = ? OR show_on_directory = 1)
		ORDER BY COALESCE(NULLIF(scheduled_at, ''), created_at) DESC LIMIT 12`, business.ID, models.StatusPosted)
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

	return PublicBusiness{Business: business, Products: available, Promos: promos}, nil
}

// PublicFeed mengembalikan promo yang sudah tayang atau ditandai tampil di direktori.
func (s *Service) PublicFeed(limit int) ([]models.Post, error) {
	if limit <= 0 || limit > 50 {
		limit = 12
	}
	rows, err := s.Store.DB.Query(`SELECT `+postColumns+` FROM content_posts
		WHERE status = ? OR show_on_directory = 1
		ORDER BY COALESCE(NULLIF(scheduled_at, ''), created_at) DESC LIMIT ?`, models.StatusPosted, limit)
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

var _ = strings.TrimSpace
