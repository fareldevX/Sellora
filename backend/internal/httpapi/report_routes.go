package httpapi

import (
	"time"

	"github.com/gofiber/fiber/v2"
	"sellora/api/internal/service"
)

func mountFinancialReports(g fiber.Router, svc *service.Service) {
	getReport := func(c *fiber.Ctx) (*service.FinancialReport, error) {
		wib := time.FixedZone("WIB", 7*60*60)
		now := time.Now().In(wib)
		from, to := c.Query("from"), c.Query("to")
		if from == "" && to == "" {
			from, to = now.Format("2006-01")+"-01", now.Format("2006-01-02")
		}
		return svc.FinancialReports(businessID(c), from, to)
	}
	g.Get("/reports", func(c *fiber.Ctx) error {
		r, err := getReport(c)
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": r})
	})
	// Endpoint laporan per jenis mengikuti kontrak rencana pembukuan.
	for _, name := range []string{"profit-loss", "balance-sheet", "cash-flow", "general-ledger", "trial-balance"} {
		name := name
		g.Get("/reports/"+name, func(c *fiber.Ctx) error {
			r, err := getReport(c)
			if err != nil {
				return err
			}
			data := fiber.Map{"from": r.From, "to": r.To}
			switch name {
			case "profit-loss":
				data["revenue"], data["returns"], data["cogs"], data["expenses"], data["profit"] = r.Revenue, r.Returns, r.COGS, r.Expenses, r.Profit
			case "balance-sheet":
				data["accounts"], data["assets"], data["liabilities"], data["equity"], data["accumulated_profit"], data["difference"] = r.Accounts, r.Assets, r.Liabilities, r.Equity, r.AccumulatedProfit, r.BalanceDifference
			case "cash-flow":
				data["opening"], data["in"], data["out"], data["closing"], data["movements"] = r.CashOpening, r.CashIn, r.CashOut, r.CashClosing, r.CashMovements
			case "general-ledger":
				data["accounts"], data["lines"] = r.Accounts, r.Ledger
			case "trial-balance":
				data["accounts"], data["debit"], data["credit"] = r.Accounts, r.TrialDebit, r.TrialCredit
			}
			return c.JSON(fiber.Map{"data": data})
		})
	}
	g.Post("/settings", func(c *fiber.Ctx) error {
		var in struct {
			Individual *bool   `json:"is_orang_pribadi"`
			CashIDs    []int64 `json:"cash_account_ids"`
		}
		if err := c.BodyParser(&in); err != nil || in.Individual == nil {
			return fiber.NewError(400, "profil wajib pajak wajib diisi")
		}
		var err error
		if in.CashIDs != nil {
			err = svc.SaveReportSettings(businessID(c), service.ReportSettings{Individual: *in.Individual, CashIDs: in.CashIDs})
		} else {
			err = svc.SaveTaxProfile(businessID(c), *in.Individual)
		}
		if err != nil {
			return err
		}
		return c.JSON(fiber.Map{"data": fiber.Map{"ok": true}})
	})
}
