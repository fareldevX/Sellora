package service

import (
	"context"
	"path/filepath"
	"testing"

	"sellora/api/internal/config"
	"sellora/api/internal/models"
	"sellora/api/internal/store"
)

func newTestService(t *testing.T) (*Service, int64) {
	t.Helper()
	dir := t.TempDir()
	st, err := store.Open(filepath.Join(dir, "test.db"))
	if err != nil {
		t.Fatalf("open db: %v", err)
	}
	t.Cleanup(func() { _ = st.Close() })

	cfg := config.Config{
		DataDir:           dir,
		AIMode:            "mock",
		AllowMock:         true,
		PPhFinalRate:      0.005,
		PPhFinalThreshold: 500000000,
	}
	svc := New(cfg, st, nil)
	b, err := svc.CreateBusiness(models.Business{
		Name:     "Warung Uji",
		Category: "Kuliner",
		City:     "Tegal",
	})
	if err != nil {
		t.Fatalf("create business: %v", err)
	}
	_, _ = svc.CreateProduct(b.ID, models.Product{Name: "Nasi Jamblang", Price: 15000})
	return svc, b.ID
}

func TestBookkeepingReconcileAndJournalBalance(t *testing.T) {
	svc, bid := newTestService(t)

	// Unbalanced journal must be rejected
	_, err := svc.BuildBalancedJournal(bid, "Unbalanced", "2026-12", []BookkeepingJournalLine{
		{AccountCode: "1101", AccountName: "Kas", Debit: 100000},
		{AccountCode: "4101", AccountName: "Penjualan", Credit: 90000},
	})
	if err == nil {
		t.Fatal("expected error for unbalanced journal")
	}

	// Import demo CSV & run tool-calling agent
	if _, err := svc.LoadDemoBookkeepingData(bid); err != nil {
		t.Fatalf("load demo: %v", err)
	}
	state, err := svc.RunBookkeepingAgent(context.Background(), bid)
	if err != nil {
		t.Fatalf("run agent: %v", err)
	}

	if state.Summary.MatchedCount != 3 {
		t.Fatalf("expected 3 matched sales, got %d", state.Summary.MatchedCount)
	}
	if state.Summary.MismatchCount == 0 {
		t.Fatal("expected mismatch count > 0 for Tokopedia settlement difference")
	}
	if len(state.Journals) == 0 {
		t.Fatal("expected draft journal created by agent")
	}
	draft := state.Journals[0]
	if draft.Status != "draft" {
		t.Fatalf("agent must never auto-lock journal, got status=%s", draft.Status)
	}
	if draft.TotalDebit != draft.TotalCredit || draft.TotalDebit == 0 {
		t.Fatalf("expected balanced journal, got debit=%d credit=%d", draft.TotalDebit, draft.TotalCredit)
	}

	// Owner approves journal -> locked + audit log recorded
	locked, err := svc.ApproveJournal(bid, draft.ID, "owner", "sudah cek mutasi")
	if err != nil {
		t.Fatalf("approve journal: %v", err)
	}
	if locked.Status != "locked" {
		t.Fatalf("expected locked, got %s", locked.Status)
	}
	logs, err := svc.ListJournalLogs(bid, draft.ID)
	if err != nil || len(logs) < 2 {
		t.Fatalf("expected >= 2 journal logs, got %d (err=%v)", len(logs), err)
	}
}

func TestPPhFinalCalculationAndAgentPauseGuard(t *testing.T) {
	svc, bid := newTestService(t)

	// Orang Pribadi <= 500jt: bebas PPh Final
	estLow := svc.CalculatePPhFinal(350000000, true)
	if estLow.TaxableOmzet != 0 || estLow.EstimatedPPh != 0 {
		t.Fatalf("expected 0 tax below 500jt for OP, got taxable=%d pph=%d", estLow.TaxableOmzet, estLow.EstimatedPPh)
	}

	// Orang Pribadi 650jt: (650jt - 500jt) * 0.5% = 750rb
	estHigh := svc.CalculatePPhFinal(650000000, true)
	if estHigh.TaxableOmzet != 150000000 || estHigh.EstimatedPPh != 750000 {
		t.Fatalf("expected taxable=150jt pph=750000, got taxable=%d pph=%d", estHigh.TaxableOmzet, estHigh.EstimatedPPh)
	}

	// Badan / non-OP: full 0.5%
	estCorp := svc.CalculatePPhFinal(200000000, false)
	if estCorp.TaxableOmzet != 200000000 || estCorp.EstimatedPPh != 1000000 {
		t.Fatalf("expected 1000000 for non-OP, got %d", estCorp.EstimatedPPh)
	}

	// Verify agent tools do not include approve or lock
	for _, tool := range BookkeepingAgentTools() {
		if tool == "approve_journal" || tool == "lock_journal" {
			t.Fatalf("agent must not have %s tool", tool)
		}
	}

	// Pause guard
	if _, err := svc.LoadDemoBookkeepingData(bid); err != nil {
		t.Fatalf("load demo: %v", err)
	}
	if _, err := svc.SetBookkeepingPause(bid, true); err != nil {
		t.Fatalf("pause: %v", err)
	}
	if _, err := svc.RunBookkeepingAgent(context.Background(), bid); err == nil {
		t.Fatal("expected agent run to fail while paused")
	}
}
