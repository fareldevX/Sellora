package httpapi

import (
	"github.com/gofiber/fiber/v2"
	"sellora/api/internal/service"
)

func mountBookkeepingAgent(g fiber.Router, svc *service.Service) {
	g.Post("/agent/run", func(c *fiber.Ctx) error {
		id, err := svc.RunBookkeepingAgent(c.Context(), businessID(c), actor(c))
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": fiber.Map{"run_id": id}})
	})
	g.Post("/agent/proposals/:id/draft", func(c *fiber.Ctx) error {
		id, err := paramID(c, "id")
		if err != nil {
			return err
		}
		var in service.AgentDraftInput
		if err = c.BodyParser(&in); err != nil {
			return fiber.NewError(400, "body JSON tidak valid")
		}
		journal, err := svc.CreateAgentDraft(businessID(c), id, in, actor(c))
		if err != nil {
			return err
		}
		return c.Status(201).JSON(fiber.Map{"data": fiber.Map{"journal_id": journal}})
	})
	g.Post("/agent/promotions/:id/draft", func(c *fiber.Ctx) error {
		id, err := paramID(c, "id")
		if err != nil {
			return err
		}
		postID, err := svc.CreatePromotionDraft(c.Context(), businessID(c), id, actor(c))
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": fiber.Map{"post_id": postID}})
	})
}
