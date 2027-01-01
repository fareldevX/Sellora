package service

import (
	"database/sql"
	"errors"
	"fmt"
	"strings"
	"time"
)

// CreateJournalReversal membuat draf lawan yang tetap memerlukan persetujuan.
func (s *Service) CreateJournalReversal(businessID, originalID int64, date, reason, actor string) (int64, error) {
	reason = strings.TrimSpace(reason)
	if reason == "" || len(reason) > 300 {
		return 0, fmt.Errorf("%w: alasan pembalikan wajib diisi", ErrInvalid)
	}
	if err := validateDate(date); err != nil {
		return 0, err
	}
	tx, err := s.Store.DB.Begin()
	if err != nil {
		return 0, err
	}
	defer tx.Rollback()
	var status, title string
	var amount int64
	err = tx.QueryRow(`SELECT j.status,j.title,t.amount FROM journal_entries j JOIN financial_transactions t
		ON t.business_id=j.business_id AND t.id=j.transaction_id WHERE j.business_id=? AND j.id=?`, businessID, originalID).Scan(&status, &title, &amount)
	if errors.Is(err, sql.ErrNoRows) {
		return 0, ErrNotFound
	}
	if err != nil {
		return 0, err
	}
	if status != "locked" {
		return 0, fmt.Errorf("%w: hanya jurnal terkunci yang dapat dibalik", ErrInvalid)
	}
	var managed int
	if err = tx.QueryRow(`SELECT count(*) FROM subledger_events WHERE business_id=? AND journal_id=?`, businessID, originalID).Scan(&managed); err != nil {
		return 0, err
	}
	if managed != 0 {
		return 0, fmt.Errorf("%w: gunakan pembalikan dari subbuku agar saldo ikut terkoreksi", ErrInvalid)
	}
	var count int
	if err = tx.QueryRow(`SELECT count(*) FROM journal_reversals WHERE business_id=? AND
		(reversal_id=? OR (original_id=? AND active=1))`, businessID, originalID, originalID).Scan(&count); err != nil {
		return 0, err
	}
	if count != 0 {
		return 0, fmt.Errorf("%w: jurnal sudah memiliki pembalikan atau merupakan jurnal pembalikan", ErrInvalid)
	}
	if err = openPeriod(tx, businessID, date); err != nil {
		return 0, err
	}
	rows, err := tx.Query(`SELECT account_id,description,credit,debit FROM journal_lines WHERE business_id=? AND journal_id=? ORDER BY id`, businessID, originalID)
	if err != nil {
		return 0, err
	}
	var lines []JournalLine
	for rows.Next() {
		var l JournalLine
		if err = rows.Scan(&l.AccountID, &l.Description, &l.Debit, &l.Credit); err != nil {
			rows.Close()
			return 0, err
		}
		lines = append(lines, l)
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		return 0, err
	}
	total, err := validateLines(tx, businessID, lines)
	if err != nil {
		return 0, err
	}
	if total != amount {
		return 0, fmt.Errorf("%w: nominal jurnal sumber tidak sesuai", ErrInvalid)
	}
	description := fmt.Sprintf("Pembalikan jurnal #%d", originalID)
	res, err := tx.Exec(`INSERT INTO financial_transactions(business_id,request_key,type,tx_date,amount,description,category,status)
		VALUES(?,?,'reversal',?,?,?,?,'pending')`, businessID, fmt.Sprintf("reversal:%d:%d", originalID, time.Now().UnixNano()), date, amount, description, reason)
	if err != nil {
		return 0, err
	}
	transactionID, err := res.LastInsertId()
	if err != nil {
		return 0, err
	}
	res, err = tx.Exec(`INSERT INTO journal_entries(business_id,transaction_id,title,entry_date) VALUES(?,?,?,?)`, businessID, transactionID, description, date)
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
	if _, err = tx.Exec(`INSERT INTO journal_reversals(business_id,original_id,reversal_id) VALUES(?,?,?)`, businessID, originalID, id); err != nil {
		return 0, err
	}
	if err = auditJournal(tx, businessID, id, actor, "", "draft", reason+" · "+title); err != nil {
		return 0, err
	}
	return id, tx.Commit()
}
