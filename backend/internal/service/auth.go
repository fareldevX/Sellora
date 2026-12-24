package service

import (
	"crypto/sha256"
	"crypto/subtle"
	"database/sql"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"

	"sellora/api/internal/models"
)

// hashPassword menyimpan password sebagai "sha256$<salt>$<hex>".
// ponytail: sha256+salt cukup untuk login MVP; ganti ke argon2/bcrypt kalau sudah publik.
func hashPassword(password string) string {
	salt := randomName()[:16]
	sum := sha256.Sum256([]byte(salt + ":" + password))
	return "sha256$" + salt + "$" + hex.EncodeToString(sum[:])
}

func verifyPassword(stored, password string) bool {
	parts := strings.Split(stored, "$")
	if len(parts) != 3 || parts[0] != "sha256" {
		return false
	}
	sum := sha256.Sum256([]byte(parts[1] + ":" + password))
	return subtle.ConstantTimeCompare([]byte(hex.EncodeToString(sum[:])), []byte(parts[2])) == 1
}

// SetPassword mengisi password login admin untuk satu usaha.
func (s *Service) SetPassword(businessID int64, password string) error {
	if strings.TrimSpace(password) == "" {
		return fmt.Errorf("%w: password wajib diisi", ErrInvalid)
	}
	_, err := s.Store.DB.Exec(`UPDATE businesses SET password_hash = ?, updated_at = ? WHERE id = ?`,
		hashPassword(password), now(), businessID)
	return err
}

// Login memeriksa slug + password lalu membuat token sesi.
func (s *Service) Login(slug, password string) (string, models.Business, error) {
	slug = slugify(slug)
	if slug == "" || strings.TrimSpace(password) == "" {
		return "", models.Business{}, fmt.Errorf("%w: slug dan password wajib diisi", ErrInvalid)
	}
	var id int64
	var hash string
	err := s.Store.DB.QueryRow(`SELECT id, password_hash FROM businesses WHERE slug = ?`, slug).Scan(&id, &hash)
	if errors.Is(err, sql.ErrNoRows) {
		return "", models.Business{}, fmt.Errorf("%w: usaha dengan slug %q tidak ditemukan", ErrInvalid, slug)
	}
	if err != nil {
		return "", models.Business{}, err
	}
	if !verifyPassword(hash, password) {
		return "", models.Business{}, fmt.Errorf("%w: password salah", ErrInvalid)
	}

	token := randomName() + randomName()
	if _, err := s.Store.DB.Exec(`INSERT INTO sessions (token, business_id, created_at) VALUES (?, ?, ?)`,
		token, id, now()); err != nil {
		return "", models.Business{}, err
	}
	business, err := s.GetBusiness(id)
	if err != nil {
		return "", models.Business{}, err
	}
	return token, business, nil
}

// BusinessByToken mengembalikan usaha pemilik token sesi.
func (s *Service) BusinessByToken(token string) (models.Business, error) {
	token = strings.TrimSpace(token)
	if token == "" {
		return models.Business{}, fmt.Errorf("%w: token kosong", ErrInvalid)
	}
	var businessID int64
	err := s.Store.DB.QueryRow(`SELECT business_id FROM sessions WHERE token = ?`, token).Scan(&businessID)
	if errors.Is(err, sql.ErrNoRows) {
		return models.Business{}, fmt.Errorf("%w: sesi tidak valid, silakan login lagi", ErrInvalid)
	}
	if err != nil {
		return models.Business{}, err
	}
	return s.GetBusiness(businessID)
}

// Logout menghapus token sesi.
func (s *Service) Logout(token string) error {
	_, err := s.Store.DB.Exec(`DELETE FROM sessions WHERE token = ?`, strings.TrimSpace(token))
	return err
}
