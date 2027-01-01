package service

import (
	"database/sql"
	"errors"
	"fmt"
	"math/big"
	"strings"
)

type SubInput struct {
	RequestKey string `json:"request_key"`
	Reference  string `json:"reference"`
	Kind       string `json:"kind"`
	Date       string `json:"date"`
	Reason     string `json:"reason"`
	Party      string `json:"party"`
	RootID     int64  `json:"root_id"`
	ItemID     int64  `json:"item_id"`
	Quantity   int64  `json:"quantity"`
	Amount     int64  `json:"amount"`
	ReverseID  int64  `json:"reverse_id"`
	DebitID    int64  `json:"debit_account_id"`
	CreditID   int64  `json:"credit_account_id"`
}
type subPlan struct {
	SubInput
	Cost, AR, AP, Stock, Value, Returned int64
	Lines                                []JournalLine
}
type SubEvent struct {
	Reference string `json:"reference"`
	ID        int64  `json:"id"`
	JournalID int64  `json:"journal_id"`
	RootID    int64  `json:"root_id"`
	ReverseID int64  `json:"reverse_id"`
	ItemID    int64  `json:"item_id"`
	Kind      string `json:"kind"`
	Date      string `json:"date"`
	Party     string `json:"party"`
	Reason    string `json:"reason"`
	Quantity  int64  `json:"quantity"`
	Amount    int64  `json:"amount"`
	Cost      int64  `json:"cost"`
	Status    string `json:"status"`
}
type SubItem struct {
	ID       int64  `json:"id"`
	Name     string `json:"name"`
	Quantity int64  `json:"quantity"`
	Value    int64  `json:"value"`
}

func subInvalid(msg string) error { return fmt.Errorf("%w: %s", ErrInvalid, msg) }

// Rounded proportional allocation, using wide arithmetic for inventory values.
func proportion(value, part, whole int64) int64 {
	if whole <= 0 {
		return 0
	}
	n := new(big.Int).Mul(big.NewInt(value), big.NewInt(part))
	n.Add(n, big.NewInt(whole/2))
	return n.Quo(n, big.NewInt(whole)).Int64()
}
func stockBalance(tx *sql.Tx, bid, item int64) (q, v int64, err error) {
	err = tx.QueryRow(`SELECT coalesce(sum(e.stock_delta),0),coalesce(sum(e.value_delta),0)
 FROM subledger_postings p JOIN subledger_events e ON e.business_id=p.business_id AND e.id=p.event_id
 WHERE e.business_id=? AND e.item_id=?`, bid, item).Scan(&q, &v)
	return
}
func subEvent(tx *sql.Tx, bid, id int64) (e SubEvent, err error) {
	err = tx.QueryRow(`SELECT e.id,e.journal_id,coalesce(e.root_id,0),coalesce(e.reverse_id,0),coalesce(e.item_id,0),
 e.kind,j.entry_date,e.party,e.reason,e.quantity,e.amount,e.cost,j.status,t.reference
 FROM subledger_events e JOIN journal_entries j ON j.business_id=e.business_id AND j.id=e.journal_id
 JOIN financial_transactions t ON t.business_id=j.business_id AND t.id=j.transaction_id
 WHERE e.business_id=? AND e.id=?`, bid, id).Scan(&e.ID, &e.JournalID, &e.RootID, &e.ReverseID, &e.ItemID, &e.Kind, &e.Date, &e.Party, &e.Reason, &e.Quantity, &e.Amount, &e.Cost, &e.Status, &e.Reference)
	if errors.Is(err, sql.ErrNoRows) {
		err = ErrNotFound
	}
	return
}
func buildSubPlan(tx *sql.Tx, bid int64, in SubInput) (p subPlan, err error) {
	p.SubInput = in
	if err = validateDate(in.Date); err != nil {
		return
	}
	if err = openPeriod(tx, bid, in.Date); err != nil {
		return
	}
	if in.Amount < 0 || in.Amount > 1000000000000 || in.Quantity < 0 || in.Quantity > 1000000 {
		return p, subInvalid("nominal atau jumlah di luar batas")
	}
	accounts := map[string]int64{}
	rows, err := tx.Query(`SELECT code,id FROM accounting_accounts WHERE business_id=? AND active=1`, bid)
	if err != nil {
		return p, err
	}
	for rows.Next() {
		var code string
		var id int64
		if err = rows.Scan(&code, &id); err != nil {
			rows.Close()
			return
		}
		accounts[code] = id
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		return
	}
	add := func(code string, d, c int64) {
		if d != 0 || c != 0 {
			p.Lines = append(p.Lines, JournalLine{AccountID: accounts[code], Debit: d, Credit: c})
		}
	}
	pair := func(d, c string, n int64) { add(d, n, 0); add(c, 0, n) }
	if in.ItemID != 0 {
		var n int
		if err = tx.QueryRow(`SELECT count(*) FROM subledger_items WHERE business_id=? AND id=?`, bid, in.ItemID).Scan(&n); err != nil {
			return
		}
		if n == 0 {
			return p, ErrNotFound
		}
	}
	stockKind := in.Kind == "stock_in_cash" || in.Kind == "stock_in_credit" || in.Kind == "stock_sale_cash" || in.Kind == "stock_sale_credit" || in.Kind == "stock_adjust_in" || in.Kind == "stock_adjust_out"
	var root SubEvent
	if in.Kind == "receive" || in.Kind == "pay" || in.Kind == "sales_return" || in.Kind == "purchase_return" {
		root, err = subEvent(tx, bid, in.RootID)
		if err != nil {
			return
		}
		if root.Status != "locked" || root.RootID != 0 || root.ReverseID != 0 || in.Date < root.Date {
			return p, subInvalid("sumber harus transaksi terkunci dengan tanggal yang sesuai")
		}
		var reversed int
		if err = tx.QueryRow(`SELECT count(*) FROM subledger_postings p JOIN subledger_events e ON e.business_id=p.business_id AND e.id=p.event_id WHERE e.business_id=? AND e.reverse_id=?`, bid, root.ID).Scan(&reversed); err != nil {
			return
		}
		if reversed != 0 {
			return p, subInvalid("transaksi sumber sudah dibalik")
		}
		var ar, ap, ret, rqty int64
		err = tx.QueryRow(`SELECT coalesce(sum(e.ar_delta),0),coalesce(sum(e.ap_delta),0),coalesce(sum(e.return_delta),0),
   coalesce(sum(CASE WHEN e.kind IN ('sales_return','purchase_return') OR (e.kind='reverse' AND r.kind IN ('sales_return','purchase_return')) THEN e.quantity ELSE 0 END),0)
   FROM subledger_postings p JOIN subledger_events e ON e.business_id=p.business_id AND e.id=p.event_id
   LEFT JOIN subledger_events r ON r.business_id=e.business_id AND r.id=e.reverse_id
   WHERE e.business_id=? AND (e.id=? OR e.root_id=?)`, bid, root.ID, root.ID).Scan(&ar, &ap, &ret, &rqty)
		if err != nil {
			return
		}
		switch in.Kind {
		case "receive":
			if ar <= 0 || in.Amount <= 0 || in.Amount > ar {
				return p, subInvalid("pelunasan melebihi sisa piutang")
			}
			p.AR = -in.Amount
			pair("1101", "1201", in.Amount)
		case "pay":
			if ap <= 0 || in.Amount <= 0 || in.Amount > ap {
				return p, subInvalid("pelunasan melebihi sisa utang")
			}
			p.AP = -in.Amount
			pair("2101", "1101", in.Amount)
		default:
			sale := in.Kind == "sales_return"
			saleRoot := root.Kind == "receivable" || root.Kind == "stock_sale_cash" || root.Kind == "stock_sale_credit"
			purchaseRoot := root.Kind == "payable" || root.Kind == "stock_in_cash" || root.Kind == "stock_in_credit"
			if (sale && !saleRoot) || (!sale && !purchaseRoot) {
				return p, subInvalid("jenis retur tidak sesuai sumber")
			}
			p.ItemID = root.ItemID
			if root.ItemID != 0 {
				stockKind = true
				if in.Quantity <= 0 || rqty+in.Quantity > root.Quantity {
					return p, subInvalid("jumlah retur melebihi sumber")
				}
				p.Amount = proportion(root.Amount, rqty+in.Quantity, root.Quantity) - proportion(root.Amount, rqty, root.Quantity)
				p.Cost = proportion(root.Cost, rqty+in.Quantity, root.Quantity) - proportion(root.Cost, rqty, root.Quantity)
			} else if in.Quantity != 0 {
				return p, subInvalid("retur tanpa persediaan menggunakan nominal")
			}
			n := p.Amount
			if n <= 0 || ret+n > root.Amount {
				return p, subInvalid("nominal retur melebihi sumber")
			}
			p.Returned = n
			if sale {
				if root.Kind == "receivable" || root.Kind == "stock_sale_credit" {
					if n > ar {
						return p, subInvalid("piutang sudah dilunasi, koreksi pelunasan dahulu")
					}
					p.AR = -n
					pair("4101", "1201", n)
				} else {
					pair("4101", "1101", n)
				}
				if root.ItemID != 0 {
					p.Stock = in.Quantity
					p.Value = p.Cost
					pair("1301", "5101", p.Cost)
				}
			} else {
				credit := "6101"
				if root.ItemID != 0 {
					credit = "1301"
					p.Stock = -in.Quantity
					p.Value = -n
				}
				if root.Kind == "payable" || root.Kind == "stock_in_credit" {
					if n > ap {
						return p, subInvalid("utang sudah dilunasi, koreksi pelunasan dahulu")
					}
					p.AP = -n
					pair("2101", credit, n)
				} else {
					pair("1101", credit, n)
				}
			}
		}
	} else {
		switch in.Kind {
		case "receivable":
			if in.Amount <= 0 {
				return p, subInvalid("nominal wajib positif")
			}
			p.AR = in.Amount
			pair("1201", "4101", in.Amount)
		case "payable":
			if in.Amount <= 0 {
				return p, subInvalid("nominal wajib positif")
			}
			p.AP = in.Amount
			pair("6101", "2101", in.Amount)
		case "stock_in_cash", "stock_in_credit":
			if in.Amount <= 0 {
				return p, subInvalid("nominal wajib positif")
			}
			p.Stock = in.Quantity
			p.Value = in.Amount
			p.Cost = in.Amount
			if in.Kind == "stock_in_credit" {
				p.AP = in.Amount
				pair("1301", "2101", in.Amount)
			} else {
				pair("1301", "1101", in.Amount)
			}
		case "stock_sale_cash", "stock_sale_credit":
			if in.Amount <= 0 {
				return p, subInvalid("nominal wajib positif")
			}
			q, v, e := stockBalance(tx, bid, in.ItemID)
			if e != nil {
				return p, e
			}
			if in.Quantity <= 0 || in.Quantity > q {
				return p, subInvalid("stok tidak mencukupi")
			}
			p.Cost = proportion(v, in.Quantity, q)
			if p.Cost <= 0 {
				return p, subInvalid("nilai pokok persediaan tidak tersedia")
			}
			p.Stock = -in.Quantity
			p.Value = -p.Cost
			if in.Kind == "stock_sale_credit" {
				p.AR = in.Amount
				pair("1201", "4101", in.Amount)
			} else {
				pair("1101", "4101", in.Amount)
			}
			pair("5101", "1301", p.Cost)
		case "stock_adjust_in", "stock_adjust_out":
			if in.Quantity <= 0 {
				return p, subInvalid("jumlah wajib positif")
			}
			if in.Kind == "stock_adjust_in" {
				if in.Amount <= 0 {
					return p, subInvalid("nilai penyesuaian wajib positif")
				}
				p.Stock = in.Quantity
				p.Value = in.Amount
				pair("1301", "6199", in.Amount)
			} else {
				q, v, e := stockBalance(tx, bid, in.ItemID)
				if e != nil {
					return p, e
				}
				if in.Quantity > q {
					return p, subInvalid("stok tidak mencukupi")
				}
				p.Cost = proportion(v, in.Quantity, q)
				p.Amount = p.Cost
				p.Stock = -in.Quantity
				p.Value = -p.Cost
				pair("6199", "1301", p.Cost)
			}
		case "adjustment":
			var debit, credit string
			if err = tx.QueryRow(`SELECT code FROM accounting_accounts WHERE business_id=? AND id=? AND active=1`, bid, in.DebitID).Scan(&debit); err != nil {
				return p, subInvalid("akun debit tidak valid")
			}
			if err = tx.QueryRow(`SELECT code FROM accounting_accounts WHERE business_id=? AND id=? AND active=1`, bid, in.CreditID).Scan(&credit); err != nil {
				return p, subInvalid("akun kredit tidak valid")
			}
			for _, code := range []string{debit, credit} {
				if code == "1201" || code == "1301" || code == "2101" {
					return p, subInvalid("gunakan transaksi subbuku untuk akun kontrol")
				}
			}
			if debit == credit || in.Amount <= 0 {
				return p, subInvalid("akun dan nominal penyesuaian tidak valid")
			}
			pair(debit, credit, in.Amount)
		case "reverse":
			root, err = subEvent(tx, bid, in.ReverseID)
			if err != nil {
				return
			}
			if root.Status != "locked" || root.Kind == "reverse" || in.Date < root.Date {
				return p, subInvalid("sumber pembalikan tidak valid")
			}
			var latest int64
			if err = tx.QueryRow(`SELECT p.event_id FROM subledger_postings p
    JOIN subledger_events e ON e.business_id=p.business_id AND e.id=p.event_id
    WHERE p.business_id=? AND e.kind!='reverse' AND NOT EXISTS (
      SELECT 1 FROM subledger_postings rp JOIN subledger_events r ON r.business_id=rp.business_id AND r.id=rp.event_id
      WHERE rp.business_id=p.business_id AND r.reverse_id=e.id)
    ORDER BY p.id DESC LIMIT 1`, bid).Scan(&latest); err != nil {
				return
			}
			if latest != root.ID {
				return p, subInvalid("balikkan transaksi subbuku terbaru terlebih dahulu")
			}
			p.RootID = root.RootID
			if p.RootID == 0 {
				p.RootID = root.ID
			}
			p.ItemID = root.ItemID
			p.Amount = root.Amount
			p.Quantity = -root.Quantity
			p.Cost = -root.Cost
			err = tx.QueryRow(`SELECT -ar_delta,-ap_delta,-stock_delta,-value_delta,-return_delta FROM subledger_events WHERE business_id=? AND id=?`, bid, root.ID).Scan(&p.AR, &p.AP, &p.Stock, &p.Value, &p.Returned)
			if err != nil {
				return
			}
			rr, e := tx.Query(`SELECT account_id,credit,debit FROM journal_lines WHERE business_id=? AND journal_id=? ORDER BY id`, bid, root.JournalID)
			if e != nil {
				return p, e
			}
			for rr.Next() {
				var l JournalLine
				if e = rr.Scan(&l.AccountID, &l.Debit, &l.Credit); e != nil {
					rr.Close()
					return p, e
				}
				p.Lines = append(p.Lines, l)
			}
			e = rr.Err()
			rr.Close()
			if e != nil {
				return p, e
			}
		default:
			return p, subInvalid("jenis transaksi subbuku tidak dikenal")
		}
	}
	if stockKind && in.Kind != "sales_return" && in.Kind != "purchase_return" && (in.ItemID == 0 || in.Quantity <= 0) {
		return p, subInvalid("pilih barang dan jumlah")
	}
	if stockKind || (p.Kind == "reverse" && p.ItemID != 0) {
		var last string
		if err = tx.QueryRow(`SELECT coalesce(max(j.entry_date),'') FROM subledger_postings p JOIN subledger_events e ON e.business_id=p.business_id AND e.id=p.event_id JOIN journal_entries j ON j.business_id=e.business_id AND j.id=e.journal_id WHERE e.business_id=? AND e.item_id=? AND e.stock_delta!=0`, bid, p.ItemID).Scan(&last); err != nil {
			return
		}
		if in.Date < last {
			return p, subInvalid("tanggal persediaan tidak boleh mendahului mutasi terakhir")
		}
		q, v, e := stockBalance(tx, bid, p.ItemID)
		if e != nil {
			return p, e
		}
		if q+p.Stock < 0 || v+p.Value < 0 || (q+p.Stock == 0 && v+p.Value != 0) {
			return p, subInvalid("retur atau koreksi menyebabkan saldo persediaan tidak konsisten")
		}
	}
	if _, err = validateLines(tx, bid, p.Lines); err != nil {
		return
	}
	return
}

// Posting and journal locking share the caller's transaction. Rebuild the plan
// against current balances so competing drafts cannot overpay or oversell.
func postSubledger(tx *sql.Tx, bid, jid int64, lines []JournalLine) error {
	var id, root, reverse, item, qty, amount, cost, ar, ap, stock, value, returned int64
	var kind string
	err := tx.QueryRow(`SELECT id,kind,coalesce(root_id,0),coalesce(reverse_id,0),coalesce(item_id,0),quantity,amount,cost,ar_delta,ap_delta,stock_delta,value_delta,return_delta FROM subledger_events WHERE business_id=? AND journal_id=?`, bid, jid).
		Scan(&id, &kind, &root, &reverse, &item, &qty, &amount, &cost, &ar, &ap, &stock, &value, &returned)
	if errors.Is(err, sql.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	var date string
	if err = tx.QueryRow(`SELECT entry_date FROM journal_entries WHERE business_id=? AND id=?`, bid, jid).Scan(&date); err != nil {
		return err
	}
	in := SubInput{Kind: kind, Date: date, RootID: root, ReverseID: reverse, ItemID: item, Quantity: qty, Amount: amount}
	if kind == "reverse" {
		in.Quantity = 0
	}
	if kind == "adjustment" && len(lines) == 2 {
		in.DebitID = lines[0].AccountID
		in.CreditID = lines[1].AccountID
	}
	p, err := buildSubPlan(tx, bid, in)
	if err != nil {
		return err
	}
	if p.Cost != cost || p.AR != ar || p.AP != ap || p.Stock != stock || p.Value != value || p.Returned != returned || len(p.Lines) != len(lines) {
		return subInvalid("saldo berubah sejak draf dibuat; tolak dan buat transaksi baru")
	}
	for i, l := range lines {
		x := p.Lines[i]
		if l.AccountID != x.AccountID || l.Debit != x.Debit || l.Credit != x.Credit {
			return subInvalid("jurnal tidak sesuai sumber; buat draf baru")
		}
	}
	_, err = tx.Exec(`INSERT INTO subledger_postings(business_id,event_id) VALUES(?,?)`, bid, id)
	return err
}

func (s *Service) SubledgerState(bid int64) (map[string]any, error) {
	tx, err := s.Store.DB.Begin()
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	items := []SubItem{}
	rows, err := tx.Query(`SELECT id,name FROM subledger_items WHERE business_id=? ORDER BY name,id`, bid)
	if err != nil {
		return nil, err
	}
	for rows.Next() {
		var x SubItem
		if err = rows.Scan(&x.ID, &x.Name); err != nil {
			rows.Close()
			return nil, err
		}
		items = append(items, x)
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		return nil, err
	}
	for i := range items {
		items[i].Quantity, items[i].Value, err = stockBalance(tx, bid, items[i].ID)
		if err != nil {
			return nil, err
		}
	}
	events := []SubEvent{}
	rows, err = tx.Query(`SELECT id FROM subledger_events WHERE business_id=? ORDER BY id DESC`, bid)
	if err != nil {
		return nil, err
	}
	ids := []int64{}
	for rows.Next() {
		var id int64
		if err = rows.Scan(&id); err != nil {
			rows.Close()
			return nil, err
		}
		ids = append(ids, id)
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		return nil, err
	}
	for _, id := range ids {
		e, err := subEvent(tx, bid, id)
		if err != nil {
			return nil, err
		}
		events = append(events, e)
	}
	balances := []map[string]any{}
	for _, e := range events {
		if e.Status != "locked" || e.RootID != 0 || e.ReverseID != 0 {
			continue
		}
		var ar, ap, ret int64
		err = tx.QueryRow(`SELECT coalesce(sum(e.ar_delta),0),coalesce(sum(e.ap_delta),0),coalesce(sum(e.return_delta),0)
   FROM subledger_postings p JOIN subledger_events e ON e.business_id=p.business_id AND e.id=p.event_id
   WHERE e.business_id=? AND (e.id=? OR e.root_id=?)`, bid, e.ID, e.ID).Scan(&ar, &ap, &ret)
		if err != nil {
			return nil, err
		}
		balances = append(balances, map[string]any{"id": e.ID, "ar": ar, "ap": ap, "returned": ret, "kind": e.Kind, "party": e.Party, "reason": e.Reason})
	}
	periods := []map[string]any{}
	rows, err = tx.Query(`SELECT month,status FROM accounting_periods WHERE business_id=? ORDER BY month DESC`, bid)
	if err != nil {
		return nil, err
	}
	for rows.Next() {
		var month, status string
		if err = rows.Scan(&month, &status); err != nil {
			rows.Close()
			return nil, err
		}
		periods = append(periods, map[string]any{"month": month, "status": status})
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		return nil, err
	}
	var latest int64
	err = tx.QueryRow(`SELECT p.event_id FROM subledger_postings p JOIN subledger_events e ON e.business_id=p.business_id AND e.id=p.event_id
 WHERE p.business_id=? AND e.kind!='reverse' AND NOT EXISTS (
 SELECT 1 FROM subledger_postings rp JOIN subledger_events r ON r.business_id=rp.business_id AND r.id=rp.event_id
 WHERE rp.business_id=p.business_id AND r.reverse_id=e.id) ORDER BY p.id DESC LIMIT 1`, bid).Scan(&latest)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		return nil, err
	}
	var ar, ap, inventory int64
	err = tx.QueryRow(`SELECT coalesce(sum(e.ar_delta),0),coalesce(sum(e.ap_delta),0),coalesce(sum(e.value_delta),0)
 FROM subledger_postings p JOIN subledger_events e ON e.business_id=p.business_id AND e.id=p.event_id WHERE p.business_id=?`, bid).Scan(&ar, &ap, &inventory)
	if err != nil {
		return nil, err
	}
	controls := map[string]int64{"receivable": ar, "payable": ap, "inventory": inventory}
	ledger := map[string]int64{}
	rows, err = tx.Query(`SELECT a.code,coalesce(sum(CASE WHEN j.status='locked' THEN l.debit-l.credit ELSE 0 END),0)
 FROM accounting_accounts a LEFT JOIN journal_lines l ON l.business_id=a.business_id AND l.account_id=a.id
 LEFT JOIN journal_entries j ON j.business_id=l.business_id AND j.id=l.journal_id
 WHERE a.business_id=? AND a.code IN ('1201','1301','2101') GROUP BY a.code`, bid)
	if err != nil {
		return nil, err
	}
	for rows.Next() {
		var code string
		var n int64
		if err = rows.Scan(&code, &n); err != nil {
			rows.Close()
			return nil, err
		}
		ledger[code] = n
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		return nil, err
	}
	differences := map[string]int64{"receivable": ledger["1201"] - ar, "payable": -ledger["2101"] - ap, "inventory": ledger["1301"] - inventory}
	return map[string]any{"items": items, "events": events, "balances": balances, "periods": periods, "latest_reversible": latest, "controls": controls, "differences": differences}, nil
}

func (s *Service) CreateSubItem(bid int64, name string) (int64, error) {
	name = strings.TrimSpace(name)
	if name == "" || len(name) > 120 {
		return 0, subInvalid("nama barang wajib diisi")
	}
	r, err := s.Store.DB.Exec(`INSERT INTO subledger_items(business_id,name) VALUES(?,?) ON CONFLICT(business_id,name) DO NOTHING`, bid, name)
	if err != nil {
		return 0, err
	}
	n, _ := r.RowsAffected()
	if n == 0 {
		return 0, subInvalid("barang sudah ada")
	}
	return r.LastInsertId()
}
func (s *Service) CreateSubTransaction(bid int64, in SubInput, actor string) (int64, error) {
	in.RequestKey = strings.TrimSpace(in.RequestKey)
	in.Reference = strings.TrimSpace(in.Reference)
	in.Reason = strings.TrimSpace(in.Reason)
	in.Party = strings.TrimSpace(in.Party)
	if in.RequestKey == "" || len(in.RequestKey) > 128 || len(in.Reference) > 120 || in.Reason == "" || len(in.Reason) > 500 || len(in.Party) > 120 {
		return 0, subInvalid("alasan dan kunci transaksi wajib diisi")
	}
	linked := in.Kind == "receive" || in.Kind == "pay" || in.Kind == "sales_return" || in.Kind == "purchase_return"
	stock := strings.HasPrefix(in.Kind, "stock_")
	if (!linked && in.RootID != 0) || (in.Kind != "reverse" && in.ReverseID != 0) ||
		(!stock && in.ItemID != 0) || (!stock && in.Kind != "sales_return" && in.Kind != "purchase_return" && in.Quantity != 0) ||
		(in.Kind != "adjustment" && (in.DebitID != 0 || in.CreditID != 0)) {
		return 0, subInvalid("hubungan sumber atau barang tidak sesuai jenis transaksi")
	}
	switch in.Kind {
	case "receivable", "payable", "stock_in_cash", "stock_in_credit", "stock_sale_cash", "stock_sale_credit":
		if in.Reference == "" {
			return 0, subInvalid("referensi sumber wajib diisi")
		}
	}
	tx, err := s.Store.DB.Begin()
	if err != nil {
		return 0, err
	}
	defer tx.Rollback()
	if err = ensureAccounts(tx, bid); err != nil {
		return 0, err
	}
	if _, err = tx.Exec(`INSERT INTO accounting_accounts(business_id,code,name,type) VALUES(?,'6199','Selisih Persediaan','expense') ON CONFLICT(business_id,code) DO NOTHING`, bid); err != nil {
		return 0, err
	}
	var count int
	if err = tx.QueryRow(`SELECT count(*) FROM financial_transactions WHERE business_id=? AND request_key=?`, bid, in.RequestKey).Scan(&count); err != nil {
		return 0, err
	}
	if count != 0 {
		return 0, subInvalid("transaksi dengan kunci ini sudah dibuat")
	}
	if in.Reference != "" {
		refs, e := tx.Query(`SELECT reference FROM financial_transactions WHERE business_id=? AND reference!=''`, bid)
		if e != nil {
			return 0, e
		}
		duplicate := false
		for refs.Next() {
			var ref string
			if e = refs.Scan(&ref); e != nil {
				refs.Close()
				return 0, e
			}
			if normalizedSource(ref) == normalizedSource(in.Reference) {
				duplicate = true
			}
		}
		e = refs.Err()
		refs.Close()
		if e != nil {
			return 0, e
		}
		if duplicate {
			return 0, subInvalid("referensi transaksi sudah digunakan")
		}
		if in.Kind == "receivable" || in.Kind == "stock_sale_cash" || in.Kind == "stock_sale_credit" {
			rows, e := tx.Query(`SELECT reference FROM sales_records WHERE business_id=?`, bid)
			if e != nil {
				return 0, e
			}
			found := false
			for rows.Next() {
				var ref string
				if e = rows.Scan(&ref); e != nil {
					rows.Close()
					return 0, e
				}
				if normalizedSource(ref) == normalizedSource(in.Reference) {
					found = true
				}
			}
			e = rows.Err()
			rows.Close()
			if e != nil {
				return 0, e
			}
			if found {
				return 0, subInvalid("referensi sudah ada di penjualan impor; gunakan rekonsiliasi")
			}
		}
	}
	p, err := buildSubPlan(tx, bid, in)
	if err != nil {
		return 0, err
	}
	if in.Kind == "reverse" {
		if err = tx.QueryRow(`SELECT count(*) FROM subledger_events e JOIN journal_entries j ON j.business_id=e.business_id AND j.id=e.journal_id WHERE e.business_id=? AND e.reverse_id=? AND j.status!='rejected'`, bid, in.ReverseID).Scan(&count); err != nil {
			return 0, err
		}
		if count != 0 {
			return 0, subInvalid("pembalikan sudah dibuat")
		}
	}
	total, err := validateLines(tx, bid, p.Lines)
	if err != nil {
		return 0, err
	}
	r, err := tx.Exec(`INSERT INTO financial_transactions(business_id,request_key,reference,type,tx_date,amount,description,category,status) VALUES(?,?,?,'subledger',?,?,?,?,'pending')`, bid, in.RequestKey, in.Reference, in.Date, total, in.Reason, in.Kind)
	if err != nil {
		return 0, err
	}
	tid, err := r.LastInsertId()
	if err != nil {
		return 0, err
	}
	r, err = tx.Exec(`INSERT INTO journal_entries(business_id,transaction_id,title,entry_date) VALUES(?,?,?,?)`, bid, tid, in.Reason, in.Date)
	if err != nil {
		return 0, err
	}
	jid, err := r.LastInsertId()
	if err != nil {
		return 0, err
	}
	if err = insertLines(tx, bid, jid, p.Lines); err != nil {
		return 0, err
	}
	nullID := func(id int64) any {
		if id == 0 {
			return nil
		}
		return id
	}
	_, err = tx.Exec(`INSERT INTO subledger_events(business_id,journal_id,kind,root_id,reverse_id,item_id,quantity,amount,cost,ar_delta,ap_delta,stock_delta,value_delta,return_delta,party,reason) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
		bid, jid, p.Kind, nullID(p.RootID), nullID(p.ReverseID), nullID(p.ItemID), p.Quantity, p.Amount, p.Cost, p.AR, p.AP, p.Stock, p.Value, p.Returned, p.Party, p.Reason)
	if err != nil {
		return 0, err
	}
	if err = auditJournal(tx, bid, jid, actor, "", "draft", "Transaksi subbuku · "+in.Kind+" · "+in.Reason); err != nil {
		return 0, err
	}
	return jid, tx.Commit()
}
