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

// Error = kegagalan terkontrol dari adapter (kode HTTP + pesan).
type Error struct {
	Code    int
	Message string
}

func (e *Error) Error() string { return e.Message }

func newErr(code int, format string, args ...any) *Error {
	return &Error{Code: code, Message: fmt.Sprintf(format, args...)}
}

type Publisher interface {
	Name() string
	Publish(ctx context.Context, req PublishRequest) (Result, error)
}

type Config struct {
	Mode          string // mock | meta
	LatencyMS     int
	ForceFailRate float64 // 0..1, khusus mock (uji retry)
	GraphVersion  string
	Logger        *log.Logger
}

// New memilih adapter sesuai PUBLISH_MODE (mock default; meta siap dipakai
// kalau token IG/FB valid).
func New(cfg Config) Publisher {
	mode := strings.ToLower(strings.TrimSpace(cfg.Mode))
	switch mode {
	case "meta", "live":
		return &MetaGraph{Version: cfg.GraphVersion, Logger: cfg.Logger}
	case "", "mock", "dry-run":
		lat := cfg.LatencyMS
		if lat <= 0 {
			lat = 150
		}
		return &Mock{Latency: time.Duration(lat) * time.Millisecond, ForceFailRate: cfg.ForceFailRate, Logger: cfg.Logger}
	default:
		return &Mock{Latency: time.Duration(150) * time.Millisecond, Logger: cfg.Logger}
	}
}
