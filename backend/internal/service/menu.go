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
	products, _, err := s.ImportProductsCSVWithOptions(businessID, csvText, true)
	return products, err
}

// ImportProductsCSVWithOptions validates every row before inserting anything,
// then imports the valid set atomically. Duplicate names may be skipped safely.
func (s *Service) ImportProductsCSVWithOptions(businessID int64, csvText string, skipDuplicates bool) ([]models.Product, int, error) {
	if _, err := s.GetBusiness(businessID); err != nil {
		return nil, 0, err
	}
	text := strings.TrimSpace(strings.TrimPrefix(csvText, "\ufeff"))
	if text == "" {
		return nil, 0, fmt.Errorf("%w: csv kosong", ErrInvalid)
	}

	reader := csv.NewReader(strings.NewReader(text))
	reader.FieldsPerRecord = -1
	reader.TrimLeadingSpace = true
	if strings.Count(firstLine(text), ";") > strings.Count(firstLine(text), ",") {
		reader.Comma = ';'
	}

	rows, err := reader.ReadAll()
	if err != nil {
		return nil, 0, fmt.Errorf("%w: csv tidak valid: %v", ErrInvalid, err)
	}

	type rowItem struct {
		product models.Product
		line    int
	}
	items := []rowItem{}
	for i, row := range rows {
		if len(row) == 0 || (len(row) == 1 && strings.TrimSpace(row[0]) == "") {
			continue
		}
		if i == 0 && isHeaderRow(row[0]) {
			continue
		}
		name := strings.TrimSpace(row[0])
		if name == "" {
			return nil, 0, fmt.Errorf("%w: baris %d: nama wajib diisi", ErrInvalid, i+1)
		}
		if len(row) < 2 || strings.TrimSpace(row[1]) == "" {
			return nil, 0, fmt.Errorf("%w: baris %d: harga wajib diisi", ErrInvalid, i+1)
		}
		if len(row) > 3 {
			return nil, 0, fmt.Errorf("%w: baris %d: jumlah kolom berlebih", ErrInvalid, i+1)
		}
		price, priceErr := parseRupiah(row[1])
		if priceErr != nil {
			return nil, 0, fmt.Errorf("%w: baris %d: harga tidak valid", ErrInvalid, i+1)
		}
		item := models.Product{Name: name, Price: price}
		if len(row) > 2 {
			item.Description = strings.TrimSpace(row[2])
		}
		items = append(items, rowItem{product: item, line: i + 1})
	}
	if len(items) == 0 {
		return nil, 0, fmt.Errorf("%w: tidak ada baris produk di csv", ErrInvalid)
	}

	// Compare normalized names against the current catalog and this import.
	normalize := func(name string) string { return strings.Join(strings.Fields(strings.ToLower(name)), " ") }
	existing := map[string]bool{}
	rowsExisting, err := s.Store.DB.Query(`SELECT name FROM products WHERE business_id = ?`, businessID)
	if err != nil {
		return nil, 0, err
	}
	for rowsExisting.Next() {
		var name string
		if err := rowsExisting.Scan(&name); err != nil {
			rowsExisting.Close()
			return nil, 0, err
		}
		existing[normalize(name)] = true
	}
	if err := rowsExisting.Err(); err != nil {
		rowsExisting.Close()
		return nil, 0, err
	}
	rowsExisting.Close()

	selected := make([]models.Product, 0, len(items))
	skipped := 0
	for _, item := range items {
		key := normalize(item.product.Name)
		if existing[key] {
			if skipDuplicates {
				skipped++
				continue
			}
		}
		existing[key] = true
		selected = append(selected, item.product)
	}
	if len(selected) == 0 {
		return []models.Product{}, skipped, nil
	}

	tx, err := s.Store.DB.Begin()
	if err != nil {
		return nil, 0, err
	}
	defer tx.Rollback()
	ids := make([]int64, 0, len(selected))
	for _, item := range selected {
		res, err := tx.Exec(`INSERT INTO products (business_id, name, price, description, photo_path, review_status, created_at) VALUES (?, ?, ?, ?, '', 'approved', ?)`, businessID, item.Name, item.Price, item.Description, now())
		if err != nil {
			return nil, 0, err
		}
		id, err := res.LastInsertId()
		if err != nil {
			return nil, 0, err
		}
		ids = append(ids, id)
	}
	if err := tx.Commit(); err != nil {
		return nil, 0, err
	}
	out := make([]models.Product, 0, len(ids))
	for _, id := range ids {
		p, err := s.GetProduct(id)
		if err != nil {
			return nil, skipped, err
		}
		out = append(out, p)
	}
	return out, skipped, nil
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
func parseRupiah(value string) (int, error) {
	clean := strings.TrimSpace(value)
	clean = strings.TrimPrefix(strings.ToLower(clean), "rp")
	clean = strings.ReplaceAll(clean, ".", "")
	clean = strings.ReplaceAll(clean, " ", "")
	if clean == "" {
		return 0, fmt.Errorf("harga kosong")
	}
	number, err := strconv.Atoi(clean)
	if err != nil || number < 0 {
		return 0, fmt.Errorf("harga tidak valid")
	}
	return number, nil
}
