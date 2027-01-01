package service

import (
	"fmt"
	"path/filepath"
	"testing"

	"sellora/api/internal/store"
)

func TestFinalizationPostingAndReports(t *testing.T) {
	st, err := store.Open(filepath.Join(t.TempDir(), "finalization.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer st.Close()
	r, err := st.DB.Exec("INSERT INTO businesses(name) VALUES('Laporan uji')")
	if err != nil {
		t.Fatal(err)
	}
	bid, _ := r.LastInsertId()
	s := &Service{Store: st}
	item, err := s.CreateSubItem(bid, "Beras")
	if err != nil {
		t.Fatal(err)
	}
	seq := 0
	draft := func(in SubInput) int64 {
		t.Helper()
		seq++
		in.RequestKey = fmt.Sprintf("final-%d", seq)
		in.Reference = in.RequestKey
		in.Date = "2027-01-10"
		in.Reason = "Uji laporan"
		id, e := s.CreateSubTransaction(bid, in, "pemilik")
		if e != nil {
			t.Fatal(e)
		}
		return id
	}
	lock := func(id int64) {
		t.Helper()
		if e := s.DecideJournal(bid, id, true, "pemilik", ""); e != nil {
			t.Fatal(e)
		}
	}
	event := func(jid int64) int64 {
		t.Helper()
		var id int64
		if e := st.DB.QueryRow("SELECT id FROM subledger_events WHERE business_id=? AND journal_id=?", bid, jid).Scan(&id); e != nil {
			t.Fatal(e)
		}
		return id
	}
	purchase := draft(SubInput{Kind: "stock_in_credit", ItemID: item, Quantity: 10, Amount: 100000})
	before, err := s.FinancialReports(bid, "2027-01-01", "2027-01-31")
	if err != nil || before.Assets != 0 {
		t.Fatalf("draft must not affect report: %+v %v", before, err)
	}
	lock(purchase)
	sale := draft(SubInput{Kind: "stock_sale_credit", ItemID: item, Quantity: 4, Amount: 80000})
	lock(sale)
	lock(draft(SubInput{Kind: "receive", RootID: event(sale), Amount: 60000}))
	lock(draft(SubInput{Kind: "pay", RootID: event(purchase), Amount: 30000}))
	lock(draft(SubInput{Kind: "sales_return", RootID: event(sale), Quantity: 1}))
	report, err := s.FinancialReports(bid, "2027-01-01", "2027-01-31")
	if err != nil {
		t.Fatal(err)
	}
	if report.Revenue != 80000 || report.Returns != 20000 || report.COGS != 30000 || report.Profit != 30000 ||
		report.Assets != 100000 || report.Liabilities != 70000 || report.BalanceDifference != 0 ||
		report.TrialDebit != report.TrialCredit || report.CashClosing != 30000 {
		t.Fatalf("report mismatch: %+v", report)
	}
	sub, err := s.SubledgerState(bid)
	if err != nil {
		t.Fatal(err)
	}
	for k, v := range sub["differences"].(map[string]int64) {
		if v != 0 {
			t.Fatalf("%s difference %d", k, v)
		}
	}
	if err = s.ChangeAccountingPeriod(bid, "2027-01", "close", "selesai", "pemilik"); err != nil {
		t.Fatal(err)
	}
	if err = s.ChangeAccountingPeriod(bid, "2027-01", "reopen", "koreksi", "pemilik"); err != nil {
		t.Fatal(err)
	}
}

func TestFinalizationTaxMissingMonth(t *testing.T) {
	st, err := store.Open(filepath.Join(t.TempDir(), "tax-gap.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer st.Close()
	r, err := st.DB.Exec("INSERT INTO businesses(name) VALUES('Pajak uji')")
	if err != nil {
		t.Fatal(err)
	}
	bid, _ := r.LastInsertId()
	s := &Service{Store: st}
	in := TaxInput{Year: 2027, Month: 1, Taxpayer: "individual", PriorGross: 1000000000, Gross: 490000000, Eligible: true, Confirmed: true, ReviewNote: "Ditinjau"}
	if err = s.SaveTaxReview(bid, in, "pemilik"); err != nil {
		t.Fatal(err)
	}
	in.Month = 3
	in.Gross = 20000000
	if err = s.SaveTaxReview(bid, in, "pemilik"); err != nil {
		t.Fatal(err)
	}
	data, err := s.TaxReview(bid, 2027)
	if err != nil {
		t.Fatal(err)
	}
	if data["complete"].(bool) || data["estimate"] != nil {
		t.Fatalf("partial estimate exposed: %+v", data)
	}
	in.Month = 2
	in.Gross = 0
	if err = s.SaveTaxReview(bid, in, "pemilik"); err != nil {
		t.Fatal(err)
	}
	data, err = s.TaxReview(bid, 2027)
	if err != nil {
		t.Fatal(err)
	}
	if !data["complete"].(bool) || data["estimate"].(int64) != 50000 {
		t.Fatalf("completed estimate: %+v", data)
	}
}

func TestFinalizationImportPartial(t *testing.T) {
	st, err := store.Open(filepath.Join(t.TempDir(), "partial.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer st.Close()
	r, err := st.DB.Exec("INSERT INTO businesses(name) VALUES('Impor uji')")
	if err != nil {
		t.Fatal(err)
	}
	bid, _ := r.LastInsertId()
	// Simulate a row-level storage failure while keeping the transaction usable.
	_, err = st.DB.Exec(`CREATE TRIGGER test_import_failure BEFORE INSERT ON bank_mutations
 WHEN NEW.reference='FAIL' BEGIN SELECT RAISE(ABORT,'row rejected'); END`)
	if err != nil {
		t.Fatal(err)
	}
	s := &Service{Store: st}
	csv := "tanggal,keterangan,referensi,nominal,arah,kanal\n2027-01-01,Masuk,OK,1000,in,bank\n2027-01-02,Masuk,FAIL,2000,in,bank\n2027-01-03,Masuk,BAD,abc,in,bank"
	result, err := s.ImportBookkeepingCSV(bid, "mutations", csv, true)
	if err != nil || result.Imported != 1 || result.Failed != 2 || result.Invalid != 1 {
		t.Fatalf("partial: %+v %v", result, err)
	}
	var count int
	if err = st.DB.QueryRow("SELECT count(*) FROM bank_mutations WHERE business_id=?", bid).Scan(&count); err != nil || count != 1 {
		t.Fatalf("saved %d: %v", count, err)
	}
}
