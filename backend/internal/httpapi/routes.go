// Package httpapi menyusun router Fiber untuk Sellora API.
package httpapi

import (
	"errors"
	"io"
	"path/filepath"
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

	// --- businesses ---

	api.Post("/businesses", func(c *fiber.Ctx) error {
		var in models.Business
		if err := c.BodyParser(&in); err != nil {
			return fiber.NewError(fiber.StatusBadRequest, "body JSON tidak valid")
		}
		business, err := svc.CreateBusiness(in)
		if err != nil {
			return err
		}
		return c.Status(fiber.StatusCreated).JSON(fiber.Map{"data": business})
	})

	api.Get("/businesses", func(c *fiber.Ctx) error {
		items, err := svc.ListBusinesses()
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": items})
	})

	api.Get("/businesses/:id", func(c *fiber.Ctx) error {
		id, err := paramID(c, "id")
		if err != nil {
			return err
		}
		business, err := svc.GetBusiness(id)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": business})
	})

	// --- products ---

	api.Post("/businesses/:id/products", func(c *fiber.Ctx) error {
		id, err := paramID(c, "id")
		if err != nil {
			return err
		}
		var in models.Product
		if err := c.BodyParser(&in); err != nil {
			return fiber.NewError(fiber.StatusBadRequest, "body JSON tidak valid")
		}
		product, err := svc.CreateProduct(id, in)
		if err != nil {
			return err
		}
		return c.Status(fiber.StatusCreated).JSON(fiber.Map{"data": product})
	})

	api.Get("/businesses/:id/products", func(c *fiber.Ctx) error {
		id, err := paramID(c, "id")
		if err != nil {
			return err
		}
		if _, err := svc.GetBusiness(id); err != nil {
			return err
		}
		items, err := svc.ListProducts(id)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": items})
	})

	// --- social accounts ---

	api.Post("/businesses/:id/social-accounts", func(c *fiber.Ctx) error {
		id, err := paramID(c, "id")
		if err != nil {
			return err
		}
		var in struct {
			Platform    string `json:"platform"`
			AccountName string `json:"account_name"`
			ExternalID  string `json:"external_id"`
			AccessToken string `json:"access_token"`
		}
		if err := c.BodyParser(&in); err != nil {
			return fiber.NewError(fiber.StatusBadRequest, "body JSON tidak valid")
		}
		account, err := svc.AddSocialAccount(id, models.SocialAccount{
			Platform:    in.Platform,
			AccountName: in.AccountName,
			ExternalID:  in.ExternalID,
		}, in.AccessToken)
		if err != nil {
			return err
		}
		return c.Status(fiber.StatusCreated).JSON(fiber.Map{"data": account})
	})

	// --- uploads ---

	api.Post("/uploads", func(c *fiber.Ctx) error {
		file, err := c.FormFile("file")
		if err != nil {
			return fiber.NewError(fiber.StatusBadRequest, "field multipart 'file' wajib ada")
		}
		src, err := file.Open()
		if err != nil {
			return err
		}
		defer src.Close()

		data, err := io.ReadAll(src)
		if err != nil {
			return err
		}
		rel, err := svc.SaveUpload(filepath.Ext(file.Filename), data)
		if err != nil {
			return err
		}
		return c.Status(fiber.StatusCreated).JSON(fiber.Map{"data": fiber.Map{
			"path": rel,
			"url":  cfg.PublicBaseURL + "/media/" + rel,
		}})
	})

	// --- schedule & posts ---

	api.Post("/businesses/:id/schedule", func(c *fiber.Ctx) error {
		id, err := paramID(c, "id")
		if err != nil {
			return err
		}
		var in struct {
			Days         int    `json:"days"`
			Platform     string `json:"platform"`
			TemplateCode string `json:"template_code"`
		}
		_ = c.BodyParser(&in)
		if in.Days == 0 {
			in.Days = 7
		}
		posts, err := svc.GenerateSchedule(id, in.Days, in.Platform, in.TemplateCode)
		if err != nil {
			return err
		}
		return c.Status(fiber.StatusCreated).JSON(fiber.Map{"data": posts})
	})

	api.Get("/posts", func(c *fiber.Ctx) error {
		businessID, _ := strconv.ParseInt(c.Query("business_id"), 10, 64)
		posts, err := svc.ListPosts(businessID, c.Query("status"))
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": posts})
	})

	api.Get("/posts/:id", func(c *fiber.Ctx) error {
		id, err := paramID(c, "id")
		if err != nil {
			return err
		}
		post, err := svc.GetPost(id)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": post})
	})

	api.Get("/posts/:id/logs", func(c *fiber.Ctx) error {
		id, err := paramID(c, "id")
		if err != nil {
			return err
		}
		logs, err := svc.ListLogs(id)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": logs})
	})

	api.Post("/posts/:id/approve", func(c *fiber.Ctx) error {
		id, err := paramID(c, "id")
		if err != nil {
			return err
		}
		var in struct {
			Actor string `json:"actor"`
			Note  string `json:"note"`
		}
		_ = c.BodyParser(&in)
		post, err := svc.Approve(id, in.Actor, in.Note)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": post})
	})

	api.Post("/posts/:id/schedule", func(c *fiber.Ctx) error {
		id, err := paramID(c, "id")
		if err != nil {
			return err
		}
		var in struct {
			ScheduledAt string `json:"scheduled_at"`
			Actor       string `json:"actor"`
			Note        string `json:"note"`
		}
		if err := c.BodyParser(&in); err != nil {
			return fiber.NewError(fiber.StatusBadRequest, "body JSON tidak valid")
		}
		// scheduled_at opsional: kalau kosong pakai slot rencana AI (hari_ke + jam_posting).
		var when time.Time
		if raw := strings.TrimSpace(in.ScheduledAt); raw != "" {
			parsed, err := time.Parse(time.RFC3339, raw)
			if err != nil {
				return fiber.NewError(fiber.StatusBadRequest, "scheduled_at harus RFC3339, contoh 2026-12-24T10:00:00Z")
			}
			when = parsed
		}
		post, err := svc.SchedulePost(id, when, in.Actor, in.Note)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": post})
	})

	// --- menu: OCR mock + impor CSV ---

	api.Post("/ocr/menu", func(c *fiber.Ctx) error {
		file, err := c.FormFile("file")
		if err != nil {
			return fiber.NewError(fiber.StatusBadRequest, "field multipart 'file' wajib ada")
		}
		items, err := svc.ParseMenuImage(file.Filename)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": fiber.Map{"source": "mock", "items": items}})
	})

	api.Post("/businesses/:id/products/import", func(c *fiber.Ctx) error {
		id, err := paramID(c, "id")
		if err != nil {
			return err
		}
		var in struct {
			CSV string `json:"csv"`
		}
		if err := c.BodyParser(&in); err != nil {
			return fiber.NewError(fiber.StatusBadRequest, "body JSON tidak valid")
		}
		products, err := svc.ImportProductsCSV(id, in.CSV)
		if err != nil {
			return err
		}
		return c.Status(fiber.StatusCreated).JSON(fiber.Map{"data": products})
	})

	// --- WhatsApp approval (stub) ---

	api.Post("/businesses/:id/whatsapp/notify", func(c *fiber.Ctx) error {
		id, err := paramID(c, "id")
		if err != nil {
			return err
		}
		reminder, err := svc.WhatsAppReminder(id)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": reminder, "mock": true})
	})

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
