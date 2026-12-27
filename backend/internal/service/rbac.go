package service

import (
	"fmt"
	"strings"

	"sellora/api/internal/models"
)

// requireVerified memblokir fitur auto-post untuk usaha yang belum VERIFIED.
func (s *Service) requireVerified(businessID int64) error {
	business, err := s.GetBusiness(businessID)
	if err != nil {
		return err
	}
	if business.VerificationStatus != models.VerificationVerified {
		return fmt.Errorf("%w: usaha berstatus %s, fitur auto-post terkunci sampai diverifikasi admin",
			ErrForbidden, business.VerificationStatus)
	}
	return nil
}

// SetVerification mengubah status verifikasi usaha dan mencatat audit log.
func (s *Service) SetVerification(businessID int64, status, actor, reason string) (models.Business, error) {
	switch status {
	case models.VerificationPending, models.VerificationVerified, models.VerificationRejected, models.VerificationSuspended:
	default:
		return models.Business{}, fmt.Errorf("%w: status verifikasi tidak dikenal", ErrInvalid)
	}
	business, err := s.GetBusiness(businessID)
	if err != nil {
		return models.Business{}, err
	}
	verifiedAt, verifiedBy, note := business.VerifiedAt, business.VerifiedBy, ""
	switch status {
	case models.VerificationVerified:
		verifiedAt, verifiedBy = now(), actor
	case models.VerificationRejected:
		reason = strings.TrimSpace(reason)
		if reason == "" {
			return models.Business{}, fmt.Errorf("%w: alasan penolakan wajib diisi", ErrInvalid)
		}
		verifiedAt, verifiedBy = "", actor
		note = reason
	default:
		note = strings.TrimSpace(reason)
	}
	_, err = s.Store.DB.Exec(`UPDATE businesses SET verification_status = ?, verified_at = ?, verified_by = ?,
		rejection_reason = ?, updated_at = ? WHERE id = ?`, status, verifiedAt, verifiedBy, note, now(), businessID)
	if err != nil {
		return models.Business{}, err
	}
	action := map[string]string{
		models.VerificationVerified:  "verify_umkm",
		models.VerificationRejected:  "reject_umkm",
		models.VerificationSuspended: "suspend_umkm",
		models.VerificationPending:   "reopen_umkm",
	}[status]
	if err := s.Audit(actor, action, "business", businessID, business.Name, note); err != nil {
		return models.Business{}, err
	}
	return s.GetBusiness(businessID)
}

// ResubmitVerification dipakai pemilik usaha setelah ditolak: status kembali PENDING.
func (s *Service) ResubmitVerification(businessID int64, actor string) (models.Business, error) {
	business, err := s.GetBusiness(businessID)
	if err != nil {
		return models.Business{}, err
	}
	if business.VerificationStatus == models.VerificationVerified {
		return models.Business{}, fmt.Errorf("%w: usaha sudah terverifikasi", ErrInvalid)
	}
	if business.VerificationStatus == models.VerificationSuspended {
		return models.Business{}, fmt.Errorf("%w: usaha sedang disuspend admin", ErrInvalid)
	}
	_, err = s.Store.DB.Exec(`UPDATE businesses SET verification_status = ?, rejection_reason = '', updated_at = ? WHERE id = ?`,
		models.VerificationPending, now(), businessID)
	if err != nil {
		return models.Business{}, err
	}
	if err := s.Audit(actor, "resubmit_umkm", "business", businessID, business.Name, "pengajuan ulang oleh pemilik"); err != nil {
		return models.Business{}, err
	}
	return s.GetBusiness(businessID)
}

// Audit mencatat satu aksi pengelola platform.
func (s *Service) Audit(actor, action, targetType string, targetID int64, targetName, note string) error {
	// admin_id = username platform_admins (tabel akun platform pakai username sebagai PK).
	adminID := ""
	_ = s.Store.DB.QueryRow(`SELECT username FROM platform_admins WHERE name = ? LIMIT 1`, actor).Scan(&adminID)
	_, err := s.Store.DB.Exec(`INSERT INTO admin_audit_logs
		(admin_id, actor, action, target_type, target_id, target_name, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		adminID, actor, action, targetType, targetID, targetName, note, now())
	return err
}

// ListAuditLogs mengembalikan riwayat aksi admin terbaru.
func (s *Service) ListAuditLogs(limit int) ([]models.AdminAuditLog, error) {
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	rows, err := s.Store.DB.Query(`SELECT id, admin_id, actor, action, target_type, target_id, target_name, note, created_at
		FROM admin_audit_logs ORDER BY id DESC LIMIT ?`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []models.AdminAuditLog{}
	for rows.Next() {
		var l models.AdminAuditLog
		if err := rows.Scan(&l.ID, &l.AdminID, &l.Actor, &l.Action, &l.TargetType, &l.TargetID, &l.TargetName, &l.Note, &l.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, l)
	}
	return out, rows.Err()
}

// SuperOverview adalah angka ringkasan platform untuk Super Admin.
type SuperOverview struct {
	TotalBusinesses  int `json:"total_businesses"`
	Pending          int `json:"pending"`
	Verified         int `json:"verified"`
	Rejected         int `json:"rejected"`
	Suspended        int `json:"suspended"`
	TotalMenus       int `json:"total_menus"`
	TotalPosts       int `json:"total_posts"`
	PostsThisMonth   int `json:"posts_this_month"`
	PostedThisMonth  int `json:"posted_this_month"`
	PostedTotal      int `json:"posted_total"`
	// Ringkasan antrean auto-post (Tahap 8).
	Publish PublishQueue `json:"publish"`
	// Ringkasan WhatsApp companion (Tahap 9).
	WhatsApp WASummary `json:"whatsapp"`
}

// SuperOverview menghitung statistik platform.
func (s *Service) SuperOverview() (SuperOverview, error) {
	var o SuperOverview
	count := func(query string, args ...any) (int, error) {
		var n int
		err := s.Store.DB.QueryRow(query, args...).Scan(&n)
		return n, err
	}
	steps := []struct {
		dest *int
		q    string
		args []any
	}{
		{&o.TotalBusinesses, `SELECT COUNT(*) FROM businesses`, nil},
		{&o.Pending, `SELECT COUNT(*) FROM businesses WHERE verification_status = 'pending'`, nil},
		{&o.Verified, `SELECT COUNT(*) FROM businesses WHERE verification_status = 'verified'`, nil},
		{&o.Rejected, `SELECT COUNT(*) FROM businesses WHERE verification_status = 'rejected'`, nil},
		{&o.Suspended, `SELECT COUNT(*) FROM businesses WHERE verification_status = 'suspended'`, nil},
		{&o.TotalMenus, `SELECT COUNT(*) FROM products`, nil},
		{&o.TotalPosts, `SELECT COUNT(*) FROM content_posts`, nil},
		{&o.PostsThisMonth, `SELECT COUNT(*) FROM content_posts WHERE substr(created_at, 1, 7) = ?`, []any{thisMonth()}},
		{&o.PostedThisMonth, `SELECT COUNT(*) FROM content_posts WHERE status = 'posted' AND substr(updated_at, 1, 7) = ?`, []any{thisMonth()}},
		{&o.PostedTotal, `SELECT COUNT(*) FROM content_posts WHERE status = 'posted'`, nil},
	}
	for _, st := range steps {
		n, err := count(st.q, st.args...)
		if err != nil {
			return o, err
		}
		*st.dest = n
	}
	q, err := s.PublishQueueSummary()
	if err != nil {
		return o, err
	}
	o.Publish = q
	o.WhatsApp = s.WASummary()
	return o, nil
}

// SuperBusinessRow adalah baris pendaftar UMKM di panel Super Admin.
type SuperBusinessRow struct {
	models.Business
	MenuCount int `json:"menu_count"`
	PostCount int `json:"post_count"`
}

// SuperBusinesses menampilkan pendaftar UMKM dengan filter status + pencarian nama/slug/kota.
func (s *Service) SuperBusinesses(status, q string) ([]SuperBusinessRow, error) {
	query := `SELECT ` + businessColumns + `,
		(SELECT COUNT(*) FROM products p WHERE p.business_id = businesses.id) AS menu_count,
		(SELECT COUNT(*) FROM content_posts cp WHERE cp.business_id = businesses.id) AS post_count
		FROM businesses WHERE 1 = 1`
	args := []any{}
	if v := strings.TrimSpace(status); v != "" {
		query += ` AND verification_status = ?`
		args = append(args, v)
	}
	if v := strings.TrimSpace(q); v != "" {
		like := "%" + strings.ToLower(v) + "%"
		query += ` AND (LOWER(name) LIKE ? OR LOWER(slug) LIKE ? OR LOWER(city) LIKE ?)`
		args = append(args, like, like, like)
	}
	query += ` ORDER BY CASE verification_status WHEN 'pending' THEN 0 ELSE 1 END, updated_at DESC`

	rows, err := s.Store.DB.Query(query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []SuperBusinessRow{}
	for rows.Next() {
		var row SuperBusinessRow
		var show int
		err := rows.Scan(&row.ID, &row.Name, &row.Category, &row.City, &row.Description, &row.Tone,
			&row.WhatsApp, &row.Slug, &row.Address, &row.OpenHours, &row.BrandColor, &row.LogoPath,
			&show, &row.VerificationStatus, &row.VerifiedAt, &row.VerifiedBy, &row.RejectionReason,
			&row.CreatedAt, &row.UpdatedAt, &row.MenuCount, &row.PostCount)
		if err != nil {
			return nil, err
		}
		row.IsDirectoryVisible = show != 0
		row.LogoURL = s.mediaURL(row.LogoPath)
		out = append(out, row)
	}
	return out, rows.Err()
}

// SuperPosts menampilkan postingan tayang terbaru untuk moderasi.
func (s *Service) SuperPosts(limit int) ([]models.Post, error) {
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	rows, err := s.Store.DB.Query(`SELECT `+postColumns+` FROM content_posts
		WHERE status = ? ORDER BY updated_at DESC LIMIT ?`, models.StatusPosted, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []models.Post{}
	for rows.Next() {
		p, err := s.scanPost(rows)
		if err != nil {
			rows.Close()
			return nil, err
		}
		out = append(out, p)
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return nil, err
	}
	// Tutup rows dulu: query nama usaha di dalam loop bikin deadlock di SQLite.
	rows.Close()
	for i := range out {
		if b, err := s.GetBusiness(out[i].BusinessID); err == nil {
			out[i].BusinessName = b.Name
			out[i].BusinessSlug = b.Slug
		}
	}
	return out, nil
}

// HidePostFromDirectory menyembunyikan konten dari direktori publik (moderasi).
func (s *Service) HidePostFromDirectory(postID int64, actor, note string) (models.Post, error) {
	post, err := s.GetPost(postID)
	if err != nil {
		return models.Post{}, err
	}
	if _, err := s.Store.DB.Exec(`UPDATE content_posts SET show_on_directory = 0, hidden_from_directory = 1, updated_at = ? WHERE id = ?`, now(), postID); err != nil {
		return models.Post{}, err
	}
	if err := s.Audit(actor, "hide_post", "post", postID, post.Hook, strings.TrimSpace(note)); err != nil {
		return models.Post{}, err
	}
	return s.GetPost(postID)
}
