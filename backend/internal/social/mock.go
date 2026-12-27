package social

import (
	"context"
	"fmt"
	"log"
	"math/rand"
	"os"
	"strings"
	"time"
)

// Mock = adapter default (PUBLISH_MODE=mock): validasi konten, simulasi
// latensi, kembalikan external_post_id palsu, bisa disuruh gagal acak.
type Mock struct {
	Latency       time.Duration
	ForceFailRate float64
	Logger        *log.Logger
}

func (m *Mock) Name() string { return "mock" }

func (m *Mock) Publish(ctx context.Context, req PublishRequest) (Result, error) {
	summary := fmt.Sprintf("mock publish platform=%s post=%d key=%s", req.Platform, req.PostID, req.IdempotencyKey)
	if strings.TrimSpace(req.Caption) == "" {
		return Result{ResponseCode: 400, Summary: summary}, newErr(400, "caption kosong")
	}
	hasImage := strings.TrimSpace(req.ImageURL) != ""
	if !hasImage && strings.TrimSpace(req.ImagePath) != "" {
		if _, err := os.Stat(req.ImagePath); err == nil {
			hasImage = true
		}
	}
	if !hasImage {
		return Result{ResponseCode: 400, Summary: summary}, newErr(400, "poster belum dirender (gambar tidak ditemukan)")
	}

	select {
	case <-ctx.Done():
		return Result{ResponseCode: 0, Summary: summary}, newErr(504, "dibatalkan: %v", ctx.Err())
	case <-time.After(m.Latency):
	}

	if m.ForceFailRate > 0 && rand.Float64() < m.ForceFailRate {
		if m.Logger != nil {
			m.Logger.Printf("mock publish gagal (simulasi) post=%d", req.PostID)
		}
		return Result{ResponseCode: 503, Summary: summary}, newErr(503, "mock: kegagalan simulasi (FORCE_FAIL_RATE)")
	}

	id := fmt.Sprintf("mock-%s-%d-%d", req.Platform, req.PostID, time.Now().UnixNano()%1_000_000)
	return Result{ExternalID: id, ResponseCode: 200, Summary: summary}, nil
}
