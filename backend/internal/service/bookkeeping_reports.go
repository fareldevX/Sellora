package service

import (
	"database/sql"
	"fmt"
	"sort"
)

type ReportAccount struct {
	ID      int64  `json:"id"`
	Code    string `json:"code"`
	Name    string `json:"name"`
	Type    string `json:"type"`
	Cash    bool   `json:"cash"`
	Opening int64  `json:"opening"` // debit minus credit
	Debit   int64  `json:"debit"`
	Credit  int64  `json:"credit"`
	Closing int64  `json:"closing"`
}

type ReportLedgerLine struct {
	AccountID int64  `json:"account_id"`
	JournalID int64  `json:"journal_id"`
	Date      string `json:"date"`
	Title     string `json:"title"`
	Debit     int64  `json:"debit"`
	Credit    int64  `json:"credit"`
	Balance   int64  `json:"balance"` // debit minus credit
}

type CashMovement struct {
	JournalID int64  `json:"journal_id"`
	Date      string `json:"date"`
	Title     string `json:"title"`
	Category  string `json:"category"`
	In        int64  `json:"in"`
	Out       int64  `json:"out"`
}

type FinancialReport struct {
	From              string             `json:"from"`
	To                string             `json:"to"`
	Accounts          []ReportAccount    `json:"accounts"`
	Ledger            []ReportLedgerLine `json:"ledger"`
	CashMovements     []CashMovement     `json:"cash_movements"`
	Revenue           int64              `json:"revenue"`
	Returns           int64              `json:"returns"`
	COGS              int64              `json:"cogs"`
	Expenses          int64              `json:"expenses"`
	Profit            int64              `json:"profit"`
	Assets            int64              `json:"assets"`
	Liabilities       int64              `json:"liabilities"`
	Equity            int64              `json:"equity"`
	AccumulatedProfit int64              `json:"accumulated_profit"`
	BalanceDifference int64              `json:"balance_difference"`
	TrialDebit        int64              `json:"trial_debit"`
	TrialCredit       int64              `json:"trial_credit"`
	CashOpening       int64              `json:"cash_opening"`
	CashIn            int64              `json:"cash_in"`
	CashOut           int64              `json:"cash_out"`
	CashClosing       int64              `json:"cash_closing"`
	Individual        bool               `json:"individual"`
	TaxFrom           string             `json:"tax_from"`
	TaxRevenue        int64              `json:"tax_revenue"`
	TaxThreshold      int64              `json:"tax_threshold"`
	Taxable           int64              `json:"taxable"`
	EstimatedTax      int64              `json:"estimated_tax"`
	// Legacy simulation fields above are retained for API compatibility.
	// Verified estimates are provided by /tax-review after an explicit review.
	TaxEstimateVerified bool `json:"tax_estimate_verified"`
}

// FinancialReports uses a single ordered snapshot of locked journal lines.
func (s *Service) FinancialReports(businessID int64, from, to string) (*FinancialReport, error) {
	if err := validateDate(from); err != nil {
		return nil, err
	}
	if err := validateDate(to); err != nil {
		return nil, err
	}
	if from > to {
		return nil, fmt.Errorf("%w: tanggal awal harus sebelum tanggal akhir", ErrInvalid)
	}
	if err := s.EnsureAccountingAccounts(businessID); err != nil {
		return nil, err
	}
	tx, err := s.Store.DB.Begin()
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	r := &FinancialReport{From: from, To: to, TaxFrom: to[:4] + "-01-01", TaxThreshold: 500000000,
		Individual: true, Accounts: []ReportAccount{}, Ledger: []ReportLedgerLine{}, CashMovements: []CashMovement{}}
	var configured bool
	err = tx.QueryRow(`SELECT individual_taxpayer,cash_configured FROM accounting_report_settings WHERE business_id=?`, businessID).Scan(&r.Individual, &configured)
	if err != nil && err != sql.ErrNoRows {
		return nil, err
	}
	rows, err := tx.Query(`SELECT a.id,a.code,a.name,a.type,
		EXISTS(SELECT 1 FROM accounting_cash_accounts c WHERE c.business_id=a.business_id AND c.account_id=a.id)
		FROM accounting_accounts a WHERE a.business_id=? ORDER BY a.code`, businessID)
	if err != nil {
		return nil, err
	}
	index := map[int64]int{}
	for rows.Next() {
		var a ReportAccount
		if err = rows.Scan(&a.ID, &a.Code, &a.Name, &a.Type, &a.Cash); err != nil {
			rows.Close()
			return nil, err
		}
		if !configured {
			a.Cash = a.Type == "asset" && (a.Code == "1101" || a.Code == "1102")
		}
		index[a.ID] = len(r.Accounts)
		r.Accounts = append(r.Accounts, a)
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		return nil, err
	}
	rows, err = tx.Query(`SELECT j.id,j.entry_date,j.title,l.account_id,l.debit,l.credit,
		CASE WHEN t.type='reversal' THEN coalesce(orig_t.type,'adjustment')
		  WHEN t.type='subledger' AND se.kind='reverse' THEN coalesce(re.kind,'adjustment')
		  WHEN t.type='subledger' THEN coalesce(se.kind,'adjustment') ELSE t.type END
		FROM journal_entries j JOIN journal_lines l ON l.business_id=j.business_id AND l.journal_id=j.id
		JOIN financial_transactions t ON t.business_id=j.business_id AND t.id=j.transaction_id
		LEFT JOIN journal_reversals rev ON rev.business_id=j.business_id AND rev.reversal_id=j.id
		LEFT JOIN journal_entries orig ON orig.business_id=rev.business_id AND orig.id=rev.original_id
		LEFT JOIN financial_transactions orig_t ON orig_t.business_id=orig.business_id AND orig_t.id=orig.transaction_id
		LEFT JOIN subledger_events se ON se.business_id=j.business_id AND se.journal_id=j.id
		LEFT JOIN subledger_events re ON re.business_id=se.business_id AND re.id=se.reverse_id
		WHERE j.business_id=? AND j.status='locked' AND j.entry_date<=?
		ORDER BY j.entry_date,j.id,l.id`, businessID, to)
	if err != nil {
		return nil, err
	}
	type cashGroup struct {
		movement CashMovement
		kind     string
		net      int64
	}
	groups := []cashGroup{}
	var current int64
	for rows.Next() {
		var id, account, debit, credit int64
		var date, title, kind string
		if err = rows.Scan(&id, &date, &title, &account, &debit, &credit, &kind); err != nil {
			rows.Close()
			return nil, err
		}
		i, ok := index[account]
		if !ok {
			rows.Close()
			return nil, fmt.Errorf("akun jurnal tidak ditemukan")
		}
		a := &r.Accounts[i]
		net := debit - credit
		if a.Type == "revenue" && date >= r.TaxFrom {
			r.TaxRevenue -= net
		}
		if date < from {
			a.Opening += net
			a.Closing += net
			continue
		}
		a.Debit += debit
		a.Credit += credit
		a.Closing += net
		r.Ledger = append(r.Ledger, ReportLedgerLine{AccountID: account, JournalID: id, Date: date, Title: title, Debit: debit, Credit: credit, Balance: a.Closing})
		if a.Cash {
			if current != id {
				groups = append(groups, cashGroup{movement: CashMovement{JournalID: id, Date: date, Title: title}, kind: kind})
				current = id
			}
			groups[len(groups)-1].net += net
		}
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		return nil, err
	}
	for _, a := range r.Accounts {
		switch a.Type {
		case "asset":
			r.Assets += a.Closing
		case "liability":
			r.Liabilities -= a.Closing
		case "equity":
			r.Equity -= a.Closing
		case "revenue":
			// Revenue debits include returns and reversals of revenue.
			r.Revenue += a.Credit
			r.Returns += a.Debit
			r.AccumulatedProfit -= a.Closing
		case "expense":
			if a.Code == "5101" {
				r.COGS += a.Debit - a.Credit
			} else {
				r.Expenses += a.Debit - a.Credit
			}
			r.AccumulatedProfit -= a.Closing
		}
		if a.Closing > 0 {
			r.TrialDebit += a.Closing
		} else {
			r.TrialCredit -= a.Closing
		}
		if a.Cash {
			r.CashOpening += a.Opening
			r.CashClosing += a.Closing
		}
	}
	// Period P&L uses movement only. Contra revenue reduces revenue.
	r.Revenue, r.Returns, r.COGS, r.Expenses = 0, 0, 0, 0
	for _, a := range r.Accounts {
		switch a.Type {
		case "revenue":
			r.Revenue += a.Credit
			r.Returns += a.Debit
		case "expense":
			if a.Code == "5101" {
				r.COGS += a.Debit - a.Credit
			} else {
				r.Expenses += a.Debit - a.Credit
			}
		}
	}
	r.Profit = r.Revenue - r.Returns - r.COGS - r.Expenses
	r.BalanceDifference = r.Assets - r.Liabilities - r.Equity - r.AccumulatedProfit
	for _, g := range groups {
		// Net cash per journal removes internal cash-to-cash transfers.
		if g.net == 0 {
			continue
		}
		m := g.movement
		switch g.kind {
		case "capital", "draw":
			m.Category = "financing"
		case "adjustment":
			m.Category = "unclassified"
		default:
			m.Category = "operating"
		}
		if g.net > 0 {
			m.In = g.net
			r.CashIn += g.net
		} else {
			m.Out = -g.net
			r.CashOut -= g.net
		}
		r.CashMovements = append(r.CashMovements, m)
	}
	if r.TaxRevenue < 0 {
		r.TaxRevenue = 0
	}
	r.Taxable = r.TaxRevenue
	if r.Individual {
		r.Taxable -= r.TaxThreshold
		if r.Taxable < 0 {
			r.Taxable = 0
		}
	}
	r.EstimatedTax = r.Taxable / 200 // 0.5%, rounded down to whole rupiah
	if err = tx.Commit(); err != nil {
		return nil, err
	}
	return r, nil
}

type ReportSettings struct {
	Individual bool    `json:"is_orang_pribadi"`
	CashIDs    []int64 `json:"cash_account_ids"`
}

func (s *Service) SaveReportSettings(businessID int64, settings ReportSettings) error {
	if len(settings.CashIDs) == 0 {
		return fmt.Errorf("%w: pilih minimal satu akun kas", ErrInvalid)
	}
	tx, err := s.Store.DB.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	seen := map[int64]bool{}
	ids := append([]int64(nil), settings.CashIDs...)
	sort.Slice(ids, func(i, j int) bool { return ids[i] < ids[j] })
	for _, id := range ids {
		if seen[id] {
			return fmt.Errorf("%w: akun kas ganda", ErrInvalid)
		}
		seen[id] = true
		var kind string
		if err = tx.QueryRow(`SELECT type FROM accounting_accounts WHERE business_id=? AND id=?`, businessID, id).Scan(&kind); err != nil || kind != "asset" {
			return fmt.Errorf("%w: akun kas harus berupa aset milik usaha", ErrInvalid)
		}
	}
	if _, err = tx.Exec(`INSERT INTO accounting_report_settings(business_id,individual_taxpayer,cash_configured) VALUES(?,?,1)
		ON CONFLICT(business_id) DO UPDATE SET individual_taxpayer=excluded.individual_taxpayer,cash_configured=1`, businessID, settings.Individual); err != nil {
		return err
	}
	if _, err = tx.Exec(`DELETE FROM accounting_cash_accounts WHERE business_id=?`, businessID); err != nil {
		return err
	}
	for _, id := range ids {
		if _, err = tx.Exec(`INSERT INTO accounting_cash_accounts(business_id,account_id) VALUES(?,?)`, businessID, id); err != nil {
			return err
		}
	}
	return tx.Commit()
}

func (s *Service) SaveTaxProfile(businessID int64, individual bool) error {
	_, err := s.Store.DB.Exec(`INSERT INTO accounting_report_settings(business_id,individual_taxpayer) VALUES(?,?)
		ON CONFLICT(business_id) DO UPDATE SET individual_taxpayer=excluded.individual_taxpayer`, businessID, individual)
	return err
}
