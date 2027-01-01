package service

import (
	"errors"
	"path/filepath"
	"testing"

	"sellora/api/internal/store"
)

func TestBookkeepingImportAndReconciliation(t *testing.T) {
	st, err := store.Open(filepath.Join(t.TempDir(), "reconciliation.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer st.Close()
	s := &Service{Store: st}
	createBusiness := func(name string) int64 {
		t.Helper()
		r, err := st.DB.Exec("INSERT INTO businesses(name) VALUES(?)", name)
		if err != nil {
			t.Fatal(err)
		}
		id, err := r.LastInsertId()
		if err != nil {
			t.Fatal(err)
		}
		return id
	}
	business, other := createBusiness("A"), createBusiness("B")
	sales := "tanggal,referensi,produk,qty,nominal,biaya_admin,kanal\n2026-12-01,INV-1,Nasi,1,60000,3000,market\n2026-12-01,INV-1,Teh,1,40000,2000,market\n2026-12-01,INV-1,Nasi,1,60000,3000,market\n2026-02-30,INV-X,Roti,1,abc,0,market"
	p, err := s.ImportBookkeepingCSV(business, "sales", sales, false)
	if err != nil || p.Valid != 2 || p.Duplicates != 1 || p.Invalid != 1 || p.Imported != 0 {
		t.Fatalf("preview: %+v %v", p, err)
	}
	r, err := s.ImportBookkeepingCSV(business, "sales", sales, true)
	if err != nil || r.Imported != 2 || r.Skipped != 1 || r.Failed != 1 {
		t.Fatalf("import: %+v %v", r, err)
	}
	r, err = s.ImportBookkeepingCSV(business, "sales", sales, true)
	if err != nil || r.Imported != 0 || r.Skipped != 3 {
		t.Fatalf("repeat: %+v %v", r, err)
	}
	bankCSV := "tanggal,keterangan,referensi,nominal,arah,kanal\n2026-12-02,Pencairan,INV-1,95000,masuk,market\n2026-12-02,Biaya,BAD,100,salah,market"
	r, err = s.ImportBookkeepingCSV(business, "mutations", bankCSV, true)
	if err != nil || r.Imported != 1 || r.Failed != 1 {
		t.Fatalf("bank import: %+v %v", r, err)
	}
	run, err := s.RunReconciliation(business, "owner")
	if err != nil || run.Matched != 1 {
		t.Fatalf("run: %+v %v", run, err)
	}
	banks, records, err := s.ReconciliationData(business)
	if err != nil || len(banks) != 1 || len(records) != 2 || banks[0].MatchID == 0 || records[0].JournalID != banks[0].JournalID {
		t.Fatalf("links: %+v %+v %v", banks, records, err)
	}
	journals, err := s.ListJournals(business)
	if err != nil || len(journals) != 1 || journals[0].Status != "draft" || journals[0].TotalDebit != 100000 || journals[0].TotalCredit != 100000 || len(journals[0].Lines) != 3 {
		t.Fatalf("journal: %+v %v", journals, err)
	}
	if err = s.UpdateJournal(business, journals[0].ID, "edit", journals[0].Lines, "owner"); !errors.Is(err, ErrInvalid) {
		t.Fatalf("linked edit: %v", err)
	}
	run, err = s.RunReconciliation(business, "owner")
	if err != nil || run.Matched != 0 {
		t.Fatalf("repeat run: %+v %v", run, err)
	}
	if err = s.DecideJournal(other, journals[0].ID, true, "other", ""); !errors.Is(err, ErrNotFound) {
		t.Fatalf("isolation: %v", err)
	}
	if err = s.DecideJournal(business, journals[0].ID, false, "owner", "periksa"); err != nil {
		t.Fatal(err)
	}
	newID, err := s.RetryReconciliation(business, banks[0].MatchID, "owner")
	if err != nil || newID == journals[0].ID {
		t.Fatalf("retry: %d %v", newID, err)
	}
	if err = s.DecideJournal(business, newID, true, "owner", ""); err != nil {
		t.Fatal(err)
	}
	if _, err = s.RetryReconciliation(business, banks[0].MatchID, "owner"); !errors.Is(err, ErrInvalid) {
		t.Fatalf("repeat retry: %v", err)
	}
}

func TestManualReconciliationAndExistingJournal(t *testing.T) {
	st, err := store.Open(filepath.Join(t.TempDir(), "manual-match.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer st.Close()
	s := &Service{Store: st}
	r, err := st.DB.Exec("INSERT INTO businesses(name) VALUES('A')")
	if err != nil {
		t.Fatal(err)
	}
	business, _ := r.LastInsertId()
	accounts, err := s.ListAccountingAccounts(business)
	if err != nil {
		t.Fatal(err)
	}
	ids := map[string]int64{}
	for _, a := range accounts {
		ids[a.Code] = a.ID
	}
	journal, err := s.CreateManualTransaction(business, ManualTransactionInput{RequestKey: "manual", Reference: "INV-A", Type: "sale_cash", Date: "2026-12-01", Amount: 10000, Description: "Penjualan", DebitAccountID: ids["1102"], CreditAccountID: ids["4101"]}, "owner")
	if err != nil {
		t.Fatal(err)
	}
	_, err = s.ImportBookkeepingCSV(business, "sales", "tanggal,referensi,produk,qty,nominal,biaya_admin,kanal\n2026-12-01,INV-A,Nasi,1,10000,0,market", true)
	if err != nil {
		t.Fatal(err)
	}
	_, err = s.ImportBookkeepingCSV(business, "mutations", "tanggal,keterangan,referensi,nominal,arah,kanal\n2026-12-02,Cair,SET-1,10000,in,market", true)
	if err != nil {
		t.Fatal(err)
	}
	banks, sales, err := s.ReconciliationData(business)
	if err != nil || len(banks) != 1 || len(sales) != 1 {
		t.Fatalf("data: %v", err)
	}
	in := MatchInput{MutationID: banks[0].ID, SaleIDs: []int64{sales[0].ID}}
	if _, err = s.MatchReconciliation(business, in, "manual", "owner"); !errors.Is(err, ErrInvalid) {
		t.Fatalf("duplicate manual journal: %v", err)
	}
	in.ExistingJournalID = journal
	if _, err = s.MatchReconciliation(business, in, "manual", "owner"); err != nil {
		t.Fatal(err)
	}
	journals, err := s.ListJournals(business)
	if err != nil || len(journals) != 1 || journals[0].ReconciliationID == 0 {
		t.Fatalf("linked: %+v %v", journals, err)
	}
}
