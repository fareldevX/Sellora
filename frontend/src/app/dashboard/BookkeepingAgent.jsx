import { useRef, useState } from 'react'
import { api, rupiah } from '../../lib/api.js'
import { toast } from '../../lib/toast.js'
import { navigate } from '../router.js'
import { DashPanel, dashBtnPrimary, dashBtnGhost, dashInput } from './ui/DashPrimitives.jsx'
import { IconBot, IconSparkle, IconReceipt, IconCheckCircle } from './ui/DashIcons.jsx'

const kinds = { expense: 'Beban operasional', platform_fee: 'Biaya platform', draw: 'Prive' }
const debitType = { expense: 'expense', platform_fee: 'expense', draw: 'equity' }
const needsSubledger = kind => ['purchase', 'payable_payment'].includes(kind)

function Proposal({ proposal: p, accounts, cashIds, paused, onChanged }) {
  const [form, setForm] = useState({ kind: p.kind === 'review' || needsSubledger(p.kind) ? '' : p.kind, debit_id: p.debit_id, credit_id: p.credit_id, reviewed: false })
  const [busy, setBusy] = useState(false)
  const guard = useRef(false)
  const debitOptions = accounts.filter(a => a.active && a.type === debitType[form.kind] && !['1201','1301','2101'].includes(a.code))
  const creditOptions = accounts.filter(a => a.active && cashIds.includes(a.id))
  async function create() {
    if (guard.current || paused) return
    guard.current = true
    setBusy(true)
    try {
      const result = await api(`/api/v1/admin/bookkeeping/agent/proposals/${p.id}/draft`, { method: 'POST', body: JSON.stringify(form) })
      await onChanged?.()
      toast(`Draf jurnal #${result.journal_id} dibuat. Periksa di Persetujuan.`, 'success')
    } catch (err) { toast(err.message, 'error') }
    finally { guard.current = false; setBusy(false) }
  }
  return <article className="space-y-3 rounded-sl-lg border border-sl-border bg-sl-surface p-4">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div><p className="text-[11px] font-semibold uppercase tracking-wider text-sl-muted">Mutasi #{p.mutation_id}</p>
        <h3 className="mt-1 font-sl-display text-sl-body font-bold text-sl-on-surface">{p.description || p.reference}</h3>
        <p className="mt-1 text-sl-label text-sl-muted">{p.date} · {p.reference}</p></div>
      <span className="rounded-full bg-sl-agent/10 px-3 py-1 text-sl-label text-sl-agent">{p.status === 'drafted' ? 'Draf dibuat' : p.status === 'review' ? 'Perlu diperiksa' : 'Usulan'}</span>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-sl-md bg-sl-neutral/45 px-3 py-2">
      <span className="text-sl-label text-sl-muted">Nominal transaksi</span><strong className="font-sl-number text-sl-on-surface">{rupiah(p.amount)}</strong>
    </div>
    <div className="rounded-sl-md border border-sl-agent/20 bg-sl-agent/5 p-3">
      <p className="flex items-center gap-2 text-sl-label font-semibold text-sl-agent"><IconSparkle className="h-4 w-4" />Alasan rekomendasi</p>
      <p className="mt-1 text-sl-label text-sl-muted">{p.reason} {p.method && <span>· {p.method}</span>}</p>
    </div>
    {p.status === 'drafted' ? <p className="text-sl-label text-sl-success">Jurnal #{p.journal_id} menunggu alur persetujuan.</p> :
      p.direction !== 'out' ? <p className="text-sl-label text-sl-muted">Periksa melalui Rekonsiliasi sebelum mencatat pendapatan.</p> :
      needsSubledger(p.kind) ? <p className="text-sl-label text-sl-muted">Usulan ini memerlukan sumber barang atau utang. Catat melalui Subbuku &amp; periode pada halaman ini.</p> :
      <div className="ledger-form grid gap-3 rounded-sl-md border border-sl-border bg-sl-neutral/30 p-3 sm:grid-cols-3">
        <label>Kategori<select className={dashInput} value={form.kind} onChange={e => setForm({ ...form, kind: e.target.value, debit_id: 0 })}>
          <option value="">Pilih kategori</option>{Object.entries(kinds).map(([k,v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label>Debit<select className={dashInput} value={form.debit_id} onChange={e => setForm({ ...form, debit_id: Number(e.target.value) })}>
          <option value={0}>Pilih akun</option>{debitOptions.map(a => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}</select></label>
        <label>Kredit kas<select className={dashInput} value={form.credit_id} onChange={e => setForm({ ...form, credit_id: Number(e.target.value) })}>
          <option value={0}>Pilih akun kas</option>{creditOptions.map(a => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}</select></label>
        <label className="ledger-check flex items-center gap-2 sm:col-span-3 text-sl-label">
          <input type="checkbox" checked={form.reviewed} onChange={e => setForm({ ...form, reviewed: e.target.checked })} /> Saya sudah memeriksa sumber dan kemungkinan duplikat
        </label>
        <div className="sm:col-span-3"><button type="button" className={dashBtnPrimary} disabled={busy || paused || !form.kind || !form.debit_id || !form.credit_id || !form.reviewed} onClick={create}>
          {busy ? 'Membuat draf…' : 'Buat draf untuk persetujuan'}</button></div>
      </div>}
  </article>
}

export default function BookkeepingAgent({ state, onChanged }) {
  const proposals = state.agent_proposals ?? []
  const promotions = state.promotion_suggestions ?? []
  return <DashPanel title={<span className="inline-flex items-center gap-2"><IconBot className="h-5 w-5 text-sl-agent" />Agen & rekomendasi</span>} subtitle="Tinjau usulan pembukuan dan peluang promosi sebelum mengambil tindakan.">
    <div className="grid gap-3 sm:grid-cols-2">
      {[['Usulan pembukuan', proposals.length, IconReceipt], ['Rekomendasi promosi', promotions.length, IconSparkle]].map(([label, count, Icon]) =>
        <div key={label} className="flex items-center gap-3 rounded-sl-md border border-sl-border bg-sl-neutral/30 p-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-sl-agent/10 text-sl-agent"><Icon className="h-5 w-5" /></span>
          <div><p className="text-sl-label text-sl-muted">{label}</p><p className="font-sl-number text-xl font-bold text-sl-on-surface">{count}</p></div>
        </div>)}
    </div>
    {state.paused && <p role="status" className="text-sl-label text-sl-muted">Agen dijeda. Lanjutkan melalui panel Aktivitas Agen.</p>}
    <div className="flex gap-3 rounded-sl-md border border-sl-border bg-sl-neutral/30 p-3">
      <IconCheckCircle className="h-5 w-5 shrink-0 text-sl-agent" />
      <p className="text-sl-label text-sl-muted">Jalankan Agen Pembukuan di bagian atas halaman untuk memeriksa hingga 30 mutasi baru. Periksa referensi dan akun sebelum membuat draf. Pemilik tetap perlu menyetujui jurnal.</p>
    </div>
    <h3 className="font-sl-display font-bold text-sl-on-surface">Usulan kategori dan akun</h3>
    {proposals.length ? proposals.map(p => <Proposal key={p.id} proposal={p} accounts={state.accounts ?? []} cashIds={state.cash_account_ids ?? []} paused={state.paused} onChanged={onChanged} />) :
      <p className="text-sl-label text-sl-muted">Belum ada usulan. Impor mutasi bank lalu jalankan agen.</p>}
    <div className="border-t border-sl-border pt-4 space-y-3">
      <h3 className="font-semibold text-sl-on-surface">Rekomendasi promosi</h3>
      <p className="text-sl-label text-sl-muted">Berdasarkan jumlah unit penjualan impor 30 hari terakhir yang cocok dengan nama menu tersedia.</p>
      {promotions.length ? promotions.map(p => <div key={p.product_id} className="flex flex-wrap items-center justify-between gap-2 rounded-sl-md border border-sl-border p-3">
        <div><strong>{p.name}</strong><p className="text-sl-label text-sl-muted">{p.reason}</p></div>
        <button className={dashBtnGhost} onClick={() => navigate('/dashboard/calendar?product=' + p.product_id)}>Buka di Kalender</button>
      </div>) : <p className="text-sl-label text-sl-muted">Belum ada penjualan yang cocok dengan katalog untuk periode ini.</p>}
    </div>
  </DashPanel>
}
