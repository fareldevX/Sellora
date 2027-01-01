package service

import (
	"database/sql"
	"errors"
	"fmt"
	"strings"
	"time"
)

type Account struct {
	ID      int64  `json:"id"`
	Code    string `json:"code"`
	Name    string `json:"name"`
	Type    string `json:"type"`
	Active  bool   `json:"active"`
	Balance int64  `json:"balance"`
}

type FinancialTransaction struct {
	ID          int64  `json:"id"`
	Type        string `json:"type"`
	Date        string `json:"tx_date"`
	Amount      int64  `json:"amount"`
	Description string `json:"description"`
	Reference   string `json:"reference"`
	Category    string `json:"category"`
	Evidence    string `json:"evidence"`
	Status      string `json:"status"`
}

type JournalLine struct {
	ID          int64  `json:"id"`
	AccountID   int64  `json:"account_id"`
	AccountCode string `json:"account_code"`
	AccountName string `json:"account_name"`
	Description string `json:"description"`
	Debit       int64  `json:"debit"`
	Credit      int64  `json:"credit"`
}

type Journal struct {
	Subledger        bool          `json:"subledger"`
	ReconciliationID int64         `json:"reconciliation_id,omitempty"`
	CanReverse       bool          `json:"can_reverse"`
	ReversalOf       int64         `json:"reversal_of,omitempty"`
	ID               int64         `json:"id"`
	TransactionID    int64         `json:"transaction_id"`
	Title            string        `json:"title"`
	Date             string        `json:"entry_date"`
	PeriodLabel      string        `json:"period_label"`
	Status           string        `json:"status"`
	DecidedBy        string        `json:"decided_by"`
	DecidedAt        string        `json:"decided_at"`
	TotalDebit       int64         `json:"total_debit"`
	TotalCredit      int64         `json:"total_credit"`
	EntryCount       int           `json:"entry_count"`
	Lines            []JournalLine `json:"lines"`
}

type JournalLog struct {
	Actor     string `json:"actor"`
	From      string `json:"from_status"`
	To        string `json:"to_status"`
	Note      string `json:"note"`
	CreatedAt string `json:"created_at"`
}

type ManualTransactionInput struct {
	RequestKey      string `json:"request_key"`
	Reference       string `json:"reference"`
	Type            string `json:"type"`
	Date            string `json:"tx_date"`
	Amount          int64  `json:"amount"`
	Description     string `json:"description"`
	Category        string `json:"category"`
	Evidence        string `json:"evidence"`
	DebitAccountID  int64  `json:"debit_account_id"`
	CreditAccountID int64  `json:"credit_account_id"`
}

var defaultAccounts = []Account{
	{Code: "1101", Name: "Kas Tunai", Type: "asset"},
	{Code: "1102", Name: "Bank", Type: "asset"},
	{Code: "1103", Name: "Dana Marketplace", Type: "asset"},
	{Code: "1201", Name: "Piutang Usaha", Type: "asset"},
	{Code: "1301", Name: "Persediaan", Type: "asset"},
	{Code: "2101", Name: "Utang Usaha", Type: "liability"},
	{Code: "3101", Name: "Modal Pemilik", Type: "equity"},
	{Code: "3102", Name: "Prive", Type: "equity"},
	{Code: "4101", Name: "Pendapatan Penjualan", Type: "revenue"},
	{Code: "5101", Name: "Harga Pokok Penjualan", Type: "expense"},
	{Code: "6101", Name: "Beban Operasional", Type: "expense"},
	{Code: "6102", Name: "Biaya Marketplace", Type: "expense"},
}

func ensureAccounts(tx *sql.Tx, businessID int64) error {
	for _, a := range defaultAccounts {
		if _, err := tx.Exec(`INSERT INTO accounting_accounts(business_id,code,name,type)
			VALUES(?,?,?,?) ON CONFLICT(business_id,code) DO NOTHING`, businessID, a.Code, a.Name, a.Type); err != nil {
			return err
		}
	}
	return nil
}

func (s *Service) EnsureAccountingAccounts(businessID int64) error {
	tx, err := s.Store.DB.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if err = ensureAccounts(tx, businessID); err != nil {
		return err
	}
	return tx.Commit()
}

func (s *Service) ListAccountingAccounts(businessID int64) ([]Account, error) {
	if err := s.EnsureAccountingAccounts(businessID); err != nil {
		return nil, err
	}
	rows, err := s.Store.DB.Query(`SELECT a.id,a.code,a.name,a.type,a.active,
		coalesce((SELECT sum(CASE WHEN a.type IN ('liability','equity','revenue') THEN l.credit-l.debit ELSE l.debit-l.credit END)
		FROM journal_lines l JOIN journal_entries j ON j.business_id=l.business_id AND j.id=l.journal_id
		WHERE l.business_id=a.business_id AND l.account_id=a.id AND j.status='locked'),0)
		FROM accounting_accounts a WHERE a.business_id=? ORDER BY a.code`, businessID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Account{}
	for rows.Next() {
		var a Account
		if err := rows.Scan(&a.ID, &a.Code, &a.Name, &a.Type, &a.Active, &a.Balance); err != nil {
			return nil, err
		}
		out = append(out, a)
	}
	return out, rows.Err()
}

func (s *Service) CreateAccountingAccount(businessID int64, a Account) (Account, error) {
	a.Code = strings.TrimSpace(a.Code)
	a.Name = strings.TrimSpace(a.Name)
	if a.Code == "" || len(a.Code) > 24 || a.Name == "" || len(a.Name) > 120 || !validAccountType(a.Type) {
		return Account{}, fmt.Errorf("%w: kode, nama, dan jenis akun wajib valid", ErrInvalid)
	}
	if err := s.EnsureAccountingAccounts(businessID); err != nil {
		return Account{}, err
	}
	res, err := s.Store.DB.Exec(`INSERT INTO accounting_accounts(business_id,code,name,type) VALUES(?,?,?,?)
		ON CONFLICT(business_id,code) DO NOTHING`, businessID, a.Code, a.Name, a.Type)
	if err != nil {
		return Account{}, err
	}
	n, _ := res.RowsAffected()
	if n == 0 {
		return Account{}, fmt.Errorf("%w: kode akun sudah digunakan", ErrInvalid)
	}
	a.ID, err = res.LastInsertId()
	a.Active = true
	return a, err
}

func validAccountType(t string) bool {
	switch t {
	case "asset", "liability", "equity", "revenue", "expense":
		return true
	}
	return false
}

func (s *Service) SetAccountingAccountActive(businessID, id int64, active bool) error {
	res, err := s.Store.DB.Exec(`UPDATE accounting_accounts SET active=? WHERE business_id=? AND id=?`, active, businessID, id)
	if err != nil {
		return err
	}
	n, _ := res.RowsAffected()
	if n == 0 {
		return ErrNotFound
	}
	return nil
}

func validateDate(date string) error {
	t, err := time.Parse("2006-01-02", date)
	if err != nil || t.Format("2006-01-02") != date {
		return fmt.Errorf("%w: tanggal harus YYYY-MM-DD", ErrInvalid)
	}
	return nil
}

func openPeriod(tx *sql.Tx, businessID int64, date string) error {
	if len(date) < 7 {
		return fmt.Errorf("%w: tanggal tidak valid", ErrInvalid)
	}
	var status string
	err := tx.QueryRow(`SELECT status FROM accounting_periods WHERE business_id=? AND month>=? AND status='closed' LIMIT 1`, businessID, date[:7]).Scan(&status)
	if errors.Is(err, sql.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	if status == "closed" {
		return fmt.Errorf("%w: periode sudah ditutup", ErrInvalid)
	}
	return nil
}

func validateLines(tx *sql.Tx, businessID int64, lines []JournalLine) (int64, error) {
	if len(lines) < 2 || len(lines) > 100 {
		return 0, fmt.Errorf("%w: jurnal memerlukan 2 sampai 100 baris", ErrInvalid)
	}
	var debit, credit int64
	for _, l := range lines {
		// Batas nominal juga menjaga penjumlahan tetap dalam rentang integer.
		if l.Debit < 0 || l.Credit < 0 || l.Debit > 1000000000000 || l.Credit > 1000000000000 ||
			(l.Debit > 0) == (l.Credit > 0) {
			return 0, fmt.Errorf("%w: setiap baris harus memiliki satu debit atau kredit yang valid", ErrInvalid)
		}
		var active bool
		err := tx.QueryRow(`SELECT active FROM accounting_accounts WHERE business_id=? AND id=?`, businessID, l.AccountID).Scan(&active)
		if errors.Is(err, sql.ErrNoRows) || (err == nil && !active) {
			return 0, fmt.Errorf("%w: akun tidak ditemukan atau tidak aktif", ErrInvalid)
		}
		if err != nil {
			return 0, err
		}
		debit += l.Debit
		credit += l.Credit
	}
	if debit == 0 || debit != credit {
		return 0, fmt.Errorf("%w: total debit dan kredit harus sama", ErrInvalid)
	}
	return debit, nil
}

func insertLines(tx *sql.Tx, businessID, journalID int64, lines []JournalLine) error {
	for _, l := range lines {
		if _, err := tx.Exec(`INSERT INTO journal_lines(business_id,journal_id,account_id,description,debit,credit) VALUES(?,?,?,?,?,?)`,
			businessID, journalID, l.AccountID, l.Description, l.Debit, l.Credit); err != nil {
			return err
		}
	}
	return nil
}

// Control accounts must be updated through the subledger so that balances and
// inventory quantities cannot silently diverge from the general ledger.
func checkUnmanagedLines(tx *sql.Tx, businessID int64, lines []JournalLine) error {
	for _, line := range lines {
		var code string
		if err := tx.QueryRow(`SELECT code FROM accounting_accounts WHERE business_id=? AND id=?`, businessID, line.AccountID).Scan(&code); err != nil {
			return err
		}
		if code == "1201" || code == "1301" || code == "2101" {
			return fmt.Errorf("%w: gunakan transaksi subbuku untuk akun kontrol %s", ErrInvalid, code)
		}
	}
	return nil
}

func auditJournal(tx *sql.Tx, businessID, id int64, actor, from, to, note string) error {
	_, err := tx.Exec(`INSERT INTO accounting_audit_logs(business_id,journal_id,actor,from_status,to_status,note) VALUES(?,?,?,?,?,?)`,
		businessID, id, actor, from, to, note)
	return err
}

func (s *Service) CreateManualTransaction(businessID int64, in ManualTransactionInput, actor string) (int64, error) {
	in.RequestKey = strings.TrimSpace(in.RequestKey)
	in.Reference = strings.TrimSpace(in.Reference)
	in.Description = strings.TrimSpace(in.Description)
	in.Date = strings.TrimSpace(in.Date)
	if in.RequestKey == "" || len(in.RequestKey) > 128 || len(in.Reference) > 120 || in.Description == "" || len(in.Description) > 500 ||
		in.Amount <= 0 || in.Amount > 1000000000000 || in.DebitAccountID == in.CreditAccountID {
		return 0, fmt.Errorf("%w: periksa referensi, deskripsi, nominal dan akun", ErrInvalid)
	}
	switch in.Type {
	case "sale_cash", "sale_credit", "purchase", "expense", "receipt", "transfer", "capital", "draw", "receivable_payment", "payable_payment", "platform_fee", "return", "adjustment":
	default:
		return 0, fmt.Errorf("%w: jenis transaksi tidak dikenal", ErrInvalid)
	}
	if err := validateDate(in.Date); err != nil {
		return 0, err
	}
	tx, err := s.Store.DB.Begin()
	if err != nil {
		return 0, err
	}
	defer tx.Rollback()
	if err = ensureAccounts(tx, businessID); err != nil {
		return 0, err
	}
	if err = openPeriod(tx, businessID, in.Date); err != nil {
		return 0, err
	}
	if in.Reference != "" && (in.Type == "sale_cash" || in.Type == "sale_credit") {
		rows, err := tx.Query(`SELECT reference FROM sales_records WHERE business_id=?`, businessID)
		if err != nil {
			return 0, err
		}
		found := false
		for rows.Next() {
			var ref string
			if err = rows.Scan(&ref); err != nil {
				rows.Close()
				return 0, err
			}
			if normalizedSource(ref) == normalizedSource(in.Reference) {
				found = true
			}
		}
		err = rows.Err()
		rows.Close()
		if err != nil {
			return 0, err
		}
		if found {
			return 0, fmt.Errorf("%w: referensi sudah ada di penjualan impor, gunakan rekonsiliasi", ErrInvalid)
		}
	}
	var existing int64
	err = tx.QueryRow(`SELECT id FROM financial_transactions WHERE business_id=? AND (request_key=? OR (? != '' AND reference=?)) LIMIT 1`,
		businessID, in.RequestKey, in.Reference, in.Reference).Scan(&existing)
	if err == nil {
		return 0, fmt.Errorf("%w: transaksi #%d sudah tercatat dengan kunci atau referensi ini", ErrInvalid, existing)
	}
	if !errors.Is(err, sql.ErrNoRows) {
		return 0, err
	}
	lines := []JournalLine{{AccountID: in.DebitAccountID, Debit: in.Amount}, {AccountID: in.CreditAccountID, Credit: in.Amount}}
	if _, err = validateLines(tx, businessID, lines); err != nil {
		return 0, err
	}
	if err = checkUnmanagedLines(tx, businessID, lines); err != nil {
		return 0, err
	}
	res, err := tx.Exec(`INSERT INTO financial_transactions(business_id,request_key,reference,type,tx_date,amount,description,category,evidence,status)
		VALUES(?,?,?,?,?,?,?,?,?,'pending')`, businessID, in.RequestKey, in.Reference, in.Type, in.Date, in.Amount, in.Description, in.Category, in.Evidence)
	if err != nil {
		return 0, err
	}
	transactionID, err := res.LastInsertId()
	if err != nil {
		return 0, err
	}
	res, err = tx.Exec(`INSERT INTO journal_entries(business_id,transaction_id,title,entry_date) VALUES(?,?,?,?)`, businessID, transactionID, in.Description, in.Date)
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
	if err = auditJournal(tx, businessID, id, actor, "", "draft", "Transaksi manual dibuat"); err != nil {
		return 0, err
	}
	return id, tx.Commit()
}

func (s *Service) UpdateJournal(businessID, id int64, title string, lines []JournalLine, actor string) error {
	title = strings.TrimSpace(title)
	if title == "" || len(title) > 500 {
		return fmt.Errorf("%w: judul jurnal wajib diisi", ErrInvalid)
	}
	tx, err := s.Store.DB.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var status, date string
	var amount int64
	err = tx.QueryRow(`SELECT j.status,j.entry_date,t.amount FROM journal_entries j JOIN financial_transactions t
		ON t.business_id=j.business_id AND t.id=j.transaction_id WHERE j.business_id=? AND j.id=?`, businessID, id).Scan(&status, &date, &amount)
	if errors.Is(err, sql.ErrNoRows) {
		return ErrNotFound
	}
	if err != nil {
		return err
	}
	if status != "draft" {
		return fmt.Errorf("%w: jurnal final tidak dapat diubah", ErrInvalid)
	}
	var managed int
	if err = tx.QueryRow(`SELECT count(*) FROM subledger_events WHERE business_id=? AND journal_id=?`, businessID, id).Scan(&managed); err != nil {
		return err
	}
	if managed != 0 {
		return fmt.Errorf("%w: jurnal subbuku dibuat dari transaksi sumber dan tidak dapat diedit langsung", ErrInvalid)
	}
	var reversal int
	if err = tx.QueryRow(`SELECT count(*) FROM journal_reversals WHERE business_id=? AND reversal_id=?`, businessID, id).Scan(&reversal); err != nil {
		return err
	}
	if reversal != 0 {
		return fmt.Errorf("%w: baris pembalikan tidak dapat diubah", ErrInvalid)
	}
	var linked int
	if err = tx.QueryRow(`SELECT count(*) FROM reconciliation_journals WHERE business_id=? AND journal_id=?`, businessID, id).Scan(&linked); err != nil {
		return err
	}
	if linked != 0 {
		return fmt.Errorf("%w: jurnal rekonsiliasi tidak dapat diubah langsung", ErrInvalid)
	}
	if err = openPeriod(tx, businessID, date); err != nil {
		return err
	}
	total, err := validateLines(tx, businessID, lines)
	if err != nil {
		return err
	}
	if err = checkUnmanagedLines(tx, businessID, lines); err != nil {
		return err
	}
	if total != amount {
		return fmt.Errorf("%w: total jurnal harus sama dengan nominal transaksi", ErrInvalid)
	}
	if _, err = tx.Exec(`DELETE FROM journal_lines WHERE business_id=? AND journal_id=?`, businessID, id); err != nil {
		return err
	}
	if err = insertLines(tx, businessID, id, lines); err != nil {
		return err
	}
	if _, err = tx.Exec(`UPDATE journal_entries SET title=? WHERE business_id=? AND id=?`, title, businessID, id); err != nil {
		return err
	}
	if err = auditJournal(tx, businessID, id, actor, "draft", "draft", "Jurnal diperbarui"); err != nil {
		return err
	}
	return tx.Commit()
}

func (s *Service) DecideJournal(businessID, id int64, approve bool, actor, note string) error {
	tx, err := s.Store.DB.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var status, date string
	var transactionID, amount int64
	err = tx.QueryRow(`SELECT j.status,j.entry_date,j.transaction_id,t.amount FROM journal_entries j JOIN financial_transactions t
		ON t.business_id=j.business_id AND t.id=j.transaction_id WHERE j.business_id=? AND j.id=?`, businessID, id).
		Scan(&status, &date, &transactionID, &amount)
	if errors.Is(err, sql.ErrNoRows) {
		return ErrNotFound
	}
	if err != nil {
		return err
	}
	if status != "draft" {
		return fmt.Errorf("%w: jurnal sudah diputuskan", ErrInvalid)
	}
	if err = openPeriod(tx, businessID, date); err != nil {
		return err
	}
	next, txStatus := "rejected", "rejected"
	if approve {
		if err = openPeriod(tx, businessID, date); err != nil {
			return err
		}
		rows, err := tx.Query(`SELECT account_id,debit,credit FROM journal_lines WHERE business_id=? AND journal_id=? ORDER BY id`, businessID, id)
		if err != nil {
			return err
		}
		var lines []JournalLine
		for rows.Next() {
			var l JournalLine
			if err = rows.Scan(&l.AccountID, &l.Debit, &l.Credit); err != nil {
				rows.Close()
				return err
			}
			lines = append(lines, l)
		}
		err = rows.Err()
		rows.Close()
		if err != nil {
			return err
		}
		total, err := validateLines(tx, businessID, lines)
		if err != nil {
			return err
		}
		if total != amount {
			return fmt.Errorf("%w: nominal jurnal tidak sesuai transaksi", ErrInvalid)
		}
		if err = postSubledger(tx, businessID, id, lines); err != nil {
			return err
		}
		next, txStatus = "locked", "recorded"
	}
	if _, err = tx.Exec(`UPDATE journal_entries SET status=?,decided_by=?,decided_at=? WHERE business_id=? AND id=?`, next, actor, now(), businessID, id); err != nil {
		return err
	}
	if _, err = tx.Exec(`UPDATE financial_transactions SET status=? WHERE business_id=? AND id=?`, txStatus, businessID, transactionID); err != nil {
		return err
	}
	if !approve {
		if _, err = tx.Exec(`UPDATE journal_reversals SET active=0 WHERE business_id=? AND reversal_id=?`, businessID, id); err != nil {
			return err
		}
	}
	if err = auditJournal(tx, businessID, id, actor, "draft", next, note); err != nil {
		return err
	}
	return tx.Commit()
}

func (s *Service) ListFinancialTransactions(businessID int64) ([]FinancialTransaction, error) {
	rows, err := s.Store.DB.Query(`SELECT id,type,tx_date,amount,description,reference,category,evidence,status
		FROM financial_transactions WHERE business_id=? ORDER BY tx_date DESC,id DESC`, businessID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []FinancialTransaction{}
	for rows.Next() {
		var t FinancialTransaction
		if err = rows.Scan(&t.ID, &t.Type, &t.Date, &t.Amount, &t.Description, &t.Reference, &t.Category, &t.Evidence, &t.Status); err != nil {
			return nil, err
		}
		out = append(out, t)
	}
	return out, rows.Err()
}

func (s *Service) ListJournals(businessID int64) ([]Journal, error) {
	rows, err := s.Store.DB.Query(`SELECT j.id,j.transaction_id,j.title,j.entry_date,j.status,j.decided_by,j.decided_at,
		coalesce((SELECT r.original_id FROM journal_reversals r WHERE r.business_id=j.business_id AND r.reversal_id=j.id),0),
		(j.status='locked' AND NOT EXISTS(SELECT 1 FROM subledger_events e WHERE e.business_id=j.business_id AND e.journal_id=j.id) AND NOT EXISTS(SELECT 1 FROM journal_reversals r WHERE r.business_id=j.business_id
		AND (r.reversal_id=j.id OR (r.original_id=j.id AND r.active=1)))),
		coalesce((SELECT r.match_id FROM reconciliation_journals r WHERE r.business_id=j.business_id AND r.journal_id=j.id),0),
		EXISTS(SELECT 1 FROM subledger_events e WHERE e.business_id=j.business_id AND e.journal_id=j.id)
		FROM journal_entries j WHERE j.business_id=? ORDER BY j.id DESC`, businessID)
	if err != nil {
		return nil, err
	}
	out := []Journal{}
	index := map[int64]int{}
	for rows.Next() {
		var j Journal
		if err = rows.Scan(&j.ID, &j.TransactionID, &j.Title, &j.Date, &j.Status, &j.DecidedBy, &j.DecidedAt, &j.ReversalOf, &j.CanReverse, &j.ReconciliationID, &j.Subledger); err != nil {
			rows.Close()
			return nil, err
		}
		j.PeriodLabel = j.Date[:7]
		j.Lines = []JournalLine{}
		index[j.ID] = len(out)
		out = append(out, j)
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		return nil, err
	}
	rows, err = s.Store.DB.Query(`SELECT l.journal_id,l.id,l.account_id,a.code,a.name,l.description,l.debit,l.credit
		FROM journal_lines l JOIN accounting_accounts a ON a.business_id=l.business_id AND a.id=l.account_id
		WHERE l.business_id=? ORDER BY l.id`, businessID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id int64
		var l JournalLine
		if err = rows.Scan(&id, &l.ID, &l.AccountID, &l.AccountCode, &l.AccountName, &l.Description, &l.Debit, &l.Credit); err != nil {
			return nil, err
		}
		if i, ok := index[id]; ok {
			out[i].Lines = append(out[i].Lines, l)
			out[i].TotalDebit += l.Debit
			out[i].TotalCredit += l.Credit
			out[i].EntryCount++
		}
	}
	return out, rows.Err()
}

func (s *Service) JournalLogs(businessID, id int64) ([]JournalLog, error) {
	var exists int
	if err := s.Store.DB.QueryRow(`SELECT count(*) FROM journal_entries WHERE business_id=? AND id=?`, businessID, id).Scan(&exists); err != nil {
		return nil, err
	}
	if exists == 0 {
		return nil, ErrNotFound
	}
	rows, err := s.Store.DB.Query(`SELECT actor,from_status,to_status,note,created_at FROM accounting_audit_logs
		WHERE business_id=? AND journal_id=? ORDER BY id DESC`, businessID, id)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []JournalLog{}
	for rows.Next() {
		var l JournalLog
		if err = rows.Scan(&l.Actor, &l.From, &l.To, &l.Note, &l.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, l)
	}
	return out, rows.Err()
}

func (s *Service) BookkeepingState(businessID int64) (map[string]any, error) {
	accounts, err := s.ListAccountingAccounts(businessID)
	if err != nil {
		return nil, err
	}
	transactions, err := s.ListFinancialTransactions(businessID)
	if err != nil {
		return nil, err
	}
	journals, err := s.ListJournals(businessID)
	if err != nil {
		return nil, err
	}
	mutations, sales, err := s.ReconciliationData(businessID)
	if err != nil {
		return nil, err
	}
	agentLogs, err := s.AgentLogs(businessID)
	if err != nil {
		return nil, err
	}
	proposals, err := s.AgentProposals(businessID)
	if err != nil {
		return nil, err
	}
	promotions, err := s.PromotionSuggestions(businessID)
	if err != nil {
		return nil, err
	}
	var cashConfigured bool
	err = s.Store.DB.QueryRow(`SELECT cash_configured FROM accounting_report_settings WHERE business_id=?`, businessID).Scan(&cashConfigured)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		return nil, err
	}
	cashIDs := []int64{}
	if cashConfigured {
		rows, e := s.Store.DB.Query(`SELECT account_id FROM accounting_cash_accounts WHERE business_id=?`, businessID)
		if e != nil {
			return nil, e
		}
		for rows.Next() {
			var id int64
			if e = rows.Scan(&id); e != nil {
				rows.Close()
				return nil, e
			}
			cashIDs = append(cashIDs, id)
		}
		e = rows.Err()
		rows.Close()
		if e != nil {
			return nil, e
		}
	} else {
		for _, a := range accounts {
			if a.Type == "asset" && (a.Code == "1101" || a.Code == "1102") {
				cashIDs = append(cashIDs, a.ID)
			}
		}
	}
	summary := map[string]int{"mutation_count": len(mutations), "matched_count": 0, "mismatch_count": 0, "uncategorized_count": 0}
	for _, m := range mutations {
		switch m.Status {
		case "matched", "manual":
			summary["matched_count"]++
		case "mismatch":
			summary["mismatch_count"]++
		default:
			summary["uncategorized_count"]++
		}
	}
	var paused bool
	// Pengaturan jeda tetap tersimpan terpisah dari jurnal.
	err = s.Store.DB.QueryRow(`SELECT paused FROM bookkeeping_settings WHERE business_id=?`, businessID).Scan(&paused)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		return nil, err
	}
	return map[string]any{"accounts": accounts, "transactions": transactions, "journals": journals,
		"mutations": mutations, "sales": sales, "agent_logs": agentLogs, "agent_proposals": proposals,
		"promotion_suggestions": promotions, "paused": paused,
		"cash_account_ids":   cashIDs,
		"mutations_template": "tanggal,keterangan,referensi,nominal,arah,kanal\n2026-01-10,Pencairan marketplace,INV-001,95000,in,marketplace",
		"sales_template":     "tanggal,referensi,produk,qty,nominal,biaya_admin,kanal\n2026-01-10,INV-001,Nasi,1,100000,5000,marketplace",
		"summary":            summary, "mode": "manual"}, nil
}

func (s *Service) SetBookkeepingPaused(businessID int64, paused bool) error {
	_, err := s.Store.DB.Exec(`INSERT INTO bookkeeping_settings(business_id,paused) VALUES(?,?)
		ON CONFLICT(business_id) DO UPDATE SET paused=excluded.paused`, businessID, paused)
	return err
}
