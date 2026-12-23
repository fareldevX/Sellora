package service

import (
	"encoding/csv"
	"fmt"
	"path/filepath"
	"strconv"
	"strings"

	"sellora/api/internal/models"
)

type ParsedMenuItem struct {
	Name        string `json:"name"`
	Price       int    `json:"price"`
	Description string `json:"description"`
}

// ParseMenuImage adalah mock OCR/LLM vision untuk selebaran menu fisik.
//
// ponytail: hasil selalu item contoh; ganti dengan panggilan LLM vision
// (LLM_PROVIDER + LLM_API_KEY) saat kredensial tersedia.
func (s *Service) ParseMenuImage(filename string) ([]ParsedMenuItem, error) {
	name := filepath.Base(strings.TrimSpace(filename))
	if name == "" || name == "." {
		name = "menu.jpg"
	}
	stem := strings.TrimSuffix(name, filepath.Ext(name))

	return []ParsedMenuItem{
		{Name: "Paket Hemat " + stem, Price: 15000, Description: "hasil mock OCR dari " + name},
		{Name: "Menu Andalan", Price: 20000, Description: "item contoh, ganti saat LLM vision aktif"},
		{Name: "Minuman Segar", Price: 5000, Description: "item contoh, ganti saat LLM vision aktif"},
	}, nil
}

// ImportProductsCSV membaca teks CSV (nama, harga, deskripsi) menjadi produk.
// Pemisah koma atau titik koma; baris header nama/name dilewati.
func (s *Service) ImportProductsCSV(businessID int64, csvText string) ([]models.Product, error) {
	if _, err := s.GetBusiness(businessID); err != nil {
		return nil, err
	}
	text := strings.TrimSpace(strings.TrimPrefix(csvText, "\ufeff"))
	if text == "" {
		return nil, fmt.Errorf("%w: csv kosong", ErrInvalid)
	}

	reader := csv.NewReader(strings.NewReader(text))
	reader.FieldsPerRecord = -1
	reader.TrimLeadingSpace = true
	if strings.Count(firstLine(text), ";") > strings.Count(firstLine(text), ",") {
		reader.Comma = ';'
	}

	rows, err := reader.ReadAll()
	if err != nil {
		return nil, fmt.Errorf("%w: csv tidak valid: %v", ErrInvalid, err)
	}

	out := []models.Product{}
	for i, row := range rows {
		if len(row) == 0 || strings.TrimSpace(row[0]) == "" {
			continue
		}
		if i == 0 && isHeaderRow(row[0]) {
			continue
		}
		item := models.Product{
			Name:  strings.TrimSpace(row[0]),
			Price: parseRupiah(row[1]),
		}
		if len(row) > 2 {
			item.Description = strings.TrimSpace(row[2])
		}
		product, err := s.CreateProduct(businessID, item)
		if err != nil {
			return out, err
		}
		out = append(out, product)
	}
	if len(out) == 0 {
		return nil, fmt.Errorf("%w: tidak ada baris produk di csv", ErrInvalid)
	}
	return out, nil
}

func firstLine(text string) string {
	if idx := strings.IndexAny(text, "\r\n"); idx >= 0 {
		return text[:idx]
	}
	return text
}

func isHeaderRow(cell string) bool {
	switch strings.ToLower(strings.TrimSpace(cell)) {
	case "nama", "name", "produk", "product", "menu", "item":
		return true
	}
	return false
}

// parseRupiah menerima "15000", "15.000", "Rp 15.000", atau kosong.
func parseRupiah(value string) int {
	clean := strings.TrimSpace(value)
	clean = strings.TrimPrefix(strings.ToLower(clean), "rp")
	clean = strings.ReplaceAll(clean, ".", "")
	clean = strings.ReplaceAll(clean, " ", "")
	if clean == "" {
		return 0
	}
	number, err := strconv.Atoi(clean)
	if err != nil || number < 0 {
		return 0
	}
	return number
}
