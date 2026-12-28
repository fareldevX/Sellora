package service

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"math/big"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"time"

	"sellora/api/internal/models"
	"sellora/api/internal/wa"
)

// ---------- Tahap 9: WhatsApp approval & quick-upload companion ----------

const (
	WALinkPending  = "pending_verify"
	WALinkVerified = "verified"
	WALinkDisabled = "disabled"
)

// WALink = satu nomor WhatsApp yang terhubung ke usaha.
type WALink struct {
	ID             int64  `json:"id"`
	BusinessID     int64  `json:"business_id"`
	PhoneE164      string `json:"phone_e164"`
	Status         string `json:"status"`
	VerifyCode     string `json:"verify_code,omitempty"` // hanya diisi di mode mock (uji lokal)
	NotifyApproval bool   `json:"notify_approval"`
	VerifiedAt     string `json:"verified_at"`
	CreatedAt      string `json:"created_at"`
}

// WAMessageLog = satu baris riwayat pesan WhatsApp keluar/masuk.
type WAMessageLog struct {
	ID                int64  `json:"id"`
	BusinessID        int64  `json:"business_id"`
	PostID            *int64 `json:"post_id"`
	Direction         string `json:"direction"` // outbound | inbound
	ProviderMessageID string `json:"provider_message_id"`
	MessageType       string `json:"message_type"` // approval_request | reply | media_menu | system
	PayloadSummary    string `json:"payload_summary"`
	Status            string `json:"status"` // sent | failed | rate_limited | rejected | ok | duplikat
	CreatedAt         string `json:"created_at"`
}

// WAInbound = payload webhook yang sudah dinormalisasi.
type WAInbound struct {
	From        string `json:"from"`
	Message     string `json:"message"`
	MessageID   string `json:"message_id"`   // provider_message_id, untuk idempotency
	MediaURL    string `json:"media_url"`    // gambar dari provider (http/https)
	MediaBase64 string `json:"media_base64"` // alternatif uji lokal
	MediaMime   string `json:"media_mime"`
}

// WAInboundResult = ringkasan hasil pemrosesan webhook (dibalas ke pemanggil).
type WAInboundResult struct {
	Duplicate  bool   `json:"duplicate"`
	BusinessID int64  `json:"business_id"`
	Action     string `json:"action"` // approved_scheduled | regenerated | deferred | media_menu | help | rejected
	PostID     int64  `json:"post_id,omitempty"`
	ProductID  int64  `json:"product_id,omitempty"`
	Reply      string `json:"reply"`
	Status     string `json:"status"`
}

// WASummary = ringkasan untuk panel admin.
type WASummary struct {
	Mode             string `json:"mode"`
	LinksVerified    int    `json:"links_verified"`
	LinksPending     int    `json:"links_pending"`
	Sent24h          int    `json:"sent_24h"`
	Failed24h        int    `json:"failed_24h"`
	RateLimited24h   int    `json:"rate_limited_24h"`
	Inbound24h       int    `json:"inbound_24h"`
	RateLimitPerHour int    `json:"rate_limit_per_hour"`
}

const waLinkColumns = `id, business_id, phone_e164, status, verify_code, notify_approval, verified_at, created_at`

func (s *Service) scanWALink(row scanner) (WALink, error) {
	var l WALink
	var notify int
	if err := row.Scan(&l.ID, &l.BusinessID, &l.PhoneE164, &l.Status, &l.VerifyCode, &notify, &l.VerifiedAt, &l.CreatedAt); err != nil {
		return WALink{}, err
	}
	l.NotifyApproval = notify != 0
	return l, nil
}

// WALinkByBusiness mengembalikan link WA milik usaha; ErrNotFound kalau belum ada.
func (s *Service) WALinkByBusiness(businessID int64) (WALink, error) {
	l, err := s.scanWALink(s.Store.DB.QueryRow(`SELECT `+waLinkColumns+` FROM whatsapp_links WHERE business_id = ? ORDER BY id DESC LIMIT 1`, businessID))
	if errors.Is(err, sql.ErrNoRows) {
		return WALink{}, ErrNotFound
	}
	return l, err
}

// RequestWAOTP menyimpan nomor (status pending_verify) dan mengirim kode 6 digit via WA.
// Mode mock mengembalikan kode di respons supaya bisa diuji lokal; mode live tidak.
// RequestWAOTP memakai nomor dari Profil UMKM (single source of truth):
// simpan sebagai pending_verify lalu kirim kode 6 digit via WA.
var (
	// waOTPLimiter: maks 3 permintaan kode verifikasi per usaha per jam.
	waOTPLimiter = newLimiter(3, time.Hour)
	// waInboundLimiter: maks 30 pesan masuk per nomor pengirim per menit.
	waInboundLimiter = newLimiter(30, time.Minute)
)

func (s *Service) RequestWAOTP(ctx context.Context, businessID int64) (WALink, error) {
	if !waOTPLimiter.allow(strconv.FormatInt(businessID, 10)) {
		return WALink{}, fmt.Errorf("%w: permintaan kode verifikasi terlalu sering (maks 3 per jam)", ErrQuota)
	}
	business, err := s.GetBusiness(businessID)
	if err != nil {
		return WALink{}, err
	}
	phone := normalizePhoneE164(business.WhatsApp, "62")
	if phone == "" {
		return WALink{}, fmt.Errorf("%w: isi nomor WhatsApp di Profil Usaha dulu", ErrInvalid)
	}
	if len(phone) < 10 || len(phone) > 15 {
		return WALink{}, fmt.Errorf("%w: nomor WhatsApp di Profil Usaha tidak valid (contoh 081234567890)", ErrInvalid)
	}
	var otherID int64
	_ = s.Store.DB.QueryRow(`SELECT business_id FROM whatsapp_links WHERE phone_e164 = ? AND business_id != ?`, phone, businessID).Scan(&otherID)
	if otherID != 0 {
		return WALink{}, fmt.Errorf("%w: nomor sudah dipakai usaha lain", ErrInvalid)
	}
	code := otpCode()
	ts := now()
	existing, err := s.WALinkByBusiness(businessID)
	if err == nil {
		if _, err := s.Store.DB.Exec(`UPDATE whatsapp_links SET phone_e164 = ?, status = ?, verify_code = ?, verified_at = '', updated_at = ? WHERE id = ?`,
			phone, WALinkPending, code, ts, existing.ID); err != nil {
			return WALink{}, err
		}
	} else if errors.Is(err, ErrNotFound) {
		if _, err := s.Store.DB.Exec(`INSERT INTO whatsapp_links (business_id, phone_e164, status, verify_code, notify_approval, created_at, updated_at)
			VALUES (?, ?, ?, ?, 1, ?, ?)`, businessID, phone, WALinkPending, code, ts, ts); err != nil {
			return WALink{}, err
		}
	} else {
		return WALink{}, err
	}

	body := fmt.Sprintf("Kode verifikasi Sellora untuk %s: %s\nMasukkan kode ini di dashboard (berlaku selama belum diminta ulang).", business.Name, code)
	_, sendErr := s.sendWA(ctx, businessID, nil, phone, body, "", "system")
	if sendErr != nil && s.Cfg.WAMode == "live" {
		return WALink{}, fmt.Errorf("%w: gagal kirim kode verifikasi: %v", ErrInvalid, sendErr)
	}
	link, err := s.WALinkByBusiness(businessID)
	if err != nil {
		return WALink{}, err
	}
	if s.WAModeSafe() != "mock" {
		link.VerifyCode = "" // jangan bocorkan kode di respons untuk mode live
	}
	return link, nil
}

// VerifyWAOTP mencocokkan kode dan mengaktifkan link.
func (s *Service) VerifyWAOTP(businessID int64, code string) (WALink, error) {
	link, err := s.WALinkByBusiness(businessID)
	if err != nil {
		return WALink{}, fmt.Errorf("%w: belum ada nomor yang diminta kode verifikasi", ErrInvalid)
	}
	if link.Status == WALinkVerified {
		return link, nil
	}
	if strings.TrimSpace(code) == "" || !strings.EqualFold(strings.TrimSpace(code), link.VerifyCode) {
		return WALink{}, fmt.Errorf("%w: kode verifikasi salah", ErrInvalid)
	}
	ts := now()
	if _, err := s.Store.DB.Exec(`UPDATE whatsapp_links SET status = ?, verify_code = '', verified_at = ?, updated_at = ? WHERE id = ?`,
		WALinkVerified, ts, ts, link.ID); err != nil {
		return WALink{}, err
	}
	return s.WALinkByBusiness(businessID)
}

// SetWANotify mengubah preferensi notifikasi approval untuk usaha ini.
func (s *Service) SetWANotify(businessID int64, enabled bool) error {
	link, err := s.WALinkByBusiness(businessID)
	if err != nil {
		return err
	}
	if enabled {
		business, err := s.GetBusiness(businessID)
		if err != nil {
			return err
		}
		profile := normalizePhoneE164(business.WhatsApp, "62")
		if profile == "" {
			return fmt.Errorf("%w: isi nomor WhatsApp di Profil Usaha dulu", ErrInvalid)
		}
		if link.Status != WALinkVerified || link.PhoneE164 != profile {
			return fmt.Errorf("%w: verifikasi nomor WhatsApp di Profil Usaha dulu", ErrInvalid)
		}
	}
	flag := 0
	if enabled {
		flag = 1
	}
	_, err = s.Store.DB.Exec(`UPDATE whatsapp_links SET notify_approval = ?, updated_at = ? WHERE id = ?`, flag, now(), link.ID)
	return err
}

// SyncWALinkPhone menyelaraskan link WA dengan nomor Profil UMKM setelah profil
// diubah. Nomor berubah -> status reset ke pending_verify (minimal verifikasi
// ulang) dan perubahan dicatat. Nomor dikosongkan -> link disabled.
func (s *Service) SyncWALinkPhone(businessID int64, oldRaw, newRaw string) error {
	oldPhone := normalizePhoneE164(oldRaw, "62")
	newPhone := normalizePhoneE164(newRaw, "62")
	if oldPhone == newPhone {
		return nil
	}
	ts := now()
	link, err := s.WALinkByBusiness(businessID)
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			return nil
		}
		return err
	}
	if newPhone == "" {
		_, err = s.Store.DB.Exec(`UPDATE whatsapp_links SET status = ?, verify_code = '', verified_at = '', notify_approval = 0, updated_at = ? WHERE id = ?`,
			WALinkDisabled, ts, link.ID)
	} else {
		// Nomor baru belum terbukti milik usaha ini: wajib verifikasi ulang.
		_, err = s.Store.DB.Exec(`UPDATE whatsapp_links SET phone_e164 = ?, status = ?, verify_code = '', verified_at = '', notify_approval = 0, updated_at = ? WHERE id = ?`,
			newPhone, WALinkPending, ts, link.ID)
	}
	if err != nil {
		return err
	}
	_ = s.Audit("sistem", "wa_link_sync", "business", businessID, "", fmt.Sprintf("nomor WA berubah: %s -> %s", orDash(oldPhone), orDash(newPhone)))
	_, _ = s.Store.DB.Exec(`INSERT INTO whatsapp_message_logs
		(business_id, post_id, direction, provider_message_id, message_type, payload_summary, status, created_at)
		VALUES (?, NULL, 'outbound', ?, 'system', ?, 'synced', ?)`,
		businessID, "sync-"+strconv.FormatInt(time.Now().UnixNano(), 36), fmt.Sprintf("Nomor WhatsApp profil berubah: %s -> %s (verifikasi ulang)", orDash(oldPhone), orDash(newPhone)), ts)
	return nil
}

func orDash(v string) string {
	if v == "" {
		return "-"
	}
	return v
}

// DisableWALink memutus nomor WA (status disabled).
func (s *Service) DisableWALink(businessID int64) error {
	if _, err := s.WALinkByBusiness(businessID); err != nil {
		return err
	}
	_, err := s.Store.DB.Exec(`UPDATE whatsapp_links SET status = ?, updated_at = ? WHERE business_id = ?`, WALinkDisabled, now(), businessID)
	return err
}

// WAModeSafe mengembalikan mode adapter WA yang aktif (mock | live).
func (s *Service) WAModeSafe() string {
	if s.WA == nil {
		return "mock"
	}
	return s.WA.Mode()
}

// sendWA: satu-satunya pintu pesan keluar. Cek rate limit per UMKM per jam,
// panggil adapter, lalu catat ke whatsapp_message_logs (tanpa isi sensitif).
func (s *Service) sendWA(ctx context.Context, businessID int64, postID *int64, to, body, mediaURL, msgType string) (WAMessageLog, error) {
	limit := s.Cfg.WARatePerHour
	if limit <= 0 {
		limit = 20
	}
	var sentLastHour int
	_ = s.Store.DB.QueryRow(`SELECT COUNT(*) FROM whatsapp_message_logs
		WHERE business_id = ? AND direction = 'outbound' AND created_at >= ?`,
		businessID, time.Now().UTC().Add(-time.Hour).Format(time.RFC3339)).Scan(&sentLastHour)

	if sentLastHour >= limit {
		logRow, _ := s.insertWALog(businessID, postID, "outbound", "", msgType, truncateText(body, 160), "rate_limited")
		return logRow, fmt.Errorf("%w: batas kirim WhatsApp per jam tercapai (%d/jam)", ErrInvalid, limit)
	}

	res, err := s.WA.Send(ctx, wa.Request{To: to, Body: body, MediaURL: mediaURL, Kind: msgType})
	if err != nil {
		code := 0
		if e, ok := err.(*wa.Error); ok {
			code = e.Code
		}
		summary := truncateText(body, 160)
		summary = fmt.Sprintf("[%d] %s (%s)", code, summary, truncateText(err.Error(), 80))
		logRow, _ := s.insertWALog(businessID, postID, "outbound", "", msgType, summary, "failed")
		return logRow, err
	}
	return s.insertWALog(businessID, postID, "outbound", res.MessageID, msgType, res.Summary, "sent")
}

func (s *Service) insertWALog(businessID int64, postID *int64, direction, providerID, msgType, summary, status string) (WAMessageLog, error) {
	ts := now()
	res, err := s.Store.DB.Exec(`INSERT INTO whatsapp_message_logs
		(business_id, post_id, direction, provider_message_id, message_type, payload_summary, status, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, businessID, postID, direction, providerID, msgType, summary, status, ts)
	if err != nil {
		return WAMessageLog{}, err
	}
	id, _ := res.LastInsertId()
	return WAMessageLog{ID: id, BusinessID: businessID, PostID: postID, Direction: direction, ProviderMessageID: providerID,
		MessageType: msgType, PayloadSummary: summary, Status: status, CreatedAt: ts}, nil
}

// SendApprovalRequest mengirim ringkasan konten (menu, jadwal, potongan caption,
// preview poster) + perintah 1/2/3 ke nomor WA terverifikasi milik usaha.
func (s *Service) SendApprovalRequest(ctx context.Context, businessID, postID int64) (WAMessageLog, error) {
	link, err := s.WALinkByBusiness(businessID)
	if err != nil {
		return WAMessageLog{}, fmt.Errorf("%w: nomor WhatsApp belum dihubungkan", ErrInvalid)
	}
	if link.Status != WALinkVerified {
		return WAMessageLog{}, fmt.Errorf("%w: nomor WhatsApp belum terverifikasi (status %s)", ErrInvalid, link.Status)
	}
	if err := s.requireVerified(businessID); err != nil {
		return WAMessageLog{}, err
	}
	post, err := s.GetPost(postID)
	if err != nil {
		return WAMessageLog{}, err
	}
	if post.BusinessID != businessID {
		return WAMessageLog{}, ErrNotFound
	}
	if post.Status != models.StatusDraft && post.Status != models.StatusApproved {
		return WAMessageLog{}, fmt.Errorf("%w: post berstatus %s tidak menunggu persetujuan", ErrInvalid, post.Status)
	}
	business, err := s.GetBusiness(businessID)
	if err != nil {
		return WAMessageLog{}, err
	}
	label, clock := s.postLabel(post.ScheduledAt)
	caption := truncateText(strings.TrimSpace(post.Caption), 140)
	body := fmt.Sprintf("Halo Kak %s, ada konten siap tinjau:\nMenu: %s\nJadwal: %s jam %s\nCaption: %s\n\nBalas:\n1 / SETUJU — setujui & jadwalkan\n2 / REGEN — buat ulang konten\n3 / TUNDA — kembalikan ke draf\n\nLihat juga di %s/dashboard/calendar",
		business.Name, s.productName(post), label, clock, caption, s.appURL())
	poster := post.PosterPath
	if poster == "" && post.ProductID != nil {
		if p, err := s.GetProduct(*post.ProductID); err == nil {
			poster = p.PhotoPath
		}
	}
	media := ""
	if poster != "" {
		media = s.mediaURL(poster)
	}
	pid := post.ID
	return s.sendWA(ctx, businessID, &pid, link.PhoneE164, body, media, "approval_request")
}

// SendNextApprovalRequest mengirim ringkasan untuk konten pending paling awal
// (dipakai tombol "Kirim pengingat WA" di dashboard).
func (s *Service) SendNextApprovalRequest(ctx context.Context, businessID int64) (WAMessageLog, error) {
	pending, err := s.pendingPosts(businessID)
	if err != nil {
		return WAMessageLog{}, err
	}
	if len(pending) == 0 {
		return WAMessageLog{}, fmt.Errorf("%w: tidak ada konten draf atau approved", ErrInvalid)
	}
	return s.SendApprovalRequest(ctx, businessID, pending[0].ID)
}

// NotifyPendingApproval dipanggil otomatis setelah jadwal dibuat: kirim konten
// siap tinjau paling awal ke WA kalau link verified + notify aktif. Best-effort.
func (s *Service) NotifyPendingApproval(ctx context.Context, businessID int64) {
	link, err := s.WALinkByBusiness(businessID)
	if err != nil || link.Status != WALinkVerified || !link.NotifyApproval {
		return
	}
	if s.requireVerified(businessID) != nil {
		return
	}
	pending, err := s.pendingPosts(businessID)
	if err != nil || len(pending) == 0 {
		return
	}
	if _, err := s.SendApprovalRequest(ctx, businessID, pending[0].ID); err != nil {
		s.Logger.Printf("wa: notif approval usaha %d dilewati: %v", businessID, err)
	}
}

// HandleWAInbound memproses webhook WhatsApp: idempotency -> validasi pengirim ->
// upload media jadi menu draf (need_review) atau perintah 1/2/3 untuk konten.
func (s *Service) HandleWAInbound(ctx context.Context, in WAInbound) (WAInboundResult, error) {
	providerID := strings.TrimSpace(in.MessageID)
	if providerID == "" {
		// Tanpa message_id dari provider: kunci idempotency turunan (nomor+isi+menit)
		// supaya kiriman ulang webhook dalam menit yang sama tetap terdeteksi duplikat.
		sum := sha256.Sum256([]byte(in.From + "|" + in.Message + "|" + strconv.FormatInt(time.Now().Unix()/60, 10)))
		providerID = "auto-" + hex.EncodeToString(sum[:8])
	}

	// Idempotency: provider_message_id yang sama tidak diproses dua kali.
	{
		var exists int
		_ = s.Store.DB.QueryRow(`SELECT COUNT(*) FROM whatsapp_message_logs WHERE provider_message_id = ?`, providerID).Scan(&exists)
		if exists > 0 {
			return WAInboundResult{Duplicate: true, Action: "duplikat", Status: "duplikat", Reply: "pesan sudah pernah diproses"}, nil
		}
	}

	phone := normalizePhoneID(in.From)
	if !waInboundLimiter.allow(phone) {
		_, _ = s.insertWALog(0, nil, "inbound", providerID, "system", "rate limit inbound: "+truncateText(phone, 20), "rate_limited")
		return WAInboundResult{Action: "rate_limited", Status: "rate_limited"}, fmt.Errorf("%w: terlalu banyak pesan dari nomor ini", ErrQuota)
	}
	link, err := s.waLinkByPhone(phone)
	if err != nil {
		_, _ = s.insertWALog(0, nil, "inbound", providerID, "system", "nomor tidak terhubung: "+truncateText(phone, 20), "rejected")
		return WAInboundResult{Action: "rejected", Status: "rejected"}, fmt.Errorf("%w: nomor WhatsApp belum terhubung", ErrForbidden)
	}
	if link.Status != WALinkVerified {
		_, _ = s.insertWALog(link.BusinessID, nil, "inbound", providerID, "system", "link status "+link.Status, "rejected")
		return WAInboundResult{Action: "rejected", Status: "rejected"}, fmt.Errorf("%w: nomor WhatsApp belum terverifikasi", ErrForbidden)
	}
	if err := s.requireVerified(link.BusinessID); err != nil {
		_, _ = s.insertWALog(link.BusinessID, nil, "inbound", providerID, "system", "usaha belum verified", "rejected")
		return WAInboundResult{Action: "rejected", Status: "rejected"}, err
	}

	// Quick-upload: gambar + teks -> menu draf (need_review), bukan langsung dipublish.
	if strings.TrimSpace(in.MediaURL) != "" || strings.TrimSpace(in.MediaBase64) != "" {
		return s.handleWAMedia(ctx, link, in, providerID)
	}
	return s.handleWACommand(ctx, link, in, providerID)
}

func (s *Service) handleWAMedia(ctx context.Context, link WALink, in WAInbound, providerID string) (WAInboundResult, error) {
	data, ext, err := s.fetchWAMedia(ctx, in)
	if err != nil {
		_, _ = s.insertWALog(link.BusinessID, nil, "inbound", providerID, "media_menu", "media gagal diunduh: "+truncateText(err.Error(), 100), "failed")
		return WAInboundResult{Action: "media_menu", Status: "failed"}, err
	}
	rel, err := s.SaveUpload(ext, data)
	if err != nil {
		_, _ = s.insertWALog(link.BusinessID, nil, "inbound", providerID, "media_menu", "media ditolak: "+err.Error(), "failed")
		return WAInboundResult{Action: "media_menu", Status: "failed"}, err
	}
	text := strings.TrimSpace(in.Message)
	name := mediaProductName(text)
	price := parsePrice(text)
	ts := now()
	res, err := s.Store.DB.Exec(`INSERT INTO products (business_id, name, price, description, photo_path, available, review_status, created_at)
		VALUES (?, ?, ?, ?, ?, 1, 'need_review', ?)`, link.BusinessID, name, price, "Dikirim via WhatsApp", rel, ts)
	if err != nil {
		return WAInboundResult{Action: "media_menu", Status: "failed"}, err
	}
	productID, _ := res.LastInsertId()
	_, _ = s.insertWALog(link.BusinessID, nil, "inbound", providerID, "media_menu", fmt.Sprintf("menu #%d %s (%s)", productID, truncateText(name, 60), rel), "ok")

	business, _ := s.GetBusiness(link.BusinessID)
	dashboard := s.appURL() + "/dashboard/menus"
	reply := fmt.Sprintf("Foto diterima dan disimpan sebagai menu draf \"%s\" (perlu ditinjau). Cek & setujui di %s", name, dashboard)
	body := reply
	if business.Name != "" {
		body = "Halo Kak " + business.Name + ", " + strings.ToLower(reply[:1]) + reply[1:]
	}
	_, sendErr := s.sendWA(ctx, link.BusinessID, nil, link.PhoneE164, body, "", "reply")
	if sendErr != nil {
		s.Logger.Printf("wa: balasan konfirmasi menu gagal dikirim: %v", sendErr)
	}
	return WAInboundResult{BusinessID: link.BusinessID, Action: "media_menu", ProductID: productID, Status: "ok", Reply: body}, nil
}

func (s *Service) handleWACommand(ctx context.Context, link WALink, in WAInbound, providerID string) (WAInboundResult, error) {
	business, err := s.GetBusiness(link.BusinessID)
	if err != nil {
		return WAInboundResult{}, err
	}
	text := strings.ToLower(strings.TrimSpace(in.Message))
	_, _ = s.insertWALog(link.BusinessID, nil, "inbound", providerID, "reply", truncateText(in.Message, 160), "ok")

	post, err := s.waTargetPost(link.BusinessID)
	if err != nil {
		reply := "Belum ada konten yang menunggu persetujuan. Jadwalkan konten dulu di dashboard."
		_, _ = s.sendWA(ctx, link.BusinessID, nil, link.PhoneE164, reply, "", "reply")
		return WAInboundResult{BusinessID: link.BusinessID, Action: "help", Status: "no_post", Reply: reply}, nil
	}
	postID := post.ID

	reply := func(action, status, body string) (WAInboundResult, error) {
		_, sendErr := s.sendWA(ctx, link.BusinessID, &postID, link.PhoneE164, body, "", "reply")
		if sendErr != nil {
			s.Logger.Printf("wa: balasan perintah gagal dikirim: %v", sendErr)
		}
		return WAInboundResult{BusinessID: link.BusinessID, Action: action, PostID: postID, Status: status, Reply: body}, nil
	}

	switch {
	case text == "1" || strings.Contains(text, "setuju"):
		if post.Status == models.StatusDraft {
			if _, err := s.Approve(post.ID, "whatsapp", "setuju via WhatsApp"); err != nil {
				return reply("approved_scheduled", "gagal", "Maaf Kak, konten belum bisa disetujui: "+err.Error())
			}
		}
		scheduled, err := s.SchedulePost(post.ID, time.Time{}, "whatsapp", "dijadwalkan via WhatsApp")
		if err != nil {
			return reply("approved_scheduled", "gagal", "Maaf Kak, konten belum bisa dijadwalkan: "+err.Error())
		}
		label, clock := s.postLabel(scheduled.ScheduledAt)
		return reply("approved_scheduled", scheduled.Status,
			fmt.Sprintf("Siap Kak %s, konten %s dijadwalkan %s jam %s.", business.Name, s.productName(scheduled), label, clock))

	case text == "2" || strings.Contains(text, "regen"):
		if _, err := s.RegeneratePost(ctx, post.ID, "whatsapp"); err != nil {
			msg := "Maaf Kak, konten gagal dibuat ulang: " + err.Error()
			if errors.Is(err, ErrQuota) {
				msg = "Maaf Kak, kuota generate AI bulan ini habis. Coba lagi bulan depan atau ubah manual di dashboard."
			}
			return reply("regenerated", "gagal", msg)
		}
		if _, err := s.SendApprovalRequest(ctx, link.BusinessID, post.ID); err != nil {
			s.Logger.Printf("wa: kirim ulang ringkasan setelah regen gagal: %v", err)
		}
		return reply("regenerated", "regenerated", "Konten sudah dibuat ulang, ringkasan barunya menyusul. Balas 1 untuk setuju.")

	case text == "3" || strings.Contains(text, "tunda"):
		if post.Status != models.StatusDraft {
			if _, err := s.Store.DB.Exec(`UPDATE content_posts SET status = ?, updated_at = ? WHERE id = ? AND status IN (?, ?)`,
				models.StatusDraft, now(), post.ID, models.StatusDraft, models.StatusApproved); err != nil {
				return WAInboundResult{}, err
			}
			note := "ditunda via WhatsApp"
			if extra := strings.TrimSpace(in.Message); extra != "3" && strings.ToLower(extra) != "tunda" {
				note += ": " + truncateText(extra, 120)
			}
			if err := s.addLog(post.ID, "whatsapp", post.Status, models.StatusDraft, note); err != nil {
				return WAInboundResult{}, err
			}
		}
		return reply("deferred", models.StatusDraft, "Baik Kak, konten dikembalikan ke draf. Silakan ubah di dashboard sebelum diajukan lagi.")

	default:
		return reply("help", "help", "Maaf Kak, perintah tidak dikenali. Balas 1 (SETUJU), 2 (REGEN), atau 3 (TUNDA).")
	}
}

// waTargetPost: post yang sedang menunggu persetujuan — utamakan yang terakhir
// dikirimi approval_request, kalau sudah tidak pending ambil draf/approved terdekat.
func (s *Service) waTargetPost(businessID int64) (models.Post, error) {
	var postID int64
	_ = s.Store.DB.QueryRow(`SELECT l.post_id FROM whatsapp_message_logs l
		JOIN content_posts p ON p.id = l.post_id
		WHERE l.business_id = ? AND l.direction = 'outbound' AND l.message_type = 'approval_request'
		  AND l.status = 'sent' AND p.status IN (?, ?)
		ORDER BY l.id DESC LIMIT 1`, businessID, models.StatusDraft, models.StatusApproved).Scan(&postID)
	if postID != 0 {
		if p, err := s.GetPost(postID); err == nil {
			return p, nil
		}
	}
	pending, err := s.pendingPosts(businessID)
	if err != nil {
		return models.Post{}, err
	}
	if len(pending) == 0 {
		return models.Post{}, ErrNotFound
	}
	return pending[0], nil
}

func (s *Service) waLinkByPhone(phone string) (WALink, error) {
	if phone == "" {
		return WALink{}, ErrNotFound
	}
	l, err := s.scanWALink(s.Store.DB.QueryRow(`SELECT `+waLinkColumns+` FROM whatsapp_links WHERE phone_e164 = ?`, phone))
	if errors.Is(err, sql.ErrNoRows) {
		return WALink{}, ErrNotFound
	}
	if err != nil {
		return WALink{}, err
	}
	// Nomor pengirim harus sama dengan nomor WA di Profil UMKM yang aktif.
	business, err := s.GetBusiness(l.BusinessID)
	if err != nil || normalizePhoneE164(business.WhatsApp, "62") != phone {
		return WALink{}, ErrNotFound
	}
	return l, nil
}

// ListWALogs mengambil riwayat pesan terbaru milik satu usaha (atau semua kalau businessID 0).
func (s *Service) ListWALogs(businessID int64, limit int) ([]WAMessageLog, error) {
	if limit <= 0 || limit > 200 {
		limit = 20
	}
	query := `SELECT id, business_id, post_id, direction, provider_message_id, message_type, payload_summary, status, created_at
		FROM whatsapp_message_logs`
	args := []any{}
	if businessID > 0 {
		query += ` WHERE business_id = ?`
		args = append(args, businessID)
	}
	query += ` ORDER BY id DESC LIMIT ?`
	args = append(args, limit)
	rows, err := s.Store.DB.Query(query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []WAMessageLog{}
	for rows.Next() {
		var l WAMessageLog
		if err := rows.Scan(&l.ID, &l.BusinessID, &l.PostID, &l.Direction, &l.ProviderMessageID, &l.MessageType, &l.PayloadSummary, &l.Status, &l.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, l)
	}
	return out, rows.Err()
}

// WASummary menghitung ringkasan WhatsApp untuk panel admin.
func (s *Service) WASummary() WASummary {
	sum := WASummary{Mode: s.WAModeSafe(), RateLimitPerHour: s.Cfg.WARatePerHour}
	if sum.RateLimitPerHour <= 0 {
		sum.RateLimitPerHour = 20
	}
	count := func(query string, args ...any) int {
		var n int
		_ = s.Store.DB.QueryRow(query, args...).Scan(&n)
		return n
	}
	sum.LinksVerified = count(`SELECT COUNT(*) FROM whatsapp_links WHERE status = 'verified'`)
	sum.LinksPending = count(`SELECT COUNT(*) FROM whatsapp_links WHERE status = 'pending_verify'`)
	since := time.Now().UTC().Add(-24 * time.Hour).Format(time.RFC3339)
	sum.Sent24h = count(`SELECT COUNT(*) FROM whatsapp_message_logs WHERE direction = 'outbound' AND status = 'sent' AND created_at >= ?`, since)
	sum.Failed24h = count(`SELECT COUNT(*) FROM whatsapp_message_logs WHERE direction = 'outbound' AND status = 'failed' AND created_at >= ?`, since)
	sum.RateLimited24h = count(`SELECT COUNT(*) FROM whatsapp_message_logs WHERE status = 'rate_limited' AND created_at >= ?`, since)
	sum.Inbound24h = count(`SELECT COUNT(*) FROM whatsapp_message_logs WHERE direction = 'inbound' AND created_at >= ?`, since)
	return sum
}

// fetchWAMedia mengunduh gambar dari URL provider atau base64 (uji lokal).
func (s *Service) fetchWAMedia(ctx context.Context, in WAInbound) ([]byte, string, error) {
	var data []byte
	ext := ".jpg"
	if in.MediaMime != "" {
		if guess, ok := mimeExt[strings.ToLower(strings.TrimSpace(in.MediaMime))]; ok {
			ext = guess
		}
	}
	switch {
	case strings.TrimSpace(in.MediaBase64) != "":
		raw := in.MediaBase64
		if i := strings.Index(raw, ","); i >= 0 && strings.HasPrefix(raw, "data:") {
			raw = raw[i+1:]
		}
		b, err := base64.StdEncoding.DecodeString(strings.TrimSpace(raw))
		if err != nil {
			return nil, "", fmt.Errorf("%w: media_base64 tidak valid", ErrInvalid)
		}
		data = b
	case strings.TrimSpace(in.MediaURL) != "":
		req, err := http.NewRequestWithContext(ctx, http.MethodGet, in.MediaURL, nil)
		if err != nil {
			return nil, "", fmt.Errorf("%w: media_url tidak valid", ErrInvalid)
		}
		resp, err := (&http.Client{Timeout: 20 * time.Second}).Do(req)
		if err != nil {
			return nil, "", fmt.Errorf("gagal unduh media: %w", err)
		}
		defer resp.Body.Close()
		if resp.StatusCode >= 300 {
			return nil, "", fmt.Errorf("media_url balas HTTP %d", resp.StatusCode)
		}
		data, err = io.ReadAll(io.LimitReader(resp.Body, 6<<20))
		if err != nil {
			return nil, "", err
		}
		if resp.Header.Get("Content-Type") != "" {
			if guess, ok := mimeExt[strings.ToLower(strings.TrimSpace(strings.Split(resp.Header.Get("Content-Type"), ";")[0]))]; ok && in.MediaMime == "" {
				ext = guess
			}
		}
	default:
		return nil, "", fmt.Errorf("%w: tidak ada media", ErrInvalid)
	}
	if len(data) == 0 {
		return nil, "", fmt.Errorf("%w: berkas media kosong", ErrInvalid)
	}
	return data, ext, nil
}

var mimeExt = map[string]string{
	"image/jpeg": ".jpg", "image/jpg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/svg+xml": ".svg",
}

func (s *Service) appURL() string {
	for _, origin := range strings.Split(s.Cfg.CORSOrigins, ",") {
		if o := strings.TrimSpace(origin); o != "" {
			return strings.TrimRight(o, "/")
		}
	}
	return s.Cfg.PublicBaseURL
}

// normalizePhoneID: "0812-3456-7890" / "+62 812..." -> "62812...".
// normalizePhoneE164 menyeragamkan nomor ke format internasional tanpa "+"
// (mis. 0812-3456 -> 628123456). defaultCountryCode dipakai kalau nomor lokal.
func normalizePhoneE164(raw, defaultCountryCode string) string {
	cc := digitsOnly(defaultCountryCode)
	if cc == "" {
		cc = "62"
	}
	digits := digitsOnly(raw)
	if digits == "" {
		return ""
	}
	if strings.HasPrefix(strings.TrimSpace(raw), "+") {
		return digits
	}
	if strings.HasPrefix(digits, "0") {
		rest := strings.TrimLeft(digits, "0")
		if rest == "" {
			return ""
		}
		return cc + rest
	}
	if strings.HasPrefix(digits, cc) {
		return digits
	}
	if strings.HasPrefix(digits, "8") {
		return cc + digits
	}
	return digits
}

func normalizePhoneID(raw string) string {
	return normalizePhoneE164(raw, "62")
}

// NormalizePhoneE164 versi ekspor untuk handler HTTP.
func NormalizePhoneE164(raw, defaultCountryCode string) string {
	return normalizePhoneE164(raw, defaultCountryCode)
}

func otpCode() string {
	n, _ := rand.Int(rand.Reader, big.NewInt(900000))
	return strconv.FormatInt(n.Int64()+100000, 10)
}

func truncateText(s string, n int) string {
	s = strings.Join(strings.Fields(s), " ")
	if len([]rune(s)) > n {
		r := []rune(s)
		return string(r[:n]) + "…"
	}
	return s
}

// mediaProductName: baris pertama teks jadi nama menu (maks 60 karakter).
func mediaProductName(text string) string {
	line := strings.TrimSpace(strings.Split(strings.TrimSpace(text), "\n")[0])
	line = regexp.MustCompile(`\s+`).ReplaceAllString(line, " ")
	if line == "" {
		return "Menu dari WhatsApp " + time.Now().In(jakartaZone()).Format("2 Jan 15:04")
	}
	if len([]rune(line)) > 60 {
		line = string([]rune(line)[:60])
	}
	return line
}

var pricePattern = regexp.MustCompile(`(?i)(?:rp\.?\s*)?(\d{1,3}(?:\.\d{3})+|\d{1,7})\s*(?:ribu|rb)?`)

// parsePrice: "15.000" / "Rp 15.000" / "20rb" -> rupiah; tidak ketemu = 0.
func parsePrice(text string) int {
	m := pricePattern.FindStringSubmatch(text)
	if len(m) < 2 {
		return 0
	}
	raw := strings.ToLower(text)
	cleaned := strings.ReplaceAll(m[1], ".", "")
	val, err := strconv.Atoi(cleaned)
	if err != nil {
		return 0
	}
	if strings.Contains(raw, "rb") || strings.Contains(raw, "ribu") {
		if val < 1000 {
			val *= 1000
		}
	}
	if val > 100_000_000 {
		return 0
	}
	return val
}

// pendingPosts: draf + approved dengan jadwal terdekat (kandidat persetujuan).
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

// digitsOnly: sisakan angka dari string nomor.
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
	jakarta := jakartaZone()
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
