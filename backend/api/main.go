// Sellora API: server HTTP (Fiber) untuk dashboard dan companion.
package main

import (
	"context"
	"log"
	"os"
	"os/signal"
	"syscall"
	"time"

	"sellora/api/internal/config"
	"sellora/api/internal/httpapi"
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
	if err := svc.EnsureSuperAdmin(); err != nil {
		log.Fatalf("seed super admin gagal: %v", err)
	}
	if err := svc.EnsureDemoSeed(context.Background()); err != nil {
		log.Fatalf("seed demo gagal: %v", err)
	}
	app := httpapi.NewApp(cfg, svc)

	serverErr := make(chan error, 1)
	go func() { serverErr <- app.Listen(cfg.Addr()) }()
	log.Printf("Sellora API jalan di %s (db=%s, storage=%s, llm=%s, social=%s)",
		cfg.Addr(), cfg.DBPath, cfg.DataDir, cfg.LLMProvider, cfg.SocialDriver)

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	select {
	case err := <-serverErr:
		if err != nil {
			log.Fatalf("server gagal: %v", err)
		}
	case <-ctx.Done():
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		if err := app.ShutdownWithContext(shutdownCtx); err != nil {
			log.Printf("graceful shutdown gagal: %v", err)
		}
	}
}
