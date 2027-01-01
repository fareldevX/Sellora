package httpapi

import (
	"github.com/gofiber/fiber/v2"
	"sellora/api/internal/service"
)

func mountReconciliation(g fiber.Router, svc *service.Service) {
	for _, kind := range []string{"mutations", "sales"} {
		kind := kind
		for _, preview := range []bool{true, false} {
			preview := preview
			path := "/" + kind + "/import"
			if preview {
				path = "/" + kind + "/preview"
			}
			g.Post(path, func(c *fiber.Ctx) error {
				var in struct {
					CSV string `json:"csv"`
				}
				if err := c.BodyParser(&in); err != nil {
					return fiber.NewError(400, "body JSON tidak valid")
				}
				result, err := svc.ImportBookkeepingCSV(businessID(c), kind, in.CSV, !preview)
				if err != nil {
					return err
				}
				return c.JSON(fiber.Map{"data": result})
			})
		}
	}
	g.Post("/reconciliation/run", func(c *fiber.Ctx) error {
		result, err := svc.RunReconciliation(businessID(c), actor(c))
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": result})
	})
	g.Post("/reconciliation/match", func(c *fiber.Ctx) error {
		var in service.MatchInput
		if err := c.BodyParser(&in); err != nil {
			return fiber.NewError(400, "body JSON tidak valid")
		}
		id, err := svc.MatchReconciliation(businessID(c), in, "manual", actor(c))
		if err != nil {
			return err
		}
		return c.Status(201).JSON(fiber.Map{"data": fiber.Map{"match_id": id}})
	})
	g.Post("/reconciliation/:id/retry", func(c *fiber.Ctx) error {
		id, err := paramID(c, "id")
		if err != nil {
			return err
		}
		journalID, err := svc.RetryReconciliation(businessID(c), id, actor(c))
		if err != nil {
			return err
		}
		return c.Status(201).JSON(fiber.Map{"data": fiber.Map{"journal_id": journalID}})
	})
}
