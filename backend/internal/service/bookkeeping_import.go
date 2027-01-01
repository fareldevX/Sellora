package service

import (
	"crypto/sha256"
	"encoding/csv"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"strconv"
	"strings"
	"unicode"
)

type ImportRow struct {
	Line        int    `json:"line"`
	Date        string `json:"tx_date"`
	Reference   string `json:"reference"`
	Description string `json:"description"`
	ItemName    string `json:"item_name"`
	Amount      int64  `json:"amount"`
	Fee         int64  `json:"fee"`
	Qty         int64  `json:"qty"`
	Direction   string `json:"direction"`
	Channel     string `json:"channel"`
	Status      string `json:"status"`
	Message     string `json:"message"`
	key         string
}

type ImportResult struct {
	Rows       []ImportRow `json:"rows"`
	Valid      int         `json:"valid"`
	Invalid    int         `json:"invalid"`
	Duplicates int         `json:"duplicates"`
	Imported   int         `json:"imported"`
	Skipped    int         `json:"skipped"`
	Failed     int         `json:"failed"`
}

func normalizedSource(s string) string { return strings.ToLower(strings.Join(strings.Fields(s), " ")) }

func sourceKey(parts ...string) string {
	sum := sha256.Sum256([]byte(strings.Join(parts, "\x1f")))
	return hex.EncodeToString(sum[:])
}

func csvInteger(s string, allowZero bool) (int64, bool) {
	s = strings.TrimSpace(s)
	if len(s) == 0 {
		return 0, false
	}
	// Terima bilangan bulat dan pemisah ribuan Indonesia yang lengkap.
	if strings.HasPrefix(strings.ToLower(s), "rp") {
		s = strings.TrimSpace(s[2:])
	}
	if strings.Contains(s, ".") {
		parts := strings.Split(s, ".")
		if len(parts[0]) < 1 || len(parts[0]) > 3 {
			return 0, false
		}
		for _, p := range parts[1:] {
			if len(p) != 3 {
				return 0, false
			}
		}
		s = strings.Join(parts, "")
	}
	for _, r := range s {
		if r < '0' || r > '9' {
			return 0, false
		}
	}
	n, err := strconv.ParseInt(s, 10, 64)
	return n, err == nil && n <= 1000000000000 && (n > 0 || (allowZero && n == 0))
}

func parseBookkeepingCSV(kind, input string) ([]ImportRow, error) {
	if kind != "mutations" && kind != "sales" {
		return nil, ErrInvalid
	}
	if len(input) > 1024*1024 || strings.TrimSpace(input) == "" {
		return nil, fmt.Errorf("%w: CSV wajib diisi dan maksimal 1 MB", ErrInvalid)
	}
	input = strings.TrimPrefix(input, "\ufeff")
	first := strings.SplitN(input, "\n", 2)[0]
	r := csv.NewReader(strings.NewReader(input))
	if strings.Count(first, ";") > strings.Count(first, ",") {
		r.Comma = ';'
	}
	r.FieldsPerRecord = -1
	header, err := r.Read()
	if err != nil {
		return nil, fmt.Errorf("%w: header CSV tidak valid", ErrInvalid)
	}
	cols := map[string]int{}
	for i, v := range header {
		key := normalizedSource(v)
		if _, ok := cols[key]; ok {
			return nil, fmt.Errorf("%w: kolom %s berulang", ErrInvalid, key)
		}
		cols[key] = i
	}
	required := []string{"tanggal", "referensi", "nominal", "kanal"}
	if kind == "mutations" {
		required = append(required, "keterangan", "arah")
	} else {
		required = append(required, "produk", "qty", "biaya_admin")
	}
	for _, key := range required {
		if _, ok := cols[key]; !ok {
			return nil, fmt.Errorf("%w: kolom %s wajib ada", ErrInvalid, key)
		}
	}
	out := []ImportRow{}
	for {
		record, readErr := r.Read()
		if errors.Is(readErr, io.EOF) {
			break
		}
		if len(out) >= 2000 {
			return nil, fmt.Errorf("%w: maksimal 2000 baris per impor", ErrInvalid)
		}
		row := ImportRow{Status: "valid"}
		if len(record) > 0 {
			row.Line, _ = r.FieldPos(0)
		}
		if row.Line == 0 {
			row.Line = len(out) + 2
		}
		if readErr != nil {
			row.Status = "invalid"
			row.Message = "Format CSV tidak valid"
			out = append(out, row)
			continue
		}
		get := func(key string) string {
			i, ok := cols[key]
			if !ok || i >= len(record) {
				return ""
			}
			return strings.TrimSpace(record[i])
		}
		row.Date = get("tanggal")
		row.Reference = get("referensi")
		row.Channel = normalizedSource(get("kanal"))
		row.Description = get("keterangan")
		row.ItemName = get("produk")
		var problems []string
		if len(record) != len(header) {
			problems = append(problems, "Jumlah kolom tidak sesuai header")
		}
		if validateDate(row.Date) != nil {
			problems = append(problems, "Tanggal harus YYYY-MM-DD yang valid")
		}
		if row.Reference == "" || len(row.Reference) > 120 {
			problems = append(problems, "Referensi wajib diisi, maksimal 120 karakter")
		}
		if row.Channel == "" || len(row.Channel) > 80 {
			problems = append(problems, "Kanal wajib diisi, maksimal 80 karakter")
		}
		for _, v := range []string{row.Reference, row.Channel, row.Description, row.ItemName} {
			if strings.IndexFunc(v, unicode.IsControl) >= 0 {
				problems = append(problems, "Karakter kontrol tidak diizinkan")
				break
			}
		}
		var ok bool
		row.Amount, ok = csvInteger(get("nominal"), false)
		if !ok {
			problems = append(problems, "Nominal harus rupiah bulat positif")
		}
		if kind == "mutations" {
			if row.Description == "" || len(row.Description) > 500 {
				problems = append(problems, "Keterangan wajib diisi, maksimal 500 karakter")
			}
			switch normalizedSource(get("arah")) {
			case "in", "masuk":
				row.Direction = "in"
			case "out", "keluar":
				row.Direction = "out"
			default:
				problems = append(problems, "Arah harus in/masuk atau out/keluar")
			}
			row.key = sourceKey(row.Channel, normalizedSource(row.Reference), row.Direction)
		} else {
			if row.ItemName == "" || len(row.ItemName) > 120 {
				problems = append(problems, "Produk wajib diisi, maksimal 120 karakter")
			}
			row.Qty, ok = csvInteger(get("qty"), false)
			if !ok {
				problems = append(problems, "Qty harus bilangan bulat positif")
			}
			row.Fee, ok = csvInteger(get("biaya_admin"), true)
			if !ok || row.Fee >= row.Amount {
				problems = append(problems, "Biaya admin harus angka ≥ 0 dan lebih kecil dari nominal")
			}
			row.key = sourceKey(row.Channel, normalizedSource(row.Reference), normalizedSource(row.ItemName))
		}
		if len(problems) > 0 {
			row.Status = "invalid"
			row.Message = strings.Join(problems, ". ")
		}
		out = append(out, row)
	}
	if len(out) == 0 {
		return nil, fmt.Errorf("%w: CSV tidak memiliki baris data", ErrInvalid)
	}
	return out, nil
}

// ImportBookkeepingCSV memeriksa ulang sumber di database saat konfirmasi.
func (s *Service) ImportBookkeepingCSV(businessID int64, kind, input string, commit bool) (ImportResult, error) {
	rows, err := parseBookkeepingCSV(kind, input)
	if err != nil {
		return ImportResult{}, err
	}
	result := ImportResult{Rows: rows}
	tx, err := s.Store.DB.Begin()
	if err != nil {
		return ImportResult{}, err
	}
	defer tx.Rollback()
	table := "bank_mutations"
	if kind == "sales" {
		table = "sales_records"
	}
	seen := map[string]bool{}
	for i := range result.Rows {
		row := &result.Rows[i]
		if row.Status == "invalid" {
			result.Invalid++
			if commit {
				result.Failed++
			}
			continue
		}
		var exists int
		if err = tx.QueryRow(`SELECT count(*) FROM `+table+` WHERE business_id=? AND source_key=?`, businessID, row.key).Scan(&exists); err != nil {
			return ImportResult{}, err
		}
		if exists > 0 || seen[row.key] {
			row.Status = "duplicate"
			row.Message = "Identitas sumber sudah ada atau berulang dalam CSV"
			result.Duplicates++
			if commit {
				result.Skipped++
			}
			continue
		}
		seen[row.key] = true
		result.Valid++
		if !commit {
			continue
		}
		if kind == "mutations" {
			_, err = tx.Exec(`INSERT INTO bank_mutations(business_id,source_key,tx_date,description,reference,amount,direction,channel)
				VALUES(?,?,?,?,?,?,?,?)`, businessID, row.key, row.Date, row.Description, row.Reference, row.Amount, row.Direction, row.Channel)
		} else {
			_, err = tx.Exec(`INSERT INTO sales_records(business_id,source_key,tx_date,reference,item_name,qty,amount,fee,channel)
				VALUES(?,?,?,?,?,?,?,?,?)`, businessID, row.key, row.Date, row.Reference, row.ItemName, row.Qty, row.Amount, row.Fee, row.Channel)
		}
		if err != nil {
			row.Status = "failed"
			row.Message = "Baris gagal disimpan"
			result.Failed++
			continue
		}
		row.Status = "imported"
		result.Imported++
	}
	if commit {
		if err = tx.Commit(); err != nil {
			return ImportResult{}, err
		}
	}
	return result, nil
}
