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
	PublishMode        string // mock | dry_run | live
	PublishLatencyMS   int
	ForceFailRate      float64
	PublishMaxRetries  int
	RetryBaseSeconds   int
	GraphVersion       string
	PublicMediaBaseURL string
	MetaAppID          string // app Meta untuk OAuth Instagram Login
	MetaAppSecret      string
	IGRedirectURI      string // kosong = PublicBaseURL + /api/v1/admin/social/instagram/callback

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

		PublishMode:        normalizePublishMode(env("PUBLISH_MODE", ""), env("SOCIAL_DRIVER", "dry-run")),
		PublishLatencyMS:   intEnv("PUBLISH_MOCK_LATENCY_MS", 150),
		ForceFailRate:      floatEnv("FORCE_FAIL_RATE", 0),
		PublishMaxRetries:  intEnv("PUBLISH_MAX_RETRIES", 3),
		RetryBaseSeconds:   intEnv("PUBLISH_RETRY_BASE_SECONDS", 60),
		GraphVersion:       env("META_GRAPH_VERSION", "v21.0"),
		PublicMediaBaseURL: strings.TrimRight(env("PUBLIC_MEDIA_BASE_URL", ""), "/"),
		MetaAppID:          env("META_APP_ID", ""),
		MetaAppSecret:      env("META_APP_SECRET", ""),
		IGRedirectURI:      strings.TrimRight(env("IG_OAUTH_REDIRECT_URI", ""), "/"),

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

// EffectivePublicMediaBaseURL mengembalikan PUBLIC_MEDIA_BASE_URL jika diisi,
// atau fallback ke PUBLIC_BASE_URL.
func (c Config) EffectivePublicMediaBaseURL() string {
	if v := strings.TrimRight(strings.TrimSpace(c.PublicMediaBaseURL), "/"); v != "" {
		return v
	}
	return strings.TrimRight(strings.TrimSpace(c.PublicBaseURL), "/")
}

// IsMediaHTTPS mengecek apakah URL media publik memakai skema HTTPS.
func (c Config) IsMediaHTTPS() bool {
	return strings.HasPrefix(strings.ToLower(c.EffectivePublicMediaBaseURL()), "https://")
}

// EffectiveIGRedirectURI = redirect URI OAuth Instagram; harus berasal dari
// PUBLIC_BASE_URL yang bisa diakses publik (domain HTTPS tetap di produksi).
func (c Config) EffectiveIGRedirectURI() string {
	if v := strings.TrimRight(strings.TrimSpace(c.IGRedirectURI), "/"); v != "" {
		return v
	}
	return strings.TrimRight(strings.TrimSpace(c.PublicBaseURL), "/") + "/api/v1/admin/social/instagram/callback"
}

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

// normalizePublishMode memetakan PUBLISH_MODE (mock | dry_run | live) dan alias lama.
func normalizePublishMode(raw, driver string) string {
	v := strings.ToLower(strings.TrimSpace(raw))
	if v == "" {
		return defaultPublishMode(driver)
	}
	switch v {
	case "live", "meta":
		return "live"
	case "dry_run", "dry-run":
		return "dry_run"
	case "mock":
		return "mock"
	default:
		return "mock"
	}
}

// defaultPublishMode: SOCIAL_DRIVER lama dipetakan ke mock / live.
func defaultPublishMode(driver string) string {
	switch strings.ToLower(strings.TrimSpace(driver)) {
	case "meta", "live":
		return "live"
	case "dry_run", "dry-run":
		return "mock"
	default:
		return "mock"
	}
}
