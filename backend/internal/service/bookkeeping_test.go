package service

import (
	"errors"
	"path/filepath"
	"testing"

	"sellora/api/internal/store"
)

func TestBookkeepingFoundation(t *testing.T) {
	st, err := store.Open(filepath.Join(t.TempDir(), "bookkeeping.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer st.Close()
	s := &Service{Store: st}
	createBusiness := func(name string) int64 {
		t.Helper()
		res, err := st.DB.Exec("INSERT INTO businesses(name) VALUES(?)", name)
		if err != nil {
			t.Fatal(err)
		}
		id, err := res.LastInsertId()
		if err != nil {
			t.Fatal(err)
		}
		return id
	}
	first, second := createBusiness("Usaha A"), createBusiness("Usaha B")
	accounts, err := s.ListAccountingAccounts(first)
	if err != nil || len(accounts) != len(defaultAccounts) {
		t.Fatalf("accounts: %v %v", accounts, err)
	}
	other, err := s.ListAccountingAccounts(second)
	if err != nil {
		t.Fatal(err)
	}
	input := ManualTransactionInput{RequestKey: "request-1", Reference: "SALE-1", Type: "sale_cash",
		Date: "2026-12-30", Amount: 150000, Description: "Penjualan tunai",
		DebitAccountID: accounts[0].ID, CreditAccountID: accounts[8].ID}
	bad := input
	bad.DebitAccountID = other[0].ID
	if _, err = s.CreateManualTransaction(first, bad, "owner"); !errors.Is(err, ErrInvalid) {
		t.Fatalf("cross-business account: %v", err)
	}
	id, err := s.CreateManualTransaction(first, input, "owner")
	if err != nil {
		t.Fatal(err)
	}
	if _, err = s.CreateManualTransaction(first, input, "owner"); !errors.Is(err, ErrInvalid) {
		t.Fatalf("duplicate: %v", err)
	}
	if err = s.DecideJournal(second, id, true, "other", ""); !errors.Is(err, ErrNotFound) {
		t.Fatalf("cross-business journal: %v", err)
	}
	unbalanced := []JournalLine{{AccountID: accounts[0].ID, Debit: 150000}, {AccountID: accounts[8].ID, Credit: 140000}}
	if err = s.UpdateJournal(first, id, "Penjualan", unbalanced, "owner"); !errors.Is(err, ErrInvalid) {
		t.Fatalf("unbalanced: %v", err)
	}
	if err = s.DecideJournal(first, id, true, "owner", "disetujui"); err != nil {
		t.Fatal(err)
	}
	if err = s.UpdateJournal(first, id, "Perubahan", unbalanced, "owner"); !errors.Is(err, ErrInvalid) {
		t.Fatalf("locked edit: %v", err)
	}
	if err = s.DecideJournal(first, id, false, "owner", ""); !errors.Is(err, ErrInvalid) {
		t.Fatalf("locked decision: %v", err)
	}
	journals, err := s.ListJournals(first)
	if err != nil || len(journals) != 1 || journals[0].Status != "locked" || journals[0].TotalDebit != 150000 || journals[0].TotalCredit != 150000 {
		t.Fatalf("journals: %v %v", journals, err)
	}
	logs, err := s.JournalLogs(first, id)
	if err != nil || len(logs) != 2 {
		t.Fatalf("audit: %v %v", logs, err)
	}
	accounts, err = s.ListAccountingAccounts(first)
	if err != nil || accounts[0].Balance != 150000 {
		t.Fatalf("balance: %v %v", accounts, err)
	}
	reverseID, err := s.CreateJournalReversal(first, id, "2026-12-31", "Koreksi", "owner")
	if err != nil {
		t.Fatal(err)
	}
	if _, err = s.CreateJournalReversal(first, id, "2026-12-31", "Duplikat", "owner"); !errors.Is(err, ErrInvalid) {
		t.Fatalf("duplicate reversal: %v", err)
	}
	if err = s.DecideJournal(first, reverseID, true, "owner", ""); err != nil {
		t.Fatal(err)
	}
	accounts, err = s.ListAccountingAccounts(first)
	if err != nil || accounts[0].Balance != 0 {
		t.Fatalf("reversal balance: %v %v", accounts, err)
	}
	input.RequestKey, input.Reference = "request-2", "SALE-2"
	id, err = s.CreateManualTransaction(first, input, "owner")
	if err != nil {
		t.Fatal(err)
	}
	if err = s.DecideJournal(first, id, false, "owner", "ditolak"); err != nil {
		t.Fatal(err)
	}
	transactions, err := s.ListFinancialTransactions(first)
	if err != nil || len(transactions) != 3 {
		t.Fatalf("transactions: %v %v", transactions, err)
	}
	found := false
	for _, transaction := range transactions {
		if transaction.Status == "rejected" {
			found = true
		}
	}
	if !found {
		t.Fatal("rejected transaction missing")
	}
}
