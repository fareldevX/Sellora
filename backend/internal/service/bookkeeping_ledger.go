package service

import (
	"database/sql"
	"errors"
)

type LedgerRow struct {
	JournalID int64  `json:"journal_id"`
	Date      string `json:"date"`
	Title     string `json:"title"`
	Debit     int64  `json:"debit"`
	Credit    int64  `json:"credit"`
	Balance   int64  `json:"balance"`
}

// AccountLedger menampilkan pergerakan jurnal terkunci menurut tanggal.
func (s *Service) AccountLedger(businessID, accountID int64) ([]LedgerRow, error) {
	var kind string
	err := s.Store.DB.QueryRow(`SELECT type FROM accounting_accounts WHERE business_id=? AND id=?`, businessID, accountID).Scan(&kind)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	rows, err := s.Store.DB.Query(`SELECT j.id,j.entry_date,j.title,l.debit,l.credit FROM journal_lines l
		JOIN journal_entries j ON j.business_id=l.business_id AND j.id=l.journal_id
		WHERE l.business_id=? AND l.account_id=? AND j.status='locked'
		ORDER BY j.entry_date,j.id,l.id`, businessID, accountID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []LedgerRow{}
	var balance int64
	for rows.Next() {
		var row LedgerRow
		if err = rows.Scan(&row.JournalID, &row.Date, &row.Title, &row.Debit, &row.Credit); err != nil {
			return nil, err
		}
		if kind == "liability" || kind == "equity" || kind == "revenue" {
			balance += row.Credit - row.Debit
		} else {
			balance += row.Debit - row.Credit
		}
		row.Balance = balance
		out = append(out, row)
	}
	return out, rows.Err()
}
