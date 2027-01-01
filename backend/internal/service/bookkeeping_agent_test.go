package service

import (
	"context"
	"path/filepath"
	"testing"
	"time"

	"sellora/api/internal/store"
)

func TestBookkeepingAgentReviewAndDraft(t *testing.T) {
	st, err := store.Open(filepath.Join(t.TempDir(), "agent.db"))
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
		id, _ := r.LastInsertId()
		return id
	}
	b, other := createBusiness("A"), createBusiness("B")
	accounts, err := s.ListAccountingAccounts(b)
	if err != nil {
		t.Fatal(err)
	}
	ids := map[string]int64{}
	for _, a := range accounts {
		ids[a.Code] = a.ID
	}
	_, err = st.DB.Exec(`INSERT INTO bank_mutations(business_id,source_key,tx_date,description,reference,amount,direction,channel)
		VALUES(?, 'one','2026-01-10','Biaya admin','FEE-1',5000,'out','bank'),
		(?, 'two','2026-01-11','Pencairan','IN-1',100000,'in','bank'),
		(?, 'three','2026-01-12','Sewa','DUP-1',25000,'out','bank')`, b, b, b)
	if err != nil {
		t.Fatal(err)
	}
	_, err = s.CreateManualTransaction(b, ManualTransactionInput{RequestKey: "existing", Reference: "DUP-1", Type: "expense", Date: "2026-01-12",
		Amount: 25000, Description: "Sewa", DebitAccountID: ids["6101"], CreditAccountID: ids["1102"]}, "owner")
	if err != nil {
		t.Fatal(err)
	}
	if _, err = s.RunBookkeepingAgent(context.Background(), b, "owner"); err != nil {
		t.Fatal(err)
	}
	ps, err := s.AgentProposals(b)
	if err != nil || len(ps) != 3 {
		t.Fatalf("proposals %v %v", ps, err)
	}
	var fee, duplicate, incoming AgentProposal
	for _, p := range ps {
		switch p.Reference {
		case "FEE-1":
			fee = p
		case "DUP-1":
			duplicate = p
		case "IN-1":
			incoming = p
		}
	}
	if fee.Status != "proposed" || fee.Kind != "platform_fee" || duplicate.Status != "review" || incoming.Status != "review" {
		t.Fatalf("statuses: %+v", ps)
	}
	input := AgentDraftInput{Kind: "platform_fee", DebitID: ids["6102"], CreditID: ids["1102"], Reviewed: true}
	if _, err = s.CreateAgentDraft(other, fee.ID, input, "other"); err == nil {
		t.Fatal("cross-business accepted")
	}
	bad := input
	bad.CreditID = ids["1301"]
	if _, err = s.CreateAgentDraft(b, fee.ID, bad, "owner"); err == nil {
		t.Fatal("non-cash credit accepted")
	}
	if _, err = s.CreateAgentDraft(b, duplicate.ID, AgentDraftInput{Kind: "expense", DebitID: ids["6101"], CreditID: ids["1102"]}, "owner"); err == nil {
		t.Fatal("duplicate accepted")
	}
	if _, err = s.CreateAgentDraft(b, incoming.ID, input, "owner"); err == nil {
		t.Fatal("incoming accepted")
	}
	id, err := s.CreateAgentDraft(b, fee.ID, input, "owner")
	if err != nil {
		t.Fatal(err)
	}
	if _, err = s.CreateAgentDraft(b, fee.ID, input, "owner"); err == nil {
		t.Fatal("repeated draft accepted")
	}
	journals, err := s.ListJournals(b)
	if err != nil {
		t.Fatal(err)
	}
	found := false
	for _, j := range journals {
		if j.ID == id {
			found = true
			if j.Status != "draft" || j.TotalDebit != 5000 || j.TotalCredit != 5000 {
				t.Fatalf("journal %+v", j)
			}
		}
	}
	if !found {
		t.Fatal("draft missing")
	}
	if _, err = s.RunBookkeepingAgent(context.Background(), b, "owner"); err != nil {
		t.Fatal(err)
	}
	ps, _ = s.AgentProposals(b)
	if len(ps) != 3 {
		t.Fatal("repeated run duplicated proposals")
	}
	if err = s.SetBookkeepingPaused(b, true); err != nil {
		t.Fatal(err)
	}
	if _, err = s.RunBookkeepingAgent(context.Background(), b, "owner"); err == nil {
		t.Fatal("paused run accepted")
	}
	logs, err := s.AgentLogs(b)
	if err != nil || len(logs) == 0 || logs[0].Status != "done" {
		t.Fatalf("logs %v %v", logs, err)
	}
	if err = s.SetBookkeepingPaused(b, false); err != nil {
		t.Fatal(err)
	}
	if _, err = st.DB.Exec(`INSERT INTO bank_mutations(business_id,source_key,tx_date,description,reference,amount,direction,channel)
		VALUES(?,'four','2026-01-13','Sewa','FAIL-1',15000,'out','bank')`, b); err != nil {
		t.Fatal(err)
	}
	if _, err = st.DB.Exec(`CREATE TRIGGER test_agent_failure BEFORE INSERT ON bookkeeping_agent_proposals
		BEGIN SELECT RAISE(ABORT,'test failure'); END`); err != nil {
		t.Fatal(err)
	}
	if _, err = s.RunBookkeepingAgent(context.Background(), b, "owner"); err == nil {
		t.Fatal("expected run failure")
	}
	logs, err = s.AgentLogs(b)
	if err != nil || logs[0].Status != "error" {
		t.Fatalf("failure logs %v %v", logs, err)
	}
}

func TestAgentRunningGuardAndPromotions(t *testing.T) {
	st, err := store.Open(filepath.Join(t.TempDir(), "agent-guard.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer st.Close()
	s := &Service{Store: st}
	res, err := st.DB.Exec("INSERT INTO businesses(name) VALUES('A')")
	if err != nil {
		t.Fatal(err)
	}
	b, _ := res.LastInsertId()
	if _, err = st.DB.Exec("INSERT INTO bookkeeping_agent_runs(business_id,status,actor) VALUES(?,'running','owner')", b); err != nil {
		t.Fatal(err)
	}
	if _, err = s.RunBookkeepingAgent(context.Background(), b, "owner"); err == nil {
		t.Fatal("parallel run accepted")
	}
	if _, err = st.DB.Exec("INSERT INTO products(business_id,name,price,available,review_status) VALUES(?,'Nasi',15000,1,'approved')", b); err != nil {
		t.Fatal(err)
	}
	day := time.Now().In(jakartaZone()).Format("2006-01-02")
	if _, err = st.DB.Exec(`INSERT INTO sales_records(business_id,source_key,tx_date,reference,item_name,qty,amount,fee,channel)
		VALUES(?,'key',?,'S1','Nasi',3,45000,0,'tunai')`, b, day); err != nil {
		t.Fatal(err)
	}
	p, err := s.PromotionSuggestions(b)
	if err != nil || len(p) != 1 || p[0].Name != "Nasi" {
		t.Fatalf("promotions %v %v", p, err)
	}
}
