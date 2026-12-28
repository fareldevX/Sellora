package httpapi

import (
	"io"
	"path/filepath"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"

	"sellora/api/internal/config"
	"sellora/api/internal/models"
	"sellora/api/internal/service"
)

// mountAdmin mendaftarkan semua endpoint dashboard (butuh token login).
func mountAdmin(g fiber.Router, svc *service.Service, cfg config.Config) {
	g.Get("/overview", func(c *fiber.Ctx) error {
		overview, err := svc.Overview(businessID(c))
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": overview})
	})

	// --- profil usaha ---
	g.Get("/profile", func(c *fiber.Ctx) error {
		business, err := svc.GetBusiness(businessID(c))
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": business})
	})

	g.Put("/profile", func(c *fiber.Ctx) error {
		var in models.Business
		if err := c.BodyParser(&in); err != nil {
			return fiber.NewError(fiber.StatusBadRequest, "body JSON tidak valid")
		}
		business, err := svc.UpdateBusiness(businessID(c), in)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": business})
	})

	g.Post("/profile/resubmit", func(c *fiber.Ctx) error {
		business, err := svc.ResubmitVerification(businessID(c), actor(c))
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": business})
	})

	// --- produk ---
	g.Get("/products", func(c *fiber.Ctx) error {
		items, err := svc.ListProducts(businessID(c))
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": items})
	})

	g.Post("/products", func(c *fiber.Ctx) error {
		var in models.Product
		if err := c.BodyParser(&in); err != nil {
			return fiber.NewError(fiber.StatusBadRequest, "body JSON tidak valid")
		}
		product, err := svc.CreateProduct(businessID(c), in)
		if err != nil {
			return err
		}
		return c.Status(fiber.StatusCreated).JSON(fiber.Map{"data": product})
	})

	g.Put("/products/:id", func(c *fiber.Ctx) error {
		id, err := paramID(c, "id")
		if err != nil {
			return err
		}
		if err := ownProduct(svc, businessID(c), id); err != nil {
			return err
		}
		var in models.Product
		if err := c.BodyParser(&in); err != nil {
			return fiber.NewError(fiber.StatusBadRequest, "body JSON tidak valid")
		}
		product, err := svc.UpdateProduct(id, in)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": product})
	})

	g.Delete("/products/:id", func(c *fiber.Ctx) error {
		id, err := paramID(c, "id")
		if err != nil {
			return err
		}
		if err := ownProduct(svc, businessID(c), id); err != nil {
			return err
		}
		if err := svc.DeleteProduct(id); err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": fiber.Map{"ok": true}})
	})

	// tombol "Generate Ide dari Menu Ini"
	g.Post("/products/:id/ideas", func(c *fiber.Ctx) error {
		id, err := paramID(c, "id")
		if err != nil {
			return err
		}
		post, err := svc.GenerateFromProduct(c.Context(), businessID(c), id, actor(c))
		if err != nil {
			return err
		}
		return c.Status(fiber.StatusCreated).JSON(fiber.Map{"data": post})
	})

	g.Post("/products/import", func(c *fiber.Ctx) error {
		var in struct {
			CSV string `json:"csv"`
		}
		if err := c.BodyParser(&in); err != nil {
			return fiber.NewError(fiber.StatusBadRequest, "body JSON tidak valid")
		}
		products, err := svc.ImportProductsCSV(businessID(c), in.CSV)
		if err != nil {
			return err
		}
		return c.Status(fiber.StatusCreated).JSON(fiber.Map{"data": products})
	})

	g.Post("/ocr/menu", func(c *fiber.Ctx) error {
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

	// --- jadwal & konten ---
	g.Post("/schedule", func(c *fiber.Ctx) error {
		var in struct {
			Days         int    `json:"days"`
			Platform     string `json:"platform"`
			TemplateCode string `json:"template_code"`
		}
		_ = c.BodyParser(&in)
		if in.Days == 0 {
			in.Days = 7
		}
		posts, err := svc.GenerateSchedule(businessID(c), in.Days, in.Platform, in.TemplateCode)
		if err != nil {
			return err
		}
		return c.Status(fiber.StatusCreated).JSON(fiber.Map{"data": posts})
	})

	g.Get("/posts", func(c *fiber.Ctx) error {
		posts, err := svc.ListPosts(businessID(c), c.Query("status"))
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": posts})
	})

	g.Get("/posts/:id", func(c *fiber.Ctx) error {
		post, err := ownPost(c, svc)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": post})
	})

	g.Get("/posts/:id/logs", func(c *fiber.Ctx) error {
		post, err := ownPost(c, svc)
		if err != nil {
			return err
		}
		logs, err := svc.ListLogs(post.ID)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": logs})
	})

	g.Put("/posts/:id", func(c *fiber.Ctx) error {
		post, err := ownPost(c, svc)
		if err != nil {
			return err
		}
		var in service.PostEdit
		if err := c.BodyParser(&in); err != nil {
			return fiber.NewError(fiber.StatusBadRequest, "body JSON tidak valid")
		}
		updated, err := svc.UpdatePost(post.ID, in)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": updated})
	})

	g.Post("/posts/:id/regenerate", func(c *fiber.Ctx) error {
		post, err := ownPost(c, svc)
		if err != nil {
			return err
		}
		updated, err := svc.RegeneratePost(c.Context(), post.ID, actor(c))
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": updated})
	})

	g.Post("/posts/:id/approve", func(c *fiber.Ctx) error {
		post, err := ownPost(c, svc)
		if err != nil {
			return err
		}
		var in struct {
			Note string `json:"note"`
		}
		_ = c.BodyParser(&in)
		updated, err := svc.Approve(post.ID, actor(c), in.Note)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": updated})
	})

	g.Post("/posts/:id/schedule", func(c *fiber.Ctx) error {
		post, err := ownPost(c, svc)
		if err != nil {
			return err
		}
		var in struct {
			ScheduledAt string `json:"scheduled_at"`
			Note        string `json:"note"`
		}
		_ = c.BodyParser(&in)
		var when time.Time
		if raw := strings.TrimSpace(in.ScheduledAt); raw != "" {
			parsed, err := time.Parse(time.RFC3339, raw)
			if err != nil {
				return fiber.NewError(fiber.StatusBadRequest, "scheduled_at harus RFC3339, contoh 2026-12-24T10:00:00Z")
			}
			when = parsed
		}
		updated, err := svc.SchedulePost(post.ID, when, actor(c), in.Note)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": updated})
	})

	g.Post("/posts/:id/publish", func(c *fiber.Ctx) error {
		post, err := ownPost(c, svc)
		if err != nil {
			return err
		}
		updated, err := svc.PublishNow(c.Context(), post.ID, actor(c))
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": updated})
	})

	g.Post("/posts/:id/reject", func(c *fiber.Ctx) error {
		post, err := ownPost(c, svc)
		if err != nil {
			return err
		}
		var in struct {
			Note string `json:"note"`
		}
		_ = c.BodyParser(&in)
		updated, err := svc.RejectPost(post.ID, actor(c), in.Note)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": updated})
	})

	// --- poster studio: uji cepat render poster dari foto menu ---
	g.Post("/posters/preview", func(c *fiber.Ctx) error {
		var in struct {
			ProductID    int64  `json:"product_id"`
			TemplateCode string `json:"template_code"`
			Badge        string `json:"badge"`
			Headline     string `json:"headline"`
			SubHeadline  string `json:"subheadline"`
		}
		if err := c.BodyParser(&in); err != nil || in.ProductID == 0 {
			return service.ErrInvalid
		}
		url, path, err := svc.PreviewPoster(c.Context(), businessID(c), in.ProductID, in.TemplateCode, in.Badge, in.Headline, in.SubHeadline)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": fiber.Map{"url": url, "path": path, "template_code": in.TemplateCode}})
	})

	g.Post("/posts", func(c *fiber.Ctx) error {
		var in struct {
			ProductID    int64  `json:"product_id"`
			Platform     string `json:"platform"`
			TemplateCode string `json:"template_code"`
			ContentType  string `json:"content_type"`
			Badge        string `json:"badge_text"`
			Headline     string `json:"hook"`
			SubHeadline  string `json:"subheadline"`
			Caption      string `json:"caption"`
			PostTime     string `json:"post_time"`
		}
		if err := c.BodyParser(&in); err != nil || in.ProductID == 0 {
			return service.ErrInvalid
		}
		post, err := svc.CreateDraftPost(c.Context(), businessID(c), in.ProductID, in.Platform, in.TemplateCode,
			in.ContentType, in.Badge, in.Headline, in.SubHeadline, in.Caption, in.PostTime, actor(c))
		if err != nil {
			return err
		}
		return c.Status(fiber.StatusCreated).JSON(fiber.Map{"data": post})
	})

	g.Post("/posts/:id/render", func(c *fiber.Ctx) error {
		post, err := ownPost(c, svc)
		if err != nil {
			return err
		}
		var in struct {
			TemplateCode string `json:"template_code"`
			Badge        string `json:"badge"`
			Headline     string `json:"headline"`
			SubHeadline  string `json:"subheadline"`
		}
		_ = c.BodyParser(&in)
		updated, err := svc.RenderPoster(c.Context(), post.ID, in.TemplateCode, in.Badge, in.Headline, in.SubHeadline, actor(c))
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": updated})
	})

	// --- akun medsos ---
	g.Get("/social-accounts", func(c *fiber.Ctx) error {
		items, err := svc.ListSocialAccounts(businessID(c))
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": fiber.Map{"accounts": items, "driver": cfg.SocialDriver}})
	})

	g.Post("/social-accounts", func(c *fiber.Ctx) error {
		var in struct {
			Platform    string `json:"platform"`
			AccountName string `json:"account_name"`
			ExternalID  string `json:"external_id"`
			AccessToken string `json:"access_token"`
		}
		if err := c.BodyParser(&in); err != nil {
			return fiber.NewError(fiber.StatusBadRequest, "body JSON tidak valid")
		}
		account, err := svc.AddSocialAccount(businessID(c), models.SocialAccount{
			Platform:    in.Platform,
			AccountName: in.AccountName,
			ExternalID:  in.ExternalID,
		}, in.AccessToken)
		if err != nil {
			return err
		}
		return c.Status(fiber.StatusCreated).JSON(fiber.Map{"data": account})
	})

	g.Delete("/social-accounts/:id", func(c *fiber.Ctx) error {
		id, err := paramID(c, "id")
		if err != nil {
			return err
		}
		if err := svc.DeleteSocialAccount(id); err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": fiber.Map{"ok": true}})
	})

	// --- upload foto/logo ---
	g.Post("/uploads", func(c *fiber.Ctx) error {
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

	// --- WhatsApp (stub, ditunda) ---
	g.Post("/whatsapp/notify", func(c *fiber.Ctx) error {
		reminder, err := svc.WhatsAppReminder(businessID(c))
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": reminder, "mock": true})
	})

	// --- pembukuan & agen tool-calling ---
	g.Get("/bookkeeping/state", func(c *fiber.Ctx) error {
		state, err := svc.BookkeepingState(businessID(c))
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": state})
	})

	g.Post("/bookkeeping/demo", func(c *fiber.Ctx) error {
		state, err := svc.LoadDemoBookkeepingData(businessID(c))
		if err != nil {
			return err
		}
		return c.Status(fiber.StatusCreated).JSON(fiber.Map{"data": state})
	})

	g.Post("/bookkeeping/mutations/import", func(c *fiber.Ctx) error {
		var in struct {
			CSV string `json:"csv"`
		}
		if err := c.BodyParser(&in); err != nil {
			return fiber.NewError(fiber.StatusBadRequest, "body JSON tidak valid")
		}
		items, err := svc.ImportMutationsCSV(businessID(c), in.CSV)
		if err != nil {
			return err
		}
		return c.Status(fiber.StatusCreated).JSON(fiber.Map{"data": items})
	})

	g.Post("/bookkeeping/sales/import", func(c *fiber.Ctx) error {
		var in struct {
			CSV string `json:"csv"`
		}
		if err := c.BodyParser(&in); err != nil {
			return fiber.NewError(fiber.StatusBadRequest, "body JSON tidak valid")
		}
		items, err := svc.ImportSalesCSV(businessID(c), in.CSV)
		if err != nil {
			return err
		}
		return c.Status(fiber.StatusCreated).JSON(fiber.Map{"data": items})
	})

	g.Post("/bookkeeping/agent/run", func(c *fiber.Ctx) error {
		state, err := svc.RunBookkeepingAgent(c.Context(), businessID(c))
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": state})
	})

	g.Post("/bookkeeping/pause", func(c *fiber.Ctx) error {
		var in struct {
			Paused bool `json:"paused"`
		}
		if err := c.BodyParser(&in); err != nil {
			return fiber.NewError(fiber.StatusBadRequest, "body JSON tidak valid")
		}
		paused, err := svc.SetBookkeepingPause(businessID(c), in.Paused)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": fiber.Map{"paused": paused}})
	})

	g.Post("/bookkeeping/settings", func(c *fiber.Ctx) error {
		var in struct {
			IsOrangPribadi bool `json:"is_orang_pribadi"`
		}
		if err := c.BodyParser(&in); err != nil {
			return fiber.NewError(fiber.StatusBadRequest, "body JSON tidak valid")
		}
		if err := svc.SetBookkeepingTaxProfile(businessID(c), in.IsOrangPribadi); err != nil {
			return err
		}
		state, err := svc.BookkeepingState(businessID(c))
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": state})
	})

	g.Put("/bookkeeping/journals/:id", func(c *fiber.Ctx) error {
		id, err := paramID(c, "id")
		if err != nil {
			return err
		}
		var in struct {
			Title string                           `json:"title"`
			Lines []service.BookkeepingJournalLine `json:"lines"`
		}
		if err := c.BodyParser(&in); err != nil {
			return fiber.NewError(fiber.StatusBadRequest, "body JSON tidak valid")
		}
		j, err := svc.UpdateDraftJournal(businessID(c), id, in.Title, in.Lines)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": j})
	})

	g.Post("/bookkeeping/journals/:id/approve", func(c *fiber.Ctx) error {
		id, err := paramID(c, "id")
		if err != nil {
			return err
		}
		var in struct {
			Note string `json:"note"`
		}
		_ = c.BodyParser(&in)
		j, err := svc.ApproveJournal(businessID(c), id, actor(c), in.Note)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": j})
	})

	g.Post("/bookkeeping/journals/:id/reject", func(c *fiber.Ctx) error {
		id, err := paramID(c, "id")
		if err != nil {
			return err
		}
		var in struct {
			Note string `json:"note"`
		}
		_ = c.BodyParser(&in)
		j, err := svc.RejectJournal(businessID(c), id, actor(c), in.Note)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": j})
	})

	g.Get("/bookkeeping/journals/:id/logs", func(c *fiber.Ctx) error {
		id, err := paramID(c, "id")
		if err != nil {
			return err
		}
		logs, err := svc.ListJournalLogs(businessID(c), id)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": logs})
	})
}

func ownPost(c *fiber.Ctx, svc *service.Service) (models.Post, error) {
	id, err := paramID(c, "id")
	if err != nil {
		return models.Post{}, err
	}
	post, err := svc.GetPost(id)
	if err != nil {
		return models.Post{}, err
	}
	if post.BusinessID != businessID(c) {
		return models.Post{}, service.ErrNotFound
	}
	return post, nil
}

func ownProduct(svc *service.Service, bid, id int64) error {
	product, err := svc.GetProduct(id)
	if err != nil {
		return err
	}
	if product.BusinessID != bid {
		return service.ErrNotFound
	}
	return nil
}
