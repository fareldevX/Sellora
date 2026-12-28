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
	AppEnv        string // dev | prod (default dev untuk lokal)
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
	MediaProvider string
	SocialDriver  string
	DryRun        bool

	// Tahap 8: auto-post scheduler & social publisher.
	PublishMode       string // mock | meta
	PublishLatencyMS  int
	ForceFailRate     float64
	PublishMaxRetries int
	RetryBaseSeconds  int
	GraphVersion      string

	// Tahap 9: WhatsApp approval & quick-upload companion.
	WAMode        string // mock | live
	WALatencyMS   int
	WAPhoneID     string
	WAToken       string
	WAGraphVer    string
	WAAppSecret   string // app secret Meta untuk verifikasi X-Hub-Signature-256 (wajib mode live)
	WARatePerHour int    // batas pesan keluar per UMKM per jam
}

func Load() Config {
	_ = godotenv.Load()

	dataDir := env("DATA_DIR", "../data")

	return Config{
		AppEnv:        strings.ToLower(env("APP_ENV", "dev")),
		Host:          env("HOST", "0.0.0.0"),
		Port:          intEnv("PORT", 3000),
		CORSOrigins:   corsOrigins(env("CORS_ORIGINS", "http://localhost:5173"), strings.ToLower(env("APP_ENV", "dev"))),
		PublicBaseURL: strings.TrimRight(env("PUBLIC_BASE_URL", "http://localhost:3000"), "/"),
		DataDir:       dataDir,
		DBPath:        env("DB_PATH", filepath.Join(dataDir, "sellora.db")),
		QueuePoll:     intEnv("QUEUE_POLL_SECONDS", 5),
		AIMode:        strings.ToLower(env("AI_MODE", "mock")),
		AIQuota:       intEnv("AI_MONTHLY_QUOTA", 30),
		AllowMock:     env("ALLOW_MOCK_FALLBACK", "true") == "true",
		AIVaultSecret: env("AI_VAULT_SECRET", ""),
		LLMProvider:   env("LLM_PROVIDER", "mock"),
		LLMAPIKey:     os.Getenv("LLM_API_KEY"),
		LLMModel:      env("LLM_MODEL", ""),
		LLMBaseURL:    env("LLM_BASE_URL", ""),
		MediaProvider: env("MEDIA_PROVIDER", "mock"),
		SocialDriver:  env("SOCIAL_DRIVER", "dry-run"),
		DryRun:        env("AUTO_POST_DRY_RUN", "true") == "true",

		PublishMode:       env("PUBLISH_MODE", defaultPublishMode(env("SOCIAL_DRIVER", "dry-run"))),
		PublishLatencyMS:  intEnv("PUBLISH_MOCK_LATENCY_MS", 150),
		ForceFailRate:     floatEnv("FORCE_FAIL_RATE", 0),
		PublishMaxRetries: intEnv("PUBLISH_MAX_RETRIES", 3),
		RetryBaseSeconds:  intEnv("PUBLISH_RETRY_BASE_SECONDS", 60),
		GraphVersion:      env("META_GRAPH_VERSION", "v21.0"),

		WAMode:        strings.ToLower(env("WA_MODE", "mock")),
		WALatencyMS:   intEnv("WA_MOCK_LATENCY_MS", 80),
		WAPhoneID:     env("WA_PHONE_NUMBER_ID", ""),
		WAToken:       env("WA_ACCESS_TOKEN", ""),
		WAGraphVer:    env("WA_GRAPH_VERSION", env("META_GRAPH_VERSION", "v21.0")),
		WAAppSecret:   env("WA_APP_SECRET", ""),
		WARatePerHour: intEnv("WA_RATE_LIMIT_PER_HOUR", 20),
	}
}

// corsOrigins: trim per-origin; wildcard hanya boleh di luar dev kalau memang
// diminta eksplisit (CORS_ORIGINS="*"); daftar kosong jatuh ke localhost dev.
func corsOrigins(raw, appEnv string) string {
	var out []string
	for _, o := range strings.Split(raw, ",") {
		o = strings.TrimSpace(o)
		if o == "" {
			continue
		}
		if o == "*" && appEnv != "dev" {
			continue
		}
		out = append(out, o)
	}
	if len(out) == 0 {
		return "http://localhost:5173"
	}
	return strings.Join(out, ",")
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

func floatEnv(key string, fallback float64) float64 {
	if v, err := strconv.ParseFloat(strings.TrimSpace(os.Getenv(key)), 64); err == nil && v >= 0 {
		return v
	}
	return fallback
}

// defaultPublishMode: SOCIAL_DRIVER lama (dry-run) dipetakan ke PUBLISH_MODE=mock.
func defaultPublishMode(driver string) string {
	if driver == "meta" || driver == "live" {
		return "meta"
	}
	return "mock"
}
