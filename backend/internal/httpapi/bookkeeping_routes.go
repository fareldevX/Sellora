package httpapi

import (
	"github.com/gofiber/fiber/v2"
	"sellora/api/internal/service"
)

func mountBookkeeping(g fiber.Router, svc *service.Service) {
	mountSubledger(g, svc)
	mountReconciliation(g, svc)
	mountFinancialReports(g, svc)
	mountBookkeepingAgent(g, svc)
	g.Get("/state", func(c *fiber.Ctx) error {
		state, err := svc.BookkeepingState(businessID(c))
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": state})
	})
	g.Get("/accounts", func(c *fiber.Ctx) error {
		accounts, err := svc.ListAccountingAccounts(businessID(c))
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": accounts})
	})
	g.Get("/accounts/:id/ledger", func(c *fiber.Ctx) error {
		id, err := paramID(c, "id")
		if err != nil {
			return err
		}
		rows, err := svc.AccountLedger(businessID(c), id)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": rows})
	})
	g.Post("/accounts", func(c *fiber.Ctx) error {
		var in service.Account
		if err := c.BodyParser(&in); err != nil {
			return fiber.NewError(400, "body JSON tidak valid")
		}
		account, err := svc.CreateAccountingAccount(businessID(c), in)
		if err != nil {
			return err
		}
		return c.Status(201).JSON(fiber.Map{"data": account})
	})
	g.Put("/accounts/:id", func(c *fiber.Ctx) error {
		id, err := paramID(c, "id")
		if err != nil {
			return err
		}
		var in struct {
			Active *bool `json:"active"`
		}
		if err = c.BodyParser(&in); err != nil || in.Active == nil {
			return fiber.NewError(400, "active wajib diisi")
		}
		if err = svc.SetAccountingAccountActive(businessID(c), id, *in.Active); err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": fiber.Map{"ok": true}})
	})
	g.Get("/transactions", func(c *fiber.Ctx) error {
		items, err := svc.ListFinancialTransactions(businessID(c))
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": items})
	})
	g.Post("/transactions", func(c *fiber.Ctx) error {
		var in service.ManualTransactionInput
		if err := c.BodyParser(&in); err != nil {
			return fiber.NewError(400, "body JSON tidak valid")
		}
		id, err := svc.CreateManualTransaction(businessID(c), in, actor(c))
		if err != nil {
			return err
		}
		return c.Status(201).JSON(fiber.Map{"data": fiber.Map{"journal_id": id}})
	})
	g.Get("/journals", func(c *fiber.Ctx) error {
		items, err := svc.ListJournals(businessID(c))
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": items})
	})
	g.Put("/journals/:id", func(c *fiber.Ctx) error {
		id, err := paramID(c, "id")
		if err != nil {
			return err
		}
		var in struct {
			Title string                `json:"title"`
			Lines []service.JournalLine `json:"lines"`
		}
		if err = c.BodyParser(&in); err != nil {
			return fiber.NewError(400, "body JSON tidak valid")
		}
		if err = svc.UpdateJournal(businessID(c), id, in.Title, in.Lines, actor(c)); err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": fiber.Map{"ok": true}})
	})
	for _, action := range []string{"approve", "reject"} {
		action := action
		g.Post("/journals/:id/"+action, func(c *fiber.Ctx) error {
			id, err := paramID(c, "id")
			if err != nil {
				return err
			}
			var in struct {
				Note string `json:"note"`
			}
			if len(c.Body()) > 0 {
				if err = c.BodyParser(&in); err != nil {
					return fiber.NewError(400, "body JSON tidak valid")
				}
			}
			if err = svc.DecideJournal(businessID(c), id, action == "approve", actor(c), in.Note); err != nil {
				return err
			}
			return c.JSON(fiber.Map{"data": fiber.Map{"ok": true}})
		})
	}
	g.Get("/journals/:id/logs", func(c *fiber.Ctx) error {
		id, err := paramID(c, "id")
		if err != nil {
			return err
		}
		logs, err := svc.JournalLogs(businessID(c), id)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": logs})
	})
	g.Post("/journals/:id/reverse", func(c *fiber.Ctx) error {
		id, err := paramID(c, "id")
		if err != nil {
			return err
		}
		var in struct {
			Date   string `json:"date"`
			Reason string `json:"reason"`
		}
		if err = c.BodyParser(&in); err != nil {
			return fiber.NewError(400, "body JSON tidak valid")
		}
		reversalID, err := svc.CreateJournalReversal(businessID(c), id, in.Date, in.Reason, actor(c))
		if err != nil {
			return err
		}
		return c.Status(201).JSON(fiber.Map{"data": fiber.Map{"journal_id": reversalID}})
	})
	g.Post("/pause", func(c *fiber.Ctx) error {
		var in struct {
			Paused bool `json:"paused"`
		}
		if err := c.BodyParser(&in); err != nil {
			return fiber.NewError(400, "body JSON tidak valid")
		}
		if err := svc.SetBookkeepingPaused(businessID(c), in.Paused); err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": fiber.Map{"paused": in.Paused}})
	})
}
