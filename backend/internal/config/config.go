// Package config membaca konfigurasi dari environment / berkas .env.
package config

import (
	"os"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/joho/godotenv"
)

type Config struct {
	Host          string
	Port          int
	CORSOrigins   string
	PublicBaseURL string
	DataDir       string
	DBPath        string
	QueuePoll     int
	AIMode        string // mock | live
	LLMProvider   string
	LLMAPIKey     string
	LLMModel      string
	LLMBaseURL    string
	AIQuota       int // batas generate AI per UMKM per bulan (default; bisa dioverride di panel admin)
	AllowMock     bool
	AIVaultSecret string
	MediaProvider     string
	SocialDriver      string
	DryRun            bool
	PPhFinalRate      float64
	PPhFinalThreshold int64
}

func Load() Config {
	_ = godotenv.Load()

	dataDir := env("DATA_DIR", "../data")

	return Config{
		Host:              env("HOST", "0.0.0.0"),
		Port:              intEnv("PORT", 3000),
		CORSOrigins:       env("CORS_ORIGINS", "http://localhost:5173"),
		PublicBaseURL:     strings.TrimRight(env("PUBLIC_BASE_URL", "http://localhost:3000"), "/"),
		DataDir:           dataDir,
		DBPath:            env("DB_PATH", filepath.Join(dataDir, "sellora.db")),
		QueuePoll:         intEnv("QUEUE_POLL_SECONDS", 5),
		AIMode:            strings.ToLower(env("AI_MODE", "mock")),
		AIQuota:           intEnv("AI_MONTHLY_QUOTA", 30),
		AllowMock:         env("ALLOW_MOCK_FALLBACK", "true") == "true",
		AIVaultSecret:     env("AI_VAULT_SECRET", ""),
		LLMProvider:       env("LLM_PROVIDER", "mock"),
		LLMAPIKey:         os.Getenv("LLM_API_KEY"),
		LLMModel:          env("LLM_MODEL", ""),
		LLMBaseURL:        env("LLM_BASE_URL", ""),
		MediaProvider:     env("MEDIA_PROVIDER", "mock"),
		SocialDriver:      env("SOCIAL_DRIVER", "dry-run"),
		DryRun:            env("AUTO_POST_DRY_RUN", "true") == "true",
		PPhFinalRate:      floatEnv("PPH_FINAL_RATE", 0.005),
		PPhFinalThreshold: int64Env("PPH_FINAL_THRESHOLD", 500000000),
	}
}

func (c Config) Addr() string { return c.Host + ":" + strconv.Itoa(c.Port) }

func (c Config) UploadsDir() string { return filepath.Join(c.DataDir, "uploads") }

func (c Config) PostersDir() string { return filepath.Join(c.DataDir, "posters") }

func env(key, fallback string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return fallback
}

func intEnv(key string, fallback int) int {
	if v, err := strconv.Atoi(strings.TrimSpace(os.Getenv(key))); err == nil && v > 0 {
		return v
	}
	return fallback
}

func int64Env(key string, fallback int64) int64 {
	if v, err := strconv.ParseInt(strings.TrimSpace(os.Getenv(key)), 10, 64); err == nil && v > 0 {
		return v
	}
	return fallback
}

func floatEnv(key string, fallback float64) float64 {
	if v, err := strconv.ParseFloat(strings.TrimSpace(os.Getenv(key)), 64); err == nil && v > 0 {
		return v
	}
	return fallback
}
