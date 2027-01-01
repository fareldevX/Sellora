package service

import (
	"database/sql"
	"errors"
	"fmt"
	"strings"
	"time"
)

func (s *Service) ChangeAccountingPeriod(bid int64, month, action, reason, actor string) error {
	reason = strings.TrimSpace(reason)
	t, err := time.Parse("2006-01", month)
	if err != nil || t.Format("2006-01") != month || reason == "" || len(reason) > 500 || (action != "close" && action != "reopen") {
		return subInvalid("bulan, tindakan dan alasan wajib valid")
	}
	tx, err := s.Store.DB.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var status string
	err = tx.QueryRow(`SELECT status FROM accounting_periods WHERE business_id=? AND month=?`, bid, month).Scan(&status)
	if errors.Is(err, sql.ErrNoRows) {
		status = "open"
	} else if err != nil {
		return err
	}
	var count int
	if action == "close" {
		if status == "closed" {
			return subInvalid("periode sudah ditutup")
		}
		err = tx.QueryRow(`SELECT count(*) FROM journal_entries WHERE business_id=? AND substr(entry_date,1,7)<=? AND status='draft'`, bid, month).Scan(&count)
		if err != nil {
			return err
		}
		if count != 0 {
			return subInvalid("selesaikan atau tolak draf sampai akhir periode terlebih dahulu")
		}
		err = tx.QueryRow(`SELECT count(*) FROM accounting_periods WHERE business_id=? AND month>? AND status='closed'`, bid, month).Scan(&count)
		if err != nil {
			return err
		}
		if count != 0 {
			return subInvalid("periode lebih baru sudah ditutup")
		}
		status = "closed"
	} else {
		if status != "closed" {
			return subInvalid("periode belum ditutup")
		}
		err = tx.QueryRow(`SELECT count(*) FROM accounting_periods WHERE business_id=? AND month>? AND status='closed'`, bid, month).Scan(&count)
		if err != nil {
			return err
		}
		if count != 0 {
			return subInvalid("buka kembali periode tertutup terbaru terlebih dahulu")
		}
		status = "open"
	}
	_, err = tx.Exec(`INSERT INTO accounting_periods(business_id,month,status) VALUES(?,?,?) ON CONFLICT(business_id,month) DO UPDATE SET status=excluded.status`, bid, month, status)
	if err != nil {
		return err
	}
	_, err = tx.Exec(`INSERT INTO accounting_period_audit(business_id,month,action,actor,reason) VALUES(?,?,?,?,?)`, bid, month, action, actor, reason)
	if err != nil {
		return err
	}
	return tx.Commit()
}
func (s *Service) PeriodAudit(bid int64) ([]map[string]string, error) {
	rows, err := s.Store.DB.Query(`SELECT month,action,actor,reason,created_at FROM accounting_period_audit WHERE business_id=? ORDER BY id DESC`, bid)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []map[string]string{}
	for rows.Next() {
		var m, a, u, r, d string
		if err = rows.Scan(&m, &a, &u, &r, &d); err != nil {
			return nil, err
		}
		out = append(out, map[string]string{"month": m, "action": a, "actor": u, "reason": r, "created_at": d})
	}
	return out, rows.Err()
}

// PP 55/2022 as amended by PP 20/2026. Eligibility requires documented review.
const TaxSource = "https://peraturan.bpk.go.id/Details/349415/pp-no-20-tahun-2026"

type TaxInput struct {
	Year       int    `json:"year"`
	Month      int    `json:"month"`
	Taxpayer   string `json:"taxpayer"`
	PriorGross int64  `json:"prior_gross"`
	Gross      int64  `json:"gross"`
	Eligible   bool   `json:"eligible"`
	ReviewNote string `json:"review_note"`
	Confirmed  bool   `json:"confirmed"`
}

func (s *Service) SaveTaxReview(bid int64, in TaxInput, actor string) error {
	in.ReviewNote = strings.TrimSpace(in.ReviewNote)
	if in.Year < 2026 || in.Year > 2100 || in.Month < 1 || in.Month > 12 || in.PriorGross < 0 || in.Gross < 0 || in.PriorGross > 1000000000000 || in.Gross > 1000000000000 || !in.Confirmed || in.ReviewNote == "" || len(in.ReviewNote) > 500 {
		return subInvalid("lengkapi parameter dan catatan verifikasi pajak")
	}
	if in.Taxpayer != "individual" && in.Taxpayer != "single_company" && in.Taxpayer != "cooperative" && in.Taxpayer != "other" {
		return subInvalid("jenis wajib pajak tidak valid")
	}
	if in.Eligible && (in.Taxpayer == "other" || in.PriorGross > 4800000000) {
		return subInvalid("skema final 0,5% tidak dapat digunakan otomatis untuk parameter ini")
	}
	tx, err := s.Store.DB.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	_, err = tx.Exec(`INSERT INTO tax_profiles(business_id,year,taxpayer,prior_gross,eligible,review_note,actor) VALUES(?,?,?,?,?,?,?) ON CONFLICT(business_id,year) DO UPDATE SET taxpayer=excluded.taxpayer,prior_gross=excluded.prior_gross,eligible=excluded.eligible,review_note=excluded.review_note,actor=excluded.actor`, bid, in.Year, in.Taxpayer, in.PriorGross, in.Eligible, in.ReviewNote, actor)
	if err != nil {
		return err
	}
	_, err = tx.Exec(`INSERT INTO tax_monthly_gross(business_id,year,month,gross,actor) VALUES(?,?,?,?,?) ON CONFLICT(business_id,year,month) DO UPDATE SET gross=excluded.gross,actor=excluded.actor`, bid, in.Year, in.Month, in.Gross, actor)
	if err != nil {
		return err
	}
	_, err = tx.Exec(`INSERT INTO tax_audit(business_id,year,actor,details) VALUES(?,?,?,?)`, bid, in.Year, actor, fmt.Sprintf("Bulan %d, jenis %s, bruto lalu %d, bruto bulan %d, layak %t, %s", in.Month, in.Taxpayer, in.PriorGross, in.Gross, in.Eligible, in.ReviewNote))
	if err != nil {
		return err
	}
	return tx.Commit()
}
func (s *Service) TaxReview(bid int64, year int) (map[string]any, error) {
	if year < 2026 || year > 2100 {
		return nil, subInvalid("tahun tidak valid")
	}
	var taxpayer, note string
	var prior int64
	var eligible bool
	err := s.Store.DB.QueryRow(`SELECT taxpayer,prior_gross,eligible,review_note FROM tax_profiles WHERE business_id=? AND year=?`, bid, year).Scan(&taxpayer, &prior, &eligible, &note)
	if errors.Is(err, sql.ErrNoRows) {
		return map[string]any{"verified": false, "source": TaxSource}, nil
	}
	if err != nil {
		return nil, err
	}
	rows, err := s.Store.DB.Query(`SELECT month,gross FROM tax_monthly_gross WHERE business_id=? AND year=? ORDER BY month`, bid, year)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	months := []map[string]int64{}
	var cumulative, totalTax int64
	next := int64(1)
	complete := true
	for rows.Next() {
		var month, gross int64
		if err = rows.Scan(&month, &gross); err != nil {
			return nil, err
		}
		if month != next {
			complete = false
		}
		next = month + 1
		taxable := gross
		if taxpayer == "individual" {
			before := cumulative - 500000000
			if before < 0 {
				before = 0
			}
			after := cumulative + gross - 500000000
			if after < 0 {
				after = 0
			}
			taxable = after - before
		}
		tax := taxable / 200
		if !eligible || !complete {
			tax = 0
		}
		cumulative += gross
		totalTax += tax
		months = append(months, map[string]int64{"month": month, "gross": gross, "taxable": taxable, "estimate": tax})
	}
	if err = rows.Err(); err != nil {
		return nil, err
	}
	// A missing earlier month makes the annual threshold unknowable.
	// Do not expose a partial sum as an estimate to API clients.
	var estimate any
	if eligible && complete {
		estimate = totalTax
	} else {
		for _, month := range months {
			delete(month, "estimate")
		}
	}
	return map[string]any{"verified": true, "eligible": eligible, "taxpayer": taxpayer, "prior_gross": prior, "review_note": note, "months": months, "complete": complete, "estimate": estimate, "gross": cumulative, "source": TaxSource}, nil
}
