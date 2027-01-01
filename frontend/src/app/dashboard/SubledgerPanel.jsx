import { useEffect, useRef, useState } from 'react'
import { api, rupiah } from '../../lib/api.js'
import { toast } from '../../lib/toast.js'
import { DashConfirm, DashPanel, DashNote, DashSpinner, dashBtnPrimary, dashBtnGhost, dashBtnDanger, dashInput } from './ui/DashPrimitives.jsx'
import { useDashList } from './ui/useDashList.js'
import { DashListControls, DashListFooter, DashListEmpty } from './ui/DashListControls.jsx'
import { IconCalendar, IconBarChart, IconReceivable, IconPayable, IconPackage } from './ui/DashIcons.jsx'

const base = '/api/v1/admin/bookkeeping'
const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
const key = () => globalThis.crypto?.randomUUID?.() ?? 'sub-' + Date.now() + '-' + Math.random().toString(36).slice(2)
const kinds = {
  receivable: 'Penjualan kredit / piutang', payable: 'Beban kredit / utang',
  receive: 'Pelunasan piutang', pay: 'Pelunasan utang',
  stock_in_cash: 'Barang masuk tunai', stock_in_credit: 'Barang masuk kredit',
  stock_sale_cash: 'Penjualan barang tunai', stock_sale_credit: 'Penjualan barang kredit',
  sales_return: 'Retur penjualan', purchase_return: 'Retur pembelian',
  stock_adjust_in: 'Penyesuaian stok masuk', stock_adjust_out: 'Penyesuaian stok keluar',
  adjustment: 'Penyesuaian saldo akun', reverse: 'Jurnal pembalikan',
}
const blank = () => ({ kind: 'receivable', date: today(), reason: '', party: '', reference: '', amount: '', quantity: '', item_id: '', root_id: '', reverse_id: '', debit_account_id: '', credit_account_id: '' })
const field = 'flex min-w-0 flex-col gap-1 text-sl-label font-medium text-sl-on-surface'
const stock = k => k.startsWith('stock_')
const linked = k => ['receive','pay','sales_return','purchase_return'].includes(k)
const label = k => kinds[k] ?? k
const balanceStyles = {
  receivable: { tone: 'bg-sl-agent/10 text-sl-agent', Icon: IconReceivable },
  payable: { tone: 'bg-sl-warning/25 text-sl-on-warning', Icon: IconPayable },
  inventory: { tone: 'bg-sl-success/10 text-sl-success', Icon: IconPackage },
}
const eventText = e => [e.id, e.reference, e.reason, e.party, e.kind, e.journal_id].join(' ')
const eventStatus = e => e.status

export default function SubledgerPanel({ accounts = [], onChanged }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const [form, setForm] = useState(blank)
  const [requestKey, setRequestKey] = useState(key)
  const [item, setItem] = useState('')
  const [period, setPeriod] = useState({ month: today().slice(0,7), action: 'close', reason: '' })
  const [audit, setAudit] = useState(null)
  const [revision, setRevision] = useState(0)
  const [confirm, setConfirm] = useState('')
  const eventList = useDashList(data?.events ?? [], eventText, eventStatus)
  useEffect(() => {
    let alive = true
    api(base + '/subledger').then(x => { if (alive) { setData(x); setError('') } })
      .catch(e => { if (alive) setError(e.message) })
    return () => { alive = false }
  }, [revision])
  const update = (k,v) => setForm(f => ({ ...f, [k]: v }))
  async function run(task, message) {
    if (lock.current) return
    lock.current = true; setBusy(true); setError('')
    try {
      await task()
      toast(message, 'success')
      setRevision(n => n + 1)
      await onChanged?.()
    } catch (e) { setConfirm(''); setError(e.message); toast(e.message, 'error') }
    finally { lock.current = false; setBusy(false) }
  }
  const balances = data?.balances ?? []
  const rootKinds = form.kind === 'receive' ? ['receivable','stock_sale_credit'] : form.kind === 'pay' ? ['payable','stock_in_credit'] : form.kind === 'sales_return' ? ['receivable','stock_sale_cash','stock_sale_credit'] : ['payable','stock_in_cash','stock_in_credit']
  const root = data?.events?.find(e => e.id === Number(form.root_id))
  const needsQty = stock(form.kind) || (['sales_return','purchase_return'].includes(form.kind) && !!root?.item_id)
  const needsAmount = !['reverse','stock_adjust_out'].includes(form.kind) && !(['sales_return','purchase_return'].includes(form.kind) && !!root?.item_id)
  const latest = data?.events?.find(e => e.id === data.latest_reversible)
  function submit() {
    run(async () => {
      await api(base + '/subledger/transactions', { method: 'POST', body: JSON.stringify({
        ...form, request_key: requestKey, amount: needsAmount ? Number(form.amount) : 0,
        quantity: needsQty ? Number(form.quantity) : 0, item_id: stock(form.kind) ? Number(form.item_id) : 0,
        root_id: linked(form.kind) ? Number(form.root_id) : 0, reverse_id: form.kind === 'reverse' ? Number(form.reverse_id) : 0,
        debit_account_id: form.kind === 'adjustment' ? Number(form.debit_account_id) : 0,
        credit_account_id: form.kind === 'adjustment' ? Number(form.credit_account_id) : 0,
      }) })
      setForm(blank()); setRequestKey(key()); setConfirm('')
    }, 'Draf jurnal subbuku dibuat. Periksa di Persetujuan.')
  }
  function changePeriod() {
    run(async () => {
      await api(base + '/periods', { method: 'POST', body: JSON.stringify(period) })
      setPeriod(p => ({ ...p, reason: '' })); setAudit(null); setConfirm('')
    }, 'Status periode diperbarui')
  }
  return <DashPanel title={<span className="inline-flex items-center gap-2.5"><span className="grid h-10 w-10 place-items-center rounded-xl bg-sl-dawn text-sl-primary"><IconBarChart className="h-5 w-5" /></span>Subbuku & periode</span>} subtitle="Piutang, utang, persediaan dan koreksi diposting setelah jurnal disetujui.">
    {error && <DashNote tone="error" text={error} />}
    {!data ? (error ? <button className={dashBtnGhost} onClick={() => setRevision(n => n+1)}>Coba lagi</button> : <DashSpinner label="Memuat subbuku…" />) : <>
      <div className="grid gap-3 sm:grid-cols-3">
        {[['Piutang','receivable','Saldo yang harus diterima'],['Utang','payable','Saldo yang harus dibayar'],['Persediaan','inventory','Nilai stok tercatat']].map(([name,k,desc]) => {
          const Icon = balanceStyles[k].Icon
          return <div key={k} className="rounded-sl-lg border border-sl-border bg-sl-surface p-4 shadow-sm">
          <div className="flex items-start justify-between gap-2">
            <p className="font-sl-body text-sl-label font-semibold text-sl-muted">{name}</p>
            <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${balanceStyles[k].tone}`}>
              <Icon className="h-5 w-5" />
            </span>
          </div>
          <p className="mt-1 font-sl-number text-[24px] font-bold tabular-nums text-sl-on-surface">{rupiah(data.controls?.[k])}</p>
          <p className="mt-1 text-[12px] text-sl-muted">{desc}</p>
          {!!data.differences?.[k] && <p className="text-sl-label text-sl-error">Selisih akun kontrol {rupiah(data.differences[k])}. Periksa jurnal lama.</p>}
        </div>})}
      </div>
      <form onSubmit={e => { e.preventDefault(); setConfirm('transaction') }} className="ledger-form grid gap-4 rounded-sl-lg border border-sl-border bg-sl-surface p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sl-dawn text-sl-primary">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M5 3h14v18H5z M8 8h8 M8 12h5 M8 16h5" /></svg>
          </span>
          <div><h3 className="font-sl-display text-sl-body font-bold text-sl-on-surface">Buat transaksi subbuku</h3>
            <p className="mt-1 text-sl-label text-sl-muted">Pilih jenis transaksi untuk menampilkan data yang diperlukan.</p></div>
        </div>
        <div className="grid gap-4 rounded-sl-md border border-sl-border bg-sl-neutral/25 p-3 sm:grid-cols-2 sm:p-4">
          <p className="font-semibold text-sl-label text-sl-on-surface sm:col-span-2">Jenis dan tanggal</p>
          <label className={field}>Jenis transaksi<select className={dashInput} value={form.kind} onChange={e => { setForm({ ...blank(), date: form.date, kind: e.target.value }); setRequestKey(key()) }}>
            {Object.entries(kinds).map(([v,l]) => <option key={v} value={v}>{l}</option>)}
          </select></label>
          <label className={field}>Tanggal WIB<input type="date" required className={dashInput} value={form.date} onChange={e => update('date',e.target.value)} /></label>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <p className="font-semibold text-sl-label text-sl-on-surface sm:col-span-2">Detail transaksi</p>
          {linked(form.kind) && <label className={field}>Transaksi sumber<select required className={dashInput} value={form.root_id} onChange={e => setForm(f => ({ ...f, root_id: e.target.value, quantity: '' }))}>
            <option value="">Pilih sumber terkunci</option>{balances.filter(b => rootKinds.includes(b.kind)).map(b => <option key={b.id} value={b.id}>#{b.id} · {b.party || b.reason} · {b.ar || b.ap ? rupiah(b.ar || b.ap) : label(b.kind)}</option>)}
          </select></label>}
          {form.kind === 'reverse' && <label className={field}>Sumber pembalikan<select required className={dashInput} value={form.reverse_id} onChange={e => update('reverse_id',e.target.value)}>
            <option value="">Pilih transaksi terbaru</option>{latest && <option value={latest.id}>#{latest.id} · {latest.reason}</option>}
          </select><span className="text-sl-muted">Balikkan transaksi subbuku terbaru terlebih dahulu.</span></label>}
          {stock(form.kind) && <label className={field}>Barang<select required className={dashInput} value={form.item_id} onChange={e => update('item_id',e.target.value)}>
            <option value="">Pilih barang</option>{data.items.map(i => <option key={i.id} value={i.id}>{i.name} · {i.quantity} unit</option>)}
          </select></label>}
          {needsQty && <label className={field}>Jumlah unit<input type="number" min="1" max="1000000" step="1" required className={dashInput} value={form.quantity} onChange={e => update('quantity',e.target.value)} /></label>}
          {needsAmount && <label className={field}>Nominal total (Rp)<input type="number" placeholder="Contoh: 150000" min="1" max="1000000000000" step="1" required className={dashInput} value={form.amount} onChange={e => update('amount',e.target.value)} /></label>}
          <label className={field}>Pihak<input className={dashInput} placeholder="Nama pelanggan atau pemasok" value={form.party} onChange={e => update('party',e.target.value)} maxLength={120} /></label>
          <label className={field}>Referensi unik<input className={dashInput} placeholder="Contoh: INV-001" required={['receivable','payable','stock_in_cash','stock_in_credit','stock_sale_cash','stock_sale_credit'].includes(form.kind)} value={form.reference} onChange={e => update('reference',e.target.value)} maxLength={120} /></label>
          {form.kind === 'adjustment' && ['debit_account_id','credit_account_id'].map((k,i) => <label key={k} className={field}>{i ? 'Akun kredit' : 'Akun debit'}<select required className={dashInput} value={form[k]} onChange={e => update(k,e.target.value)}>
            <option value="">Pilih akun</option>{accounts.filter(a => a.active && !['1201','1301','2101'].includes(a.code)).map(a => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}
          </select></label>)}
        </div>
        <label className={field}>Keterangan / alasan<input required maxLength={500} placeholder="Jelaskan tujuan transaksi" className={dashInput} value={form.reason} onChange={e => update('reason',e.target.value)} /></label>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-sl-border pt-3">
          <p className="text-sl-label text-sl-muted">Draf perlu disetujui sebelum saldo berubah.</p>
          <button disabled={busy} className={dashBtnPrimary}>{busy ? 'Memproses…' : 'Buat draf jurnal'}</button>
        </div>
      </form>
      <form className="ledger-form flex flex-wrap items-end gap-3 rounded-sl-lg border border-sl-border bg-sl-surface p-4" onSubmit={e => { e.preventDefault(); run(async () => {
        await api(base + '/subledger/items', { method: 'POST', body: JSON.stringify({ name: item }) }); setItem('')
      }, 'Barang persediaan ditambahkan') }}>
        <label className={field}>Barang persediaan baru<input required maxLength={120} className={dashInput} value={item} onChange={e => setItem(e.target.value)} /></label>
        <button disabled={busy} className={dashBtnGhost}>Tambah barang</button>
      </form>
      <details className="rounded-sl-lg border border-sl-border p-4"><summary className="cursor-pointer font-semibold">Saldo dan sumber subbuku</summary>
        <div className="mt-3 space-y-2 text-sl-label">{data.items.map(i => <p key={i.id}>{i.name} · {i.quantity} unit · {rupiah(i.value)}</p>)}
          {balances.map(b => <p key={b.id}>#{b.id} · {label(b.kind)} · {b.party || b.reason} · Piutang {rupiah(b.ar)} · Utang {rupiah(b.ap)} · Retur {rupiah(b.returned)}</p>)}
        </div>
      </details>
      <details className="rounded-sl-lg border border-sl-border p-4"><summary className="cursor-pointer font-semibold">Riwayat transaksi subbuku</summary>
        <div className="mt-3 divide-y divide-sl-border">
          <DashListControls list={eventList} label="Cari riwayat subbuku" placeholder="Referensi, ID, atau pihak" options={[[ 'draft','Draf' ],[ 'locked','Terkunci' ],[ 'rejected','Ditolak' ]]} variant="calendar" />
          {!eventList.total && <DashListEmpty list={eventList}>Belum ada transaksi subbuku.</DashListEmpty>}
          {eventList.visible.map(e => <div key={e.id} className="py-3 text-sl-label">
            <p className="font-semibold">#{e.id} · {label(e.kind)} · {({ draft: 'Draf', locked: 'Terkunci', rejected: 'Ditolak' })[e.status]}</p>
            <p className="text-sl-muted">{e.date} · Jurnal #{e.journal_id}{e.root_id ? ' · Sumber #' + e.root_id : ''}{e.reverse_id ? ' · Membalik #' + e.reverse_id : ''}</p>
            <p>{e.reference ? e.reference + ' · ' : ''}{e.reason} · {rupiah(e.amount)}</p>
          </div>)}
          {eventList.pages > 1 && <DashListFooter list={eventList} variant="calendar" plain />}
        </div>
      </details>
      <form className="ledger-form grid gap-4 rounded-sl-lg border border-sl-border bg-sl-surface p-4 sm:p-5" onSubmit={e => { e.preventDefault(); setConfirm('period') }}>
        <h3 className="inline-flex items-center gap-2.5 font-semibold"><span className="grid h-10 w-10 place-items-center rounded-xl bg-sl-dawn text-sl-primary"><IconCalendar className="h-5 w-5" /></span>Penutupan periode</h3>
        <p className="text-sl-label text-sl-muted">Menutup bulan mengunci seluruh jurnal sampai bulan tersebut. Selesaikan draf terlebih dahulu. Pembukaan kembali khusus pemilik, mulai dari periode tertutup terbaru.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={field}>Bulan<input type="month" required className={dashInput} value={period.month} onChange={e => setPeriod({ ...period, month: e.target.value })} /></label>
          <label className={field}>Tindakan<select className={dashInput} value={period.action} onChange={e => setPeriod({ ...period, action: e.target.value })}><option value="close">Tutup periode</option><option value="reopen">Buka kembali</option></select></label>
        </div>
        <label className={field}>Alasan<input required maxLength={500} className={dashInput} value={period.reason} onChange={e => setPeriod({ ...period, reason: e.target.value })} /></label>
        <div className="flex flex-wrap gap-2"><button disabled={busy} className={dashBtnDanger}>Konfirmasi {period.action === 'close' ? 'penutupan' : 'pembukaan'}</button>
          <button type="button" disabled={busy} className={dashBtnGhost} onClick={() => run(async () => setAudit(await api(base + '/period-audit')), 'Riwayat periode dimuat')}>Riwayat periode</button></div>
        {data.periods.map(p => <p key={p.month} className="text-sl-label">{p.month} · {p.status === 'closed' ? 'Ditutup' : 'Dibuka'}</p>)}
        {audit?.map((a,i) => <p key={i} className="text-sl-label">{a.month} · {a.action === 'close' ? 'Ditutup' : 'Dibuka'} · {a.actor} · {a.reason}</p>)}
      </form>
      <DashConfirm open={Boolean(confirm)} title={confirm === 'period' ? 'Konfirmasi perubahan periode?' : 'Buat draf jurnal subbuku?'}
        message={confirm === 'period' ? `${period.action === 'close' ? 'Tutup' : 'Buka kembali'} periode ${period.month}. Alasan akan dicatat.` : 'Transaksi akan menunggu persetujuan sebelum memengaruhi saldo.'}
        confirmLabel="Konfirmasi" danger={confirm === 'period' && period.action === 'close'} busy={busy}
        onCancel={() => setConfirm('')} onConfirm={confirm === 'period' ? changePeriod : submit} />
    </>}
  </DashPanel>
}
