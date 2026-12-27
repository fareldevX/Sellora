// Package wa: adapter kirim pesan WhatsApp (mock + Meta Cloud API).
// Dipakai service untuk notifikasi approval, balasan perintah, dan konfirmasi upload.
package wa

import (
	"context"
	"log"
)

// Request = satu pesan keluar. MediaURL opsional (preview poster).
type Request struct {
	To       string // nomor tujuan format E.164, mis. 6281234567890
	Body     string
	MediaURL string
	Kind     string // approval_request | reply | system (buat ringkasan log)
}

// Result = jejak pengiriman yang dicatat ke whatsapp_message_logs.
type Result struct {
	MessageID    string
	ResponseCode int
	Summary      string
}

// Error = kegagalan terkontrol dari adapter (kode HTTP + pesan jelas).
type Error struct {
	Code    int
	Message string
}

func (e *Error) Error() string { return e.Message }

// Notifier kontrak adapter yang bisa ditukar lewat env WA_MODE.
type Notifier interface {
	Send(ctx context.Context, req Request) (Result, error)
	Mode() string
}

type Config struct {
	Mode         string // mock | live
	LatencyMS    int
	BaseURL      string
	PhoneID      string
	Token        string
	GraphVersion string
	Logger       *log.Logger
}

// New memilih adapter: "live" -> Meta Cloud API, selain itu mock.
func New(cfg Config) Notifier {
	if cfg.Logger == nil {
		cfg.Logger = log.Default()
	}
	if cfg.Mode == "live" {
		return &metaNotifier{cfg: cfg}
	}
	return &mockNotifier{cfg: cfg}
}
