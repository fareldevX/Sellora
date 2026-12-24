// Package httpapi menyusun router Fiber untuk Sellora API.
package httpapi

import (
	"errors"
	"strconv"
	"strings"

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
			}
			return c.Status(code).JSON(fiber.Map{
				"error":   httpErrorMessage(code),
				"message": err.Error(),
			})
		},
	})

	app.Use(recover.New())
	app.Use(logger.New())
	app.Use(cors.New(cors.Config{
		AllowOrigins: cfg.CORSOrigins,
		AllowHeaders: "Origin, Content-Type, Accept, Authorization",
	}))

	app.Static("/media", cfg.DataDir)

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
		items, err := svc.PublicBusinesses()
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": items})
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

	api.Post("/auth/login", func(c *fiber.Ctx) error {
		var in struct {
			Slug     string `json:"slug"`
			Password string `json:"password"`
		}
		if err := c.BodyParser(&in); err != nil {
			return fiber.NewError(fiber.StatusBadRequest, "body JSON tidak valid")
		}
		token, business, err := svc.Login(in.Slug, in.Password)
		if err != nil {
			return fiber.NewError(fiber.StatusUnauthorized, err.Error())
		}
		return c.JSON(fiber.Map{"data": fiber.Map{"token": token, "business": business}})
	})

	api.Post("/auth/logout", func(c *fiber.Ctx) error {
		token := bearerToken(c.Get("Authorization"))
		if err := svc.Logout(token); err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": fiber.Map{"ok": true}})
	})

	mountAdmin(api.Group("/admin", requireAuth(svc)), svc, cfg)

	// --- WhatsApp approval (stub, ditunda) ---
	api.Post("/whatsapp/webhook", func(c *fiber.Ctx) error {
		var in struct {
			From    string `json:"from"`
			Message string `json:"message"`
		}
		if err := c.BodyParser(&in); err != nil {
			return fiber.NewError(fiber.StatusBadRequest, "body JSON tidak valid")
		}
		reply, err := svc.HandleWhatsAppReply(in.From, in.Message)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": reply})
	})

	return app
}

func requireAuth(svc *service.Service) fiber.Handler {
	return func(c *fiber.Ctx) error {
		business, err := svc.BusinessByToken(bearerToken(c.Get("Authorization")))
		if err != nil {
			return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
				"error":   "unauthorized",
				"message": err.Error(),
			})
		}
		c.Locals("businessID", business.ID)
		c.Locals("business", business)
		return c.Next()
	}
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
