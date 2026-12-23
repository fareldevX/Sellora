package service

import (
	"errors"
	"fmt"
	"strings"
	"time"

	"sellora/api/internal/models"
)

type WhatsAppReminder struct {
	BusinessID int64  `json:"business_id"`
	PostID     int64  `json:"post_id"`
	To         string `json:"to"`
	Message    string `json:"message"`
}

type WhatsAppReply struct {
	BusinessID int64  `json:"business_id"`
	PostID     int64  `json:"post_id"`
	Status     string `json:"status"`
	Reply      string `json:"reply"`
}

// WhatsAppReminder menyusun pesan pengingat untuk konten draf/approved terdekat.
func (s *Service) WhatsAppReminder(businessID int64) (WhatsAppReminder, error) {
	business, err := s.GetBusiness(businessID)
	if err != nil {
		return WhatsAppReminder{}, err
	}
	pending, err := s.pendingPosts(businessID)
	if err != nil {
		return WhatsAppReminder{}, err
	}
	if len(pending) == 0 {
		return WhatsAppReminder{}, fmt.Errorf("%w: tidak ada konten draf atau approved", ErrInvalid)
	}

	post := pending[0]
	label, clock := s.postLabel(post.ScheduledAt)
	message := fmt.Sprintf(
		"Halo Kak %s, konten %s untuk %s jam %s sudah siap. Balas [1] SETUJU untuk auto-post, [2] TOLAK untuk ubah di dashboard.",
		business.Name, s.productName(post), label, clock)

	return WhatsAppReminder{
		BusinessID: businessID,
		PostID:     post.ID,
		To:         business.WhatsApp,
		Message:    message,
	}, nil
}

// HandleWhatsAppReply memproses balasan owner: "1"/SETUJU meng-approve lalu
// menjadwalkan konten terdekat, "2"/TOLAK hanya membalas tanpa mengubah status.
func (s *Service) HandleWhatsAppReply(phone, text string) (WhatsAppReply, error) {
	business, err := s.businessByPhone(phone)
	if err != nil {
		return WhatsAppReply{}, err
	}
	pending, err := s.pendingPosts(business.ID)
	if err != nil {
		return WhatsAppReply{}, err
	}
	if len(pending) == 0 {
		return WhatsAppReply{}, fmt.Errorf("%w: tidak ada konten yang menunggu persetujuan", ErrInvalid)
	}

	post := pending[0]
	lowered := strings.ToLower(strings.TrimSpace(text))

	switch {
	case strings.Contains(lowered, "1") || strings.Contains(lowered, "setuju"):
		if post.Status == models.StatusDraft {
			if _, err := s.Approve(post.ID, "whatsapp", "setuju via WhatsApp"); err != nil {
				return WhatsAppReply{}, err
			}
		}
		scheduled, err := s.SchedulePost(post.ID, time.Time{}, "whatsapp", "dijadwalkan via WhatsApp")
		if err != nil {
			return WhatsAppReply{}, err
		}
		label, clock := s.postLabel(scheduled.ScheduledAt)
		return WhatsAppReply{
			BusinessID: business.ID,
			PostID:     post.ID,
			Status:     scheduled.Status,
			Reply: fmt.Sprintf("Siap Kak %s, konten %s dijadwalkan %s jam %s.",
				business.Name, s.productName(scheduled), label, clock),
		}, nil

	case strings.Contains(lowered, "2") || strings.Contains(lowered, "tolak"):
		return WhatsAppReply{
			BusinessID: business.ID,
			PostID:     post.ID,
			Status:     post.Status,
			Reply:      "Baik Kak, kontennya belum diposting. Silakan ubah dulu di dashboard.",
		}, nil

	default:
		return WhatsAppReply{}, fmt.Errorf("%w: balasan tidak dikenali, balas [1] SETUJU atau [2] TOLAK", ErrInvalid)
	}
}

func (s *Service) pendingPosts(businessID int64) ([]models.Post, error) {
	rows, err := s.Store.DB.Query(`SELECT `+postColumns+` FROM content_posts
		WHERE business_id = ? AND status IN (?, ?) AND scheduled_at != ''
		ORDER BY scheduled_at LIMIT 10`, businessID, models.StatusDraft, models.StatusApproved)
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
	return out, rows.Err()
}

func (s *Service) businessByPhone(phone string) (models.Business, error) {
	target := digitsOnly(phone)
	if target == "" {
		return models.Business{}, fmt.Errorf("%w: nomor pengirim kosong", ErrInvalid)
	}
	businesses, err := s.ListBusinesses()
	if err != nil {
		return models.Business{}, err
	}
	for _, b := range businesses {
		if digitsOnly(b.WhatsApp) == target {
			return b, nil
		}
	}
	return models.Business{}, errors.New("nomor WhatsApp tidak terdaftar di usaha mana pun")
}

func digitsOnly(value string) string {
	var b strings.Builder
	for _, r := range value {
		if r >= '0' && r <= '9' {
			b.WriteRune(r)
		}
	}
	return b.String()
}

func (s *Service) productName(post models.Post) string {
	if post.ProductID == nil {
		return "produk"
	}
	product, err := s.GetProduct(*post.ProductID)
	if err != nil || strings.TrimSpace(product.Name) == "" {
		return "produk"
	}
	return product.Name
}

// postLabel mengubah scheduled_at menjadi label hari + jam WIB.
func (s *Service) postLabel(scheduledAt string) (label, clock string) {
	when, err := time.Parse(time.RFC3339, scheduledAt)
	if err != nil {
		return "besok", "11:30"
	}
	jakarta, err := time.LoadLocation("Asia/Jakarta")
	if err != nil {
		jakarta = time.FixedZone("WIB", 7*3600)
	}
	local := when.In(jakarta)
	nowLocal := time.Now().In(jakarta)

	today := time.Date(nowLocal.Year(), nowLocal.Month(), nowLocal.Day(), 0, 0, 0, 0, jakarta)
	day := time.Date(local.Year(), local.Month(), local.Day(), 0, 0, 0, 0, jakarta)

	switch {
	case day.Equal(today):
		label = "hari ini"
	case day.Equal(today.AddDate(0, 0, 1)):
		label = "besok"
	default:
		label = "tanggal " + local.Format("2 Jan")
	}
	return label, local.Format("15:04")
}
