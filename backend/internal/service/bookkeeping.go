package service

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/csv"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math"
	"net/http"
	"sort"
	"strconv"
	"strings"
	"time"

	"sellora/api/internal/aivault"
	"sellora/api/internal/models"
)

const (
	MatchMatched       = "matched"
	MatchMismatch      = "mismatch"
	MatchUncategorized = "uncategorized"
)

// Template CSV yang ditampilkan di UI untuk memudahkan upload data.
const (
	MutationsCSVTemplate = "tanggal,keterangan,referensi,nominal,arah,kanal\n2026-12-26,Settlement Shopee #SHP8821,SHP8821,2405000,in,shopee\n2026-12-26,Settlement QRIS Harian,QRIS2612,1320000,in,qris\n2026-12-26,Potongan Admin Tokopedia,TKP8810,45000,out,tokopedia\n2026-12-26,Transfer QRIS Cold Brew,QRIS2613,1120000,in,qris"
	SalesCSVTemplate     = "tanggal,referensi,produk,qty,nominal,biaya_admin,kanal\n2026-12-26,SHP8821,Nasi Jamblang Komplit,160,2450000,45000,shopee\n2026-12-26,QRIS2612,Sate Ayam Bumbu Kacang,66,1320000,0,qris\n2026-12-26,TKP8810,Mie Koclok Tegal,30,360000,45000,tokopedia\n2026-12-26,QRIS2613,Paket Hemat Keluarga,25,1120000,0,qris"
)

type BookkeepingMutation struct {
	ID          int64  `json:"id"`
	BusinessID  int64  `json:"business_id"`
	TxDate      string `json:"tx_date"`
	Description string `json:"description"`
	Reference   string `json:"reference"`
	Amount      int64  `json:"amount"`
	Direction   string `json:"direction"`
	Channel     string `json:"channel"`
	MatchStatus string `json:"match_status"`
	MatchedTxID int64  `json:"matched_tx_id"`
	Category    string `json:"category"`
	Note        string `json:"note"`
	CreatedAt   string `json:"created_at"`
}

type BookkeepingSale struct {
	ID                int64  `json:"id"`
	BusinessID        int64  `json:"business_id"`
	TxDate            string `json:"tx_date"`
	Reference         string `json:"reference"`
	ItemName          string `json:"item_name"`
	ProductID         int64  `json:"product_id"`
	Qty               int    `json:"qty"`
	Amount            int64  `json:"amount"`
	Fee               int64  `json:"fee"`
	NetAmount         int64  `json:"net_amount"`
	Channel           string `json:"channel"`
	MatchStatus       string `json:"match_status"`
	MatchedMutationID int64  `json:"matched_mutation_id"`
	Category          string `json:"category"`
	CreatedAt         string `json:"created_at"`
}

type BookkeepingJournalLine struct {
	ID          int64  `json:"id"`
	JournalID   int64  `json:"journal_id"`
	AccountCode string `json:"account_code"`
	AccountName string `json:"account_name"`
	Description string `json:"description"`
	Debit       int64  `json:"debit"`
	Credit      int64  `json:"credit"`
}

type BookkeepingJournalLog struct {
	ID         int64  `json:"id"`
	JournalID  int64  `json:"journal_id"`
	Actor      string `json:"actor"`
	FromStatus string `json:"from_status"`
	ToStatus   string `json:"to_status"`
	Note       string `json:"note"`
	CreatedAt  string `json:"created_at"`
}

type BookkeepingJournal struct {
	ID            int64                    `json:"id"`
	BusinessID    int64                    `json:"business_id"`
	Title         string                   `json:"title"`
	PeriodLabel   string                   `json:"period_label"`
	Status        string                   `json:"status"`
	TotalDebit    int64                    `json:"total_debit"`
	TotalCredit   int64                    `json:"total_credit"`
	EntryCount    int                      `json:"entry_count"`
	ApprovedBy    string                   `json:"approved_by"`
	ApprovedAt    string                   `json:"approved_at"`
	RejectionNote string                   `json:"rejection_note"`
	CreatedAt     string                   `json:"created_at"`
	UpdatedAt     string                   `json:"updated_at"`
	Lines         []BookkeepingJournalLine `json:"lines"`
}

type BookkeepingAgentLog struct {
	ID        int64  `json:"id"`
	Tool      string `json:"tool"`
	Status    string `json:"status"`
	Summary   string `json:"summary"`
	Time      string `json:"time"`
	CreatedAt string `json:"created_at"`
}

type LedgerSummary struct {
	TransactionCount int   `json:"transaction_count"`
	MutationCount    int   `json:"mutation_count"`
	MatchedCount     int   `json:"matched_count"`
	MismatchCount    int   `json:"mismatch_count"`
	Uncategorized    int   `json:"uncategorized_count"`
	TotalRevenue     int64 `json:"total_revenue"`
	TotalExpenses    int64 `json:"total_expenses"`
	EstimatedProfit  int64 `json:"estimated_profit"`
	MismatchAmount   int64 `json:"mismatch_amount"`
}

type PPhEstimate struct {
	AnnualOmzet     int64   `json:"annual_omzet"`
	Threshold       int64   `json:"threshold"`
	Rate            float64 `json:"rate"`
	RatePercent     string  `json:"rate_percent"`
	IsOrangPribadi  bool    `json:"is_orang_pribadi"`
	TaxableOmzet    int64   `json:"taxable_omzet"`
	EstimatedPPh    int64   `json:"estimated_pph"`
	DisclaimerLabel string  `json:"disclaimer"`
}

type PromoRecommendation struct {
	ProductID int64           `json:"product_id"`
	ItemName  string          `json:"item_name"`
	Qty       int             `json:"qty"`
	Revenue   int64           `json:"revenue"`
	Reason    string          `json:"reason"`
	Product   *models.Product `json:"product,omitempty"`
}

type BookkeepingState struct {
	Paused            bool                   `json:"paused"`
	IsOrangPribadi    bool                   `json:"is_orang_pribadi"`
	Mode              string                 `json:"mode"`
	Mutations         []BookkeepingMutation  `json:"mutations"`
	Sales             []BookkeepingSale      `json:"sales"`
	Journals          []BookkeepingJournal   `json:"journals"`
	AgentLogs         []BookkeepingAgentLog  `json:"agent_logs"`
	Summary           LedgerSummary          `json:"summary"`
	PPh               PPhEstimate            `json:"pph"`
	TopRecommendation *PromoRecommendation   `json:"top_recommendation,omitempty"`
	MutationsTemplate string                 `json:"mutations_template"`
	SalesTemplate     string                 `json:"sales_template"`
}

// BookkeepingAgentTools adalah daftar tool yang boleh dipanggil LLM.
// Sengaja TIDAK menyertakan tool approve/lock jurnal agar kendali tetap di pemilik usaha.
func BookkeepingAgentTools() []string {
	return []string{
		"baca_mutasi",
		"cocokkan_transaksi",
		"kategorikan",
		"susun_jurnal",
		"rekomendasi_promosi",
	}
}

func (s *Service) ensureBookkeepingSettings(businessID int64) (paused bool, isOP bool) {
	_, _ = s.Store.DB.Exec(`INSERT OR IGNORE INTO bookkeeping_settings (business_id, agent_paused, is_orang_pribadi, updated_at)
		VALUES (?, 0, 1, ?)`, businessID, now())
	var pInt, opInt int
	_ = s.Store.DB.QueryRow(`SELECT agent_paused, is_orang_pribadi FROM bookkeeping_settings WHERE business_id = ?`, businessID).
		Scan(&pInt, &opInt)
	return pInt != 0, opInt != 0
}

func (s *Service) SetBookkeepingPause(businessID int64, paused bool) (bool, error) {
	if _, err := s.GetBusiness(businessID); err != nil {
		return false, err
	}
	_, _ = s.ensureBookkeepingSettings(businessID)
	val := 0
	if paused {
		val = 1
	}
	_, err := s.Store.DB.Exec(`UPDATE bookkeeping_settings SET agent_paused = ?, updated_at = ? WHERE business_id = ?`,
		val, now(), businessID)
	return paused, err
}

func (s *Service) SetBookkeepingTaxProfile(businessID int64, isOrangPribadi bool) error {
	if _, err := s.GetBusiness(businessID); err != nil {
		return err
	}
	_, _ = s.ensureBookkeepingSettings(businessID)
	val := 0
	if isOrangPribadi {
		val = 1
	}
	_, err := s.Store.DB.Exec(`UPDATE bookkeeping_settings SET is_orang_pribadi = ?, updated_at = ? WHERE business_id = ?`,
		val, now(), businessID)
	return err
}

func (s *Service) BookkeepingState(businessID int64) (BookkeepingState, error) {
	if _, err := s.GetBusiness(businessID); err != nil {
		return BookkeepingState{}, err
	}
	paused, isOP := s.ensureBookkeepingSettings(businessID)

	mutations, err := s.listMutations(businessID)
	if err != nil {
		return BookkeepingState{}, err
	}
	sales, err := s.listSales(businessID)
	if err != nil {
		return BookkeepingState{}, err
	}
	journals, err := s.listJournals(businessID)
	if err != nil {
		return BookkeepingState{}, err
	}
	agentLogs, err := s.listAgentLogs(businessID, 20)
	if err != nil {
		return BookkeepingState{}, err
	}

	summary := computeLedgerSummary(mutations, sales)
	pph := s.CalculatePPhFinal(summary.TotalRevenue, isOP)
	rec := s.computeTopRecommendation(businessID, sales)

	return BookkeepingState{
		Paused:            paused,
		IsOrangPribadi:    isOP,
		Mode:              s.AI.Mode(),
		Mutations:         mutations,
		Sales:             sales,
		Journals:          journals,
		AgentLogs:         agentLogs,
		Summary:           summary,
		PPh:               pph,
		TopRecommendation: rec,
		MutationsTemplate: MutationsCSVTemplate,
		SalesTemplate:     SalesCSVTemplate,
	}, nil
}

// CalculatePPhFinal menghitung estimasi PPh Final UMKM (0,5%) secara deterministik di kode Go.
// Untuk Orang Pribadi: bagian omzet kumulatif sampai Rp500.000.000/tahun tidak dikenai pajak (PP 55/2022).
func (s *Service) CalculatePPhFinal(annualOmzet int64, isOrangPribadi bool) PPhEstimate {
	rate := s.Cfg.PPhFinalRate
	if rate <= 0 {
		rate = 0.005
	}
	threshold := s.Cfg.PPhFinalThreshold
	if threshold <= 0 {
		threshold = 500000000
	}
	if annualOmzet < 0 {
		annualOmzet = 0
	}

	taxable := annualOmzet
	if isOrangPribadi {
		if annualOmzet <= threshold {
			taxable = 0
		} else {
			taxable = annualOmzet - threshold
		}
	}
	estimated := int64(math.Round(float64(taxable) * rate))

	return PPhEstimate{
		AnnualOmzet:     annualOmzet,
		Threshold:       threshold,
		Rate:            rate,
		RatePercent:     fmt.Sprintf("%.1f%%", rate*100),
		IsOrangPribadi:  isOrangPribadi,
		TaxableOmzet:    taxable,
		EstimatedPPh:    estimated,
		DisclaimerLabel: "Estimasi, mohon dicek kembali",
	}
}

func computeLedgerSummary(mutations []BookkeepingMutation, sales []BookkeepingSale) LedgerSummary {
	var sum LedgerSummary
	sum.MutationCount = len(mutations)
	sum.TransactionCount = len(sales)

	for _, s := range sales {
		sum.TotalRevenue += s.Amount
		sum.TotalExpenses += s.Fee
		switch s.MatchStatus {
		case MatchMatched:
			sum.MatchedCount++
		case MatchMismatch:
			sum.MismatchCount++
			sum.MismatchAmount += s.Fee
		default:
			sum.Uncategorized++
		}
	}
	for _, m := range mutations {
		if m.Direction == "out" {
			sum.TotalExpenses += m.Amount
		}
		if m.MatchStatus == MatchUncategorized {
			sum.Uncategorized++
		} else if m.MatchStatus == MatchMismatch {
			sum.MismatchCount++
		}
	}
	sum.EstimatedProfit = sum.TotalRevenue - sum.TotalExpenses
	return sum
}

func parseCSVRows(raw string) ([][]string, error) {
	text := strings.TrimSpace(strings.TrimPrefix(raw, "\ufeff"))
	if text == "" {
		return nil, fmt.Errorf("%w: csv kosong", ErrInvalid)
	}
	reader := csv.NewReader(strings.NewReader(text))
	reader.FieldsPerRecord = -1
	reader.TrimLeadingSpace = true
	if strings.Count(firstLine(text), ";") > strings.Count(firstLine(text), ",") {
		reader.Comma = ';'
	}
	rows, err := reader.ReadAll()
	if err != nil {
		return nil, fmt.Errorf("%w: format csv tidak valid: %v", ErrInvalid, err)
	}
	return rows, nil
}

func parseAmount64(value string) int64 {
	clean := strings.TrimSpace(value)
	clean = strings.TrimPrefix(strings.ToLower(clean), "rp")
	clean = strings.ReplaceAll(clean, ".", "")
	clean = strings.ReplaceAll(clean, ",", "")
	clean = strings.ReplaceAll(clean, " ", "")
	if clean == "" {
		return 0
	}
	n, err := strconv.ParseInt(clean, 10, 64)
	if err != nil || n < 0 {
		return 0
	}
	return n
}

func (s *Service) ImportMutationsCSV(businessID int64, csvText string) ([]BookkeepingMutation, error) {
	if _, err := s.GetBusiness(businessID); err != nil {
		return nil, err
	}
	rows, err := parseCSVRows(csvText)
	if err != nil {
		return nil, err
	}
	ts := now()
	var inserted []BookkeepingMutation
	for i, row := range rows {
		if len(row) < 4 || strings.TrimSpace(row[0]) == "" {
			continue
		}
		if i == 0 && (strings.Contains(strings.ToLower(row[0]), "tanggal") || strings.Contains(strings.ToLower(row[0]), "date")) {
			continue
		}
		txDate := strings.TrimSpace(row[0])
		desc := strings.TrimSpace(row[1])
		ref := strings.ToUpper(strings.TrimSpace(row[2]))
		amount := parseAmount64(row[3])
		dir := "in"
		if len(row) > 4 && strings.EqualFold(strings.TrimSpace(row[4]), "out") {
			dir = "out"
		}
		channel := "bank"
		if len(row) > 5 && strings.TrimSpace(row[5]) != "" {
			channel = strings.ToLower(strings.TrimSpace(row[5]))
		}
		res, err := s.Store.DB.Exec(`INSERT INTO bookkeeping_mutations
			(business_id, tx_date, description, reference, amount, direction, channel, match_status, created_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			businessID, txDate, desc, ref, amount, dir, channel, MatchUncategorized, ts)
		if err != nil {
			return inserted, err
		}
		id, _ := res.LastInsertId()
		inserted = append(inserted, BookkeepingMutation{
			ID: id, BusinessID: businessID, TxDate: txDate, Description: desc,
			Reference: ref, Amount: amount, Direction: dir, Channel: channel,
			MatchStatus: MatchUncategorized, CreatedAt: ts,
		})
	}
	if len(inserted) == 0 {
		return nil, fmt.Errorf("%w: tidak ada baris mutasi yang valid (butuh minimal tanggal,keterangan,referensi,nominal)", ErrInvalid)
	}
	return inserted, nil
}

func (s *Service) ImportSalesCSV(businessID int64, csvText string) ([]BookkeepingSale, error) {
	if _, err := s.GetBusiness(businessID); err != nil {
		return nil, err
	}
	rows, err := parseCSVRows(csvText)
	if err != nil {
		return nil, err
	}
	products, _ := s.ListProducts(businessID)
	prodByName := map[string]int64{}
	for _, p := range products {
		prodByName[strings.ToLower(strings.TrimSpace(p.Name))] = p.ID
	}

	ts := now()
	var inserted []BookkeepingSale
	for i, row := range rows {
		if len(row) < 5 || strings.TrimSpace(row[0]) == "" {
			continue
		}
		if i == 0 && (strings.Contains(strings.ToLower(row[0]), "tanggal") || strings.Contains(strings.ToLower(row[0]), "date")) {
			continue
		}
		txDate := strings.TrimSpace(row[0])
		ref := strings.ToUpper(strings.TrimSpace(row[1]))
		itemName := strings.TrimSpace(row[2])
		qty, _ := strconv.Atoi(strings.TrimSpace(row[3]))
		if qty <= 0 {
			qty = 1
		}
		amount := parseAmount64(row[4])
		var fee int64
		if len(row) > 5 {
			fee = parseAmount64(row[5])
		}
		net := amount - fee
		if net < 0 {
			net = 0
		}
		channel := "pos"
		if len(row) > 6 && strings.TrimSpace(row[6]) != "" {
			channel = strings.ToLower(strings.TrimSpace(row[6]))
		}
		pid := prodByName[strings.ToLower(itemName)]

		res, err := s.Store.DB.Exec(`INSERT INTO bookkeeping_sales
			(business_id, tx_date, reference, item_name, product_id, qty, amount, fee, net_amount, channel, match_status, created_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			businessID, txDate, ref, itemName, pid, qty, amount, fee, net, channel, MatchUncategorized, ts)
		if err != nil {
			return inserted, err
		}
		id, _ := res.LastInsertId()
		inserted = append(inserted, BookkeepingSale{
			ID: id, BusinessID: businessID, TxDate: txDate, Reference: ref,
			ItemName: itemName, ProductID: pid, Qty: qty, Amount: amount,
			Fee: fee, NetAmount: net, Channel: channel, MatchStatus: MatchUncategorized, CreatedAt: ts,
		})
	}
	if len(inserted) == 0 {
		return nil, fmt.Errorf("%w: tidak ada baris penjualan yang valid (butuh minimal tanggal,referensi,produk,qty,nominal)", ErrInvalid)
	}
	return inserted, nil
}

// LoadDemoBookkeepingData mengisi data sintetis (berdasarkan menu usaha terkait) untuk mencoba alur agen.
func (s *Service) LoadDemoBookkeepingData(businessID int64) (BookkeepingState, error) {
	if _, err := s.GetBusiness(businessID); err != nil {
		return BookkeepingState{}, err
	}
	products, _ := s.ListProducts(businessID)
	item1, item2, item3 := "Produk Unggulan 1", "Produk Unggulan 2", "Paket Hemat"
	if len(products) > 0 {
		item1 = products[0].Name
	}
	if len(products) > 1 {
		item2 = products[1].Name
	}
	if len(products) > 2 {
		item3 = products[2].Name
	}

	mutCSV := "tanggal,keterangan,referensi,nominal,arah,kanal\n" +
		"2026-12-26,Settlement Shopee #SHP8821,SHP8821,2405000,in,shopee\n" +
		"2026-12-26,Settlement QRIS Harian,QRIS2612,1320000,in,qris\n" +
		"2026-12-26,Settlement Tokopedia #TKP8810,TKP8810,315000,in,tokopedia\n" +
		"2026-12-26,Potongan Admin Tokopedia,ADM8810,45000,out,tokopedia\n" +
		"2026-12-26,Settlement QRIS Sore,QRIS2613,1120000,in,qris"

	salesCSV := fmt.Sprintf("tanggal,referensi,produk,qty,nominal,biaya_admin,kanal\n"+
		"2026-12-26,SHP8821,%s,160,2450000,45000,shopee\n"+
		"2026-12-26,QRIS2612,%s,66,1320000,0,qris\n"+
		"2026-12-26,TKP8810,%s,30,360000,0,tokopedia\n"+
		"2026-12-26,QRIS2613,%s,25,1120000,0,qris", item1, item2, item3, item1)

	if _, err := s.ImportMutationsCSV(businessID, mutCSV); err != nil {
		return BookkeepingState{}, err
	}
	if _, err := s.ImportSalesCSV(businessID, salesCSV); err != nil {
		return BookkeepingState{}, err
	}
	return s.BookkeepingState(businessID)
}

// ReconcileBookkeeping mencocokkan mutasi bank vs data penjualan secara deterministik (tanpa LLM).
func (s *Service) ReconcileBookkeeping(businessID int64) (matched, mismatch, uncategorized int, err error) {
	mutations, err := s.listMutations(businessID)
	if err != nil {
		return 0, 0, 0, err
	}
	sales, err := s.listSales(businessID)
	if err != nil {
		return 0, 0, 0, err
	}

	usedSales := map[int64]bool{}
	usedMutations := map[int64]bool{}

	// Reset status terlebih dahulu sebelum pencocokan ulang.
	_, _ = s.Store.DB.Exec(`UPDATE bookkeeping_mutations SET match_status = ?, matched_tx_id = 0, note = '' WHERE business_id = ?`, MatchUncategorized, businessID)
	_, _ = s.Store.DB.Exec(`UPDATE bookkeeping_sales SET match_status = ?, matched_mutation_id = 0 WHERE business_id = ?`, MatchUncategorized, businessID)

	// Pass 1: Referensi + nominal bersih cocok persis.
	for _, m := range mutations {
		if m.Direction != "in" || m.Reference == "" {
			continue
		}
		for _, sl := range sales {
			if usedSales[sl.ID] {
				continue
			}
			if strings.EqualFold(m.Reference, sl.Reference) && (m.Amount == sl.NetAmount || m.Amount == sl.Amount) {
				usedSales[sl.ID] = true
				usedMutations[m.ID] = true
				matched++
				_, _ = s.Store.DB.Exec(`UPDATE bookkeeping_mutations SET match_status = ?, matched_tx_id = ?, category = 'Penjualan', note = 'Cocok (referensi & nominal)' WHERE id = ?`, MatchMatched, sl.ID, m.ID)
				_, _ = s.Store.DB.Exec(`UPDATE bookkeeping_sales SET match_status = ?, matched_mutation_id = ?, category = 'Penjualan' WHERE id = ?`, MatchMatched, m.ID, sl.ID)
				break
			}
		}
	}

	// Pass 2: Tanggal + nominal sama persis (jika referensi tidak cocok/kosong).
	for _, m := range mutations {
		if usedMutations[m.ID] || m.Direction != "in" {
			continue
		}
		for _, sl := range sales {
			if usedSales[sl.ID] {
				continue
			}
			if m.TxDate == sl.TxDate && (m.Amount == sl.NetAmount || m.Amount == sl.Amount) {
				usedSales[sl.ID] = true
				usedMutations[m.ID] = true
				matched++
				_, _ = s.Store.DB.Exec(`UPDATE bookkeeping_mutations SET match_status = ?, matched_tx_id = ?, category = 'Penjualan', note = 'Cocok (tanggal & nominal)' WHERE id = ?`, MatchMatched, sl.ID, m.ID)
				_, _ = s.Store.DB.Exec(`UPDATE bookkeeping_sales SET match_status = ?, matched_mutation_id = ?, category = 'Penjualan' WHERE id = ?`, MatchMatched, m.ID, sl.ID)
				break
			}
		}
	}

	// Pass 3: Referensi sama namun nominal selisih -> MISMATCH.
	for _, m := range mutations {
		if usedMutations[m.ID] || m.Direction != "in" || m.Reference == "" {
			continue
		}
		for _, sl := range sales {
			if usedSales[sl.ID] {
				continue
			}
			if strings.EqualFold(m.Reference, sl.Reference) {
				diff := sl.Amount - m.Amount
				usedSales[sl.ID] = true
				usedMutations[m.ID] = true
				mismatch++
				note := fmt.Sprintf("Selisih Rp%d (penjualan Rp%d vs mutasi Rp%d)", diff, sl.Amount, m.Amount)
				_, _ = s.Store.DB.Exec(`UPDATE bookkeeping_mutations SET match_status = ?, matched_tx_id = ?, category = 'Selisih Rekonsiliasi', note = ? WHERE id = ?`, MatchMismatch, sl.ID, note, m.ID)
				_, _ = s.Store.DB.Exec(`UPDATE bookkeeping_sales SET match_status = ?, matched_mutation_id = ?, category = 'Selisih Rekonsiliasi' WHERE id = ?`, MatchMismatch, m.ID, sl.ID)
				break
			}
		}
	}

	for _, m := range mutations {
		if !usedMutations[m.ID] {
			uncategorized++
		}
	}
	return matched, mismatch, uncategorized, nil
}

// CategorizeUncategorized mengklasifikasikan mutasi yang belum terkategori berdasarkan kata kunci deskripsi.
func (s *Service) CategorizeUncategorized(businessID int64) (int, error) {
	mutations, err := s.listMutations(businessID)
	if err != nil {
		return 0, err
	}
	updated := 0
	for _, m := range mutations {
		if m.MatchStatus != MatchUncategorized && m.Category != "" {
			continue
		}
		lower := strings.ToLower(m.Description)
		cat := "Operasional Lainnya"
		switch {
		case strings.Contains(lower, "admin") || strings.Contains(lower, "potongan") || strings.Contains(lower, "biaya"):
			cat = "Biaya Layanan"
		case strings.Contains(lower, "bahan") || strings.Contains(lower, "belanja") || strings.Contains(lower, "stok"):
			cat = "Pembelian Bahan Baku"
		case m.Direction == "in":
			cat = "Penerimaan Lain"
		}
		if _, err := s.Store.DB.Exec(`UPDATE bookkeeping_mutations SET category = ? WHERE id = ?`, cat, m.ID); err != nil {
			return updated, err
		}
		updated++
	}
	return updated, nil
}

// BuildBalancedJournal membuat draf jurnal akuntansi double-entry yang WAJIB seimbang (totalDebit == totalCredit).
func (s *Service) BuildBalancedJournal(businessID int64, title, period string, lines []BookkeepingJournalLine) (BookkeepingJournal, error) {
	if _, err := s.GetBusiness(businessID); err != nil {
		return BookkeepingJournal{}, err
	}
	if len(lines) < 2 {
		return BookkeepingJournal{}, fmt.Errorf("%w: jurnal minimal memiliki 2 baris (debit & kredit)", ErrInvalid)
	}
	var totalDebit, totalCredit int64
	for _, line := range lines {
		if line.Debit < 0 || line.Credit < 0 {
			return BookkeepingJournal{}, fmt.Errorf("%w: nominal debit/kredit tidak boleh negatif", ErrInvalid)
		}
		if line.Debit == 0 && line.Credit == 0 {
			return BookkeepingJournal{}, fmt.Errorf("%w: setiap baris jurnal harus memiliki nilai debit atau kredit", ErrInvalid)
		}
		totalDebit += line.Debit
		totalCredit += line.Credit
	}
	if totalDebit == 0 || totalDebit != totalCredit {
		return BookkeepingJournal{}, fmt.Errorf("%w: jurnal tidak seimbang (debit %d != kredit %d)", ErrInvalid, totalDebit, totalCredit)
	}

	ts := now()
	if strings.TrimSpace(title) == "" {
		title = "Draf Jurnal Penjualan & Biaya"
	}
	if strings.TrimSpace(period) == "" {
		period = thisMonth()
	}

	res, err := s.Store.DB.Exec(`INSERT INTO bookkeeping_journals
		(business_id, title, period_label, status, total_debit, total_credit, created_at, updated_at)
		VALUES (?, ?, ?, 'draft', ?, ?, ?, ?)`,
		businessID, title, period, totalDebit, totalCredit, ts, ts)
	if err != nil {
		return BookkeepingJournal{}, err
	}
	jid, _ := res.LastInsertId()
	for _, line := range lines {
		if _, err := s.Store.DB.Exec(`INSERT INTO bookkeeping_journal_lines
			(journal_id, account_code, account_name, description, debit, credit) VALUES (?, ?, ?, ?, ?, ?)`,
			jid, line.AccountCode, line.AccountName, line.Description, line.Debit, line.Credit); err != nil {
			return BookkeepingJournal{}, err
		}
	}
	_, _ = s.Store.DB.Exec(`INSERT INTO bookkeeping_journal_logs (journal_id, actor, from_status, to_status, note, created_at)
		VALUES (?, 'agen-pembukuan', '', 'draft', 'disusun otomatis oleh agen (menunggu persetujuan pemilik)', ?)`, jid, ts)

	return s.GetJournal(jid)
}

func (s *Service) UpdateDraftJournal(businessID, journalID int64, title string, lines []BookkeepingJournalLine) (BookkeepingJournal, error) {
	j, err := s.GetJournal(journalID)
	if err != nil {
		return BookkeepingJournal{}, err
	}
	if j.BusinessID != businessID {
		return BookkeepingJournal{}, ErrNotFound
	}
	if j.Status != "draft" {
		return BookkeepingJournal{}, fmt.Errorf("%w: hanya jurnal berstatus draft yang bisa diubah", ErrInvalid)
	}
	if strings.TrimSpace(title) == "" {
		title = j.Title
	}
	if len(lines) > 0 {
		var td, tc int64
		for _, l := range lines {
			td += l.Debit
			tc += l.Credit
		}
		if td == 0 || td != tc {
			return BookkeepingJournal{}, fmt.Errorf("%w: jurnal tidak seimbang (debit %d != kredit %d)", ErrInvalid, td, tc)
		}
		_, _ = s.Store.DB.Exec(`DELETE FROM bookkeeping_journal_lines WHERE journal_id = ?`, journalID)
		for _, l := range lines {
			_, _ = s.Store.DB.Exec(`INSERT INTO bookkeeping_journal_lines
				(journal_id, account_code, account_name, description, debit, credit) VALUES (?, ?, ?, ?, ?, ?)`,
				journalID, l.AccountCode, l.AccountName, l.Description, l.Debit, l.Credit)
		}
		_, _ = s.Store.DB.Exec(`UPDATE bookkeeping_journals SET title = ?, total_debit = ?, total_credit = ?, updated_at = ? WHERE id = ?`,
			title, td, tc, now(), journalID)
	} else {
		_, _ = s.Store.DB.Exec(`UPDATE bookkeeping_journals SET title = ?, updated_at = ? WHERE id = ?`, title, now(), journalID)
	}
	return s.GetJournal(journalID)
}

func (s *Service) ApproveJournal(businessID, journalID int64, actor, note string) (BookkeepingJournal, error) {
	j, err := s.GetJournal(journalID)
	if err != nil {
		return BookkeepingJournal{}, err
	}
	if j.BusinessID != businessID {
		return BookkeepingJournal{}, ErrNotFound
	}
	if j.Status != "draft" {
		return BookkeepingJournal{}, fmt.Errorf("%w: jurnal berstatus %s tidak bisa dikunci", ErrInvalid, j.Status)
	}
	if j.TotalDebit == 0 || j.TotalDebit != j.TotalCredit {
		return BookkeepingJournal{}, fmt.Errorf("%w: jurnal tidak seimbang, gagal dikunci", ErrInvalid)
	}
	ts := now()
	if _, err := s.Store.DB.Exec(`UPDATE bookkeeping_journals SET status = 'locked', approved_by = ?, approved_at = ?, updated_at = ? WHERE id = ?`,
		actorOr(actor), ts, ts, journalID); err != nil {
		return BookkeepingJournal{}, err
	}
	_, _ = s.Store.DB.Exec(`INSERT INTO bookkeeping_journal_logs (journal_id, actor, from_status, to_status, note, created_at)
		VALUES (?, ?, 'draft', 'locked', ?, ?)`, journalID, actorOr(actor), strings.TrimSpace(note), ts)
	return s.GetJournal(journalID)
}

func (s *Service) RejectJournal(businessID, journalID int64, actor, note string) (BookkeepingJournal, error) {
	j, err := s.GetJournal(journalID)
	if err != nil {
		return BookkeepingJournal{}, err
	}
	if j.BusinessID != businessID {
		return BookkeepingJournal{}, ErrNotFound
	}
	if j.Status != "draft" {
		return BookkeepingJournal{}, fmt.Errorf("%w: hanya jurnal draft yang bisa ditolak", ErrInvalid)
	}
	ts := now()
	if _, err := s.Store.DB.Exec(`UPDATE bookkeeping_journals SET status = 'rejected', rejection_note = ?, updated_at = ? WHERE id = ?`,
		strings.TrimSpace(note), ts, journalID); err != nil {
		return BookkeepingJournal{}, err
	}
	_, _ = s.Store.DB.Exec(`INSERT INTO bookkeeping_journal_logs (journal_id, actor, from_status, to_status, note, created_at)
		VALUES (?, ?, 'draft', 'rejected', ?, ?)`, journalID, actorOr(actor), strings.TrimSpace(note), ts)
	return s.GetJournal(journalID)
}

func (s *Service) ListJournalLogs(businessID, journalID int64) ([]BookkeepingJournalLog, error) {
	j, err := s.GetJournal(journalID)
	if err != nil {
		return nil, err
	}
	if j.BusinessID != businessID {
		return nil, ErrNotFound
	}
	rows, err := s.Store.DB.Query(`SELECT id, journal_id, actor, from_status, to_status, note, created_at
		FROM bookkeeping_journal_logs WHERE journal_id = ? ORDER BY id`, journalID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []BookkeepingJournalLog{}
	for rows.Next() {
		var l BookkeepingJournalLog
		if err := rows.Scan(&l.ID, &l.JournalID, &l.Actor, &l.FromStatus, &l.ToStatus, &l.Note, &l.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, l)
	}
	return out, rows.Err()
}

// ---------- Agen Pembukuan (Tool Calling) ----------

func (s *Service) recordAgentLog(businessID int64, tool, status, summary string) {
	_, _ = s.Store.DB.Exec(`INSERT INTO bookkeeping_agent_logs (business_id, tool_name, status, summary, created_at)
		VALUES (?, ?, ?, ?, ?)`, businessID, tool, status, truncate(summary, 240), now())
}

// RunBookkeepingAgent menjalankan agen pembukuan dengan arsitektur tool calling.
// Di mode live (jika ada provider & key aktif), LLM memanggil tool secara bertahap;
// di mode mock (atau fallback saat live gagal), urutan rencana tool dijalankan deterministik.
func (s *Service) RunBookkeepingAgent(ctx context.Context, businessID int64) (BookkeepingState, error) {
	if _, err := s.GetBusiness(businessID); err != nil {
		return BookkeepingState{}, err
	}
	paused, _ := s.ensureBookkeepingSettings(businessID)
	if paused {
		return BookkeepingState{}, fmt.Errorf("%w: agen pembukuan sedang dijeda; klik Lanjutkan Agen terlebih dahulu", ErrInvalid)
	}

	mutations, err := s.listMutations(businessID)
	if err != nil {
		return BookkeepingState{}, err
	}
	sales, err := s.listSales(businessID)
	if err != nil {
		return BookkeepingState{}, err
	}
	if len(mutations) == 0 && len(sales) == 0 {
		return BookkeepingState{}, fmt.Errorf("%w: belum ada data mutasi atau penjualan; upload CSV atau muat data demo dulu", ErrInvalid)
	}

	// Coba tool calling live jika AI_MODE=live dan ada API key.
	if s.AI.Mode() == "live" {
		if cands := s.AI.candidates("WEEKLY_CALENDAR"); len(cands) > 0 {
			if err := s.runLiveAgentTools(ctx, businessID, cands[0]); err == nil {
				return s.BookkeepingState(businessID)
			} else if !s.Cfg.AllowMock {
				s.recordAgentLog(businessID, "agent_run", "error", err.Error())
				return BookkeepingState{}, err
			}
		}
	}

	// Mode simulasi / fallback: jalankan seluruh rencana tool secara deterministik.
	for _, toolName := range BookkeepingAgentTools() {
		if _, err := s.executeBookkeepingTool(businessID, toolName, true); err != nil {
			s.recordAgentLog(businessID, toolName, "error", err.Error())
			return BookkeepingState{}, err
		}
	}
	return s.BookkeepingState(businessID)
}

func (s *Service) executeBookkeepingTool(businessID int64, toolName string, isSim bool) (string, error) {
	suffix := ""
	if isSim {
		suffix = " (simulasi)"
	}

	switch toolName {
	case "baca_mutasi":
		muts, err := s.listMutations(businessID)
		if err != nil {
			return "", err
		}
		sales, err := s.listSales(businessID)
		if err != nil {
			return "", err
		}
		msg := fmt.Sprintf("%d mutasi bank & %d baris penjualan dibaca%s", len(muts), len(sales), suffix)
		s.recordAgentLog(businessID, "baca_mutasi", "ok", msg)
		return msg, nil

	case "cocokkan_transaksi":
		m, mis, uncat, err := s.ReconcileBookkeeping(businessID)
		if err != nil {
			return "", err
		}
		msg := fmt.Sprintf("%d cocok, %d selisih, %d belum terkategori%s", m, mis, uncat, suffix)
		s.recordAgentLog(businessID, "cocokkan_transaksi", "ok", msg)
		return msg, nil

	case "kategorikan":
		n, err := s.CategorizeUncategorized(businessID)
		if err != nil {
			return "", err
		}
		msg := fmt.Sprintf("%d mutasi dikategorikan otomatis%s", n, suffix)
		s.recordAgentLog(businessID, "kategorikan", "ok", msg)
		return msg, nil

	case "susun_jurnal":
		muts, err := s.listMutations(businessID)
		if err != nil {
			return "", err
		}
		sales, err := s.listSales(businessID)
		if err != nil {
			return "", err
		}
		var totalSales, totalFee, totalBankIn, totalOut int64
		for _, sl := range sales {
			totalSales += sl.Amount
			totalFee += sl.Fee
		}
		for _, m := range muts {
			if m.Direction == "in" {
				totalBankIn += m.Amount
			} else {
				totalOut += m.Amount
			}
		}
		totalBiaya := totalFee + totalOut
		if totalSales == 0 {
			totalSales = totalBankIn
		}
		// Susun baris jurnal seimbang: Debit Kas + Debit Biaya/Potongan = Kredit Penjualan + Kredit Selisih/Utang.
		lines := []BookkeepingJournalLine{}
		if totalBankIn > 0 {
			lines = append(lines, BookkeepingJournalLine{
				AccountCode: "1101", AccountName: "Kas & Bank",
				Description: "Penerimaan settlement penjualan", Debit: totalBankIn,
			})
		}
		if totalBiaya > 0 {
			lines = append(lines, BookkeepingJournalLine{
				AccountCode: "5102", AccountName: "Biaya Layanan & Potongan",
				Description: "Potongan admin marketplace & biaya", Debit: totalBiaya,
			})
		}
		totalDebit := totalBankIn + totalBiaya
		if totalDebit == 0 {
			msg := "Belum ada nominal transaksi untuk disusun menjadi jurnal"
			s.recordAgentLog(businessID, "susun_jurnal", "ok", msg)
			return msg, nil
		}
		if totalSales > 0 && totalSales <= totalDebit {
			lines = append(lines, BookkeepingJournalLine{
				AccountCode: "4101", AccountName: "Pendapatan Penjualan",
				Description: "Total omzet penjualan tercatat", Credit: totalSales,
			})
			if diff := totalDebit - totalSales; diff > 0 {
				lines = append(lines, BookkeepingJournalLine{
					AccountCode: "2109", AccountName: "Selisih Rekonsiliasi / Penyesuaian",
					Description: "Penyeimbang mutasi masuk vs penjualan", Credit: diff,
				})
			}
		} else {
			lines = append(lines, BookkeepingJournalLine{
				AccountCode: "4101", AccountName: "Pendapatan Penjualan",
				Description: "Total omzet penjualan tercatat", Credit: totalDebit,
			})
		}
		if totalDebit > totalSales+totalBiaya {
			// Tidak mungkin karena totalDebit = totalBankIn + totalBiaya, cukup pastikan seimbang
		}

		// Hapus draf jurnal lama milik agen sebelum menyusun draf terbaru agar tidak menumpuk duplikat.
		_, _ = s.Store.DB.Exec(`DELETE FROM bookkeeping_journals WHERE business_id = ? AND status = 'draft'`, businessID)
		j, err := s.BuildBalancedJournal(businessID, "Draf Jurnal Harian "+time.Now().In(jakartaZone()).Format("02 Jan 2006"), thisMonth(), lines)
		if err != nil {
			return "", err
		}
		msg := fmt.Sprintf("Draf jurnal #%d seimbang (Rp%d) menunggu persetujuan pemilik%s", j.ID, j.TotalDebit, suffix)
		s.recordAgentLog(businessID, "susun_jurnal", "ok", msg)
		return msg, nil

	case "rekomendasi_promosi":
		sales, err := s.listSales(businessID)
		if err != nil {
			return "", err
		}
		rec := s.computeTopRecommendation(businessID, sales)
		if rec == nil {
			msg := "Belum ada data penjualan untuk rekomendasi promosi"
			s.recordAgentLog(businessID, "rekomendasi_promosi", "ok", msg)
			return msg, nil
		}
		msg := fmt.Sprintf("Produk prioritas: %s (%d terjual)%s", rec.ItemName, rec.Qty, suffix)
		s.recordAgentLog(businessID, "rekomendasi_promosi", "ok", msg)
		return msg, nil

	default:
		return "", fmt.Errorf("%w: tool tidak diizinkan (%s)", ErrInvalid, toolName)
	}
}

// runLiveAgentTools memanggil LLM /chat/completions dengan OpenAI function calling.
func (s *Service) runLiveAgentTools(ctx context.Context, businessID int64, cand aiCandidate) error {
	plain, err := aivault.Open(s.AI.key(), cand.key.Enc)
	if err != nil {
		return err
	}
	base := strings.TrimRight(strings.TrimSpace(cand.provider.BaseURL), "/")
	if base == "" {
		base = "https://generativelanguage.googleapis.com/v1beta/openai"
	}
	model := cand.model
	if model == "" {
		model = "gemini-2.0-flash"
	}

	toolDefs := []map[string]any{}
	for _, name := range BookkeepingAgentTools() {
		toolDefs = append(toolDefs, map[string]any{
			"type": "function",
			"function": map[string]any{
				"name":        name,
				"description": "Jalankan langkah pembukuan UMKM: " + name,
				"parameters":  map[string]any{"type": "object", "properties": map[string]any{}},
			},
		})
	}

	messages := []map[string]any{
		{
			"role":    "system",
			"content": "Kamu adalah Agen Pembukuan Sellora. Susun rencana dan panggil semua tool secara berurutan: baca_mutasi, cocokkan_transaksi, kategorikan, susun_jurnal, rekomendasi_promosi. Jangan pernah menyetujui atau mengunci jurnal.",
		},
		{
			"role":    "user",
			"content": fmt.Sprintf("Proses pembukuan untuk bisnis #%d sekarang.", businessID),
		},
	}

	client := &http.Client{Timeout: 30 * time.Second}
	called := map[string]bool{}
	for step := 0; step < 8; step++ {
		payload := map[string]any{
			"model":       model,
			"messages":    messages,
			"tools":       toolDefs,
			"tool_choice": "auto",
		}
		raw, err := json.Marshal(payload)
		if err != nil {
			return err
		}
		req, err := http.NewRequestWithContext(ctx, http.MethodPost, base+"/chat/completions", bytes.NewReader(raw))
		if err != nil {
			return err
		}
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Authorization", "Bearer "+plain)

		resp, err := client.Do(req)
		if err != nil {
			return err
		}
		bodyBytes, _ := io.ReadAll(io.LimitReader(resp.Body, 2<<20))
		resp.Body.Close()
		if resp.StatusCode >= 300 {
			return fmt.Errorf("LLM tool call HTTP %d", resp.StatusCode)
		}

		var parsed struct {
			Choices []struct {
				Message struct {
					Role      string `json:"role"`
					Content   string `json:"content"`
					ToolCalls []struct {
						ID       string `json:"id"`
						Function struct {
							Name string `json:"name"`
						} `json:"function"`
					} `json:"tool_calls"`
				} `json:"message"`
			} `json:"choices"`
		}
		if err := json.Unmarshal(bodyBytes, &parsed); err != nil || len(parsed.Choices) == 0 {
			return errors.New("respons tool call tidak valid")
		}

		msg := parsed.Choices[0].Message
		if len(msg.ToolCalls) == 0 {
			break
		}
		messages = append(messages, map[string]any{
			"role":       "assistant",
			"content":    msg.Content,
			"tool_calls": msg.ToolCalls,
		})
		for _, tc := range msg.ToolCalls {
			out, execErr := s.executeBookkeepingTool(businessID, tc.Function.Name, false)
			if execErr != nil {
				out = execErr.Error()
			} else {
				called[tc.Function.Name] = true
			}
			messages = append(messages, map[string]any{
				"role":         "tool",
				"tool_call_id": tc.ID,
				"content":      out,
			})
		}
	}

	// Pastikan seluruh langkah inti selesai jika model berhenti lebih cepat.
	for _, toolName := range BookkeepingAgentTools() {
		if !called[toolName] {
			if _, err := s.executeBookkeepingTool(businessID, toolName, false); err != nil {
				return err
			}
		}
	}
	return nil
}

func (s *Service) computeTopRecommendation(businessID int64, sales []BookkeepingSale) *PromoRecommendation {
	if len(sales) == 0 {
		return nil
	}
	type agg struct {
		itemName  string
		productID int64
		qty       int
		revenue   int64
	}
	byItem := map[string]*agg{}
	for _, sl := range sales {
		key := strings.ToLower(strings.TrimSpace(sl.ItemName))
		if key == "" {
			continue
		}
		entry, ok := byItem[key]
		if !ok {
			entry = &agg{itemName: sl.ItemName, productID: sl.ProductID}
			byItem[key] = entry
		}
		entry.qty += sl.Qty
		entry.revenue += sl.Amount
		if entry.productID == 0 && sl.ProductID > 0 {
			entry.productID = sl.ProductID
		}
	}
	var list []*agg
	for _, a := range byItem {
		list = append(list, a)
	}
	if len(list) == 0 {
		return nil
	}
	sort.Slice(list, func(i, j int) bool {
		if list[i].revenue != list[j].revenue {
			return list[i].revenue > list[j].revenue
		}
		return list[i].qty > list[j].qty
	})
	best := list[0]
	var prod *models.Product
	if best.productID > 0 {
		if p, err := s.GetProduct(best.productID); err == nil {
			prod = &p
		}
	}
	if prod == nil {
		if allProds, err := s.ListProducts(businessID); err == nil && len(allProds) > 0 {
			for i := range allProds {
				if strings.EqualFold(allProds[i].Name, best.itemName) {
					prod = &allProds[i]
					break
				}
			}
			if prod == nil {
				prod = &allProds[0]
			}
		}
	}
	var pid int64
	if prod != nil {
		pid = prod.ID
	}
	return &PromoRecommendation{
		ProductID: pid,
		ItemName:  best.itemName,
		Qty:       best.qty,
		Revenue:   best.revenue,
		Reason:    fmt.Sprintf("Penjualan tertinggi tercatat (%d porsi/unit senilai %s). Cocok langsung dibuatkan konten promosi.", best.qty, rupiahText(int(best.revenue))),
		Product:   prod,
	}
}

// ---------- DB Queries ----------

func (s *Service) listMutations(businessID int64) ([]BookkeepingMutation, error) {
	rows, err := s.Store.DB.Query(`SELECT id, business_id, tx_date, description, reference, amount, direction, channel,
		match_status, matched_tx_id, category, note, created_at
		FROM bookkeeping_mutations WHERE business_id = ? ORDER BY id DESC`, businessID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []BookkeepingMutation{}
	for rows.Next() {
		var m BookkeepingMutation
		if err := rows.Scan(&m.ID, &m.BusinessID, &m.TxDate, &m.Description, &m.Reference, &m.Amount,
			&m.Direction, &m.Channel, &m.MatchStatus, &m.MatchedTxID, &m.Category, &m.Note, &m.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, m)
	}
	return out, rows.Err()
}

func (s *Service) listSales(businessID int64) ([]BookkeepingSale, error) {
	rows, err := s.Store.DB.Query(`SELECT id, business_id, tx_date, reference, item_name, product_id, qty, amount, fee,
		net_amount, channel, match_status, matched_mutation_id, category, created_at
		FROM bookkeeping_sales WHERE business_id = ? ORDER BY id DESC`, businessID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []BookkeepingSale{}
	for rows.Next() {
		var sl BookkeepingSale
		if err := rows.Scan(&sl.ID, &sl.BusinessID, &sl.TxDate, &sl.Reference, &sl.ItemName, &sl.ProductID,
			&sl.Qty, &sl.Amount, &sl.Fee, &sl.NetAmount, &sl.Channel, &sl.MatchStatus, &sl.MatchedMutationID,
			&sl.Category, &sl.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, sl)
	}
	return out, rows.Err()
}

func (s *Service) GetJournal(journalID int64) (BookkeepingJournal, error) {
	var j BookkeepingJournal
	err := s.Store.DB.QueryRow(`SELECT id, business_id, title, period_label, status, total_debit, total_credit,
		approved_by, approved_at, rejection_note, created_at, updated_at
		FROM bookkeeping_journals WHERE id = ?`, journalID).
		Scan(&j.ID, &j.BusinessID, &j.Title, &j.PeriodLabel, &j.Status, &j.TotalDebit, &j.TotalCredit,
			&j.ApprovedBy, &j.ApprovedAt, &j.RejectionNote, &j.CreatedAt, &j.UpdatedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return BookkeepingJournal{}, ErrNotFound
	}
	if err != nil {
		return BookkeepingJournal{}, err
	}
	lines, err := s.listJournalLines(j.ID)
	if err != nil {
		return BookkeepingJournal{}, err
	}
	j.Lines = lines
	j.EntryCount = len(lines)
	return j, nil
}

func (s *Service) listJournalLines(journalID int64) ([]BookkeepingJournalLine, error) {
	rows, err := s.Store.DB.Query(`SELECT id, journal_id, account_code, account_name, description, debit, credit
		FROM bookkeeping_journal_lines WHERE journal_id = ? ORDER BY id`, journalID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []BookkeepingJournalLine{}
	for rows.Next() {
		var l BookkeepingJournalLine
		if err := rows.Scan(&l.ID, &l.JournalID, &l.AccountCode, &l.AccountName, &l.Description, &l.Debit, &l.Credit); err != nil {
			return nil, err
		}
		out = append(out, l)
	}
	return out, rows.Err()
}

func (s *Service) listJournals(businessID int64) ([]BookkeepingJournal, error) {
	rows, err := s.Store.DB.Query(`SELECT id, business_id, title, period_label, status, total_debit, total_credit,
		approved_by, approved_at, rejection_note, created_at, updated_at
		FROM bookkeeping_journals WHERE business_id = ? ORDER BY id DESC`, businessID)
	if err != nil {
		return nil, err
	}
	var out []BookkeepingJournal
	for rows.Next() {
		var j BookkeepingJournal
		if err := rows.Scan(&j.ID, &j.BusinessID, &j.Title, &j.PeriodLabel, &j.Status, &j.TotalDebit, &j.TotalCredit,
			&j.ApprovedBy, &j.ApprovedAt, &j.RejectionNote, &j.CreatedAt, &j.UpdatedAt); err != nil {
			rows.Close()
			return nil, err
		}
		out = append(out, j)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return nil, err
	}
	for i := range out {
		lines, err := s.listJournalLines(out[i].ID)
		if err != nil {
			return nil, err
		}
		out[i].Lines = lines
		out[i].EntryCount = len(lines)
	}
	if out == nil {
		out = []BookkeepingJournal{}
	}
	return out, nil
}

func (s *Service) listAgentLogs(businessID int64, limit int) ([]BookkeepingAgentLog, error) {
	if limit <= 0 {
		limit = 20
	}
	rows, err := s.Store.DB.Query(`SELECT id, tool_name, status, summary, created_at
		FROM bookkeeping_agent_logs WHERE business_id = ? ORDER BY id DESC LIMIT ?`, businessID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []BookkeepingAgentLog{}
	for rows.Next() {
		var l BookkeepingAgentLog
		if err := rows.Scan(&l.ID, &l.Tool, &l.Status, &l.Summary, &l.CreatedAt); err != nil {
			return nil, err
		}
		if t, err := time.Parse(time.RFC3339, l.CreatedAt); err == nil {
			l.Time = t.In(jakartaZone()).Format("15:04")
		} else {
			l.Time = l.CreatedAt
		}
		out = append(out, l)
	}
	return out, rows.Err()
}
