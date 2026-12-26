package service

import (
	"errors"
	"fmt"
	"strings"

	"sellora/api/internal/ai"
	"sellora/api/internal/models"
)

// ErrQuota dipakai kalau kuota generate AI bulanan UMKM habis (HTTP 429).
var ErrQuota = errors.New("kuota generate AI habis")

// AIQuotaInfo mengembalikan (terpakai bulan ini, batas, sisa).
func (s *Service) AIQuotaInfo(businessID int64) (used, quota, left int) {
	quota = s.AI.monthlyQuota()
	if quota <= 0 {
		quota = 30
	}
	_ = s.Store.DB.QueryRow(`SELECT COUNT(*) FROM ai_usage_logs
		WHERE business_id = ? AND ok = 1 AND substr(created_at, 1, 7) = ?`, businessID, thisMonth()).Scan(&used)
	left = quota - used
	if left < 0 {
		left = 0
	}
	return used, quota, left
}

// checkAIQuota menolak generate kalau sisa kuota bulan ini tidak cukup.
func (s *Service) checkAIQuota(businessID int64, need int) error {
	_, quota, left := s.AIQuotaInfo(businessID)
	if need > left {
		return fmt.Errorf("%w: sisa %d dari %d generate bulan ini", ErrQuota, left, quota)
	}
	return nil
}

// logAIUsage mencatat tiap panggilan AI (sukses maupun gagal) untuk kuota bulanan.
func (s *Service) logAIUsage(businessID int64, action string, ok bool, note string) {
	flag := 0
	if ok {
		flag = 1
	}
	if _, err := s.Store.DB.Exec(`INSERT INTO ai_usage_logs (business_id, action, mode, ok, note, created_at)
		VALUES (?, ?, ?, ?, ?, ?)`, businessID, action, s.AI.Mode(), flag, truncate(note, 200), now()); err != nil {
		s.Logger.Printf("catat pemakaian AI gagal: %v", err)
	}
}

func truncate(text string, max int) string {
	if len(text) <= max {
		return text
	}
	return text[:max]
}

func productRefs(products []models.Product) []ai.ProductRef {
	out := make([]ai.ProductRef, 0, len(products))
	for _, p := range products {
		out = append(out, ai.ProductRef{ID: p.ID, Name: p.Name, Price: p.Price, Description: p.Description, Promo: false})
	}
	return out
}

// rupiahText memformat harga jadi "Rp18.000" untuk teks poster.
func rupiahText(price int) string {
	if price <= 0 {
		return ""
	}
	raw := fmt.Sprintf("%d", price)
	var out []byte
	for i, c := range raw {
		if i > 0 && (len(raw)-i)%3 == 0 {
			out = append(out, '.')
		}
		out = append(out, byte(c))
	}
	return "Rp" + string(out)
}

var _ = strings.TrimSpace
