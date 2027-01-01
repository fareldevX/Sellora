import { useMemo, useRef, useState } from 'react'
import { api } from '../../lib/api.js'
import { DashConfirm, DashStatusBadge, dashBtnGhost, dashBtnPrimary, dashInput } from './ui/DashPrimitives.jsx'
import { IconSearch } from './ui/DashIcons.jsx'
import { normalizeOcrName as normalize, classifyOcrRows as classify } from './ocrReviewData.js'

const SIZE = 12
export default function OcrMenuReview({ items, products, refresh, onRestart, onCatalog }) {
  const [rows, setRows] = useState(() => items.map((item, i) => ({ ...item, id: i, price: String(item.price ?? '') })))
  const [selected, setSelected] = useState(new Set())
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)
  const [editing, setEditing] = useState(null)
  const lock = useRef(false)
  const classified = useMemo(() => classify(rows, products), [rows, products])
  const valid = classified.filter(r => r.status === 'valid')
  const eligible = new Set(valid.map(r => r.id))
  const chosen = classified.filter(r => selected.has(r.id) && eligible.has(r.id))
  const filtered = classified.filter(r => normalize(r.name).includes(normalize(query)) && (!status || r.status === status))
  const pages = Math.max(1, Math.ceil(filtered.length / SIZE))
  const current = Math.min(page, pages)
  const visible = filtered.slice((current - 1) * SIZE, current * SIZE)
  function update(id, key, value) {
    setRows(old => old.map(r => r.id === id ? { ...r, [key]: value } : r))
    setSelected(old => { const next = new Set(old); next.delete(id); return next })
  }
  function toggle(id) {
    setSelected(old => { const next = new Set(old); if (next.has(id)) next.delete(id); else next.add(id); return next })
  }
  function remove(id) {
    setRows(old => old.filter(r => r.id !== id))
    setSelected(old => { const next = new Set(old); next.delete(id); return next })
  }
  async function save() {
    if (lock.current || !chosen.length) return
    lock.current = true; setBusy(true); setConfirm(''); setResult(null)
    let success = 0, skipped = 0
    const failed = []
    const completed = new Set()
    try {
      const latest = await refresh()
      const checked = classify(rows, latest)
      const allowed = new Set(checked.filter(r => r.status === 'valid').map(r => r.id))
      const names = new Set(latest.map(p => normalize(p.name)))
      for (const row of chosen) {
        if (!allowed.has(row.id) || names.has(normalize(row.name))) { skipped++; continue }
        try {
          await api('/api/v1/admin/products', { method: 'POST', body: JSON.stringify({
            name: row.name.trim(), price: Number(row.price), description: row.description ?? '', photo_path: '',
          }) })
          names.add(normalize(row.name)); completed.add(row.id); success++
        } catch (err) { failed.push({ id: row.id, message: err.message }) }
      }
    } catch (err) { failed.push({ id: null, message: 'Katalog gagal dimuat: ' + err.message }) }
    finally {
      setRows(old => old.filter(r => !completed.has(r.id)))
      setSelected(new Set())
      setResult({ success, skipped, failed })
      try { await refresh() } catch { setResult({ success, skipped, failed, refreshError: true }) }
      lock.current = false; setBusy(false)
    }
  }
  const reviewCount = classified.filter(r => r.status === 'review').length
  const duplicateCount = classified.filter(r => r.status === 'duplicate').length
  const actionIcon = "grid h-9 w-9 shrink-0 place-items-center rounded-lg text-sl-muted hover:bg-sl-neutral hover:text-sl-on-surface focus-visible:outline-2 focus-visible:outline-sl-primary disabled:opacity-50"
  const field = "w-full min-w-0 rounded-lg border border-sl-border bg-sl-surface px-2.5 py-2 text-sl-label text-sl-on-surface focus-visible:outline-2 focus-visible:outline-sl-primary disabled:opacity-60"

  return <div className="space-y-4">
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-sl-border pb-3 text-sl-label">
      <p role="status" className="font-semibold text-sl-on-surface">{rows.length} menu terdeteksi</p>
      <span className="text-sl-success">{valid.length} valid</span>
      <span className="text-sl-muted">{reviewCount} perlu diperiksa</span>
      {duplicateCount > 0 && <span className="text-sl-error">{duplicateCount} kemungkinan duplikat</span>}
    </div>
    <p className="text-sl-label text-sl-muted">Periksa nama, harga, dan deskripsi sebelum menyimpan. Menu duplikat perlu diubah namanya atau dihapus dari review.</p>
    {rows.length > 0 && <>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="min-w-0 flex-1 text-sl-label font-semibold text-sl-muted">
          Cari nama menu
          <span className="relative mt-1.5 block">
            <IconSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-sl-muted" />
            <input type="search" value={query} onChange={e => { setQuery(e.target.value); setPage(1) }}
              placeholder="Ketik nama menu" className={`${dashInput} pl-10`} />
          </span>
        </label>
        <label className="text-sl-label font-semibold text-sl-muted sm:w-48">
          Status
          <select value={status} onChange={e => { setStatus(e.target.value); setPage(1) }} className={`mt-1.5 ${dashInput}`}>
            <option value="">Semua</option><option value="valid">Valid</option>
            <option value="review">Perlu diperiksa</option><option value="duplicate">Duplikat</option>
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" disabled={busy || !valid.length} className={dashBtnGhost}
            onClick={() => setSelected(new Set(valid.map(r => r.id)))}>Pilih semua valid</button>
          <span className="text-sl-label text-sl-muted">{chosen.length} dipilih · semua halaman</span>
        </div>
        {chosen.length > 0 && <button type="button" disabled={busy} className="text-sl-label font-semibold text-sl-muted hover:underline" onClick={() => setSelected(new Set())}>Batalkan pilihan</button>}
      </div>
      <div className="overflow-hidden rounded-sl-md border border-sl-border">
        <div className="hidden grid-cols-[32px_minmax(0,2fr)_100px_minmax(0,1fr)_100px_76px] items-center gap-2 bg-sl-neutral/35 px-3 py-2 text-[12px] font-semibold text-sl-muted xl:grid">
          <span>Pilih</span><span>Nama menu</span><span>Harga (Rp)</span><span>Deskripsi</span><span>Status</span><span>Aksi</span>
        </div>
        {visible.map(r => <div key={r.id} className="border-t border-sl-border px-3 py-3 first:border-t-0">
          <div className="grid grid-cols-[24px_minmax(0,1fr)] items-start gap-2 xl:grid-cols-[32px_minmax(0,2fr)_100px_minmax(0,1fr)_100px_76px]">
            <input type="checkbox" aria-label={`Pilih ${r.name || 'item'}`} checked={selected.has(r.id) && r.status === 'valid'}
              disabled={busy || r.status !== 'valid'} onChange={() => toggle(r.id)} className="mt-2 accent-sl-primary" />
            <label className="min-w-0"><span className="text-[12px] text-sl-muted xl:sr-only">Nama menu</span>
              <input className={field} value={r.name ?? ''} disabled={busy} onChange={e => update(r.id, 'name', e.target.value)} /></label>
            <label className="col-start-2 min-w-0 xl:col-start-auto"><span className="text-[12px] text-sl-muted xl:sr-only">Harga (Rp)</span>
              <input type="number" min="0" step="1" className={field} value={r.price} disabled={busy} onChange={e => update(r.id, 'price', e.target.value)} /></label>
            <div className="col-start-2 min-w-0 xl:col-start-auto">
              <span className="text-[12px] text-sl-muted xl:sr-only">Deskripsi</span>
              <p title={r.description || ''} className="truncate py-2 text-sl-label text-sl-muted">{r.description || 'Tanpa deskripsi'}</p>
            </div>
            <div className="col-start-2 xl:col-start-auto"><DashStatusBadge status={r.status} /></div>
            <div className="col-start-2 flex items-center xl:col-start-auto">
              <button type="button" disabled={busy} aria-label={`Edit deskripsi ${r.name}`} title="Edit deskripsi" aria-expanded={editing === r.id}
                onClick={() => setEditing(editing === r.id ? null : r.id)} className={actionIcon}>
                <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m14 5 5 5M4 20l4-.8L19 8a2 2 0 0 0-3-3L5 16Z" /></svg>
              </button>
              <button type="button" disabled={busy} aria-label={`Hapus ${r.name} dari review`} title="Hapus dari review" onClick={() => remove(r.id)} className={`${actionIcon} hover:text-sl-error`}>
                <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7M14 10v7" /></svg>
              </button>
            </div>
          </div>
          {editing === r.id && <label className="mt-2 block text-sl-label font-semibold text-sl-muted">Deskripsi menu
            <textarea rows={3} className={`mt-1 ${field}`} value={r.description ?? ''} disabled={busy}
              onChange={e => update(r.id, 'description', e.target.value)} />
          </label>}
          {r.errors.length > 0 && <p className="mt-2 text-[12px] text-sl-error">{r.errors.join(' ')}</p>}
        </div>)}
        {!visible.length && <p className="p-4 text-sl-label text-sl-muted">Tidak ada hasil yang cocok. Ubah pencarian atau status.</p>}
      </div>
      {filtered.length > 0 && <nav aria-label="Halaman hasil OCR" className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sl-label text-sl-muted">Halaman {current} dari {pages} · {(current - 1) * SIZE + 1}–{Math.min(current * SIZE, filtered.length)} dari {filtered.length} hasil</p>
        {pages > 1 && <div className="flex gap-2">
          <button type="button" className={dashBtnGhost} disabled={current <= 1} onClick={() => setPage(current - 1)}>Sebelumnya</button>
          <button type="button" className={dashBtnGhost} disabled={current >= pages} onClick={() => setPage(current + 1)}>Berikutnya</button>
        </div>}
      </nav>}
    </>}
    {!rows.length && <p className="text-sl-label text-sl-muted">Belum ada hasil untuk ditinjau. Mulai scan baru untuk menambahkan hasil.</p>}
    {result && <div role="status" className="rounded-sl-md border border-sl-border bg-sl-neutral/30 p-3 text-sl-label">
      <p className="font-semibold">Berhasil {result.success} · Dilewati {result.skipped} · Gagal {result.failed.length}</p>
      {result.failed.map((f, i) => <p key={i} className="text-sl-error">{f.message}</p>)}
      {result.refreshError && <div><p className="text-sl-error">Katalog belum berhasil diperbarui. Muat ulang katalog sebelum mencoba lagi.</p>
        <button type="button" className={dashBtnGhost} disabled={busy} onClick={async () => {
          setBusy(true)
          try { await refresh(); setResult(old => ({ ...old, refreshError: false })) }
          catch { setResult(old => ({ ...old, refreshError: true })) }
          finally { setBusy(false) }
        }}>Muat ulang katalog</button></div>}
    </div>}
    <div className="flex flex-wrap items-center gap-2 border-t border-sl-border pt-3">
      {rows.length > 0 && <button type="button" className={dashBtnPrimary} disabled={busy || !chosen.length || result?.refreshError} onClick={() => setConfirm('save')}>
        {busy ? 'Menyimpan…' : `Simpan menu terpilih (${chosen.length})`}</button>}
      <button type="button" className={dashBtnGhost} disabled={busy} onClick={() => setConfirm('restart')}>Scan baru</button>
      {rows.length > 0 && <button type="button" className="px-2 py-2 text-sl-label font-semibold text-sl-muted hover:underline" disabled={busy} onClick={() => setConfirm('clear')}>Hapus hasil review</button>}
      {result?.success > 0 && <button type="button" className="px-2 py-2 text-sl-label font-semibold text-sl-primary hover:underline" disabled={busy} onClick={() => onCatalog?.()}>Ke daftar menu</button>}
    </div>
    <DashConfirm open={!!confirm} title={confirm === 'save' ? 'Simpan menu terpilih?' : 'Buang hasil review?'}
      message={confirm === 'save' ? `${chosen.length} menu valid akan ditambahkan ke katalog. Menu lama tidak diubah.` : 'Hasil yang belum disimpan akan dibuang. Katalog tetap tersimpan.'}
      confirmLabel={confirm === 'save' ? 'Simpan menu' : 'Buang hasil'} danger={confirm !== 'save'} busy={busy}
      onCancel={() => setConfirm('')} onConfirm={() => {
        if (confirm === 'save') return save()
        if (confirm === 'restart') onRestart()
        else { setRows([]); setSelected(new Set()); setConfirm('') }
      }} />
  </div>
}
