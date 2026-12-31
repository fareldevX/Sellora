// Worker auto-post: mempoll post berstatus scheduled yang sudah jatuh tempo.
//
// ponytail: antrean = baris content_posts (tanpa Redis); pindah ke Redis/queue
// terpisah kalau jumlah post per menit sudah bikin polling boros.
package main

import (
	"context"
	"log"
	"os"
	"os/signal"
	"syscall"
	"time"

	"sellora/api/internal/config"
	"sellora/api/internal/service"
	"sellora/api/internal/store"
)

func main() {
	cfg := config.Load()

	st, err := store.Open(cfg.DBPath)
	if err != nil {
		log.Fatalf("database gagal dibuka: %v", err)
	}
	defer st.Close()

	svc := service.New(cfg, st, log.Default())
	interval := time.Duration(cfg.QueuePoll) * time.Second
	log.Printf("worker auto-post jalan, poll tiap %s (publish_mode=%s, max_retries=%d)", interval, cfg.PublishMode, cfg.PublishMaxRetries)

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	tick := time.NewTicker(interval)
	defer tick.Stop()

	for {
		runOnce(ctx, svc)
		select {
		case <-ctx.Done():
			log.Print("worker berhenti")
			return
		case <-tick.C:
		}
	}
}

func runOnce(ctx context.Context, svc *service.Service) {
	if err := svc.PruneSessions(); err != nil {
		log.Printf("prune sesi gagal: %v", err)
	}
	if n := svc.RefreshExpiringTokens(ctx); n > 0 {
		log.Printf("token instagram diperpanjang: %d akun", n)
	}
	results, err := svc.PublishDue(ctx, 10)
	if err != nil {
		log.Printf("publish gagal: %v", err)
		return
	}
	for _, r := range results {
		log.Printf("post %d -> %s remote=%s err=%s", r.PostID, r.Status, r.Remote, r.Error)
	}
}
