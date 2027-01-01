package httpapi

import (
	"github.com/gofiber/fiber/v2"
	"sellora/api/internal/service"
	"strconv"
)

// Mounted inside the existing requireOwner group. Business identity comes
// exclusively from the authenticated session.
func mountSubledger(g fiber.Router, svc *service.Service) {
	g.Get("/subledger", func(c *fiber.Ctx) error {
		data, err := svc.SubledgerState(businessID(c))
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": data})
	})
	g.Post("/subledger/items", func(c *fiber.Ctx) error {
		var in struct {
			Name string `json:"name"`
		}
		if c.BodyParser(&in) != nil {
			return fiber.NewError(400, "JSON tidak valid")
		}
		id, err := svc.CreateSubItem(businessID(c), in.Name)
		if err != nil {
			return err
		}
		return c.Status(201).JSON(fiber.Map{"data": fiber.Map{"id": id}})
	})
	g.Post("/subledger/transactions", func(c *fiber.Ctx) error {
		var in service.SubInput
		if c.BodyParser(&in) != nil {
			return fiber.NewError(400, "JSON tidak valid")
		}
		id, err := svc.CreateSubTransaction(businessID(c), in, actor(c))
		if err != nil {
			return err
		}
		return c.Status(201).JSON(fiber.Map{"data": fiber.Map{"journal_id": id}})
	})
	g.Get("/period-audit", func(c *fiber.Ctx) error {
		data, err := svc.PeriodAudit(businessID(c))
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": data})
	})
	g.Post("/periods", func(c *fiber.Ctx) error {
		var in struct {
			Month  string `json:"month"`
			Action string `json:"action"`
			Reason string `json:"reason"`
		}
		if c.BodyParser(&in) != nil {
			return fiber.NewError(400, "JSON tidak valid")
		}
		if err := svc.ChangeAccountingPeriod(businessID(c), in.Month, in.Action, in.Reason, actor(c)); err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": fiber.Map{"ok": true}})
	})
	g.Get("/tax-review", func(c *fiber.Ctx) error {
		year, err := strconv.Atoi(c.Query("year"))
		if err != nil {
			return fiber.NewError(400, "tahun tidak valid")
		}
		data, err := svc.TaxReview(businessID(c), year)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": data})
	})
	g.Post("/tax-review", func(c *fiber.Ctx) error {
		var in service.TaxInput
		if c.BodyParser(&in) != nil {
			return fiber.NewError(400, "JSON tidak valid")
		}
		if err := svc.SaveTaxReview(businessID(c), in, actor(c)); err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": fiber.Map{"ok": true}})
	})
}
