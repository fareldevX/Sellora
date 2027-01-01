import { useEffect, useState } from 'react'
import { api, rupiah } from '../../lib/api.js'
import { toast } from '../../lib/toast.js'
import { DashPanel, DashNote, DashSpinner, dashBtnPrimary, dashBtnGhost, dashInput } from './ui/DashPrimitives.jsx'
import { IconReceipt, IconTaskAlt } from './ui/DashIcons.jsx'

const base = '/api/v1/admin/bookkeeping/tax-review'
const field = 'flex min-w-0 flex-col gap-1 text-sl-label font-medium'
const months = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember']
export default function TaxReviewPanel({ year }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [revision, setRevision] = useState(0)
  const [form, setForm] = useState({ month: 1, taxpayer: '', prior_gross: '', gross: '', eligible: false, review_note: '', confirmed: false })
  useEffect(() => {
    let alive = true
    api(base + '?year=' + year).then(d => {
      if (!alive) return
      setData(d); setError('')
      setForm(f => ({ ...f, taxpayer: d.taxpayer ?? '', prior_gross: d.prior_gross ?? '', gross: d.months?.find(m => m.month === Number(f.month))?.gross ?? '', eligible: d.eligible ?? false, review_note: d.review_note ?? '', confirmed: false }))
    }).catch(e => { if (alive) setError(e.message) })
    return () => { alive = false }
  }, [year, revision])
  const update = (k,v) => setForm(f => ({ ...f, [k]: v }))
  async function submit(e) {
    e.preventDefault()
    if (busy) return
    setBusy(true); setError('')
    try {
      await api(base, { method: 'POST', body: JSON.stringify({ ...form, year, month: Number(form.month), prior_gross: Number(form.prior_gross), gross: Number(form.gross) }) })
      toast('Parameter dan omzet pajak disimpan', 'success')
      setForm(f => ({ ...f, confirmed: false, gross: '' })); setRevision(r => r+1)
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }
  return <DashPanel title={<span className="inline-flex items-center gap-2.5"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sl-dawn text-sl-primary"><IconReceipt className="h-5 w-5" /></span>Estimasi PPh Final UMKM</span>} subtitle={'Tahun pajak ' + year + ' · Estimasi berdasarkan omzet bruto pajak yang ditinjau pemilik.'}>
    {error && <DashNote tone="error" text={error} />}
    {!data ? (error ? <button className={dashBtnGhost} onClick={() => setRevision(r => r+1)}>Coba lagi</button> : <DashSpinner label="Memuat parameter pajak…" />) : <>
      <p className="text-sl-label text-sl-muted">Dasar aturan <a className="text-sl-primary underline" href={data.source} target="_blank" rel="noreferrer">PP 20/2026</a> yang mengubah PP 55/2022. Periksa jenis wajib pajak, batas omzet gabungan, ketentuan peralihan, dan kelayakan fasilitas untuk tahun ini.</p>
      {data.verified && (data.eligible && data.complete ? <div className="rounded-sl-lg border border-sl-border p-4">
        <div className="flex items-start justify-between gap-3">
          <p className="text-sl-label text-sl-muted">Estimasi dari bulan yang dicatat</p>
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sl-warning/25 text-sl-on-warning"><IconReceipt className="h-5 w-5" /></span>
        </div>
        <p className="font-sl-number text-2xl font-semibold">{rupiah(data.estimate)}</p>
        <p className="text-sl-label text-sl-muted">Tarif 0,5%. Orang pribadi memperoleh batas bruto Rp500 juta per tahun. Bulan tanpa data belum dihitung.</p>
      </div> : <DashNote tone="info" text={data.eligible ? 'Lengkapi omzet setiap bulan sejak Januari agar estimasi dapat dihitung.' : 'Skema final tidak dipilih untuk profil ini. Periksa kewajiban pajak dengan petugas pajak.'} />)}
      {data.months?.map(m => <p key={m.month} className="text-sl-label">{months[m.month-1]} · Bruto {rupiah(m.gross)}{data.eligible && data.complete && ' · Estimasi ' + rupiah(m.estimate)}</p>)}
      <form onSubmit={submit} className="grid gap-3 rounded-sl-lg border border-sl-border p-4">
        <h3 className="inline-flex items-center gap-2 font-semibold"><span className="grid h-8 w-8 place-items-center rounded-lg bg-sl-dawn text-sl-primary"><IconTaskAlt className="h-4 w-4" /></span>Verifikasi parameter dan omzet</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={field}>Jenis wajib pajak<select required className={dashInput} value={form.taxpayer} onChange={e => update('taxpayer',e.target.value)}>
            <option value="">Pilih jenis</option><option value="individual">Orang pribadi</option><option value="single_company">Perseroan perorangan</option><option value="cooperative">Koperasi</option><option value="other">Lainnya</option>
          </select></label>
          <label className={field}>Bruto tahun sebelumnya (Rp)<input required type="number" min="0" max="1000000000000" className={dashInput} value={form.prior_gross} onChange={e => update('prior_gross',e.target.value)} /></label>
          <label className={field}>Bulan<select className={dashInput} value={form.month} onChange={e => setForm(f => ({ ...f, month: Number(e.target.value), gross: data.months?.find(m => m.month === Number(e.target.value))?.gross ?? '' }))}>
            {months.map((m,i) => <option key={m} value={i+1}>{m}</option>)}</select></label>
          <label className={field}>Bruto pajak bulan tersebut (Rp)<input required type="number" min="0" max="1000000000000" className={dashInput} value={form.gross} onChange={e => update('gross',e.target.value)} /></label>
        </div>
        <label className="flex items-center gap-2"><input type="checkbox" checked={form.eligible} onChange={e => update('eligible',e.target.checked)} /> Memenuhi syarat PPh Final 0,5% setelah ditinjau</label>
        <label className={field}>Catatan pemeriksaan<input required maxLength={500} className={dashInput} value={form.review_note} onChange={e => update('review_note',e.target.value)} /></label>
        <label className="flex items-start gap-2"><input required type="checkbox" checked={form.confirmed} onChange={e => update('confirmed',e.target.checked)} /> Saya telah memeriksa kelayakan, aturan tahun berjalan dan omzet bruto seluruh usaha yang relevan.</label>
        <div><button disabled={busy} className={dashBtnPrimary}>{busy ? 'Menyimpan…' : 'Simpan hasil pemeriksaan'}</button></div>
      </form>
    </>}
  </DashPanel>
}
