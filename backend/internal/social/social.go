// Package social adalah lapisan adapter publikasi ke media sosial.
// Kontrak: Publisher.Publish dipakai worker auto-post dan tombol Publish Now.
package social

import (
	"context"
	"fmt"
	"log"
	"strings"
	"time"
)

type PublishRequest struct {
	PostID         int64
	Platform       string
	Caption        string
	ImagePath      string // berkas lokal hasil render poster
	ImageURL       string // URL publik gambar (dipakai Meta Graph)
	AccessToken    string // sudah didekripsi oleh pemanggil
	ExternalID     string // external_account_id: IG user id / FB page id
	Handle         string
	TokenExpiresAt string
	IdempotencyKey string
}

type Result struct {
	ExternalID   string
	ResponseCode int
	Summary      string // ringkasan request untuk social_publish_logs (tanpa token)
}

// Error = kegagalan terkontrol dari adapter (kode HTTP + kode Meta + klasifikasi retry).
type Error struct {
	Code        int
	MetaCode    int
	MetaSubcode int
	Transient   bool
	Message     string
}

func (e *Error) Error() string { return e.Message }

// IsAuthExpired true jika token tidak ada, kedaluwarsa, atau ditolak Meta (kode 190/102/401).
func (e *Error) IsAuthExpired() bool {
	if e == nil {
		return false
	}
	return e.Code == 401 || e.MetaCode == 190 || e.MetaCode == 102
}

// IsTransient true untuk error sementara yang layak di-retry (429, 5xx, timeout, rate limit Meta).
func (e *Error) IsTransient() bool {
	if e == nil || e.IsAuthExpired() {
		return false
	}
	if e.Transient || e.Code == 429 || e.Code >= 500 {
		return true
	}
	switch e.MetaCode {
	case 4, 17, 32, 613:
		return true
	}
	return false
}

func newErr(code int, format string, args ...any) *Error {
	return &Error{Code: code, Transient: code == 429 || code >= 500, Message: fmt.Sprintf(format, args...)}
}

type Publisher interface {
	Name() string
	Publish(ctx context.Context, req PublishRequest) (Result, error)
}

type Config struct {
	Mode               string // mock | dry_run | live
	LatencyMS          int
	ForceFailRate      float64 // 0..1, khusus mock (uji retry)
	GraphVersion       string
	PublicMediaBaseURL string
	Logger             *log.Logger
}

// New memilih adapter sesuai PUBLISH_MODE (mock default; dry_run dan live memakai MetaGraphPublisherAdapter).
func New(cfg Config) Publisher {
	mode := strings.ToLower(strings.TrimSpace(cfg.Mode))
	switch mode {
	case "live", "meta":
		return &MetaGraphPublisherAdapter{
			Version:            cfg.GraphVersion,
			PublicMediaBaseURL: cfg.PublicMediaBaseURL,
			DryRun:             false,
			Logger:             cfg.Logger,
		}
	case "dry_run", "dry-run":
		return &MetaGraphPublisherAdapter{
			Version:            cfg.GraphVersion,
			PublicMediaBaseURL: cfg.PublicMediaBaseURL,
			DryRun:             true,
			Logger:             cfg.Logger,
		}
	case "", "mock":
		lat := cfg.LatencyMS
		if lat <= 0 {
			lat = 150
		}
		return &Mock{Latency: time.Duration(lat) * time.Millisecond, ForceFailRate: cfg.ForceFailRate, Logger: cfg.Logger}
	default:
		return &Mock{Latency: time.Duration(150) * time.Millisecond, Logger: cfg.Logger}
	}
}
