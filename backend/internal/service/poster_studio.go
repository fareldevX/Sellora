package service

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"sellora/api/internal/models"
	"sellora/api/internal/render"
)

// PreviewPoster merender poster uji coba (tanpa menyimpan post) dari foto produk
// + teks manual. Dipakai tombol "Render Poster" di /dashboard/posters.
func (s *Service) PreviewPoster(ctx context.Context, businessID, productID int64, templateCode, badge, headline, subheadline string) (string, string, error) {
	business, err := s.GetBusiness(businessID)
	if err != nil {
		return "", "", err
	}
	product, err := s.GetProduct(productID)
	if err != nil {
		return "", "", err
	}
	if product.BusinessID != businessID {
		return "", "", ErrNotFound
	}
	tpl, err := s.templateByCode(templateCode)
	if err != nil {
		return "", "", err
	}
	if strings.TrimSpace(headline) == "" {
		headline = product.Name
	}
	photoFile := ""
	if product.PhotoPath != "" {
		photoFile = filepath.Join(s.Cfg.DataDir, filepath.FromSlash(product.PhotoPath))
	}
	rel := fmt.Sprintf("posters/preview-%s.png", randomName())
	price := rupiahText(product.Price)
	headline = strings.TrimSpace(headline)
	if strings.Contains(headline+subheadline, "Rp") {
		price = ""
	}
	if err := s.Renderer.Render(ctx, render.Request{
		TemplateCode: tpl.Code,
		Layout:       tpl.Layout,
		BusinessName: business.Name,
		Badge:        strings.TrimSpace(badge),
		Headline:     strings.TrimSpace(headline),
		SubHeadline:  strings.TrimSpace(subheadline),
		Price:        price,
		PhotoFile:    photoFile,
		BgColor:      tpl.BgColor,
		TextColor:    tpl.TextColor,
		BrandColor:   business.BrandColor,
	}, filepath.Join(s.Cfg.DataDir, filepath.FromSlash(rel))); err != nil {
		_ = os.Remove(filepath.Join(s.Cfg.DataDir, filepath.FromSlash(rel)))
		return "", "", err
	}
	return s.mediaURL(rel), rel, nil
}

// CreateDraftPost menyimpan poster hasil uji coba sebagai draf konten di jadwal.
func (s *Service) CreateDraftPost(ctx context.Context, businessID, productID int64, platform, templateCode, contentType, badge, headline, subheadline, caption, postTime, actor string) (models.Post, error) {
	product, err := s.GetProduct(productID)
	if err != nil {
		return models.Post{}, err
	}
	if product.BusinessID != businessID {
		return models.Post{}, ErrNotFound
	}
	tpl, err := s.templateByCode(templateCode)
	if err != nil {
		return models.Post{}, err
	}
	if platform == "" {
		platform = "instagram"
	}
	if strings.TrimSpace(contentType) == "" {
		contentType = "PROMO"
	}
	if strings.TrimSpace(postTime) == "" {
		postTime = "11:30"
	}
	if _, err := time.Parse("15:04", strings.TrimSpace(postTime)); err != nil {
		return models.Post{}, fmt.Errorf("%w: jam posting harus format HH:MM", ErrInvalid)
	}
	if strings.TrimSpace(headline) == "" {
		headline = product.Name
	}
	if strings.TrimSpace(caption) == "" {
		caption = headline + " — order lewat WhatsApp toko kami."
	}
	ts := now()
	res, err := s.Store.DB.Exec(`INSERT INTO content_posts
		(business_id, product_id, template_id, platform, hook, caption, hashtags, day_index, post_time,
		 content_type, visual_text, badge_text, scheduled_at, status, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, '', 0, ?, ?, ?, ?, '', ?, ?, ?)`,
		businessID, product.ID, tpl.ID, platform, strings.TrimSpace(headline), strings.TrimSpace(caption),
		strings.TrimSpace(postTime), strings.TrimSpace(contentType), strings.TrimSpace(subheadline),
		strings.TrimSpace(badge), models.StatusDraft, ts, ts)
	if err != nil {
		return models.Post{}, err
	}
	postID, err := res.LastInsertId()
	if err != nil {
		return models.Post{}, err
	}
	post, err := s.GetPost(postID)
	if err != nil {
		_, _ = s.Store.DB.Exec(`DELETE FROM content_posts WHERE id = ? AND business_id = ?`, postID, businessID)
		return models.Post{}, err
	}
	rel, err := s.renderPoster(ctx, post, tpl)
	if err != nil {
		_, _ = s.Store.DB.Exec(`DELETE FROM content_posts WHERE id = ? AND business_id = ?`, postID, businessID)
		return models.Post{}, err
	}
	if err := s.updatePoster(postID, rel); err != nil {
		_, _ = s.Store.DB.Exec(`DELETE FROM content_posts WHERE id = ? AND business_id = ?`, postID, businessID)
		return models.Post{}, err
	}
	if err := s.addLog(postID, actorOr(actor), "", models.StatusDraft, "poster studio: "+tpl.Code); err != nil {
		_, _ = s.Store.DB.Exec(`DELETE FROM content_posts WHERE id = ? AND business_id = ?`, postID, businessID)
		_ = os.Remove(filepath.Join(s.Cfg.DataDir, filepath.FromSlash(rel)))
		return models.Post{}, err
	}
	return s.GetPost(postID)
}
