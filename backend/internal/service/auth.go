package service

import (
	"crypto/sha256"
	"crypto/subtle"
	"database/sql"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"time"

	"golang.org/x/crypto/bcrypt"

	"sellora/api/internal/models"
)

// Akun Super Admin bawaan (dibuat idempoten saat start kalau belum ada akun platform).
const (
	SuperAdminUser     = "admin"
	SuperAdminPassword = "admin123"
)

// Session adalah hasil login: token + role + identitas.
type Session struct {
	Token      string `json:"token"`
	Role       string `json:"role"`
	Name       string `json:"name"`
	BusinessID int64  `json:"business_id,omitempty"`
}

// hashPassword menyimpan password sebagai "bcrypt$<hash bcrypt>".
// Hash format lama (sha256$salt$hex) masih diterima verifikasi dan di-rehash
// otomatis saat login berhasil.
func hashPassword(password string) string {
	if h, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost); err == nil {
		return "bcrypt$" + string(h)
	}
	return legacyHashPassword(password)
}

// legacyHashPassword: format lama "sha256$<salt>$<hex>" (hanya untuk password >72 byte).
func legacyHashPassword(password string) string {
	salt := randomName()[:16]
	sum := sha256.Sum256([]byte(salt + ":" + password))
	return "sha256$" + salt + "$" + hex.EncodeToString(sum[:])
}

func verifyPassword(stored, password string) bool {
	if strings.HasPrefix(stored, "bcrypt$") {
		return bcrypt.CompareHashAndPassword([]byte(strings.TrimPrefix(stored, "bcrypt$")), []byte(password)) == nil
	}
	parts := strings.Split(stored, "$")
	if len(parts) != 3 || parts[0] != "sha256" {
		return false
	}
	sum := sha256.Sum256([]byte(parts[1] + ":" + password))
	return subtle.ConstantTimeCompare([]byte(hex.EncodeToString(sum[:])), []byte(parts[2])) == 1
}

func needsRehash(stored string) bool { return !strings.HasPrefix(stored, "bcrypt$") }

// SetPassword mengisi password login admin untuk satu usaha.
func (s *Service) SetPassword(businessID int64, password string) error {
	if strings.TrimSpace(password) == "" {
		return fmt.Errorf("%w: password wajib diisi", ErrInvalid)
	}
	_, err := s.Store.DB.Exec(`UPDATE businesses SET password_hash = ?, updated_at = ? WHERE id = ?`,
		hashPassword(password), now(), businessID)
	return err
}

// EnsureSuperAdmin membuat akun Super Admin bawaan kalau tabel platform_admins kosong.
func (s *Service) EnsureSuperAdmin() error {
	var count int
	if err := s.Store.DB.QueryRow(`SELECT COUNT(*) FROM platform_admins`).Scan(&count); err != nil {
		return err
	}
	if count > 0 {
		return nil
	}
	_, err := s.Store.DB.Exec(`INSERT INTO platform_admins (username, name, password_hash, created_at) VALUES (?, ?, ?, ?)`,
		SuperAdminUser, "Super Admin", hashPassword(SuperAdminPassword), now())
	return err
}

// Login memeriksa akun usaha (slug) atau akun platform (username) lalu membuat token sesi.
// Mengembalikan session + business (nil untuk Super Admin).
func (s *Service) Login(identifier, password string) (Session, *models.Business, error) {
	ident := strings.TrimSpace(identifier)
	if ident == "" || strings.TrimSpace(password) == "" {
		return Session{}, nil, fmt.Errorf("%w: slug dan password wajib diisi", ErrInvalid)
	}

	// 1) coba sebagai pemilik usaha (berdasarkan slug)
	var id int64
	var hash string
	err := s.Store.DB.QueryRow(`SELECT id, password_hash FROM businesses WHERE slug = ?`, slugify(ident)).Scan(&id, &hash)
	if err == nil {
		if !verifyPassword(hash, password) {
			return Session{}, nil, fmt.Errorf("%w: kredensial salah", ErrInvalid)
		}
		if needsRehash(hash) {
			_, _ = s.Store.DB.Exec(`UPDATE businesses SET password_hash = ?, updated_at = ? WHERE id = ?`, hashPassword(password), now(), id)
		}
		business, err := s.GetBusiness(id)
		if err != nil {
			return Session{}, nil, err
		}
		session, err := s.newSession(models.RoleOwner, id, "admin:"+business.Name)
		if err != nil {
			return Session{}, nil, err
		}
		return session, &business, nil
	}
	if !errors.Is(err, sql.ErrNoRows) {
		return Session{}, nil, err
	}

	// 2) coba sebagai akun platform (Super Admin)
	var name, adminHash string
	err = s.Store.DB.QueryRow(`SELECT name, password_hash FROM platform_admins WHERE username = ?`,
		strings.ToLower(ident)).Scan(&name, &adminHash)
	if errors.Is(err, sql.ErrNoRows) {
		return Session{}, nil, fmt.Errorf("%w: kredensial salah", ErrInvalid)
	}
	if err != nil {
		return Session{}, nil, err
	}
	if !verifyPassword(adminHash, password) {
		return Session{}, nil, fmt.Errorf("%w: kredensial salah", ErrInvalid)
	}
	if needsRehash(adminHash) {
		_, _ = s.Store.DB.Exec(`UPDATE platform_admins SET password_hash = ? WHERE username = ?`, hashPassword(password), strings.ToLower(ident))
	}
	session, err := s.newSession(models.RoleSuperAdmin, 0, name)
	if err != nil {
		return Session{}, nil, err
	}
	return session, nil, nil
}

func (s *Service) newSession(role string, businessID int64, actorName string) (Session, error) {
	token := randomName() + randomName()
	var biz any
	if businessID > 0 {
		biz = businessID
	}
	ts := time.Now().UTC()
	expires := ts.Add(sessionTTL).Format(time.RFC3339)
	// Rotasi: login baru membatalkan sesi lama milik akun yang sama.
	if businessID > 0 {
		_, _ = s.Store.DB.Exec(`DELETE FROM sessions WHERE business_id = ? AND role = ?`, businessID, role)
	} else {
		_, _ = s.Store.DB.Exec(`DELETE FROM sessions WHERE business_id IS NULL AND role = ?`, role)
	}
	_, _ = s.Store.DB.Exec(`DELETE FROM sessions WHERE expires_at != '' AND expires_at < ?`, ts.Format(time.RFC3339))
	if _, err := s.Store.DB.Exec(`INSERT INTO sessions (token, business_id, role, actor_name, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
		token, biz, role, actorName, expires, ts.Format(time.RFC3339)); err != nil {
		return Session{}, err
	}
	return Session{Token: token, Role: role, Name: actorName, BusinessID: businessID}, nil
}

// Register mendaftarkan usaha baru (status PENDING) lalu langsung membuat sesi pemiliknya.
func (s *Service) Register(name, slug, password string) (Session, models.Business, error) {
	if strings.TrimSpace(password) == "" {
		return Session{}, models.Business{}, fmt.Errorf("%w: password wajib diisi", ErrInvalid)
	}
	slug = slugify(slug)
	if slug == "" {
		slug = slugify(name)
	}
	if slug == "" {
		return Session{}, models.Business{}, fmt.Errorf("%w: nama usaha wajib diisi", ErrInvalid)
	}
	var exists int
	if err := s.Store.DB.QueryRow(`SELECT COUNT(*) FROM businesses WHERE slug = ?`, slug).Scan(&exists); err != nil {
		return Session{}, models.Business{}, err
	}
	if exists > 0 {
		return Session{}, models.Business{}, fmt.Errorf("%w: slug %q sudah dipakai", ErrInvalid, slug)
	}
	business, err := s.CreateBusiness(models.Business{Name: name, Slug: slug})
	if err != nil {
		return Session{}, models.Business{}, err
	}
	if err := s.SetPassword(business.ID, password); err != nil {
		return Session{}, models.Business{}, err
	}
	business, err = s.GetBusiness(business.ID)
	if err != nil {
		return Session{}, models.Business{}, err
	}
	session, err := s.newSession(models.RoleOwner, business.ID, "admin:"+business.Name)
	if err != nil {
		return Session{}, models.Business{}, err
	}
	return session, business, nil
}

// SessionByToken mengembalikan sesi pemilik token (role + business id).
func (s *Service) SessionByToken(token string) (Session, error) {
	token = strings.TrimSpace(token)
	if token == "" {
		return Session{}, fmt.Errorf("%w: token kosong", ErrInvalid)
	}
	var sess Session
	var businessID sql.NullInt64
	var expiresAt string
	err := s.Store.DB.QueryRow(`SELECT token, business_id, role, actor_name, expires_at FROM sessions WHERE token = ?`, token).
		Scan(&sess.Token, &businessID, &sess.Role, &sess.Name, &expiresAt)
	if errors.Is(err, sql.ErrNoRows) {
		return Session{}, fmt.Errorf("%w: sesi tidak valid, silakan login lagi", ErrInvalid)
	}
	if err != nil {
		return Session{}, err
	}
	// Sesi tanpa expires_at (data lama) atau lewat waktu dianggap kedaluwarsa.
	if t, perr := time.Parse(time.RFC3339, expiresAt); perr != nil || !t.After(time.Now()) {
		_, _ = s.Store.DB.Exec(`DELETE FROM sessions WHERE token = ?`, token)
		return Session{}, fmt.Errorf("%w: sesi kedaluwarsa, silakan login lagi", ErrInvalid)
	}
	sess.BusinessID = businessID.Int64
	return sess, nil
}

// sessionTTL: umur sesi login. ponytail: 7 hari tetap, belum sliding renewal.
const sessionTTL = 7 * 24 * time.Hour

// PruneSessions menghapus sesi kedaluwarsa (dipanggil worker tiap tick).
func (s *Service) PruneSessions() error {
	_, err := s.Store.DB.Exec(`DELETE FROM sessions WHERE expires_at = '' OR expires_at < ?`, now())
	return err
}

// BusinessByToken mengembalikan usaha pemilik token sesi (hanya untuk role UMKM_OWNER).
func (s *Service) BusinessByToken(token string) (models.Business, error) {
	session, err := s.SessionByToken(token)
	if err != nil {
		return models.Business{}, err
	}
	if session.Role != models.RoleOwner || session.BusinessID == 0 {
		return models.Business{}, fmt.Errorf("%w: sesi bukan milik akun UMKM", ErrForbidden)
	}
	return s.GetBusiness(session.BusinessID)
}

// Logout menghapus token sesi.
func (s *Service) Logout(token string) error {
	_, err := s.Store.DB.Exec(`DELETE FROM sessions WHERE token = ?`, strings.TrimSpace(token))
	return err
}
