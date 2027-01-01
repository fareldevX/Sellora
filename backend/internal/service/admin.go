package service

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"sellora/api/internal/ai"
	"sellora/api/internal/models"
)

// Overview adalah ringkasan untuk halaman /dashboard.
type Overview struct {
	TotalMenus     int                    `json:"total_menus"`
	AvailableMenus int                    `json:"available_menus"`
	MenusWithPhoto int                    `json:"menus_with_photo"`
	DraftCount     int                    `json:"draft_count"`
	TodaySchedule  int                    `json:"today_schedule"`
	PostedCount    int                    `json:"posted_count"`
	Accounts       []models.SocialAccount `json:"accounts"`
	Driver         string                 `json:"social_driver"`
	AIUsed         int                    `json:"ai_used"`
	AIQuota        int                    `json:"ai_quota"`
	AILeft         int                    `json:"ai_left"`
	AIMode         string                 `json:"ai_mode"`
}

func (s *Service) Overview(businessID int64) (Overview, error) {
	if _, err := s.GetBusiness(businessID); err != nil {
		return Overview{}, err
	}
	out := Overview{Accounts: []models.SocialAccount{}, Driver: s.Cfg.SocialDriver, AIMode: s.AI.Mode()}
	out.AIUsed, out.AIQuota, out.AILeft = s.AIQuotaInfo(businessID)
	_ = s.Store.DB.QueryRow(`SELECT COUNT(*), COALESCE(SUM(available), 0) FROM products WHERE business_id = ?`,
		businessID).Scan(&out.TotalMenus, &out.AvailableMenus)
	_ = s.Store.DB.QueryRow(`SELECT COUNT(*) FROM products WHERE business_id = ? AND photo_path != ''`,
		businessID).Scan(&out.MenusWithPhoto)
	_ = s.Store.DB.QueryRow(`SELECT COUNT(*) FROM content_posts WHERE business_id = ? AND status = ?`,
		businessID, models.StatusDraft).Scan(&out.DraftCount)
	_ = s.Store.DB.QueryRow(`SELECT COUNT(*) FROM content_posts WHERE business_id = ? AND status = ?`,
		businessID, models.StatusPosted).Scan(&out.PostedCount)

	// Jadwal hari ini: scheduled_at jatuh di tanggal hari ini (WIB).
	jakarta := jakartaZone()
	nowLocal := time.Now().In(jakarta)
	start := time.Date(nowLocal.Year(), nowLocal.Month(), nowLocal.Day(), 0, 0, 0, 0, jakarta).UTC()
	end := start.AddDate(0, 0, 1)
	_ = s.Store.DB.QueryRow(`SELECT COUNT(*) FROM content_posts WHERE business_id = ?
		AND scheduled_at >= ? AND scheduled_at < ?`, businessID, start.Format(time.RFC3339), end.Format(time.RFC3339)).
		Scan(&out.TodaySchedule)

	accounts, err := s.ListSocialAccounts(businessID)
	if err != nil {
		return Overview{}, err
	}
	out.Accounts = accounts
	return out, nil
}

// ListSocialAccounts mengembalikan akun medsos milik satu usaha.
func (s *Service) ListSocialAccounts(businessID int64) ([]models.SocialAccount, error) {
	rows, err := s.Store.DB.Query(`SELECT `+accountColumns+` FROM social_accounts
		WHERE business_id = ? ORDER BY platform`, businessID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []models.SocialAccount{}
	for rows.Next() {
		a, err := s.scanAccount(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, a)
	}
	return out, rows.Err()
}

// DeleteSocialAccount mencabut akun medsos milik satu usaha (id usaha lain -> ErrNotFound).
func (s *Service) DeleteSocialAccount(businessID, id int64) error {
	res, err := s.Store.DB.Exec(`DELETE FROM social_accounts WHERE id = ? AND business_id = ?`, id, businessID)
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return ErrNotFound
	}
	return nil
}

// GenerateFromProduct membuat 1 draf konten (AI + poster) dari satu menu.
func (s *Service) GenerateFromProduct(ctx context.Context, businessID, productID int64, actor string) (models.Post, error) {
	return s.generateFromProduct(ctx, businessID, productID, actor, "")
}

func (s *Service) generateFromProduct(ctx context.Context, businessID, productID int64, actor, promotionDay string) (models.Post, error) {
	if err := s.requireVerified(businessID); err != nil {
		return models.Post{}, err
	}
	business, err := s.GetBusiness(businessID)
	if err != nil {
		return models.Post{}, err
	}
	product, err := s.GetProduct(productID)
	if err != nil {
		return models.Post{}, err
	}
	if product.BusinessID != businessID {
		return models.Post{}, ErrNotFound
	}
	if !product.Available || product.ReviewStatus != "approved" {
		return models.Post{}, fmt.Errorf("%w: menu belum tersedia untuk promosi", ErrInvalid)
	}
	tpl, err := s.templateByCode("")
	if err != nil {
		return models.Post{}, err
	}

	var maxDay int
	_ = s.Store.DB.QueryRow(`SELECT COALESCE(MAX(day_index), 0) FROM content_posts WHERE business_id = ?`,
		businessID).Scan(&maxDay)
	dayIndex := maxDay%7 + 1

	if err := s.checkAIQuota(businessID, 1); err != nil {
		return models.Post{}, err
	}

	jakarta := jakartaZone()
	nowLocal := time.Now().In(jakarta)
	slotDay := nowLocal.AddDate(0, 0, dayIndex)

	draft, err := s.AI.Generate(ctx, ai.Request{
		BusinessName: business.Name,
		Category:     business.Category,
		City:         business.City,
		Tone:         business.Tone,
		Unique:       business.Description,
		Products:     productRefs([]models.Product{product}),
		Day:          slotDay,
		DayIndex:     dayIndex,
	})
	if err != nil {
		s.logAIUsage(businessID, "ideas", false, err.Error())
		return models.Post{}, err
	}
	slot, err := time.Parse("15:04", draft.PostTime)
	if err != nil {
		slot, _ = time.Parse("15:04", "11:30")
	}
	scheduledAt := time.Date(slotDay.Year(), slotDay.Month(), slotDay.Day(), slot.Hour(), slot.Minute(), 0, 0, jakarta).
		UTC().Format(time.RFC3339)
	ts := now()
	tx, err := s.Store.DB.Begin()
	if err != nil {
		return models.Post{}, err
	}
	defer tx.Rollback()
	res, err := tx.Exec(`INSERT INTO content_posts
		(business_id, product_id, template_id, platform, hook, caption, hashtags, local_moment, day_index,
		 post_time, content_type, visual_text, badge_text, scheduled_at, status, created_at, updated_at)
		VALUES (?, ?, ?, 'instagram', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		businessID, productID, tpl.ID, draft.Hook, draft.Caption, draft.Hashtags, draft.LocalMoment, dayIndex,
		draft.PostTime, draft.ContentType, draft.SubHeadline, draft.BadgeText, scheduledAt, models.StatusDraft, ts, ts)
	if err != nil {
		return models.Post{}, err
	}
	postID, err := res.LastInsertId()
	if err != nil {
		return models.Post{}, err
	}
	if promotionDay != "" {
		if _, err = tx.Exec(`UPDATE bookkeeping_promotion_requests SET post_id=? WHERE business_id=? AND product_id=? AND request_day=? AND post_id IS NULL`,
			postID, businessID, productID, promotionDay); err != nil {
			return models.Post{}, err
		}
	}
	if err = tx.Commit(); err != nil {
		return models.Post{}, err
	}
	post, err := s.GetPost(postID)
	if err != nil {
		return models.Post{}, err
	}
	rel, err := s.renderPoster(ctx, post, tpl)
	if err != nil {
		return models.Post{}, err
	}
	if err := s.updatePoster(postID, rel); err != nil {
		return models.Post{}, err
	}
	s.logAIUsage(businessID, "ideas", true, "ide dari menu: "+product.Name)
	if err := s.addLog(postID, actorOr(actor), "", models.StatusDraft, "ide dari menu: "+product.Name); err != nil {
		return models.Post{}, err
	}
	return s.GetPost(postID)
}

func jakartaZone() *time.Location {
	loc, err := time.LoadLocation("Asia/Jakarta")
	if err != nil {
		return time.FixedZone("WIB", 7*3600)
	}
	return loc
}

// ---------- profil usaha ----------

func (s *Service) UpdateBusiness(id int64, in models.Business) (models.Business, error) {
	current, err := s.GetBusiness(id)
	if err != nil {
		return models.Business{}, err
	}
	in.Name = strings.TrimSpace(in.Name)
	if in.Name == "" {
		in.Name = current.Name
	}
	if in.Tone == "" {
		in.Tone = current.Tone
	}
	if in.BrandColor == "" {
		in.BrandColor = current.BrandColor
	}
	slug := slugify(in.Slug)
	if slug == "" {
		slug = current.Slug
	}
	if slug == "" {
		slug = slugify(in.Name)
	}
	// Nomor WA profil = sumber tunggal untuk integrasi WA: normalisasi dulu.
	in.WhatsApp = normalizePhoneE164(in.WhatsApp, "62")
	show := 0
	if in.IsDirectoryVisible {
		show = 1
	}
	_, err = s.Store.DB.Exec(`UPDATE businesses SET name = ?, category = ?, city = ?, description = ?,
		address = ?, open_hours = ?, tone = ?, whatsapp = ?, slug = ?, brand_color = ?, logo_path = ?,
		is_directory_visible = ?, updated_at = ? WHERE id = ?`,
		in.Name, in.Category, in.City, in.Description, in.Address, in.OpenHours, in.Tone, in.WhatsApp, slug,
		in.BrandColor, in.LogoPath, show, now(), id)
	if err != nil {
		return models.Business{}, err
	}
	// Sinkronkan link WA ke nomor profil yang baru (reset verifikasi bila berubah).
	if err := s.SyncWALinkPhone(id, current.WhatsApp, in.WhatsApp); err != nil {
		return models.Business{}, err
	}
	return s.GetBusiness(id)
}

// ---------- produk ----------

func (s *Service) UpdateProduct(id int64, in models.Product) (models.Product, error) {
	current, err := s.GetProduct(id)
	if err != nil {
		return models.Product{}, err
	}
	in.Name = strings.TrimSpace(in.Name)
	if in.Name == "" {
		in.Name = current.Name
	}
	if in.Price < 0 {
		return models.Product{}, fmt.Errorf("%w: price tidak boleh negatif", ErrInvalid)
	}
	photo := in.PhotoPath
	if in.ClearPhoto {
		photo = ""
	} else if photo == "" {
		photo = current.PhotoPath
	}
	available := 0
	if in.Available {
		available = 1
	}
	review := current.ReviewStatus
	if in.ReviewStatus == "approved" || in.ReviewStatus == "need_review" {
		review = in.ReviewStatus
	}
	_, err = s.Store.DB.Exec(`UPDATE products SET name = ?, price = ?, description = ?, photo_path = ?,
		available = ?, review_status = ? WHERE id = ?`, in.Name, in.Price, in.Description, photo, available, review, id)
	if err != nil {
		return models.Product{}, err
	}
	return s.GetProduct(id)
}

func (s *Service) DeleteProduct(id int64) error {
	if _, err := s.GetProduct(id); err != nil {
		return err
	}
	_, err := s.Store.DB.Exec(`DELETE FROM products WHERE id = ?`, id)
	return err
}

// ---------- edit & aksi post ----------

type PostEdit struct {
	Hook            *string `json:"hook"`
	Caption         *string `json:"caption"`
	Hashtags        *string `json:"hashtags"`
	PostTime        *string `json:"post_time"`
	VisualText      *string `json:"visual_text"`
	ShowOnDirectory *bool   `json:"show_on_directory"`
}

func (s *Service) UpdatePost(id int64, in PostEdit) (models.Post, error) {
	post, err := s.GetPost(id)
	if err != nil {
		return models.Post{}, err
	}
	original := post
	if post.Status == models.StatusPosted || post.Status == models.StatusArchived {
		return models.Post{}, fmt.Errorf("%w: post berstatus %s tidak bisa diedit", ErrInvalid, post.Status)
	}
	if in.Hook != nil {
		post.Hook = strings.TrimSpace(*in.Hook)
	}
	if in.Caption != nil {
		post.Caption = strings.TrimSpace(*in.Caption)
	}
	if in.Hashtags != nil {
		post.Hashtags = strings.TrimSpace(*in.Hashtags)
	}
	if in.VisualText != nil {
		post.VisualText = strings.TrimSpace(*in.VisualText)
	}
	when := post.ScheduledAt
	if in.PostTime != nil {
		slot := strings.TrimSpace(*in.PostTime)
		if _, err := time.Parse("15:04", slot); err != nil {
			return models.Post{}, fmt.Errorf("%w: jam harus format HH:MM", ErrInvalid)
		}
		post.PostTime = slot
		if post.Status != models.StatusScheduled {
			when = rescheduleSameDay(post.ScheduledAt, slot)
		}
	}
	show := 0
	if in.ShowOnDirectory != nil {
		if *in.ShowOnDirectory {
			show = 1
		}
	} else if post.ShowOnDirectory {
		show = 1
	}

	posterChanged := post.Hook != original.Hook || post.Hashtags != original.Hashtags || post.VisualText != original.VisualText
	posterPath := original.PosterPath
	if posterChanged {
		var tpl models.Template
		if post.TemplateID == nil {
			tpl, err = s.templateByCode("")
		} else {
			err = s.Store.DB.QueryRow(`SELECT id, code, name, layout, bg_color, text_color FROM content_templates WHERE id = ?`, *post.TemplateID).
				Scan(&tpl.ID, &tpl.Code, &tpl.Name, &tpl.Layout, &tpl.BgColor, &tpl.TextColor)
		}
		if err != nil {
			return models.Post{}, fmt.Errorf("tidak dapat menyiapkan template poster: %w", err)
		}
		posterPath, err = s.renderPoster(context.Background(), post, tpl)
		if err != nil {
			return models.Post{}, fmt.Errorf("poster belum berhasil diperbarui; perubahan konten belum disimpan. Coba simpan kembali: %w", err)
		}
	}

	renderedURL := original.RenderedPosterURL
	if posterChanged {
		renderedURL = s.mediaURL(posterPath)
	}

	_, err = s.Store.DB.Exec(`UPDATE content_posts SET hook = ?, caption = ?, hashtags = ?, visual_text = ?,
		post_time = ?, scheduled_at = ?, show_on_directory = ?, poster_path = ?, rendered_poster_url = ?, updated_at = ? WHERE id = ?`,
		post.Hook, post.Caption, post.Hashtags, post.VisualText, post.PostTime, when, show, posterPath, renderedURL, now(), id)
	if err != nil {
		if posterChanged && posterPath != original.PosterPath {
			_ = os.Remove(filepath.Join(s.Cfg.DataDir, filepath.FromSlash(posterPath)))
		}
		return models.Post{}, err
	}
	if posterChanged && original.PosterPath != "" && original.PosterPath != posterPath {
		_ = os.Remove(filepath.Join(s.Cfg.DataDir, filepath.FromSlash(original.PosterPath)))
	}
	return s.GetPost(id)
}

// rescheduleSameDay memindahkan jam pada tanggal scheduled_at yang sama (WIB).
func rescheduleSameDay(current, slot string) string {
	parsed, err := time.Parse("15:04", slot)
	if err != nil {
		return current
	}
	base, err := time.Parse(time.RFC3339, current)
	if err != nil {
		return current
	}
	local := base.In(jakartaZone())
	moved := time.Date(local.Year(), local.Month(), local.Day(), parsed.Hour(), parsed.Minute(), 0, 0, jakartaZone())
	return moved.UTC().Format(time.RFC3339)
}

// RegeneratePost meminta AI menulis ulang hook/caption satu slot lalu render ulang poster.
func (s *Service) RegeneratePost(ctx context.Context, postID int64, actor string) (models.Post, error) {
	post, err := s.GetPost(postID)
	if err != nil {
		return models.Post{}, err
	}
	if post.Status == models.StatusPosted || post.Status == models.StatusArchived {
		return models.Post{}, fmt.Errorf("%w: post berstatus %s tidak bisa di-regenerate", ErrInvalid, post.Status)
	}
	business, err := s.GetBusiness(post.BusinessID)
	if err != nil {
		return models.Post{}, err
	}
	if post.ProductID == nil {
		return models.Post{}, fmt.Errorf("%w: post tanpa produk tidak bisa di-regenerate", ErrInvalid)
	}
	product, err := s.GetProduct(*post.ProductID)
	if err != nil {
		return models.Post{}, err
	}
	day := time.Now()
	if parsed, err := time.Parse(time.RFC3339, post.ScheduledAt); err == nil {
		day = parsed.In(jakartaZone())
	}

	if err := s.checkAIQuota(post.BusinessID, 1); err != nil {
		return models.Post{}, err
	}
	// Variasi ke-N dihitung dari riwayat regenerate post ini supaya hasil ulang beda.
	variant := 0
	_ = s.Store.DB.QueryRow(`SELECT COUNT(*) FROM ai_usage_logs
		WHERE business_id = ? AND action = 'regenerate' AND ok = 1 AND note = ?`,
		post.BusinessID, "slot #"+fmt.Sprint(postID)).Scan(&variant)
	draft, err := s.AI.Generate(ctx, ai.Request{
		BusinessName: business.Name,
		Category:     business.Category,
		City:         business.City,
		Tone:         business.Tone,
		Unique:       business.Description,
		Products:     []ai.ProductRef{{ID: product.ID, Name: product.Name, Price: product.Price, Description: product.Description}},
		Day:          day,
		DayIndex:     post.DayIndex,
		Variant:      variant + 1,
	})
	if err != nil {
		s.logAIUsage(post.BusinessID, "regenerate", false, err.Error())
		return models.Post{}, err
	}

	slot := post.PostTime
	if slot == "" {
		slot = draft.PostTime
	}
	productID := product.ID
	_, err = s.Store.DB.Exec(`UPDATE content_posts SET hook = ?, caption = ?, hashtags = ?, content_type = ?,
		visual_text = ?, badge_text = ?, product_id = ?, post_time = ?, updated_at = ? WHERE id = ?`,
		draft.Hook, draft.Caption, draft.Hashtags, draft.ContentType, draft.SubHeadline, draft.BadgeText,
		productID, slot, now(), postID)
	if err != nil {
		return models.Post{}, err
	}
	s.logAIUsage(post.BusinessID, "regenerate", true, "slot #"+fmt.Sprint(postID))

	refreshed, err := s.GetPost(postID)
	if err != nil {
		return models.Post{}, err
	}
	tpl, err := s.templateByCode("")
	if err != nil {
		return models.Post{}, err
	}
	if refreshed.TemplateID != nil {
		var code string
		if err := s.Store.DB.QueryRow(`SELECT code FROM content_templates WHERE id = ?`, *refreshed.TemplateID).Scan(&code); err == nil && code != "" {
			tpl, err = s.templateByCode(code)
			if err != nil {
				return models.Post{}, err
			}
		}
	}
	rel, err := s.renderPoster(ctx, refreshed, tpl)
	if err != nil {
		return models.Post{}, err
	}
	if err := s.updatePoster(postID, rel); err != nil {
		return models.Post{}, err
	}
	if err := s.addLog(postID, actorOr(actor), post.Status, post.Status, "regenerate konten"); err != nil {
		return models.Post{}, err
	}
	return s.GetPost(postID)
}

// RejectPost mengarsipkan post yang tidak jadi tayang.
func (s *Service) RejectPost(postID int64, actor, note string) (models.Post, error) {
	post, err := s.GetPost(postID)
	if err != nil {
		return models.Post{}, err
	}
	if post.Status == models.StatusPosted || post.Status == models.StatusArchived {
		return models.Post{}, fmt.Errorf("%w: post berstatus %s tidak bisa diarsipkan", ErrInvalid, post.Status)
	}
	if err := s.setStatus(postID, models.StatusArchived, "", ""); err != nil {
		return models.Post{}, err
	}
	if err := s.addLog(postID, actorOr(actor), post.Status, models.StatusArchived, note); err != nil {
		return models.Post{}, err
	}
	return s.GetPost(postID)
}

func posterEditable(status string) bool {
	switch status {
	case models.StatusDraft, models.StatusApproved, models.StatusScheduled, models.StatusFailed:
		return true
	default:
		return false
	}
}

func (s *Service) preparePosterEdit(ctx context.Context, post models.Post, templateCode, badge, headline, subheadline string) (models.Post, string, error) {
	if !posterEditable(post.Status) {
		return models.Post{}, "", fmt.Errorf("%w: poster konten berstatus %s tidak bisa diedit", ErrInvalid, post.Status)
	}
	var tpl models.Template
	var err error
	if strings.TrimSpace(templateCode) != "" {
		tpl, err = s.templateByCode(templateCode)
	} else if post.TemplateID != nil {
		err = s.Store.DB.QueryRow(`SELECT id, code, name, layout, bg_color, text_color FROM content_templates WHERE id = ?`, *post.TemplateID).
			Scan(&tpl.ID, &tpl.Code, &tpl.Name, &tpl.Layout, &tpl.BgColor, &tpl.TextColor)
	} else {
		tpl, err = s.templateByCode("")
	}
	if err != nil {
		return models.Post{}, "", err
	}
	post.BadgeText = strings.TrimSpace(badge)
	post.Hook = strings.TrimSpace(headline)
	post.VisualText = strings.TrimSpace(subheadline)
	post.TemplateID = &tpl.ID
	rel, err := s.renderPoster(ctx, post, tpl)
	if err != nil {
		return models.Post{}, "", err
	}
	post.PosterPath = rel
	post.PosterURL = s.mediaURL(rel)
	return post, rel, nil
}

// PreviewExistingPoster merender perubahan ke file preview tanpa mengubah poster aktif.
func (s *Service) PreviewExistingPoster(ctx context.Context, postID int64, templateCode, badge, headline, subheadline string) (models.Post, error) {
	post, err := s.GetPost(postID)
	if err != nil {
		return models.Post{}, err
	}
	preview, _, err := s.preparePosterEdit(ctx, post, templateCode, badge, headline, subheadline)
	if err != nil {
		return models.Post{}, err
	}
	previewPath := fmt.Sprintf("posters/preview-post-%d.png", postID)
	previewAbs := filepath.Join(s.Cfg.DataDir, filepath.FromSlash(previewPath))
	generatedAbs := filepath.Join(s.Cfg.DataDir, filepath.FromSlash(preview.PosterPath))
	_ = os.Remove(previewAbs)
	if err := os.Rename(generatedAbs, previewAbs); err != nil {
		_ = os.Remove(generatedAbs)
		return models.Post{}, err
	}
	preview.PosterPath = previewPath
	preview.PosterURL = fmt.Sprintf("%s?v=%d", s.mediaURL(previewPath), time.Now().UnixNano())
	return preview, nil
}

// RenderPoster menerapkan poster setelah pengguna melihat preview.
func (s *Service) RenderPoster(ctx context.Context, postID int64, templateCode, badge, headline, subheadline, actor string) (models.Post, error) {
	post, err := s.GetPost(postID)
	if err != nil {
		return models.Post{}, err
	}
	oldPosterPath := post.PosterPath
	post, rel, err := s.preparePosterEdit(ctx, post, templateCode, badge, headline, subheadline)
	if err != nil {
		return models.Post{}, err
	}
	tplID := post.TemplateID
	if _, err := s.Store.DB.Exec(`UPDATE content_posts SET hook = ?, visual_text = ?, badge_text = ?, template_id = ?,
		poster_path = ?, rendered_poster_url = ?, updated_at = ? WHERE id = ?`,
		post.Hook, post.VisualText, post.BadgeText, *tplID, rel, s.mediaURL(rel), now(), postID); err != nil {
		_ = os.Remove(filepath.Join(s.Cfg.DataDir, filepath.FromSlash(rel)))
		return models.Post{}, err
	}
	if oldPosterPath != "" && oldPosterPath != rel {
		_ = os.Remove(filepath.Join(s.Cfg.DataDir, filepath.FromSlash(oldPosterPath)))
	}
	_ = os.Remove(filepath.Join(s.Cfg.DataDir, fmt.Sprintf("posters/preview-post-%d.png", postID)))
	if err := s.addLog(postID, actorOr(actor), post.Status, post.Status, "render ulang poster"); err != nil {
		return models.Post{}, err
	}
	return s.GetPost(postID)
}

// ---------- validasi & helper ----------

// validateReady memastikan syarat minimal sebelum approve/schedule/publish:
// caption terisi, jam valid, dan ada minimal satu gambar (poster render atau foto produk).
func (s *Service) validateReady(post models.Post) error {
	if strings.TrimSpace(post.Caption) == "" {
		return fmt.Errorf("%w: caption wajib diisi", ErrInvalid)
	}
	if _, err := time.Parse("15:04", strings.TrimSpace(post.PostTime)); err != nil {
		return fmt.Errorf("%w: jam posting harus format HH:MM", ErrInvalid)
	}
	if post.PosterPath != "" && fileExists(filepath.Join(s.Cfg.DataDir, filepath.FromSlash(post.PosterPath))) {
		return nil
	}
	if post.ProductID != nil {
		if product, err := s.GetProduct(*post.ProductID); err == nil && product.PhotoPath != "" &&
			fileExists(filepath.Join(s.Cfg.DataDir, filepath.FromSlash(product.PhotoPath))) {
			return nil
		}
	}
	return fmt.Errorf("%w: minimal 1 gambar (foto produk atau poster)", ErrInvalid)
}

func fileExists(path string) bool {
	info, err := os.Stat(path)
	return err == nil && !info.IsDir()
}

func slugify(text string) string {
	var b strings.Builder
	for _, r := range strings.ToLower(strings.TrimSpace(text)) {
		switch {
		case r >= 'a' && r <= 'z', r >= '0' && r <= '9':
			b.WriteRune(r)
		case r == ' ' || r == '-' || r == '_' || r == '/':
			b.WriteRune('-')
		}
	}
	return strings.Trim(b.String(), "-")
}
