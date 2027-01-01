package service

import (
	"errors"
	"fmt"
	"path/filepath"
	"sellora/api/internal/store"
	"testing"
)

func TestSubledgerLifecycle(t *testing.T) {
	st, err := store.Open(filepath.Join(t.TempDir(), "subledger.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer st.Close()
	s := &Service{Store: st}
	business := func(name string) int64 {
		t.Helper()
		r, e := st.DB.Exec("INSERT INTO businesses(name) VALUES(?)", name)
		if e != nil {
			t.Fatal(e)
		}
		id, e := r.LastInsertId()
		if e != nil {
			t.Fatal(e)
		}
		return id
	}
	a, b := business("Sub A"), business("Sub B")
	seq := 0
	create := func(bid int64, in SubInput) (int64, error) {
		seq++
		in.RequestKey = fmt.Sprintf("test-%d", seq)
		in.Reference = in.RequestKey
		in.Date = "2026-12-15"
		in.Reason = "Uji"
		return s.CreateSubTransaction(bid, in, "owner")
	}
	post := func(in SubInput) int64 {
		t.Helper()
		id, e := create(a, in)
		if e != nil {
			t.Fatal(e)
		}
		if e = s.DecideJournal(a, id, true, "owner", ""); e != nil {
			t.Fatal(e)
		}
		return id
	}
	event := func(jid int64) int64 {
		t.Helper()
		var id int64
		if e := st.DB.QueryRow("SELECT id FROM subledger_events WHERE business_id=? AND journal_id=?", a, jid).Scan(&id); e != nil {
			t.Fatal(e)
		}
		return id
	}
	invoice := event(post(SubInput{Kind: "receivable", Amount: 100000}))
	if _, e := create(b, SubInput{Kind: "receive", RootID: invoice, Amount: 1}); !errors.Is(e, ErrNotFound) {
		t.Fatalf("cross business: %v", e)
	}
	j1, e := create(a, SubInput{Kind: "receive", RootID: invoice, Amount: 70000})
	if e != nil {
		t.Fatal(e)
	}
	j2, e := create(a, SubInput{Kind: "receive", RootID: invoice, Amount: 70000})
	if e != nil {
		t.Fatal(e)
	}
	if e = s.DecideJournal(a, j1, true, "owner", ""); e != nil {
		t.Fatal(e)
	}
	if e = s.DecideJournal(a, j2, true, "owner", ""); !errors.Is(e, ErrInvalid) {
		t.Fatalf("overpayment: %v", e)
	}
	if e = s.DecideJournal(a, j2, false, "owner", ""); e != nil {
		t.Fatal(e)
	}
	payable := event(post(SubInput{Kind: "payable", Amount: 50000}))
	post(SubInput{Kind: "pay", RootID: payable, Amount: 20000})
	item, e := s.CreateSubItem(a, "Kopi")
	if e != nil {
		t.Fatal(e)
	}
	if _, e = create(b, SubInput{Kind: "stock_in_cash", ItemID: item, Quantity: 10, Amount: 100000}); !errors.Is(e, ErrNotFound) {
		t.Fatalf("cross business item: %v", e)
	}
	purchase := event(post(SubInput{Kind: "stock_in_credit", ItemID: item, Quantity: 10, Amount: 100000}))
	sale := event(post(SubInput{Kind: "stock_sale_credit", ItemID: item, Quantity: 4, Amount: 80000}))
	if _, e = create(a, SubInput{Kind: "stock_sale_cash", ItemID: item, Quantity: 7, Amount: 100000}); !errors.Is(e, ErrInvalid) {
		t.Fatalf("oversell: %v", e)
	}
	ret := event(post(SubInput{Kind: "sales_return", RootID: sale, Quantity: 2}))
	state, e := s.SubledgerState(a)
	if e != nil {
		t.Fatal(e)
	}
	itemState := state["items"].([]SubItem)[0]
	if itemState.Quantity != 8 || itemState.Value != 80000 {
		t.Fatalf("inventory: %+v", itemState)
	}
	for k, v := range state["differences"].(map[string]int64) {
		if v != 0 {
			t.Fatalf("control %s: %d", k, v)
		}
	}
	if _, e = create(a, SubInput{Kind: "reverse", ReverseID: purchase}); !errors.Is(e, ErrInvalid) {
		t.Fatalf("dependent reversal: %v", e)
	}
	post(SubInput{Kind: "reverse", ReverseID: ret})
	post(SubInput{Kind: "reverse", ReverseID: sale})
	post(SubInput{Kind: "purchase_return", RootID: purchase, Quantity: 3})
	state, e = s.SubledgerState(a)
	if e != nil {
		t.Fatal(e)
	}
	itemState = state["items"].([]SubItem)[0]
	if itemState.Quantity != 7 || itemState.Value != 70000 {
		t.Fatalf("return inventory: %+v", itemState)
	}
	for k, v := range state["differences"].(map[string]int64) {
		if v != 0 {
			t.Fatalf("control after return %s: %d", k, v)
		}
	}
	post(SubInput{Kind: "stock_adjust_in", ItemID: item, Quantity: 1, Amount: 12000})
	post(SubInput{Kind: "stock_adjust_out", ItemID: item, Quantity: 1})
	accounts, e := s.ListAccountingAccounts(a)
	if e != nil {
		t.Fatal(e)
	}
	ids := map[string]int64{}
	for _, account := range accounts {
		ids[account.Code] = account.ID
	}
	post(SubInput{Kind: "adjustment", DebitID: ids["6101"], CreditID: ids["1101"], Amount: 5000})
	state, e = s.SubledgerState(a)
	if e != nil {
		t.Fatal(e)
	}
	for k, v := range state["differences"].(map[string]int64) {
		if v != 0 {
			t.Fatalf("control after adjustment %s: %d", k, v)
		}
	}
	if e = s.ChangeAccountingPeriod(a, "2026-12", "close", "akhir bulan", "owner"); e != nil {
		t.Fatal(e)
	}
	if _, e = create(a, SubInput{Kind: "receivable", Amount: 100}); !errors.Is(e, ErrInvalid) {
		t.Fatalf("closed period: %v", e)
	}
	if e = s.ChangeAccountingPeriod(b, "2026-12", "reopen", "uji", "other"); !errors.Is(e, ErrInvalid) {
		t.Fatalf("other business reopen: %v", e)
	}
	if e = s.ChangeAccountingPeriod(a, "2026-12", "reopen", "koreksi", "owner"); e != nil {
		t.Fatal(e)
	}
	audit, e := s.PeriodAudit(a)
	if e != nil || len(audit) != 2 {
		t.Fatalf("audit: %v %v", audit, e)
	}
}

func TestTaxReviewThreshold(t *testing.T) {
	st, err := store.Open(filepath.Join(t.TempDir(), "tax.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer st.Close()
	r, err := st.DB.Exec("INSERT INTO businesses(name) VALUES('Tax')")
	if err != nil {
		t.Fatal(err)
	}
	bid, _ := r.LastInsertId()
	s := &Service{Store: st}
	in := TaxInput{Year: 2027, Month: 1, Taxpayer: "individual", PriorGross: 1000000000, Gross: 490000000, Eligible: true, Confirmed: true, ReviewNote: "Diperiksa"}
	if err = s.SaveTaxReview(bid, in, "owner"); err != nil {
		t.Fatal(err)
	}
	in.Month = 2
	in.Gross = 30000000
	if err = s.SaveTaxReview(bid, in, "owner"); err != nil {
		t.Fatal(err)
	}
	data, err := s.TaxReview(bid, 2027)
	if err != nil {
		t.Fatal(err)
	}
	if data["estimate"].(int64) != 100000 || !data["complete"].(bool) {
		t.Fatalf("tax: %+v", data)
	}
	in.PriorGross = 4800000001
	if err = s.SaveTaxReview(bid, in, "owner"); !errors.Is(err, ErrInvalid) {
		t.Fatalf("threshold: %v", err)
	}
	in.PriorGross = 0
	in.Confirmed = false
	if err = s.SaveTaxReview(bid, in, "owner"); !errors.Is(err, ErrInvalid) {
		t.Fatalf("unconfirmed: %v", err)
	}
}
