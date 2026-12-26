package httpapi

import (
	"github.com/gofiber/fiber/v2"

	"sellora/api/internal/service"
)

// mountSuperAI mendaftarkan endpoint panel AI Settings (/api/v1/super/ai/*).
// Semua route hanya bisa diakses role SUPER_ADMIN (grup /super dilindungi middleware).
func mountSuperAI(g fiber.Router, svc *service.Service) {
	ai := g.Group("/ai")

	ai.Get("/overview", func(c *fiber.Ctx) error {
		ov, err := svc.AIAdminOverview()
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": ov})
	})

	ai.Put("/providers/:id", func(c *fiber.Ctx) error {
		id, err := paramID(c, "id")
		if err != nil {
			return err
		}
		var in service.AIProviderView
		if err := c.BodyParser(&in); err != nil {
			return err
		}
		out, err := svc.AIUpdateProvider(actor(c), id, in)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": out})
	})

	ai.Post("/keys", func(c *fiber.Ctx) error {
		var in struct {
			ProviderID int64  `json:"provider_id"`
			Label      string `json:"label"`
			Secret     string `json:"secret"`
		}
		if err := c.BodyParser(&in); err != nil {
			return err
		}
		out, err := svc.AIAddKey(actor(c), in.ProviderID, in.Label, in.Secret)
		if err != nil {
			return err
		}
		return c.Status(fiber.StatusCreated).JSON(fiber.Map{"data": out})
	})

	// Uji koneksi langsung ke provider pakai key ini.
	ai.Post("/keys/:id/test", func(c *fiber.Ctx) error {
		id, err := paramID(c, "id")
		if err != nil {
			return err
		}
		out, err := svc.AITestKey(actor(c), id)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": out})
	})

	ai.Post("/keys/:id/toggle", func(c *fiber.Ctx) error {
		id, err := paramID(c, "id")
		if err != nil {
			return err
		}
		out, err := svc.AIToggleKey(actor(c), id)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": out})
	})

	ai.Post("/keys/:id/reset-cooldown", func(c *fiber.Ctx) error {
		id, err := paramID(c, "id")
		if err != nil {
			return err
		}
		out, err := svc.AIResetCooldown(actor(c), id)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": out})
	})

	ai.Delete("/keys/:id", func(c *fiber.Ctx) error {
		id, err := paramID(c, "id")
		if err != nil {
			return err
		}
		if err := svc.AIDeleteKey(actor(c), id); err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": fiber.Map{"deleted": id}})
	})

	ai.Put("/routing", func(c *fiber.Ctx) error {
		var in service.AIRoutingView
		if err := c.BodyParser(&in); err != nil {
			return err
		}
		out, err := svc.AIUpdateRouting(actor(c), in)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": out})
	})

	ai.Put("/settings", func(c *fiber.Ctx) error {
		var in struct {
			AIMode       string `json:"ai_mode"`
			MonthlyQuota int    `json:"monthly_quota"`
		}
		if err := c.BodyParser(&in); err != nil {
			return err
		}
		out, err := svc.AIUpdateSettings(actor(c), in.AIMode, in.MonthlyQuota)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": out})
	})
}
