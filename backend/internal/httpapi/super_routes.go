package httpapi

import (
	"strconv"

	"github.com/gofiber/fiber/v2"

	"sellora/api/internal/models"
	"sellora/api/internal/service"
)

// mountSuper mendaftarkan endpoint panel Super Admin (role SUPER_ADMIN).
func mountSuper(g fiber.Router, svc *service.Service) {
	mountSuperAI(g, svc)

	g.Get("/overview", func(c *fiber.Ctx) error {
		overview, err := svc.SuperOverview()
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": overview})
	})

	// --- auto-post (Tahap 8): antrean publish + pemicu manual ---
	g.Get("/publish/queue", func(c *fiber.Ctx) error {
		q, err := svc.PublishQueueSummary()
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": q})
	})

	// Jalankan worker satu putaran (buat uji lokal tanpa nunggu cron).
	g.Post("/publish/run-due", func(c *fiber.Ctx) error {
		limit, _ := strconv.Atoi(c.Query("limit"))
		results, err := svc.PublishDue(c.Context(), limit)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": results})
	})

	g.Get("/publish/logs", func(c *fiber.Ctx) error {
		limit, _ := strconv.Atoi(c.Query("limit"))
		logs, err := svc.ListPublishLogs(0, limit)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": logs})
	})

	g.Get("/businesses", func(c *fiber.Ctx) error {
		items, err := svc.SuperBusinesses(c.Query("status"), c.Query("q"))
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": items})
	})

	g.Get("/businesses/:id", func(c *fiber.Ctx) error {
		id, err := paramID(c, "id")
		if err != nil {
			return err
		}
		business, err := svc.GetBusiness(id)
		if err != nil {
			return err
		}
		products, err := svc.ListProducts(id)
		if err != nil {
			return err
		}
		posts, err := svc.ListPosts(id, "")
		if err != nil {
			return err
		}
		if len(posts) > 6 {
			posts = posts[:6]
		}
		return c.JSON(fiber.Map{"data": fiber.Map{"business": business, "products": products, "posts": posts}})
	})

	verifyAction := func(c *fiber.Ctx, status string) error {
		id, err := paramID(c, "id")
		if err != nil {
			return err
		}
		var in struct {
			Reason string `json:"reason"`
			Note   string `json:"note"`
		}
		_ = c.BodyParser(&in)
		reason := in.Reason
		if status != models.VerificationRejected {
			reason = in.Note
		}
		business, err := svc.SetVerification(id, status, actor(c), reason)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": business})
	}

	g.Post("/businesses/:id/verify", func(c *fiber.Ctx) error {
		return verifyAction(c, models.VerificationVerified)
	})
	g.Post("/businesses/:id/reject", func(c *fiber.Ctx) error {
		return verifyAction(c, models.VerificationRejected)
	})
	g.Post("/businesses/:id/suspend", func(c *fiber.Ctx) error {
		return verifyAction(c, models.VerificationSuspended)
	})
	g.Post("/businesses/:id/activate", func(c *fiber.Ctx) error {
		return verifyAction(c, models.VerificationVerified)
	})

	g.Get("/posts", func(c *fiber.Ctx) error {
		limit, _ := strconv.Atoi(c.Query("limit"))
		items, err := svc.SuperPosts(limit)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": items})
	})

	g.Post("/posts/:id/hide", func(c *fiber.Ctx) error {
		id, err := paramID(c, "id")
		if err != nil {
			return err
		}
		var in struct {
			Note string `json:"note"`
		}
		_ = c.BodyParser(&in)
		post, err := svc.HidePostFromDirectory(id, actor(c), in.Note)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": post})
	})

	g.Get("/audit-logs", func(c *fiber.Ctx) error {
		limit, _ := strconv.Atoi(c.Query("limit"))
		logs, err := svc.ListAuditLogs(limit)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": logs})
	})
}
