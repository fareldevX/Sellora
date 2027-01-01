import { useState } from 'react'
import { api, rupiah } from '../../lib/api.js'
import { toast } from '../../lib/toast.js'
import { DashPanel, dashBtnGhost, dashBtnPrimary, dashInput } from './ui/DashPrimitives.jsx'
import { IconUpload, IconCheckCircle } from './ui/DashIcons.jsx'

const labels = {
  matched: 'Cocok', manual: 'Dicocokkan manual', review: 'Perlu diperiksa',
  mismatch: 'Selisih', unmatched: 'Belum cocok',
}
const tones = {
  matched: 'bg-sl-success/15 text-sl-success', manual: 'bg-sl-success/15 text-sl-success',
  review: 'bg-sl-warning/25 text-sl-on-warning', mismatch: 'bg-sl-error/10 text-sl-error',
  unmatched: 'bg-sl-neutral text-sl-muted',
}
const base = '/api/v1/admin/bookkeeping'

function ImportFileIcon({ className }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5" />
  </svg>
}

function MatchBadge({ status }) {
  return <span className={`inline-flex rounded-full px-3 py-1 text-[12px] font-semibold ${tones[status] ?? tones.unmatched}`}>{labels[status] ?? status}</span>
}

function ImportPanel({ kind, template, onChanged }) {
  const [csv, setCsv] = useState('')
  const [preview, setPreview] = useState(null)
  const [result, setResult] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [fileName, setFileName] = useState('')
  const title = kind === 'mutations' ? 'Mutasi Bank' : 'Penjualan'
  const change = (value) => { setCsv(value); setPreview(null); setResult(null); setError(''); setFileName('') }
  async function readFile(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    change('')
    if (file.size > 1024 * 1024) { setError('Berkas maksimal 1 MB.'); return }
    setBusy(true)
    try { change(await file.text()); setFileName(file.name) } catch { setError('Berkas CSV gagal dibaca.') }
    finally { setBusy(false) }
  }
  async function inspect(event) {
    event.preventDefault()
    if (busy) return
    setBusy(true); setError(''); setResult(null)
    try {
      setPreview(await api(`${base}/${kind}/preview`, { method: 'POST', body: JSON.stringify({ csv }) }))
    } catch (err) { setError(err.message); setPreview(null) }
    finally { setBusy(false) }
  }
  async function commit() {
    if (busy || !preview?.valid) return
    setBusy(true); setError('')
    try {
      const data = await api(`${base}/${kind}/import`, { method: 'POST', body: JSON.stringify({ csv }) })
      setResult(data); setPreview(null)
      toast(`${data.imported} baris berhasil diimpor`, data.failed ? 'info' : 'success')
      await onChanged?.()
    } catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }
  const shown = result ?? preview
  return <DashPanel title={<span className="inline-flex items-center gap-2.5"><span className={`grid h-9 w-9 place-items-center rounded-xl ${kind === 'mutations' ? 'bg-sl-dawn text-sl-primary' : 'bg-sl-agent/10 text-sl-agent'}`}><ImportFileIcon className="h-5 w-5" /></span>Impor CSV {title}</span>} subtitle={kind === 'mutations'
    ? 'Kolom tanggal, keterangan, referensi, nominal, arah, kanal.'
    : 'Kolom tanggal, referensi, produk, qty, nominal, biaya_admin, kanal. Nominal adalah total sebelum biaya.'}>
    <form onSubmit={inspect} className="flex min-h-[320px] flex-col gap-3 rounded-sl-lg border border-sl-border bg-sl-surface p-4">
      <>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor={`csv-${kind}`} className="text-[13px] font-semibold text-sl-on-surface">Data {title.toLowerCase()}</label>
          <button type="button" disabled={busy} onClick={() => change(template)} className="text-[13px] font-semibold text-sl-primary hover:underline">Isi contoh CSV</button>
        </div>
        <p className="text-sl-label text-sl-muted">Tempel isi CSV {title.toLowerCase()} atau baca berkas CSV.</p>
        <textarea id={`csv-${kind}`} value={csv} disabled={busy} onChange={(e) => change(e.target.value)} rows={5} placeholder={kind === 'mutations' ? 'tanggal,keterangan,referensi,nominal,arah,kanal' : 'tanggal,referensi,produk,qty,nominal,biaya_admin,kanal'} className={dashInput} />
        <div className="flex flex-wrap items-center gap-2">
          <label className={`${dashBtnGhost} cursor-pointer focus-within:outline-2 focus-within:outline-sl-primary ${busy ? 'pointer-events-none opacity-50' : ''}`}>
            <ImportFileIcon className={`h-4 w-4 ${kind === 'mutations' ? 'text-sl-primary' : 'text-sl-agent'}`} /> Pilih berkas CSV
            <input type="file" accept=".csv,text/csv" disabled={busy} onChange={readFile} className="sr-only" />
          </label>
          {fileName && <span role="status" className="break-all text-sl-label text-sl-muted">{fileName}</span>}
        </div>
        {fileName && <p role="status" className="break-all text-sl-label text-sl-success">{fileName}</p>}
      </>
      <div className="mt-auto border-t border-sl-border pt-3">
        <button disabled={busy || !csv.trim()} className={dashBtnPrimary}><IconUpload className="h-4 w-4" />{busy ? 'Memproses…' : 'Tinjau CSV'}</button>
      </div>
    </form>
    {error && <p role="alert" className="rounded-xl bg-sl-error/10 p-3 text-sl-error">{error}</p>}
    {shown && <section aria-live="polite" className="space-y-3 rounded-xl border border-sl-border bg-sl-neutral/25 p-3">
      <p className="font-semibold">{result ? `Berhasil ${result.imported} · Dilewati ${result.skipped} · Gagal ${result.failed}` : `Valid ${preview.valid} · Invalid ${preview.invalid} · Duplikat ${preview.duplicates}`}</p>
      <p className="text-[12px] text-sl-muted">Duplikat dilewati tanpa mengganti data lama. Baris invalid tidak disimpan.</p>
      <ul className="max-h-72 space-y-2 overflow-y-auto">
        {shown.rows.map((row, i) => <li key={`${row.line}-${i}`} className="rounded-lg border border-sl-border bg-sl-surface p-2.5 text-[13px]">
          <p className="font-semibold">Baris {row.line} · {{ valid: 'Valid', invalid: 'Invalid', duplicate: 'Duplikat', imported: 'Berhasil', failed: 'Gagal' }[row.status] ?? row.status}</p>
          <p className="text-sl-muted">{row.tx_date || 'Tanggal tidak valid'} · {row.reference || 'Tanpa referensi'} · {row.amount ? rupiah(row.amount) : 'Nominal tidak valid'}</p>
          <p className="text-sl-muted">{row.item_name || row.description} {row.channel && `· ${row.channel}`} {kind === 'sales' && row.fee > 0 && `· Biaya ${rupiah(row.fee)}`}</p>
          {row.message && <p className="text-sl-error">{row.message}</p>}
        </li>)}
      </ul>
      {preview && <button type="button" disabled={busy || !preview.valid} onClick={commit} className={dashBtnPrimary}>Impor {preview.valid} baris valid</button>}
    </section>}
  </DashPanel>
}

function ManualMatch({ bank, sales, journals, transactions, busy, onSubmit, onCancel }) {
  const [selected, setSelected] = useState([])
  const [existing, setExisting] = useState('')
  const candidates = sales.filter((s) => (bank.candidate_sale_ids ?? []).includes(s.id))
  const chosen = candidates.filter((s) => selected.includes(s.id))
  const net = chosen.reduce((sum, s) => sum + s.amount - s.fee, 0)
  const refs = [bank.reference, ...chosen.map((s) => s.reference)].map((v) => v.trim().toLowerCase().replace(/\s+/g, ' '))
  const possible = journals.filter((j) => {
    const t = transactions.find((item) => item.id === j.transaction_id)
    return ['draft', 'locked'].includes(j.status) && t?.reference && refs.includes(t.reference.trim().toLowerCase().replace(/\s+/g, ' '))
  })
  return <form onSubmit={(e) => { e.preventDefault(); onSubmit({ mutation_id: bank.id, sale_ids: selected, existing_journal_id: Number(existing) || 0 }) }}
    className="ledger-form space-y-3 rounded-xl border border-sl-primary/30 bg-sl-dawn/20 p-4">
    <h3 className="font-bold">Cocokkan mutasi #{bank.id} · {bank.reference}</h3>
    <p className="text-[13px] text-sl-muted">Pilih penjualan pada kanal yang sama, hingga 7 hari sebelum pencairan. Total setelah biaya harus sama dengan mutasi.</p>
    {candidates.length ? <div className="max-h-72 space-y-2 overflow-y-auto">
      {candidates.map((s) => <label key={s.id} className="ledger-check flex items-start gap-2 rounded-lg border border-sl-border bg-sl-surface p-2 text-[13px]">
        <input type="checkbox" checked={selected.includes(s.id)} onChange={(e) => { setSelected(e.target.checked ? [...selected, s.id] : selected.filter((id) => id !== s.id)); setExisting('') }} />
        <span>{s.reference} · {s.item_name} · {s.tx_date}<br />Bersih {rupiah(s.amount - s.fee)} (biaya {rupiah(s.fee)})</span>
      </label>)}
    </div> : <p className="text-sl-muted">Tidak ada penjualan yang memenuhi kanal dan rentang tanggal.</p>}
    <p className="font-semibold text-[13px]">Terpilih {chosen.length} · Bersih {rupiah(net)} · Mutasi {rupiah(bank.amount)}</p>
    {possible.length > 0 && <label className="block text-[13px]">Jurnal yang sudah ada
      <select value={existing} onChange={(e) => setExisting(e.target.value)} className={dashInput}>
        <option value="">Buat draf baru jika tidak ada konflik</option>
        {possible.map((j) => <option key={j.id} value={j.id}>#{j.id} · {j.title} · {rupiah(j.total_debit)}</option>)}
      </select>
    </label>}
    <div className="flex flex-wrap gap-2"><button disabled={busy || !chosen.length || net !== bank.amount} className={dashBtnPrimary}>Simpan pencocokan</button>
      <button type="button" disabled={busy} onClick={onCancel} className={dashBtnGhost}>Batal</button></div>
  </form>
}

export default function ReconciliationPanel({ state, onChanged }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [tab, setTab] = useState('mutations')
  const [selectedBank, setSelectedBank] = useState(null)
  const banks = state.mutations ?? []
  const sales = state.sales ?? []
  const bank = banks.find((b) => b.id === selectedBank)
  async function action(path, body, success) {
    if (busy) return
    setBusy(true); setError(''); setMessage('')
    try {
      const res = await api(base + path, { method: 'POST', body: JSON.stringify(body) })
      setMessage(success(res))
      setSelectedBank(null)
      await onChanged?.()
    } catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }
  return <div className="flex min-w-0 flex-col gap-6">
    <div className="grid min-w-0 gap-5 lg:grid-cols-2">
      <ImportPanel kind="mutations" template={state.mutations_template ?? ''} onChanged={onChanged} />
      <ImportPanel kind="sales" template={state.sales_template ?? ''} onChanged={onChanged} />
    </div>
    <DashPanel title={<span className="inline-flex items-center gap-2.5"><span className="grid h-9 w-9 place-items-center rounded-xl bg-sl-agent/10 text-sl-agent"><IconCheckCircle className="h-5 w-5" /></span>Hasil Pencocokan Transaksi</span>} subtitle="Otomatis memakai referensi dan kanal yang sama, maksimal 3 hari setelah penjualan. Draf memakai akun Bank, Pendapatan Penjualan, dan Biaya Marketplace.">
      <div className="space-y-3 rounded-sl-lg border border-sl-border bg-sl-surface p-4">
        <p className="font-semibold text-sl-on-surface">Jalankan pencocokan</p>
        <p className="text-sl-label text-sl-muted">Cocokkan data impor terlebih dahulu, lalu pilih mutasi atau penjualan untuk meninjau hasilnya.</p>
        <div className="flex flex-wrap gap-2 border-t border-sl-border pt-3">
        <button type="button" disabled={busy} onClick={() => action('/reconciliation/run', {}, (r) => `Cocok ${r.matched} · Perlu diperiksa ${r.review}${r.errors?.length ? ' · ' + r.errors.join('; ') : ''}`)} className={dashBtnPrimary}>Jalankan pencocokan otomatis</button>
        {['mutations', 'sales'].map((key) => <button key={key} type="button" aria-pressed={tab === key} onClick={() => { setTab(key); setSelectedBank(null) }} className={tab === key ? dashBtnPrimary : dashBtnGhost}>{key === 'mutations' ? 'Mutasi' : 'Penjualan'} ({key === 'mutations' ? banks.length : sales.length})</button>)}
        </div>
      </div>
      {message && <p role="status" className="rounded-xl bg-sl-neutral p-3 text-[13px]">{message}</p>}
      {error && <p role="alert" className="rounded-xl bg-sl-error/10 p-3 text-sl-error">{error}</p>}
      {bank && <ManualMatch key={bank.id} bank={bank} sales={sales} journals={state.journals ?? []} transactions={state.transactions ?? []} busy={busy}
        onCancel={() => setSelectedBank(null)} onSubmit={(input) => action('/reconciliation/match', input, () => 'Pencocokan disimpan. Periksa jurnal di Persetujuan.')} />}
      {(tab === 'mutations' ? banks : sales).length === 0 ? <p className="text-sl-muted">Belum ada data {tab === 'mutations' ? 'mutasi' : 'penjualan'}.</p> :
        <ul className="grid gap-2">{(tab === 'mutations' ? banks : sales).map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-sl-md border border-sl-border bg-sl-surface p-3.5">
          <div><p className="font-semibold">{item.reference} · {item.description || item.item_name}</p>
            <p className="text-[13px] text-sl-muted">{item.tx_date} · {item.channel} · {item.direction === 'out' ? 'Keluar' : item.direction === 'in' ? 'Masuk' : `Biaya ${rupiah(item.fee)}`}</p></div>
          <span className="font-semibold">{rupiah(item.amount)}</span><MatchBadge status={item.match_status} />
          {item.journal_id > 0 && <span className="text-[12px] text-sl-muted">Jurnal #{item.journal_id} · {item.journal_status}</span>}
          {tab === 'mutations' && !item.match_id && item.direction === 'in' && <button type="button" disabled={busy} onClick={() => setSelectedBank(item.id)} className={dashBtnGhost}>Cocokkan manual</button>}
          {tab === 'mutations' && item.journal_status === 'rejected' && <button type="button" disabled={busy} onClick={() => action(`/reconciliation/${item.match_id}/retry`, {}, () => 'Draf jurnal baru dibuat.')} className={dashBtnGhost}>Buat ulang draf</button>}
        </li>)}</ul>}
    </DashPanel>
  </div>
}
