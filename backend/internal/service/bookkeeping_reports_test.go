package service

import (
	"path/filepath"
	"testing"

	"sellora/api/internal/store"
)

func TestFinancialReports(t *testing.T) {
	st, err := store.Open(filepath.Join(t.TempDir(), "reports.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer st.Close()
	s := &Service{Store: st}
	newBusiness := func(name string) int64 {
		t.Helper()
		res, err := st.DB.Exec("INSERT INTO businesses(name) VALUES(?)", name)
		if err != nil {
			t.Fatal(err)
		}
		id, _ := res.LastInsertId()
		return id
	}
	b, other := newBusiness("A"), newBusiness("B")
	accounts, err := s.ListAccountingAccounts(b)
	if err != nil {
		t.Fatal(err)
	}
	ids := map[string]int64{}
	for _, a := range accounts {
		ids[a.Code] = a.ID
	}
	n := 0
	add := func(date, kind, debit, credit string, amount int64, lock bool) {
		t.Helper()
		n++
		id, err := s.CreateManualTransaction(b, ManualTransactionInput{RequestKey: string(rune('a' + n)),
			Type: kind, Date: date, Amount: amount, Description: "Transaksi uji", DebitAccountID: ids[debit], CreditAccountID: ids[credit]}, "owner")
		if err != nil {
			t.Fatal(err)
		}
		if lock {
			if err = s.DecideJournal(b, id, true, "owner", ""); err != nil {
				t.Fatal(err)
			}
		}
	}
	add("2025-12-31", "capital", "1101", "3101", 1000000, true)
	add("2026-01-02", "sale_cash", "1101", "4101", 300000, true)
	add("2026-01-03", "return", "4101", "1101", 20000, true)
	add("2026-01-04", "expense", "6101", "1101", 50000, true)
	add("2026-01-05", "adjustment", "5101", "1101", 80000, true)
	add("2026-01-06", "transfer", "1102", "1101", 100000, true)
	item, err := s.CreateSubItem(b, "Persediaan uji")
	if err != nil {
		t.Fatal(err)
	}
	purchase, err := s.CreateSubTransaction(b, SubInput{RequestKey: "purchase-report", Reference: "PUR-REPORT",
		Kind: "stock_in_credit", Date: "2026-01-07", Reason: "Pembelian persediaan", ItemID: item, Quantity: 1, Amount: 70000}, "owner")
	if err != nil {
		t.Fatal(err)
	}
	if err = s.DecideJournal(b, purchase, true, "owner", ""); err != nil {
		t.Fatal(err)
	}
	add("2026-01-08", "sale_cash", "1101", "4101", 900000, false)
	r, err := s.FinancialReports(b, "2026-01-01", "2026-01-31")
	if err != nil {
		t.Fatal(err)
	}
	if r.Revenue != 300000 || r.Returns != 20000 || r.COGS != 80000 || r.Expenses != 50000 || r.Profit != 150000 {
		t.Fatalf("profit: %+v", r)
	}
	if r.Assets != 1220000 || r.Liabilities != 70000 || r.Equity != 1000000 || r.AccumulatedProfit != 150000 || r.BalanceDifference != 0 {
		t.Fatalf("balance: %+v", r)
	}
	if r.TrialDebit != r.TrialCredit || r.TrialDebit != 1350000 {
		t.Fatalf("trial: %d %d", r.TrialDebit, r.TrialCredit)
	}
	if r.CashOpening != 1000000 || r.CashIn != 300000 || r.CashOut != 150000 || r.CashClosing != 1150000 {
		t.Fatalf("cash: %+v", r)
	}
	if r.TaxRevenue != 280000 || r.Taxable != 0 || r.EstimatedTax != 0 {
		t.Fatalf("tax: %+v", r)
	}
	for _, m := range r.CashMovements {
		if m.In == 100000 || m.Out == 100000 {
			t.Fatal("transfer counted as cash flow")
		}
	}
	empty, err := s.FinancialReports(other, "2026-01-01", "2026-01-31")
	if err != nil || empty.Assets != 0 || len(empty.Ledger) != 0 {
		t.Fatalf("isolation: %+v %v", empty, err)
	}
	if err = s.SaveReportSettings(other, ReportSettings{Individual: false, CashIDs: []int64{ids["1101"]}}); err == nil {
		t.Fatal("cross business cash account accepted")
	}
	if _, err = s.FinancialReports(b, "2026-02-01", "2026-01-31"); err == nil {
		t.Fatal("invalid period accepted")
	}
	if err = s.SaveTaxProfile(b, false); err != nil {
		t.Fatal(err)
	}
	r, err = s.FinancialReports(b, "2026-01-01", "2026-01-31")
	if err != nil || r.Individual || r.Taxable != 280000 || r.EstimatedTax != 1400 || r.CashClosing != 1150000 {
		t.Fatalf("tax profile: %+v %v", r, err)
	}
	if err = s.SaveReportSettings(b, ReportSettings{Individual: true, CashIDs: []int64{ids["1101"], ids["1102"]}}); err != nil {
		t.Fatal(err)
	}
}
