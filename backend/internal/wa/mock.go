package wa

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"strings"
	"time"
)

// mockNotifier: uji lokal. Tidak memanggil jaringan; id pesan palsu
// "mock-wa-<unix>-<acak>". Validasi nomor & isi kosong tetap dilakukan.
type mockNotifier struct{ cfg Config }

func (m *mockNotifier) Mode() string { return "mock" }

func (m *mockNotifier) Send(ctx context.Context, req Request) (Result, error) {
	if strings.TrimSpace(req.To) == "" {
		return Result{}, &Error{Code: 400, Message: "nomor tujuan kosong"}
	}
	if strings.TrimSpace(req.Body) == "" && strings.TrimSpace(req.MediaURL) == "" {
		return Result{}, &Error{Code: 400, Message: "isi pesan kosong"}
	}
	if d := time.Duration(m.cfg.LatencyMS) * time.Millisecond; d > 0 {
		select {
		case <-ctx.Done():
			return Result{}, &Error{Code: 504, Message: "timeout saat kirim (mock)"}
		case <-time.After(d):
		}
	}
	buf := make([]byte, 3)
	_, _ = rand.Read(buf)
	id := fmt.Sprintf("mock-wa-%d-%s", time.Now().Unix(), hex.EncodeToString(buf))
	summary := strings.TrimSpace(req.Body)
	if len(summary) > 160 {
		summary = summary[:160] + "…"
	}
	return Result{MessageID: id, ResponseCode: 200, Summary: summary}, nil
}
