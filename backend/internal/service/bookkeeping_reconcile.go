package service

import (
	"database/sql"
	"errors"
	"fmt"
	"time"
)

type ReconciliationItem struct {
	ID            int64   `json:"id"`
	Date          string  `json:"tx_date"`
	Reference     string  `json:"reference"`
	Description   string  `json:"description,omitempty"`
	ItemName      string  `json:"item_name,omitempty"`
	Amount        int64   `json:"amount"`
	Fee           int64   `json:"fee"`
	Qty           int64   `json:"qty,omitempty"`
	Direction     string  `json:"direction,omitempty"`
	Channel       string  `json:"channel"`
	Status        string  `json:"match_status"`
	MatchID       int64   `json:"match_id,omitempty"`
	JournalID     int64   `json:"journal_id,omitempty"`
	JournalStatus string  `json:"journal_status,omitempty"`
	Candidates    []int64 `json:"candidate_sale_ids,omitempty"`
}

type reconQuery interface {
	Query(string, ...any) (*sql.Rows, error)
	QueryRow(string, ...any) *sql.Row
}

func reconItems(q reconQuery, businessID int64) ([]ReconciliationItem, []ReconciliationItem, error) {
	rows, err := q.Query(`SELECT b.id,b.tx_date,b.reference,b.description,b.amount,b.direction,b.channel,
		coalesce(m.id,0),coalesce(m.journal_id,0),coalesce(j.status,''),coalesce(m.method,'')
		FROM bank_mutations b LEFT JOIN reconciliation_matches m ON m.business_id=b.business_id AND m.mutation_id=b.id
		LEFT JOIN journal_entries j ON j.business_id=m.business_id AND j.id=m.journal_id
		WHERE b.business_id=? ORDER BY b.tx_date DESC,b.id DESC`, businessID)
	if err != nil {
		return nil, nil, err
	}
	banks := []ReconciliationItem{}
	for rows.Next() {
		var b ReconciliationItem
		var method string
		if err = rows.Scan(&b.ID, &b.Date, &b.Reference, &b.Description, &b.Amount, &b.Direction, &b.Channel, &b.MatchID, &b.JournalID, &b.JournalStatus, &method); err != nil {
			rows.Close()
			return nil, nil, err
		}
		b.Status = "unmatched"
		if method == "automatic" {
			b.Status = "matched"
		} else if method == "manual" {
			b.Status = "manual"
		}
		banks = append(banks, b)
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		return nil, nil, err
	}
	rows, err = q.Query(`SELECT s.id,s.tx_date,s.reference,s.item_name,s.amount,s.fee,s.qty,s.channel,
		coalesce(m.id,0),coalesce(m.journal_id,0),coalesce(j.status,''),coalesce(m.method,'')
		FROM sales_records s LEFT JOIN reconciliation_sales rs ON rs.business_id=s.business_id AND rs.sale_id=s.id
		LEFT JOIN reconciliation_matches m ON m.business_id=rs.business_id AND m.id=rs.match_id
		LEFT JOIN journal_entries j ON j.business_id=m.business_id AND j.id=m.journal_id
		WHERE s.business_id=? ORDER BY s.tx_date DESC,s.id DESC`, businessID)
	if err != nil {
		return nil, nil, err
	}
	sales := []ReconciliationItem{}
	for rows.Next() {
		var s ReconciliationItem
		var method string
		if err = rows.Scan(&s.ID, &s.Date, &s.Reference, &s.ItemName, &s.Amount, &s.Fee, &s.Qty, &s.Channel, &s.MatchID, &s.JournalID, &s.JournalStatus, &method); err != nil {
			rows.Close()
			return nil, nil, err
		}
		s.Status = "unmatched"
		if method == "automatic" {
			s.Status = "matched"
		} else if method == "manual" {
			s.Status = "manual"
		}
		sales = append(sales, s)
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		return nil, nil, err
	}
	return banks, sales, nil
}

// Selisih hari dihitung dari tanggal kalender, tanpa bergantung zona waktu server.
func settlementDays(saleDate, bankDate string) int {
	a, e1 := time.Parse("2006-01-02", saleDate)
	b, e2 := time.Parse("2006-01-02", bankDate)
	if e1 != nil || e2 != nil {
		return -1
	}
	return int(b.Sub(a) / (24 * time.Hour))
}

func reconCandidate(bank, sale ReconciliationItem) bool {
	days := settlementDays(sale.Date, bank.Date)
	return bank.Direction == "in" && sale.MatchID == 0 && bank.Channel == sale.Channel && days >= 0 && days <= 7
}

func decorateReconciliation(banks, sales []ReconciliationItem) {
	for i := range banks {
		b := &banks[i]
		if b.MatchID != 0 || b.Direction != "in" {
			continue
		}
		var exact []int
		var net int64
		for k, s := range sales {
			if !reconCandidate(*b, s) {
				continue
			}
			b.Candidates = append(b.Candidates, s.ID)
			if normalizedSource(b.Reference) == normalizedSource(s.Reference) {
				exact = append(exact, k)
				if net <= 1000000000000 {
					net += s.Amount - s.Fee
				}
			}
		}
		if len(exact) > 0 {
			b.Status = "review"
			if net != b.Amount {
				b.Status = "mismatch"
			}
			for _, k := range exact {
				if sales[k].Status == "unmatched" {
					sales[k].Status = b.Status
				}
			}
		} else if len(b.Candidates) > 0 {
			b.Status = "review"
		}
	}
}

func (s *Service) ReconciliationData(businessID int64) ([]ReconciliationItem, []ReconciliationItem, error) {
	banks, sales, err := reconItems(s.Store.DB, businessID)
	if err == nil {
		decorateReconciliation(banks, sales)
	}
	return banks, sales, err
}

type MatchInput struct {
	MutationID        int64   `json:"mutation_id"`
	SaleIDs           []int64 `json:"sale_ids"`
	ExistingJournalID int64   `json:"existing_journal_id"`
}

func reconciliationAmounts(bank ReconciliationItem, sales []ReconciliationItem) (gross, fee int64, err error) {
	if bank.Direction != "in" || len(sales) == 0 || len(sales) > 90 {
		return 0, 0, fmt.Errorf("%w: pilih mutasi masuk dan 1 sampai 90 baris penjualan", ErrInvalid)
	}
	for _, sale := range sales {
		if !reconCandidate(bank, sale) {
			return 0, 0, fmt.Errorf("%w: kanal atau tanggal tidak cocok, atau penjualan sudah dicocokkan", ErrInvalid)
		}
		if gross > 1000000000000-sale.Amount {
			return 0, 0, fmt.Errorf("%w: total penjualan terlalu besar", ErrInvalid)
		}
		gross += sale.Amount
		fee += sale.Fee
	}
	if gross-fee != bank.Amount {
		return 0, 0, fmt.Errorf("%w: nominal bank harus sama dengan penjualan setelah biaya", ErrInvalid)
	}
	return gross, fee, nil
}

func reconciliationLines(tx *sql.Tx, businessID, gross, fee int64) ([]JournalLine, error) {
	if err := ensureAccounts(tx, businessID); err != nil {
		return nil, err
	}
	ids := map[string]int64{}
	for _, code := range []string{"1102", "4101", "6102"} {
		var id int64
		if err := tx.QueryRow(`SELECT id FROM accounting_accounts WHERE business_id=? AND code=?`, businessID, code).Scan(&id); err != nil {
			return nil, err
		}
		ids[code] = id
	}
	lines := []JournalLine{{AccountID: ids["1102"], Debit: gross - fee}, {AccountID: ids["4101"], Credit: gross}}
	if fee > 0 {
		lines = append(lines, JournalLine{AccountID: ids["6102"], Debit: fee})
	}
	if _, err := validateLines(tx, businessID, lines); err != nil {
		return nil, err
	}
	return lines, nil
}

func createReconJournal(tx *sql.Tx, businessID int64, bank ReconciliationItem, gross int64, lines []JournalLine, key, actor string) (int64, error) {
	if err := openPeriod(tx, businessID, bank.Date); err != nil {
		return 0, err
	}
	title := "Penjualan rekonsiliasi " + bank.Reference
	res, err := tx.Exec(`INSERT INTO financial_transactions(business_id,request_key,type,tx_date,amount,description,category,status)
		VALUES(?,?,'sale_cash',?,?,?,'rekonsiliasi','pending')`, businessID, key, bank.Date, gross, title)
	if err != nil {
		return 0, err
	}
	transactionID, err := res.LastInsertId()
	if err != nil {
		return 0, err
	}
	res, err = tx.Exec(`INSERT INTO journal_entries(business_id,transaction_id,title,entry_date) VALUES(?,?,?,?)`, businessID, transactionID, title, bank.Date)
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
	if err = auditJournal(tx, businessID, id, actor, "", "draft", "Draf dari rekonsiliasi mutasi #"+fmt.Sprint(bank.ID)); err != nil {
		return 0, err
	}
	return id, nil
}

// ExistingJournalID menghubungkan jurnal yang sudah ada setelah rincian akun diperiksa.
func (s *Service) MatchReconciliation(businessID int64, in MatchInput, method, actor string) (int64, error) {
	if method != "automatic" && method != "manual" {
		return 0, ErrInvalid
	}
	tx, err := s.Store.DB.Begin()
	if err != nil {
		return 0, err
	}
	defer tx.Rollback()
	banks, sales, err := reconItems(tx, businessID)
	if err != nil {
		return 0, err
	}
	var bank ReconciliationItem
	for _, b := range banks {
		if b.ID == in.MutationID {
			bank = b
			break
		}
	}
	if bank.ID == 0 {
		return 0, ErrNotFound
	}
	if bank.MatchID != 0 {
		return 0, fmt.Errorf("%w: mutasi sudah dicocokkan", ErrInvalid)
	}
	byID := map[int64]ReconciliationItem{}
	for _, sale := range sales {
		byID[sale.ID] = sale
	}
	selected := []ReconciliationItem{}
	seen := map[int64]bool{}
	for _, id := range in.SaleIDs {
		sale, ok := byID[id]
		if !ok || seen[id] {
			return 0, fmt.Errorf("%w: penjualan tidak ditemukan atau berulang", ErrInvalid)
		}
		seen[id] = true
		if method == "automatic" && (normalizedSource(sale.Reference) != normalizedSource(bank.Reference) || settlementDays(sale.Date, bank.Date) > 3) {
			return 0, fmt.Errorf("%w: referensi atau tanggal tidak cocok otomatis", ErrInvalid)
		}
		selected = append(selected, sale)
	}
	gross, fee, err := reconciliationAmounts(bank, selected)
	if err != nil {
		return 0, err
	}
	lines, err := reconciliationLines(tx, businessID, gross, fee)
	if err != nil {
		return 0, err
	}
	refs := map[string]bool{normalizedSource(bank.Reference): true}
	for _, sale := range selected {
		refs[normalizedSource(sale.Reference)] = true
	}
	// Transaksi manual dengan referensi yang sama harus ditautkan secara eksplisit.
	rows, err := tx.Query(`SELECT j.id,t.reference FROM journal_entries j JOIN financial_transactions t
		ON t.business_id=j.business_id AND t.id=j.transaction_id
		WHERE j.business_id=? AND t.reference!='' AND j.status IN ('draft','locked')`, businessID)
	if err != nil {
		return 0, err
	}
	conflicts := map[int64]bool{}
	for rows.Next() {
		var id int64
		var ref string
		if err = rows.Scan(&id, &ref); err != nil {
			rows.Close()
			return 0, err
		}
		if refs[normalizedSource(ref)] {
			conflicts[id] = true
		}
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		return 0, err
	}
	journalID := in.ExistingJournalID
	if journalID != 0 {
		if method != "manual" || !conflicts[journalID] || len(conflicts) != 1 {
			return 0, fmt.Errorf("%w: pilih satu jurnal dengan referensi yang sama", ErrInvalid)
		}
		if err = validateExistingReconJournal(tx, businessID, journalID, bank.Date, lines); err != nil {
			return 0, err
		}
		var used int
		if err = tx.QueryRow(`SELECT count(*) FROM reconciliation_journals WHERE business_id=? AND journal_id=?`, businessID, journalID).Scan(&used); err != nil {
			return 0, err
		}
		if used != 0 {
			return 0, fmt.Errorf("%w: jurnal sudah digunakan untuk rekonsiliasi", ErrInvalid)
		}
	} else {
		if len(conflicts) > 0 {
			return 0, fmt.Errorf("%w: ada jurnal dengan referensi sama. Tautkan jurnal yang sudah ada melalui pencocokan manual", ErrInvalid)
		}
		journalID, err = createReconJournal(tx, businessID, bank, gross, lines, fmt.Sprintf("recon:bank:%d:1", bank.ID), actor)
		if err != nil {
			return 0, err
		}
	}
	res, err := tx.Exec(`INSERT INTO reconciliation_matches(business_id,mutation_id,journal_id,method,actor) VALUES(?,?,?,?,?)`, businessID, bank.ID, journalID, method, actor)
	if err != nil {
		return 0, err
	}
	matchID, err := res.LastInsertId()
	if err != nil {
		return 0, err
	}
	for _, sale := range selected {
		if _, err = tx.Exec(`INSERT INTO reconciliation_sales(business_id,match_id,sale_id) VALUES(?,?,?)`, businessID, matchID, sale.ID); err != nil {
			return 0, err
		}
	}
	if _, err = tx.Exec(`INSERT INTO reconciliation_journals(business_id,match_id,journal_id) VALUES(?,?,?)`, businessID, matchID, journalID); err != nil {
		return 0, err
	}
	if err = auditJournal(tx, businessID, journalID, actor, "", "reconciled", "Ditautkan ke mutasi #"+fmt.Sprint(bank.ID)); err != nil {
		return 0, err
	}
	return matchID, tx.Commit()
}

func validateExistingReconJournal(tx *sql.Tx, businessID, id int64, bankDate string, expected []JournalLine) error {
	var date, kind string
	err := tx.QueryRow(`SELECT j.entry_date,t.type FROM journal_entries j JOIN financial_transactions t
		ON t.business_id=j.business_id AND t.id=j.transaction_id WHERE j.business_id=? AND j.id=?`, businessID, id).Scan(&date, &kind)
	if err != nil {
		return err
	}
	days := settlementDays(date, bankDate)
	if (kind != "sale_cash" && kind != "sale_credit") || days < 0 || days > 7 {
		return fmt.Errorf("%w: jenis atau tanggal jurnal lama tidak sesuai pencairan", ErrInvalid)
	}
	rows, err := tx.Query(`SELECT account_id,debit,credit FROM journal_lines WHERE business_id=? AND journal_id=?`, businessID, id)
	if err != nil {
		return err
	}
	actual := map[int64][2]int64{}
	for rows.Next() {
		var account, debit, credit int64
		if err = rows.Scan(&account, &debit, &credit); err != nil {
			rows.Close()
			return err
		}
		v := actual[account]
		v[0] += debit
		v[1] += credit
		actual[account] = v
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		return err
	}
	want := map[int64][2]int64{}
	for _, l := range expected {
		want[l.AccountID] = [2]int64{l.Debit, l.Credit}
	}
	if len(actual) != len(want) {
		return fmt.Errorf("%w: akun jurnal lama berbeda dari hasil rekonsiliasi", ErrInvalid)
	}
	for id, v := range want {
		if actual[id] != v {
			return fmt.Errorf("%w: nominal atau akun jurnal lama berbeda dari hasil rekonsiliasi", ErrInvalid)
		}
	}
	return nil
}

type ReconcileRunResult struct {
	Matched int      `json:"matched"`
	Review  int      `json:"review"`
	Errors  []string `json:"errors"`
}

func (s *Service) RunReconciliation(businessID int64, actor string) (ReconcileRunResult, error) {
	result := ReconcileRunResult{Errors: []string{}}
	banks, sales, err := s.ReconciliationData(businessID)
	if err != nil {
		return result, err
	}
	for _, bank := range banks {
		if bank.MatchID != 0 || bank.Direction != "in" {
			continue
		}
		ids := []int64{}
		var net int64
		ambiguous := false
		for _, sale := range sales {
			if reconCandidate(bank, sale) && normalizedSource(bank.Reference) == normalizedSource(sale.Reference) {
				if settlementDays(sale.Date, bank.Date) > 3 {
					ambiguous = true
				}
				ids = append(ids, sale.ID)
				net += sale.Amount - sale.Fee
			}
		}
		if ambiguous || len(ids) == 0 || net != bank.Amount {
			result.Review++
			continue
		}
		if _, err = s.MatchReconciliation(businessID, MatchInput{MutationID: bank.ID, SaleIDs: ids}, "automatic", actor); err != nil {
			result.Review++
			result.Errors = append(result.Errors, fmt.Sprintf("Mutasi #%d: %s", bank.ID, err))
			continue
		}
		result.Matched++
	}
	return result, nil
}

// RetryReconciliation menjaga hubungan sumber ketika draf sebelumnya ditolak.
func (s *Service) RetryReconciliation(businessID, matchID int64, actor string) (int64, error) {
	tx, err := s.Store.DB.Begin()
	if err != nil {
		return 0, err
	}
	defer tx.Rollback()
	var mutationID, journalID int64
	var status string
	err = tx.QueryRow(`SELECT m.mutation_id,m.journal_id,j.status FROM reconciliation_matches m
		JOIN journal_entries j ON j.business_id=m.business_id AND j.id=m.journal_id
		WHERE m.business_id=? AND m.id=?`, businessID, matchID).Scan(&mutationID, &journalID, &status)
	if errors.Is(err, sql.ErrNoRows) {
		return 0, ErrNotFound
	}
	if err != nil {
		return 0, err
	}
	if status != "rejected" {
		return 0, fmt.Errorf("%w: hanya draf yang ditolak dapat dibuat ulang", ErrInvalid)
	}
	// Ambil nominal dari sumber yang sudah terkunci pada pencocokan.
	var bank ReconciliationItem
	err = tx.QueryRow(`SELECT id,tx_date,reference,amount,direction,channel FROM bank_mutations WHERE business_id=? AND id=?`, businessID, mutationID).
		Scan(&bank.ID, &bank.Date, &bank.Reference, &bank.Amount, &bank.Direction, &bank.Channel)
	if err != nil {
		return 0, err
	}
	rows, err := tx.Query(`SELECT s.amount,s.fee FROM reconciliation_sales r JOIN sales_records s
		ON s.business_id=r.business_id AND s.id=r.sale_id WHERE r.business_id=? AND r.match_id=?`, businessID, matchID)
	if err != nil {
		return 0, err
	}
	var gross, fee int64
	for rows.Next() {
		var a, f int64
		if err = rows.Scan(&a, &f); err != nil {
			rows.Close()
			return 0, err
		}
		gross += a
		fee += f
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		return 0, err
	}
	lines, err := reconciliationLines(tx, businessID, gross, fee)
	if err != nil {
		return 0, err
	}
	var attempts int
	if err = tx.QueryRow(`SELECT count(*) FROM reconciliation_journals WHERE business_id=? AND match_id=?`, businessID, matchID).Scan(&attempts); err != nil {
		return 0, err
	}
	id, err := createReconJournal(tx, businessID, bank, gross, lines, fmt.Sprintf("recon:bank:%d:%d", bank.ID, attempts+1), actor)
	if err != nil {
		return 0, err
	}
	if _, err = tx.Exec(`UPDATE reconciliation_matches SET journal_id=? WHERE business_id=? AND id=?`, id, businessID, matchID); err != nil {
		return 0, err
	}
	if _, err = tx.Exec(`INSERT INTO reconciliation_journals(business_id,match_id,journal_id) VALUES(?,?,?)`, businessID, matchID, id); err != nil {
		return 0, err
	}
	return id, tx.Commit()
}
