// Package httpapi menyusun router Fiber untuk Sellora API.
package httpapi

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/cors"
	"github.com/gofiber/fiber/v2/middleware/logger"
	"github.com/gofiber/fiber/v2/middleware/recover"

	"sellora/api/internal/config"
	"sellora/api/internal/models"
	"sellora/api/internal/service"
)

func NewApp(cfg config.Config, svc *service.Service) *fiber.App {
	app := fiber.New(fiber.Config{
		AppName:               "Sellora API",
		DisableStartupMessage: true,
		ErrorHandler: func(c *fiber.Ctx, err error) error {
			code := fiber.StatusInternalServerError
			var fiberErr *fiber.Error
			if errors.As(err, &fiberErr) {
				code = fiberErr.Code
			}
			switch {
			case errors.Is(err, service.ErrNotFound):
				code = fiber.StatusNotFound
			case errors.Is(err, service.ErrInvalid):
				code = fiber.StatusBadRequest
			case errors.Is(err, service.ErrForbidden):
				code = fiber.StatusForbidden
			case errors.Is(err, service.ErrQuota):
				code = fiber.StatusTooManyRequests
			}
			return c.Status(code).JSON(fiber.Map{
				"error":   httpErrorMessage(code),
				"message": err.Error(),
			})
		},
	})

	app.Use(recover.New())
	app.Use(logger.New())
	// Header keamanan dasar (pengganti helmet, tanpa dependensi tambahan).
	app.Use(func(c *fiber.Ctx) error {
		c.Set("X-Content-Type-Options", "nosniff")
		c.Set("X-Frame-Options", "DENY")
		c.Set("Referrer-Policy", "strict-origin-when-cross-origin")
		c.Set("Content-Security-Policy", "default-src 'none'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'")
		return c.Next()
	})
	// Tolak path berisi segmen dotfile (.env, .ai_vault_secret, .git) sebelum static.
	app.Use(func(c *fiber.Ctx) error {
		for _, seg := range strings.Split(c.Path(), "/") {
			if strings.HasPrefix(seg, ".") {
				return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "not_found", "message": "tidak ditemukan"})
			}
		}
		return c.Next()
	})
	app.Use(cors.New(cors.Config{
		AllowOrigins: cfg.CORSOrigins,
		AllowHeaders: "Origin, Content-Type, Accept, Authorization",
	}))

	// Hanya uploads/ yang publik lewat /media; poster lewat /posters.
	// DATA_DIR (sellora.db, secret vault) tidak pernah tersaji.
	app.Static("/media", cfg.UploadsDir())
	app.Static("/posters", cfg.PostersDir())

	app.Get("/", func(c *fiber.Ctx) error {
		return c.JSON(fiber.Map{"name": "Sellora API", "status": "ok"})
	})
	app.Get("/health", func(c *fiber.Ctx) error {
		return c.JSON(fiber.Map{"status": "ok"})
	})
	app.Get("/ready", func(c *fiber.Ctx) error {
		if err := svc.Store.DB.Ping(); err != nil {
			return c.Status(fiber.StatusServiceUnavailable).JSON(fiber.Map{"status": "not ready", "message": err.Error()})
		}
		return c.JSON(fiber.Map{"status": "ready"})
	})

	shareBase := strings.Split(cfg.CORSOrigins, ",")[0]
	if v := strings.TrimSpace(shareBase); v == "" {
		shareBase = "http://localhost:5173"
	}

	// /umkm/:slug -> HTML kecil berisi meta Open Graph untuk crawler (WhatsApp/FB/Twitter),
	// lalu browser diarahkan ke halaman SPA. ponytail: tanpa prerender; render penuh tetap di SPA.
	app.Get("/umkm/:slug", func(c *fiber.Ctx) error {
		slug := c.Params("slug")
		item, err := svc.PublicBusinessBySlug(slug)
		if err != nil {
			return c.Redirect(shareBase+"/umkm", fiber.StatusFound)
		}
		esc := func(s string) string {
			r := strings.NewReplacer("&", "&amp;", "<", "&lt;", ">", "&gt;", `"`, "&quot;")
			return r.Replace(s)
		}
		title := item.Name + " - " + item.Category
		desc := item.Description
		if desc == "" {
			desc = "Katalog menu dan promo terbaru " + item.Name + " di " + item.City
		}
		image := svc.MediaURL(strings.TrimPrefix(item.PosterOrLogoPath(), "/"))
		target := shareBase + "/umkm/" + item.Slug
		html := `<!doctype html><html lang="id"><head><meta charset="utf-8">
<title>` + esc(title) + `</title>
<meta name="description" content="` + esc(desc) + `">
<meta property="og:type" content="website">
<meta property="og:title" content="` + esc(title) + `">
<meta property="og:description" content="` + esc(desc) + `">
<meta property="og:image" content="` + esc(image) + `">
<meta property="og:url" content="` + esc(target) + `">
<meta name="twitter:card" content="summary_large_image">
<link rel="canonical" href="` + esc(target) + `">
<meta http-equiv="refresh" content="0;url=` + esc(target) + `">
</head><body><a href="` + esc(target) + `">Buka ` + esc(item.Name) + `</a></body></html>`
		c.Set(fiber.HeaderContentType, fiber.MIMETextHTMLCharsetUTF8)
		return c.SendString(html)
	})

	api := app.Group("/api/v1")
	api.Get("/health", func(c *fiber.Ctx) error {
		return c.JSON(fiber.Map{"status": "ok", "version": "v1"})
	})
	api.Get("/templates", func(c *fiber.Ctx) error {
		templates, err := svc.ListTemplates()
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": templates})
	})

	// --- sisi publik (tanpa login) ---

	pub := api.Group("/public")
	pub.Get("/businesses", func(c *fiber.Ctx) error {
		items, err := svc.PublicBusinesses(service.PublicFilter{
			Q:        c.Query("q"),
			Category: c.Query("category"),
			City:     c.Query("city"),
		})
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": items})
	})
	pub.Get("/filters", func(c *fiber.Ctx) error {
		categories, cities, err := svc.PublicFilters()
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": fiber.Map{"categories": categories, "cities": cities}})
	})
	pub.Get("/businesses/:slug", func(c *fiber.Ctx) error {
		item, err := svc.PublicBusinessBySlug(c.Params("slug"))
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": item})
	})
	pub.Get("/feed", func(c *fiber.Ctx) error {
		limit, _ := strconv.Atoi(c.Query("limit"))
		items, err := svc.PublicFeed(limit)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": items})
	})

	// --- login admin UMKM ---

	loginLimiter := newRateLimiter(10, 5*time.Minute)
	api.Post("/auth/login", func(c *fiber.Ctx) error {
		var in struct {
			Slug     string `json:"slug"`
			Password string `json:"password"`
		}
		if err := c.BodyParser(&in); err != nil {
			return fiber.NewError(fiber.StatusBadRequest, "body JSON tidak valid")
		}
		limitKey := c.IP() + "|" + strings.ToLower(strings.TrimSpace(in.Slug))
		if !loginLimiter.allow(limitKey) {
			return fiber.NewError(fiber.StatusTooManyRequests, "terlalu banyak percobaan login, coba lagi beberapa menit")
		}
		session, business, err := svc.Login(in.Slug, in.Password)
		if err != nil {
			return fiber.NewError(fiber.StatusUnauthorized, err.Error())
		}
		loginLimiter.reset(limitKey)
		return c.JSON(fiber.Map{"data": fiber.Map{
			"token": session.Token, "role": session.Role, "name": session.Name, "business": business,
		}})
	})

	// Pendaftaran UMKM baru: langsung PENDING + sesi pemilik.
	api.Post("/auth/register", func(c *fiber.Ctx) error {
		var in struct {
			Name     string `json:"name"`
			Slug     string `json:"slug"`
			Password string `json:"password"`
		}
		if err := c.BodyParser(&in); err != nil {
			return fiber.NewError(fiber.StatusBadRequest, "body JSON tidak valid")
		}
		session, business, err := svc.Register(in.Name, in.Slug, in.Password)
		if err != nil {
			return err
		}
		return c.Status(fiber.StatusCreated).JSON(fiber.Map{"data": fiber.Map{
			"token": session.Token, "role": session.Role, "name": session.Name, "business": business,
		}})
	})

	api.Get("/auth/me", func(c *fiber.Ctx) error {
		session, err := svc.SessionByToken(bearerToken(c.Get("Authorization")))
		if err != nil {
			return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized", "message": err.Error()})
		}
		payload := fiber.Map{"role": session.Role, "name": session.Name}
		if session.BusinessID > 0 {
			business, err := svc.GetBusiness(session.BusinessID)
			if err != nil {
				return err
			}
			payload["business"] = business
		}
		return c.JSON(fiber.Map{"data": payload})
	})

	api.Post("/auth/logout", func(c *fiber.Ctx) error {
		token := bearerToken(c.Get("Authorization"))
		if err := svc.Logout(token); err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": fiber.Map{"ok": true}})
	})

	mountAdmin(api.Group("/admin", requireOwner(svc)), svc, cfg)
	mountSuper(api.Group("/super", requireSuperAdmin(svc)), svc)

	// --- OAuth Instagram: callback publik (dipanggil browser oleh redirect
	// Instagram, tanpa header Authorization). requireOwner meloloskan path ini
	// (lihat bypass di requireOwner); pengaman = state acak 10 menit yang
	// terikat business_id dan sekali pakai.
	api.Get("/admin/social/instagram/callback", func(c *fiber.Ctx) error {
		accountsURL := shareBase + "/dashboard/accounts"
		state := c.Query("state")
		code := c.Query("code")
		errParam := c.Query("error")
		if errParam == "" {
			errParam = c.Query("error_description")
		}
		if errParam != "" && code == "" {
			return c.Redirect(accountsURL+"?ig=error&msg="+url.QueryEscape("Otorisasi Instagram dibatalkan"), fiber.StatusFound)
		}
		acct, err := svc.IGConnectCallback(c.Context(), state, code, "")
		if err != nil {
			msg := "Gagal menghubungkan Instagram"
			if errors.Is(err, service.ErrInvalid) {
				msg = err.Error()
			}
			return c.Redirect(accountsURL+"?ig=error&msg="+url.QueryEscape(msg), fiber.StatusFound)
		}
		handle := strings.TrimPrefix(acct.AccountHandle, "@")
		return c.Redirect(accountsURL+"?ig=connected&username="+url.QueryEscape(handle), fiber.StatusFound)
	})

	// --- WhatsApp webhook (Tahap 9): approval 1/2/3 + quick-upload media ---
	// Payload: {from, message, message_id?, media_url?, media_base64?, media_mime?}
	// provider_message_id (message_id) idempoten: kiriman ulang tidak diproses dua kali.
	// Mode live wajib signature X-Hub-Signature-256 (HMAC-SHA256 raw body, WA_APP_SECRET).
	waMode := cfg.WAMode
	if waMode == "mock" && cfg.AppEnv != "dev" {
		waMode = "live"
	}
	waWebhookLimiter := newRateLimiter(60, time.Minute)
	api.Post("/whatsapp/webhook", func(c *fiber.Ctx) error {
		if !waWebhookLimiter.allow(c.IP()) {
			return fiber.NewError(fiber.StatusTooManyRequests, "terlalu banyak permintaan webhook")
		}
		if waMode == "live" && !validWASignature(c.Body(), c.Get("X-Hub-Signature-256"), cfg.WAAppSecret) {
			return fiber.NewError(fiber.StatusUnauthorized, "signature webhook WhatsApp tidak valid")
		}
		var in service.WAInbound
		if err := c.BodyParser(&in); err != nil {
			return fiber.NewError(fiber.StatusBadRequest, "body JSON tidak valid")
		}
		res, err := svc.HandleWAInbound(c.UserContext(), in)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": res})
	})

	return app
}

// requireOwner memproteksi route /api/v1/admin/*: hanya UMKM_OWNER.
// Token Super Admin ditolak 403 karena tidak punya business_id.
// igCallbackPath adalah jalur redirect OAuth Instagram yang dipanggil browser
// tanpa header Authorization; keamanannya dari state acak sekali pakai.
const igCallbackPath = "/api/v1/admin/social/instagram/callback"

func requireOwner(svc *service.Service) fiber.Handler {
	return func(c *fiber.Ctx) error {
		if c.Method() == fiber.MethodGet && c.Path() == igCallbackPath {
			return c.Next()
		}
		session, err := svc.SessionByToken(bearerToken(c.Get("Authorization")))
		if err != nil {
			return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
				"error":   "unauthorized",
				"message": err.Error(),
			})
		}
		if session.Role != models.RoleOwner || session.BusinessID == 0 {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
				"error":   "forbidden",
				"message": "route ini khusus akun UMKM",
			})
		}
		business, err := svc.GetBusiness(session.BusinessID)
		if err != nil {
			return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
				"error":   "unauthorized",
				"message": err.Error(),
			})
		}
		c.Locals("businessID", business.ID)
		c.Locals("business", business)
		c.Locals("actor", session.Name)
		return c.Next()
	}
}

// requireSuperAdmin memproteksi route /api/v1/super/*: hanya SUPER_ADMIN.
func requireSuperAdmin(svc *service.Service) fiber.Handler {
	return func(c *fiber.Ctx) error {
		session, err := svc.SessionByToken(bearerToken(c.Get("Authorization")))
		if err != nil {
			return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
				"error":   "unauthorized",
				"message": err.Error(),
			})
		}
		if session.Role != models.RoleSuperAdmin {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
				"error":   "forbidden",
				"message": "route ini khusus Super Admin",
			})
		}
		c.Locals("role", session.Role)
		c.Locals("actor", session.Name)
		return c.Next()
	}
}

// validWASignature: cek header X-Hub-Signature-256 = "sha256=" + hex(HMAC-SHA256(secret, rawBody)).
// Secret kosong dianggap tidak valid (gagal tertutup, bukan terbuka).
func validWASignature(body []byte, header, secret string) bool {
	secret = strings.TrimSpace(secret)
	if secret == "" {
		return false
	}
	header = strings.TrimSpace(header)
	if len(header) < 8 || !strings.EqualFold(header[:7], "sha256=") {
		return false
	}
	got, err := hex.DecodeString(strings.TrimSpace(header[7:]))
	if err != nil {
		return false
	}
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write(body)
	return hmac.Equal(got, mac.Sum(nil))
}

func bearerToken(raw string) string {
	raw = strings.TrimSpace(raw)
	if len(raw) > 7 && strings.EqualFold(raw[:7], "Bearer ") {
		return strings.TrimSpace(raw[7:])
	}
	return raw
}

func businessID(c *fiber.Ctx) int64 {
	id, _ := c.Locals("businessID").(int64)
	return id
}

func actor(c *fiber.Ctx) string {
	if v, ok := c.Locals("actor").(string); ok && v != "" {
		return v
	}
	business, _ := c.Locals("business").(models.Business)
	if business.Name == "" {
		return "admin"
	}
	return "admin:" + business.Name
}

func paramID(c *fiber.Ctx, name string) (int64, error) {
	id, err := strconv.ParseInt(c.Params(name), 10, 64)
	if err != nil || id <= 0 {
		return 0, fiber.NewError(fiber.StatusBadRequest, "id tidak valid")
	}
	return id, nil
}

func httpErrorMessage(code int) string {
	return map[int]string{
		400: "bad request", 401: "unauthorized", 403: "forbidden", 404: "not found",
		405: "method not allowed", 500: "internal server error",
	}[code]
}
