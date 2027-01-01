package service

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"sellora/api/internal/ai"
)

type AgentLog struct {
	ID      int64  `json:"id"`
	Tool    string `json:"tool"`
	Status  string `json:"status"`
	Summary string `json:"summary"`
	Time    string `json:"time"`
}
type AgentProposal struct {
	ID          int64  `json:"id"`
	MutationID  int64  `json:"mutation_id"`
	Date        string `json:"date"`
	Reference   string `json:"reference"`
	Description string `json:"description"`
	Amount      int64  `json:"amount"`
	Direction   string `json:"direction"`
	Kind        string `json:"kind"`
	DebitID     int64  `json:"debit_id"`
	CreditID    int64  `json:"credit_id"`
	Reason      string `json:"reason"`
	Method      string `json:"method"`
	Status      string `json:"status"`
	JournalID   int64  `json:"journal_id"`
}
type PromotionSuggestion struct {
	ProductID int64  `json:"product_id"`
	Name      string `json:"name"`
	Reason    string `json:"reason"`
}

func agentLog(tx *sql.Tx, businessID, run int64, step, status, summary string) error {
	_, err := tx.Exec(`INSERT INTO bookkeeping_agent_logs(business_id,run_id,step,status,summary) VALUES(?,?,?,?,?)`, businessID, run, step, status, summary)
	return err
}
func (s *Service) AgentLogs(businessID int64) ([]AgentLog, error) {
	rows, err := s.Store.DB.Query(`SELECT id,step,status,summary,created_at FROM bookkeeping_agent_logs WHERE business_id=? ORDER BY id DESC LIMIT 30`, businessID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []AgentLog{}
	for rows.Next() {
		var l AgentLog
		if err = rows.Scan(&l.ID, &l.Tool, &l.Status, &l.Summary, &l.Time); err != nil {
			return nil, err
		}
		out = append(out, l)
	}
	return out, rows.Err()
}
func (s *Service) AgentProposals(businessID int64) ([]AgentProposal, error) {
	rows, err := s.Store.DB.Query(`SELECT p.id,b.id,b.tx_date,b.reference,b.description,b.amount,b.direction,
		p.kind,coalesce(p.debit_id,0),coalesce(p.credit_id,0),p.reason,p.method,p.status,coalesce(p.journal_id,0)
		FROM bookkeeping_agent_proposals p JOIN bank_mutations b ON b.business_id=p.business_id AND b.id=p.mutation_id
		WHERE p.business_id=? ORDER BY p.id DESC`, businessID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []AgentProposal{}
	for rows.Next() {
		var p AgentProposal
		if err = rows.Scan(&p.ID, &p.MutationID, &p.Date, &p.Reference, &p.Description, &p.Amount, &p.Direction, &p.Kind, &p.DebitID, &p.CreditID, &p.Reason, &p.Method, &p.Status, &p.JournalID); err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	return out, rows.Err()
}

// PromotionSuggestions uses imported sales quantities matched to catalog names.
func (s *Service) PromotionSuggestions(businessID int64) ([]PromotionSuggestion, error) {
	products, err := s.ListProducts(businessID)
	if err != nil {
		return nil, err
	}
	end := time.Now().In(jakartaZone())
	from := end.AddDate(0, 0, -29).Format("2006-01-02")
	rows, err := s.Store.DB.Query(`SELECT item_name,sum(qty) FROM sales_records WHERE business_id=? AND tx_date>=? AND tx_date<=? GROUP BY item_name`,
		businessID, from, end.Format("2006-01-02"))
	if err != nil {
		return nil, err
	}
	counts := map[string]int64{}
	for rows.Next() {
		var name string
		var qty int64
		if err = rows.Scan(&name, &qty); err != nil {
			rows.Close()
			return nil, err
		}
		counts[normalizedSource(name)] += qty
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		return nil, err
	}
	out := []PromotionSuggestion{}
	for _, p := range products {
		if !p.Available || p.ReviewStatus != "approved" {
			continue
		}
		qty := counts[normalizedSource(p.Name)]
		if qty > 0 {
			out = append(out, PromotionSuggestion{p.ID, p.Name, fmt.Sprintf("%d unit pada penjualan impor 30 hari terakhir.", qty)})
		}
	}
	// Urutkan berdasarkan jumlah, lalu ID agar hasil stabil.
	sortPromotions(out, counts)
	if len(out) > 3 {
		out = out[:3]
	}
	return out, nil
}

func sortPromotions(out []PromotionSuggestion, counts map[string]int64) {
	for i := 0; i < len(out); i++ {
		for j := i + 1; j < len(out); j++ {
			a, b := counts[normalizedSource(out[i].Name)], counts[normalizedSource(out[j].Name)]
			if b > a || (a == b && out[j].ProductID < out[i].ProductID) {
				out[i], out[j] = out[j], out[i]
			}
		}
	}
}

func ruleSuggestion(b ReconciliationItem) ai.BookkeepingSuggestion {
	v := ai.BookkeepingSuggestion{MutationID: b.ID, Kind: "review", Reason: "Arah atau keterangan belum cukup untuk menentukan akun. Periksa sumber transaksi."}
	if b.Direction != "out" {
		v.Reason = "Mutasi masuk perlu direkonsiliasi dengan penjualan atau diperiksa sumbernya."
		return v
	}
	desc := strings.ToLower(b.Description)
	switch {
	case strings.Contains(desc, "admin") || strings.Contains(desc, "fee"):
		v.Kind, v.DebitCode, v.CreditCode, v.Reason = "platform_fee", "6102", "1102", "Keterangan menyebut biaya admin atau fee. Periksa akun biaya dan bank."
	case strings.Contains(desc, "sewa") || strings.Contains(desc, "listrik") || strings.Contains(desc, "operasional"):
		v.Kind, v.DebitCode, v.CreditCode, v.Reason = "expense", "6101", "1102", "Keterangan menunjukkan beban operasional. Periksa akun bank sumber."
	default:
		v.Reason = "Kategori belum dapat ditentukan dari keterangan. Pilih akun setelah memeriksa bukti."
	}
	return v
}

func validAgentPair(kind, debitType, creditType string, creditCash bool) bool {
	if !creditCash || creditType != "asset" {
		return false
	}
	switch kind {
	case "expense", "platform_fee":
		return debitType == "expense"
	case "purchase":
		return debitType == "asset"
	case "payable_payment":
		return debitType == "liability"
	case "draw":
		return debitType == "equity"
	}
	return false
}

// agentAccounts memvalidasi kode usulan terhadap akun aktif dan klasifikasi kas.
func agentAccounts(tx *sql.Tx, businessID int64, kind string, debitID, creditID int64) error {
	if debitID == creditID || debitID == 0 || creditID == 0 {
		return fmt.Errorf("%w: pilih dua akun berbeda", ErrInvalid)
	}
	var dt, ct, code string
	var da, ca, configured, cash bool
	if err := tx.QueryRow(`SELECT type,active FROM accounting_accounts WHERE business_id=? AND id=?`, businessID, debitID).Scan(&dt, &da); err != nil {
		return fmt.Errorf("%w: akun debit tidak ditemukan", ErrInvalid)
	}
	if err := tx.QueryRow(`SELECT type,active,code FROM accounting_accounts WHERE business_id=? AND id=?`, businessID, creditID).Scan(&ct, &ca, &code); err != nil {
		return fmt.Errorf("%w: akun kredit tidak ditemukan", ErrInvalid)
	}
	err := tx.QueryRow(`SELECT cash_configured FROM accounting_report_settings WHERE business_id=?`, businessID).Scan(&configured)
	if err != nil && err != sql.ErrNoRows {
		return err
	}
	if configured {
		if err = tx.QueryRow(`SELECT EXISTS(SELECT 1 FROM accounting_cash_accounts WHERE business_id=? AND account_id=?)`, businessID, creditID).Scan(&cash); err != nil {
			return err
		}
	} else {
		cash = code == "1101" || code == "1102"
	}
	if !da || !ca || !validAgentPair(kind, dt, ct, cash) {
		return fmt.Errorf("%w: jenis akun tidak sesuai kategori atau akun kas tidak aktif", ErrInvalid)
	}
	return nil
}

// sourceConflict prevents recording a bank source already used by reconciliation or a transaction.
func sourceConflict(tx *sql.Tx, businessID int64, b ReconciliationItem) (bool, error) {
	if b.MatchID != 0 {
		return true, nil
	}
	rows, err := tx.Query(`SELECT reference FROM financial_transactions WHERE business_id=? AND reference!=''
		UNION ALL SELECT reference FROM sales_records WHERE business_id=?`, businessID, businessID)
	if err != nil {
		return false, err
	}
	defer rows.Close()
	for rows.Next() {
		var ref string
		if err = rows.Scan(&ref); err != nil {
			return false, err
		}
		if normalizedSource(ref) == normalizedSource(b.Reference) {
			return true, nil
		}
	}
	return false, rows.Err()
}

func possibleDuplicate(tx *sql.Tx, businessID int64, b ReconciliationItem) (bool, error) {
	var found bool
	err := tx.QueryRow(`SELECT EXISTS(
		SELECT 1 FROM financial_transactions WHERE business_id=? AND tx_date=? AND amount=?
		UNION ALL SELECT 1 FROM bank_mutations WHERE business_id=? AND tx_date=? AND amount=? AND direction=? AND id!=?
	)`, businessID, b.Date, b.Amount, businessID, b.Date, b.Amount, b.Direction, b.ID).Scan(&found)
	return found, err
}

func (s *Service) RunBookkeepingAgent(ctx context.Context, businessID int64, actor string) (runID int64, runErr error) {
	tx, err := s.Store.DB.Begin()
	if err != nil {
		return 0, err
	}
	var paused bool
	err = tx.QueryRow(`SELECT paused FROM bookkeeping_settings WHERE business_id=?`, businessID).Scan(&paused)
	if err != nil && err != sql.ErrNoRows {
		tx.Rollback()
		return 0, err
	}
	if paused {
		tx.Rollback()
		return 0, fmt.Errorf("%w: agen sedang dijeda", ErrInvalid)
	}
	// Runs interrupted by a server restart may be retried after ten minutes.
	if _, err = tx.Exec(`UPDATE bookkeeping_agent_runs SET status='error' WHERE business_id=? AND status='running'
		AND created_at < strftime('%Y-%m-%dT%H:%M:%SZ','now','-10 minutes')`, businessID); err != nil {
		tx.Rollback()
		return 0, err
	}
	res, err := tx.Exec(`INSERT INTO bookkeeping_agent_runs(business_id,status,actor) VALUES(?,'running',?)`, businessID, actor)
	if err != nil {
		tx.Rollback()
		return 0, fmt.Errorf("%w: agen sedang berjalan", ErrInvalid)
	}
	runID, err = res.LastInsertId()
	if err != nil {
		tx.Rollback()
		return 0, err
	}
	if err = agentLog(tx, businessID, runID, "Rencana", "ok", "Memeriksa mutasi, transaksi, dan jurnal yang sudah ada."); err != nil {
		tx.Rollback()
		return 0, err
	}
	if err = tx.Commit(); err != nil {
		return 0, err
	}
	defer func() {
		if runErr != nil {
			fail, e := s.Store.DB.Begin()
			if e == nil {
				defer fail.Rollback()
				_, _ = fail.Exec(`UPDATE bookkeeping_agent_runs SET status='error' WHERE business_id=? AND id=?`, businessID, runID)
				_ = agentLog(fail, businessID, runID, "Analisis", "error", "Analisis gagal. Periksa konfigurasi AI atau data lalu coba lagi.")
				_ = fail.Commit()
			}
		}
	}()
	step, err := s.Store.DB.Begin()
	if err != nil {
		return runID, err
	}
	if err = agentLog(step, businessID, runID, "Analisis", "running", "Memeriksa kategori, akun, dan kemungkinan pencatatan ganda."); err != nil {
		step.Rollback()
		return runID, err
	}
	if err = step.Commit(); err != nil {
		return runID, err
	}
	banks, _, err := s.ReconciliationData(businessID)
	if err != nil {
		return runID, err
	}
	accounts, err := s.ListAccountingAccounts(businessID)
	if err != nil {
		return runID, err
	}
	existing, err := s.AgentProposals(businessID)
	if err != nil {
		return runID, err
	}
	seen := map[int64]bool{}
	for _, p := range existing {
		seen[p.MutationID] = true
	}
	candidates := []ReconciliationItem{}
	for _, b := range banks {
		if b.MatchID == 0 && !seen[b.ID] {
			candidates = append(candidates, b)
			if len(candidates) == 30 {
				break
			}
		}
	}
	suggestions := map[int64]ai.BookkeepingSuggestion{}
	methods := map[int64]string{}
	outgoing := []ReconciliationItem{}
	for _, b := range candidates {
		suggestions[b.ID] = ruleSuggestion(b)
		methods[b.ID] = "aturan"
		if b.Direction == "out" {
			outgoing = append(outgoing, b)
		}
	}
	if len(outgoing) > 0 && s.AI != nil && s.AI.Mode() == "live" {
		if err = s.checkAIQuota(businessID, 1); err != nil {
			return runID, err
		}
		type inputBank struct {
			ID          int64  `json:"id"`
			Description string `json:"description"`
		}
		type inputAccount struct {
			Code string `json:"code"`
			Type string `json:"type"`
			Name string `json:"name"`
		}
		input := struct {
			Banks    []inputBank    `json:"banks"`
			Accounts []inputAccount `json:"accounts"`
		}{}
		for _, b := range outgoing {
			input.Banks = append(input.Banks, inputBank{b.ID, truncate(b.Description, 200)})
		}
		for _, a := range accounts {
			if a.Active {
				input.Accounts = append(input.Accounts, inputAccount{a.Code, a.Type, a.Name})
			}
		}
		raw, _ := json.Marshal(input)
		err = s.AI.attempt(ctx, "BOOKKEEPING", func(gen ai.Generator) error {
			live, ok := gen.(ai.OpenAI)
			if !ok {
				return nil
			}
			items, e := live.SuggestBookkeeping(ctx, string(raw))
			if e != nil {
				return e
			}
			allowed := map[int64]bool{}
			for _, b := range outgoing {
				allowed[b.ID] = true
			}
			seenIDs := map[int64]bool{}
			for _, item := range items {
				if !allowed[item.MutationID] || seenIDs[item.MutationID] {
					return fmt.Errorf("usulan AI memiliki ID tidak valid")
				}
				seenIDs[item.MutationID] = true
			}
			for _, item := range items {
				suggestions[item.MutationID] = item
				methods[item.MutationID] = "AI"
			}
			return nil
		})
		s.logAIUsage(businessID, "bookkeeping", err == nil, "Analisis pembukuan")
		if err != nil {
			return runID, err
		}
	}
	tx, err = s.Store.DB.Begin()
	if err != nil {
		return runID, err
	}
	defer tx.Rollback()
	if err = tx.QueryRow(`SELECT paused FROM bookkeeping_settings WHERE business_id=?`, businessID).Scan(&paused); err != nil && err != sql.ErrNoRows {
		return runID, err
	}
	if paused {
		return runID, fmt.Errorf("%w: agen dijeda selama analisis", ErrInvalid)
	}
	byCode := map[string]int64{}
	for _, a := range accounts {
		if a.Active {
			byCode[a.Code] = a.ID
		}
	}
	for _, b := range candidates {
		v := suggestions[b.ID]
		status, reason, kind := "proposed", truncate(strings.TrimSpace(v.Reason), 500), v.Kind
		debit, credit := byCode[v.DebitCode], byCode[v.CreditCode]
		conflict, e := sourceConflict(tx, businessID, b)
		if e != nil {
			return runID, e
		}
		if conflict {
			status, reason = "review", "Referensi sudah tercatat atau cocok. Periksa jurnal yang ada."
		} else if b.Direction != "out" || agentAccounts(tx, businessID, kind, debit, credit) != nil {
			status = "review"
		} else {
			possible, e := possibleDuplicate(tx, businessID, b)
			if e != nil {
				return runID, e
			}
			if possible {
				status, reason = "review", "Ada transaksi dengan tanggal dan nominal sama. Periksa kemungkinan duplikat."
			}
		}
		if reason == "" {
			reason = "Periksa kategori dan akun sebelum membuat draf."
		}
		var d, c any
		if debit != 0 && credit != 0 && agentAccounts(tx, businessID, kind, debit, credit) == nil {
			d, c = debit, credit
		} else {
			kind = "review"
		}
		_, err = tx.Exec(`INSERT INTO bookkeeping_agent_proposals(business_id,mutation_id,kind,debit_id,credit_id,reason,method,status)
			VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(business_id,mutation_id) DO NOTHING`, businessID, b.ID, kind, d, c, reason, methods[b.ID], status)
		if err != nil {
			return runID, err
		}
	}
	if err = agentLog(tx, businessID, runID, "Validasi", "ok", fmt.Sprintf("%d mutasi diperiksa. Usulan memerlukan konfirmasi pemilik.", len(candidates))); err != nil {
		return runID, err
	}
	if err = agentLog(tx, businessID, runID, "Selesai", "done", "Analisis selesai. Jurnal tetap menunggu persetujuan pemilik."); err != nil {
		return runID, err
	}
	if _, err = tx.Exec(`UPDATE bookkeeping_agent_runs SET status='done' WHERE business_id=? AND id=?`, businessID, runID); err != nil {
		return runID, err
	}
	return runID, tx.Commit()
}

type AgentDraftInput struct {
	Kind     string `json:"kind"`
	DebitID  int64  `json:"debit_id"`
	CreditID int64  `json:"credit_id"`
	Reviewed bool   `json:"reviewed"`
}

// CreateAgentDraft requires an explicit owner action and never locks a journal.
func (s *Service) CreateAgentDraft(businessID, proposalID int64, in AgentDraftInput, actor string) (int64, error) {
	tx, err := s.Store.DB.Begin()
	if err != nil {
		return 0, err
	}
	defer tx.Rollback()
	var paused bool
	err = tx.QueryRow(`SELECT paused FROM bookkeeping_settings WHERE business_id=?`, businessID).Scan(&paused)
	if err != nil && err != sql.ErrNoRows {
		return 0, err
	}
	if paused {
		return 0, fmt.Errorf("%w: agen sedang dijeda", ErrInvalid)
	}
	var bank ReconciliationItem
	var status string
	err = tx.QueryRow(`SELECT b.id,b.tx_date,b.reference,b.description,b.amount,b.direction,p.status
		FROM bookkeeping_agent_proposals p JOIN bank_mutations b ON b.business_id=p.business_id AND b.id=p.mutation_id
		WHERE p.business_id=? AND p.id=?`, businessID, proposalID).
		Scan(&bank.ID, &bank.Date, &bank.Reference, &bank.Description, &bank.Amount, &bank.Direction, &status)
	if err == sql.ErrNoRows {
		return 0, ErrNotFound
	}
	if err != nil {
		return 0, err
	}
	if status == "drafted" || bank.Direction != "out" || bank.Amount <= 0 || bank.Amount > 1000000000000 {
		return 0, fmt.Errorf("%w: usulan sudah dipakai atau perlu rekonsiliasi", ErrInvalid)
	}
	if !in.Reviewed {
		return 0, fmt.Errorf("%w: konfirmasi pemeriksaan usulan terlebih dahulu", ErrInvalid)
	}
	possible, err := possibleDuplicate(tx, businessID, bank)
	if err != nil {
		return 0, err
	}
	if possible && !in.Reviewed {
		return 0, fmt.Errorf("%w: periksa kemungkinan duplikat sebelum membuat draf", ErrInvalid)
	}
	conflict, err := sourceConflict(tx, businessID, bank)
	if err != nil {
		return 0, err
	}
	if conflict {
		return 0, fmt.Errorf("%w: referensi sudah tercatat. Periksa jurnal atau rekonsiliasi", ErrInvalid)
	}
	if err = validateDate(bank.Date); err != nil {
		return 0, err
	}
	if err = openPeriod(tx, businessID, bank.Date); err != nil {
		return 0, err
	}
	if err = agentAccounts(tx, businessID, in.Kind, in.DebitID, in.CreditID); err != nil {
		return 0, err
	}
	lines := []JournalLine{{AccountID: in.DebitID, Debit: bank.Amount}, {AccountID: in.CreditID, Credit: bank.Amount}}
	if err = checkUnmanagedLines(tx, businessID, lines); err != nil {
		return 0, err
	}
	if _, err = validateLines(tx, businessID, lines); err != nil {
		return 0, err
	}
	title := "Mutasi " + bank.Reference + " · " + bank.Description
	res, err := tx.Exec(`INSERT INTO financial_transactions(business_id,request_key,reference,type,tx_date,amount,description,category,status)
		VALUES(?,?,?,?,?,?,?,?,'pending')`, businessID, fmt.Sprintf("agent:bank:%d", bank.ID), bank.Reference, in.Kind, bank.Date, bank.Amount, title, "usulan agen")
	if err != nil {
		return 0, err
	}
	tid, err := res.LastInsertId()
	if err != nil {
		return 0, err
	}
	res, err = tx.Exec(`INSERT INTO journal_entries(business_id,transaction_id,title,entry_date) VALUES(?,?,?,?)`, businessID, tid, title, bank.Date)
	if err != nil {
		return 0, err
	}
	id, err := res.LastInsertId()
	if err != nil {
		return 0, err
	}
	if err = insertLines(tx, businessID, id, lines); err != nil {
		return 0, err
	}
	if _, err = tx.Exec(`UPDATE bookkeeping_agent_proposals SET kind=?,debit_id=?,credit_id=?,status='drafted',journal_id=?
		WHERE business_id=? AND id=?`, in.Kind, in.DebitID, in.CreditID, id, businessID, proposalID); err != nil {
		return 0, err
	}
	if err = auditJournal(tx, businessID, id, actor, "", "draft", "Draf dari usulan agen untuk mutasi #"+fmt.Sprint(bank.ID)); err != nil {
		return 0, err
	}
	return id, tx.Commit()
}

// CreatePromotionDraft reserves one request per product per WIB day.
func (s *Service) CreatePromotionDraft(ctx context.Context, businessID, productID int64, actor string) (int64, error) {
	var paused bool
	err := s.Store.DB.QueryRow(`SELECT paused FROM bookkeeping_settings WHERE business_id=?`, businessID).Scan(&paused)
	if err != nil && err != sql.ErrNoRows {
		return 0, err
	}
	if paused {
		return 0, fmt.Errorf("%w: agen sedang dijeda", ErrInvalid)
	}
	product, err := s.GetProduct(productID)
	if err != nil {
		return 0, err
	}
	if product.BusinessID != businessID || !product.Available || product.ReviewStatus != "approved" {
		return 0, ErrNotFound
	}
	day := time.Now().In(jakartaZone()).Format("2006-01-02")
	res, err := s.Store.DB.Exec(`INSERT INTO bookkeeping_promotion_requests(business_id,product_id,request_day)
		VALUES(?,?,?) ON CONFLICT(business_id,product_id,request_day) DO NOTHING`, businessID, productID, day)
	if err != nil {
		return 0, err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return 0, err
	}
	if n == 0 {
		var id sql.NullInt64
		var ready bool
		if err = s.Store.DB.QueryRow(`SELECT post_id,ready FROM bookkeeping_promotion_requests WHERE business_id=? AND product_id=? AND request_day=?`, businessID, productID, day).Scan(&id, &ready); err != nil {
			return 0, err
		}
		if id.Valid && ready {
			return id.Int64, nil
		}
		return 0, fmt.Errorf("%w: permintaan sudah berjalan atau gagal. Periksa kalender sebelum membuat draf lain", ErrInvalid)
	}
	post, err := s.generateFromProduct(ctx, businessID, productID, actor, day)
	if err != nil {
		// A reservation without a post can be retried. A created post stays linked.
		_, _ = s.Store.DB.Exec(`DELETE FROM bookkeeping_promotion_requests WHERE business_id=? AND product_id=? AND request_day=? AND post_id IS NULL`, businessID, productID, day)
		return 0, err
	}
	_, err = s.Store.DB.Exec(`UPDATE bookkeeping_promotion_requests SET ready=1 WHERE business_id=? AND product_id=? AND request_day=?`, businessID, productID, day)
	return post.ID, err
}
