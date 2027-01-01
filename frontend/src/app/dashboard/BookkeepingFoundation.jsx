import { useState } from 'react'
import { api, rupiah } from '../../lib/api.js'
import { toast } from '../../lib/toast.js'
import { DashConfirm, DashPanel, DashStatusBadge, dashBtnGhost, dashBtnPrimary, dashInput } from './ui/DashPrimitives.jsx'
import { useDashList } from './ui/useDashList.js'
import { DashListControls, DashListFooter, DashListEmpty } from './ui/DashListControls.jsx'
import { IconReceipt } from './ui/DashIcons.jsx'

const types = [
  ['sale_cash', 'Penjualan tunai', '1101', '4101'],
  ['expense', 'Pengeluaran', '6101', '1101'],
  ['receipt', 'Penerimaan lain', '1101', '4101'],
  ['transfer', 'Transfer kas atau bank', '1102', '1101'],
  ['capital', 'Setoran modal', '1101', '3101'],
  ['draw', 'Prive', '3102', '1101'],
  ['platform_fee', 'Biaya platform', '6102', '1103'],
  ['adjustment', 'Penyesuaian', '', ''],
]
const accountTypes = { asset: 'Aset', liability: 'Liabilitas', equity: 'Ekuitas', revenue: 'Pendapatan', expense: 'Beban' }
const transactionStatus = { pending: 'Menunggu persetujuan', recorded: 'Tercatat', rejected: 'Ditolak' }
const wibDate = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
const newKey = () => globalThis.crypto?.randomUUID?.() ?? `manual-${Date.now()}-${Math.random().toString(36).slice(2)}`
const transactionText = t => [t.id, t.description, t.reference, t.type, t.tx_date].join(' ')
const transactionState = t => t.status
const accountText = a => [a.code, a.name, a.type].join(' ')
const accountState = a => a.active ? 'active' : 'inactive'

export default function BookkeepingFoundation({ accounts = [], transactions = [], onChanged }) {
  const [tab, setTab] = useState('transactions')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [requestKey, setRequestKey] = useState(newKey)
  const [form, setForm] = useState({ type: 'sale_cash', tx_date: wibDate(), amount: '', description: '', reference: '', category: '', evidence: '', debit_account_id: '', credit_account_id: '' })
  const [account, setAccount] = useState({ code: '', name: '', type: 'asset' })
  const [showForm, setShowForm] = useState(false)
  const [confirmSave, setConfirmSave] = useState(false)
  const [accountTarget, setAccountTarget] = useState(null)
  const [showAccountForm, setShowAccountForm] = useState(false)
  const [ledgerAccount, setLedgerAccount] = useState(null)
  const [ledgerRows, setLedgerRows] = useState([])
  const active = accounts.filter((a) => a.active)
  const transactionList = useDashList(transactions, transactionText, transactionState)
  const accountList = useDashList(accounts, accountText, accountState)
  const idFor = (code) => String(active.find((a) => a.code === code)?.id ?? '')
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }))
  const chooseType = (type) => {
    const selected = types.find((t) => t[0] === type)
    setForm((current) => ({ ...current, type, debit_account_id: idFor(selected[2]), credit_account_id: idFor(selected[3]) }))
  }
  const openForm = () => {
    setForm((current) => ({ ...current, debit_account_id: current.debit_account_id || idFor('1101'), credit_account_id: current.credit_account_id || idFor('4101') }))
    setShowForm(true)
  }
  async function submit() {
    if (busy) return
    if (form.debit_account_id === form.credit_account_id) { setError('Pilih akun debit dan kredit yang berbeda.'); return }
    setBusy(true)
    setError('')
    try {
      await api('/api/v1/admin/bookkeeping/transactions', { method: 'POST', body: JSON.stringify({
        ...form, request_key: requestKey, amount: Number(form.amount),
        debit_account_id: Number(form.debit_account_id), credit_account_id: Number(form.credit_account_id),
      }) })
      setRequestKey(newKey())
      setForm({ type: 'sale_cash', tx_date: wibDate(), amount: '', description: '', reference: '', category: '', evidence: '', debit_account_id: '', credit_account_id: '' })
      setShowForm(false)
      setConfirmSave(false)
      toast('Transaksi dibuat dan jurnal menunggu persetujuan', 'success')
      await onChanged?.()
    } catch (err) { setConfirmSave(false); setError(err.message); toast(err.message, 'error') }
    finally { setBusy(false) }
  }
  async function createAccount(event) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await api('/api/v1/admin/bookkeeping/accounts', { method: 'POST', body: JSON.stringify(account) })
      setAccount({ code: '', name: '', type: 'asset' })
      setShowAccountForm(false)
      toast('Akun ditambahkan', 'success')
      await onChanged?.()
    } catch (err) { setError(err.message); toast(err.message, 'error') }
    finally { setBusy(false) }
  }
  async function toggleAccount(a) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await api(`/api/v1/admin/bookkeeping/accounts/${a.id}`, { method: 'PUT', body: JSON.stringify({ active: !a.active }) })
      await onChanged?.()
      toast(a.active ? 'Akun dinonaktifkan' : 'Akun diaktifkan', 'success')
      setAccountTarget(null)
    } catch (err) { setError(err.message); toast(err.message, 'error') }
    finally { setBusy(false) }
  }
  async function openLedger(a) {
    if (busy) return
    setBusy(true)
    setError('')
    setLedgerAccount(null)
    try {
      const rows = await api(`/api/v1/admin/bookkeeping/accounts/${a.id}/ledger`)
      setLedgerRows(rows ?? [])
      setLedgerAccount(a)
    } catch (err) { setError(err.message); toast(err.message, 'error') }
    finally { setBusy(false) }
  }
  return <DashPanel title={<span className="inline-flex items-center gap-2.5"><span className="grid h-10 w-10 place-items-center rounded-xl bg-sl-dawn text-sl-primary"><IconReceipt className="h-5 w-5" /></span>Pembukuan manual</span>} subtitle="Catat transaksi umum dengan pasangan debit dan kredit. Untuk piutang, utang, persediaan dan retur, gunakan Subbuku & periode.">
    <div className="flex flex-wrap gap-2" aria-label="Bagian pembukuan">
      {[['transactions', 'Transaksi'], ['accounts', 'Daftar akun']].map(([key, label]) =>
        <button key={key} type="button" aria-pressed={tab === key} onClick={() => { setTab(key); setError('') }} className={tab === key ? dashBtnPrimary : dashBtnGhost}>{label}</button>)}
    </div>
    {error && <p role="alert" className="rounded-sl-md bg-sl-error/10 p-3 text-sl-error">{error}</p>}
    {tab === 'transactions' ? <>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-sl-md border border-sl-border bg-sl-neutral/35 p-3.5">
        <p className="max-w-lg text-sl-label text-sl-muted">Catat pemasukan, pengeluaran, atau transfer. Transaksi akan menghasilkan draf jurnal untuk diperiksa.</p>
        <button type="button" className={dashBtnPrimary} disabled={busy || !active.length} onClick={openForm}>Tambah transaksi</button>
      </div>
      {showForm && <form onSubmit={e => { e.preventDefault(); setConfirmSave(true) }} className="ledger-form grid gap-4 rounded-sl-lg border border-sl-border bg-sl-surface p-4 sm:grid-cols-2 sm:p-5">
        <h3 className="font-semibold sm:col-span-2">Rincian transaksi dan pasangan akun</h3>
        <label>Jenis transaksi<select className={dashInput} value={form.type} onChange={(e) => chooseType(e.target.value)}>{types.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <label>Tanggal (WIB)<input className={dashInput} type="date" required value={form.tx_date} onChange={(e) => update('tx_date', e.target.value)} /></label>
        <label>Nominal (Rp)<input className={dashInput} type="number" min="1" max="1000000000000" step="1" required value={form.amount} onChange={(e) => update('amount', e.target.value)} /></label>
        <label>Kategori<input className={dashInput} value={form.category} onChange={(e) => update('category', e.target.value)} /></label>
        <label>Akun debit<select className={dashInput} required value={form.debit_account_id} onChange={(e) => update('debit_account_id', e.target.value)}><option value="">Pilih akun</option>{active.filter(a => !['1201','1301','2101'].includes(a.code)).map((a) => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}</select></label>
        <label>Akun kredit<select className={dashInput} required value={form.credit_account_id} onChange={(e) => update('credit_account_id', e.target.value)}><option value="">Pilih akun</option>{active.filter(a => !['1201','1301','2101'].includes(a.code)).map((a) => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}</select></label>
        <label className="sm:col-span-2">Deskripsi<input className={dashInput} required maxLength={500} value={form.description} onChange={(e) => update('description', e.target.value)} /></label>
        <label>Referensi (opsional)<input className={dashInput} maxLength={120} value={form.reference} onChange={(e) => update('reference', e.target.value)} /></label>
        <label>URL bukti (opsional)<input className={dashInput} type="url" value={form.evidence} onChange={(e) => update('evidence', e.target.value)} /></label>
        <p className="text-[13px] text-sl-muted sm:col-span-2">Periksa akun dan nominal. Jurnal akan masuk antrean Persetujuan.</p>
        <div className="flex flex-wrap justify-end gap-2 border-t border-sl-border pt-3 sm:col-span-2"><button type="button" disabled={busy} onClick={() => setShowForm(false)} className={dashBtnGhost}>Tutup</button><button disabled={busy} className={dashBtnPrimary}>{busy ? 'Menyimpan…' : 'Simpan transaksi'}</button></div>
      </form>}
      <DashListControls list={transactionList} label="Cari transaksi" placeholder="Deskripsi, referensi, atau ID" options={Object.entries(transactionStatus)} variant="calendar" />
      {transactionList.total ? <ul className="grid gap-2">{transactionList.visible.map((t) => <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 rounded-sl-md border border-sl-border bg-sl-surface p-3.5">
        <div><p className="font-semibold text-sl-on-surface">{t.description}</p><p className="text-[13px] text-sl-muted">{t.tx_date} · {types.find(([key]) => key === t.type)?.[1] ?? t.type} · {transactionStatus[t.status]}</p></div>
        <div className="flex flex-wrap items-center gap-2"><span className="font-sl-number font-semibold">{rupiah(t.amount)}</span><DashStatusBadge status={t.status} /></div>
      </li>)}</ul> : <DashListEmpty list={transactionList}>Belum ada transaksi.</DashListEmpty>}
      {transactionList.pages > 1 && <DashListFooter list={transactionList} variant="calendar" plain />}
    </> : <>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-sl-md border border-sl-border bg-sl-neutral/35 p-3.5">
        <p className="text-sl-label text-sl-muted">Pilih Buku besar untuk melihat riwayat saldo akun.</p>
        <button type="button" className={dashBtnPrimary} onClick={() => setShowAccountForm(true)}>Tambah akun</button>
      </div>
      {showAccountForm && <form onSubmit={createAccount} className="ledger-form grid gap-4 rounded-sl-lg border border-sl-border bg-sl-surface p-4 sm:grid-cols-3 sm:p-5">
        <label>Kode<input required maxLength={24} className={dashInput} value={account.code} onChange={(e) => setAccount({ ...account, code: e.target.value })} /></label>
        <label>Nama akun<input required maxLength={120} className={dashInput} value={account.name} onChange={(e) => setAccount({ ...account, name: e.target.value })} /></label>
        <label>Jenis<select className={dashInput} value={account.type} onChange={(e) => setAccount({ ...account, type: e.target.value })}>{Object.entries(accountTypes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <div className="flex flex-wrap justify-end gap-2 border-t border-sl-border pt-3 sm:col-span-3"><button type="button" onClick={() => setShowAccountForm(false)} className={dashBtnGhost}>Tutup</button><button disabled={busy} className={dashBtnPrimary}>Simpan akun</button></div>
      </form>}
      <DashListControls list={accountList} label="Cari akun" placeholder="Kode atau nama akun" filterLabel="Keaktifan" options={[[ 'active','Aktif' ],[ 'inactive','Nonaktif' ]]} variant="calendar" />
      {!accountList.total && <DashListEmpty list={accountList} />}
      <ul className="grid gap-2">{accountList.visible.map((a) => <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-sl-md border border-sl-border bg-sl-surface p-3.5">
        <div><p className="font-semibold text-sl-on-surface">{a.code} · {a.name}</p><p className="text-[13px] text-sl-muted">{accountTypes[a.type]} · {a.active ? 'Aktif' : 'Nonaktif'}</p></div>
        <span className="font-sl-number">{rupiah(a.balance)}</span>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => openLedger(a)} className={dashBtnGhost}>Buku besar</button>
          <button type="button" disabled={busy} onClick={() => setAccountTarget(a)} className={dashBtnGhost}>{a.active ? 'Nonaktifkan' : 'Aktifkan'}</button>
        </div>
      </li>)}</ul>
      {accountList.pages > 1 && <DashListFooter list={accountList} variant="calendar" plain noun="akun" />}
      {ledgerAccount && <section className="rounded-sl-md border border-sl-border p-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">Buku besar {ledgerAccount.code} · {ledgerAccount.name}</h3><button type="button" onClick={() => setLedgerAccount(null)} className={dashBtnGhost}>Tutup</button></div>
        {ledgerRows.length ? <div className="overflow-x-auto"><table className="w-full text-left text-[13px]"><thead><tr>{['Tanggal', 'Jurnal', 'Debit', 'Kredit', 'Saldo'].map((label) => <th key={label} className="p-2">{label}</th>)}</tr></thead>
          <tbody>{ledgerRows.map((row, i) => <tr key={`${row.journal_id}-${i}`} className="border-t border-sl-border"><td className="p-2">{row.date}</td><td className="p-2">#{row.journal_id} · {row.title}</td><td className="p-2">{rupiah(row.debit)}</td><td className="p-2">{rupiah(row.credit)}</td><td className="p-2">{rupiah(row.balance)}</td></tr>)}</tbody></table></div> : <p className="text-sl-muted">Belum ada jurnal terkunci untuk akun ini.</p>}
      </section>}
    </>}
    <DashConfirm open={confirmSave} title="Simpan draf transaksi?" message={`${form.description} · ${rupiah(form.amount)}. Jurnal akan menunggu persetujuan.`}
      confirmLabel="Simpan draf" busy={busy} onCancel={() => setConfirmSave(false)} onConfirm={submit} />
    <DashConfirm open={Boolean(accountTarget)} title={`${accountTarget?.active ? 'Nonaktifkan' : 'Aktifkan'} akun ${accountTarget?.code ?? ''}?`}
      message="Perubahan berlaku untuk pemilihan akun pada jurnal berikutnya." busy={busy}
      danger={Boolean(accountTarget?.active)} onCancel={() => setAccountTarget(null)} onConfirm={() => toggleAccount(accountTarget)} />
  </DashPanel>
}
