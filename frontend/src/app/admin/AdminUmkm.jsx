import { useCallback, useEffect, useState } from 'react'
import { api, rupiah } from '../../lib/api.js'
import { toast } from '../../lib/toast.js'
import { btnGhost, btnPrimary, input, VERIFY_LABEL, VERIFY_STYLE } from '../../lib/ui.js'
import { Confirm, Panel, Spinner } from '../dashboard/shared.jsx'

const FILTERS = ['pending', 'verified', 'rejected', 'suspended', '']

function AdminUmkm() {
  const [rows, setRows] = useState([])
  const [status, setStatus] = useState('pending')
  const [q, setQ] = useState('')
  const [detail, setDetail] = useState(null)
  const [busy, setBusy] = useState(false)
  const [reason, setReason] = useState('')
  const [confirm, setConfirm] = useState(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(() => {
    const params = new URLSearchParams()
    if (status) params.set('status', status)
    if (q.trim()) params.set('q', q.trim())
    return api(`/api/v1/super/businesses${params.toString() ? `?${params}` : ''}`)
  }, [status, q])

  useEffect(() => {
    let alive = true
    const timer = setTimeout(() => {
      load()
        .then((items) => alive && setRows(items))
        .catch((err) => alive && toast(err.message, 'error'))
        .finally(() => alive && setLoading(false))
    }, 250)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [load])

  async function openDetail(row) {
    setDetail(null)
    setReason('')
    try {
      const data = await api(`/api/v1/super/businesses/${row.id}`)
      setDetail(data)
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  async function runAction(action, target, body, label) {
    setBusy(true)
    try {
      await api(`/api/v1/super/businesses/${target.id}/${action}`, { method: 'POST', body: JSON.stringify(body ?? {}) })
      toast(label, 'success')
      setConfirm(null)
      setRows(await load())
      if (detail) {
        const fresh = await api(`/api/v1/super/businesses/${target.id}`)
        setDetail(fresh)
      }
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Panel title="Pendaftar UMKM">
        <div className="flex flex-wrap items-center gap-2">
          {FILTERS.map((item) => (
            <button
              key={item || 'all'}
              onClick={() => setStatus(item)}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                status === item ? 'bg-violet-600 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              {item ? VERIFY_LABEL[item] : 'Semua'}
            </button>
          ))}
        </div>
        <input
          type="search"
          value={q}
          onChange={(event) => setQ(event.target.value)}
          placeholder="Cari nama usaha, slug, atau kota"
          className={`${input} w-full`}
          aria-label="Cari pendaftar"
        />
        {loading && <Spinner label="Memuat pendaftar…" />}
        {!loading && rows.length === 0 && <p className="text-sm text-slate-500">Tidak ada UMKM untuk filter ini.</p>}

        <ul className="space-y-2">
          {rows.map((row) => (
            <li key={row.id} className="rounded-xl border border-slate-200 p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 font-semibold text-slate-900">
                    {row.name}
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${VERIFY_STYLE[row.verification_status] ?? ''}`}>
                      {VERIFY_LABEL[row.verification_status] ?? row.verification_status}
                    </span>
                  </p>
                  <p className="text-xs text-slate-500">
                    {row.slug} · {row.category || 'tanpa kategori'} · {row.city || 'tanpa kota'} · {row.menu_count} menu ·{' '}
                    {row.post_count} konten
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button onClick={() => openDetail(row)} className={btnGhost}>
                    Detail
                  </button>
                  {row.verification_status !== 'verified' && (
                    <button
                      disabled={busy}
                      onClick={() => setConfirm({ action: 'verify', row, label: 'Setujui (Verify)' })}
                      className={btnPrimary}
                    >
                      Setujui
                    </button>
                  )}
                  {row.verification_status !== 'suspended' && (
                    <button
                      disabled={busy}
                      onClick={() => setConfirm({ action: 'suspend', row, label: 'Suspend' })}
                      className="rounded-lg border border-rose-300 px-3 py-1.5 text-sm font-semibold text-rose-700 disabled:opacity-50"
                    >
                      Suspend
                    </button>
                  )}
                  {row.verification_status === 'suspended' && (
                    <button disabled={busy} onClick={() => setConfirm({ action: 'activate', row, label: 'Aktifkan Kembali' })} className={btnGhost}>
                      Aktifkan Kembali
                    </button>
                  )}
                </div>
              </div>
              {detail?.business?.id === row.id && <Detail data={detail} />}
            </li>
          ))}
        </ul>
      </Panel>

      {detail?.business && (
        <Panel title={`Aksi untuk ${detail.business.name}`}>
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
            Alasan penolakan / catatan admin
            <textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              rows={2}
              placeholder="Tulis alasan penolakan atau catatan (wajib untuk Tolak)"
              className={`${input} mt-1`}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              disabled={busy}
              onClick={() => setConfirm({ action: 'verify', row: detail.business, label: 'Setujui (Verify)' })}
              className={btnPrimary}
            >
              Setujui (Verify)
            </button>
            <button
              disabled={busy}
              onClick={() => setConfirm({ action: 'reject', row: detail.business, label: `Tolak ${detail.business.name}`, message: reason || 'Isi alasan penolakan di kotak di atas dulu kalau mau menolak.', danger: true })}
              className="rounded-lg border border-rose-300 px-3 py-1.5 text-sm font-semibold text-rose-700 disabled:opacity-50"
            >
              Tolak (dengan alasan)
            </button>
            <button disabled={busy} onClick={() => setConfirm({ action: 'suspend', row: detail.business, label: 'Suspend' })} className={btnGhost}>
              Suspend
            </button>
            <button disabled={busy} onClick={() => setConfirm({ action: 'activate', row: detail.business, label: 'Aktifkan Kembali' })} className={btnGhost}>
              Aktifkan Kembali
            </button>
          </div>
        </Panel>
      )}

      <Confirm
        open={Boolean(confirm)}
        title={`${confirm?.label ?? ''} - ${confirm?.row?.name ?? ''}`}
        message={confirm?.message ?? 'Aksi ini tercatat di audit log admin.'}
        confirmLabel="Lanjutkan"
        danger={confirm?.danger || confirm?.action === 'suspend'}
        busy={busy}
        onCancel={() => setConfirm(null)}
        onConfirm={() =>
          runAction(
            confirm.action,
            confirm.row,
            confirm.action === 'reject' ? { reason } : confirm.action === 'verify' || confirm.action === 'suspend' ? { note: reason } : {},
            `${confirm.label} berhasil`,
          )
        }
      />
    </>
  )
}

function Detail({ data }) {
  const { business, products = [], posts = [] } = data
  return (
    <div className="mt-3 space-y-2 rounded-lg bg-slate-50 p-3 text-sm">
      <p className="font-semibold text-slate-900">{business.name}</p>
      <p className="text-slate-600">
        {business.category || '-'} · {business.city || '-'} · WA {business.whatsapp || '-'}
      </p>
      <p className="text-slate-600">Alamat: {business.address || '-'}</p>
      <p className="text-slate-600">Jam buka: {business.open_hours || '-'}</p>
      {business.description && <p className="text-slate-600">{business.description}</p>}
      {business.rejection_reason && <p className="text-rose-700">Alasan penolakan terakhir: {business.rejection_reason}</p>}
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Sampel menu ({products.length})</p>
        <ul className="mt-1 space-y-1">
          {products.slice(0, 5).map((p) => (
            <li key={p.id} className="text-slate-700">
              {p.name} - {rupiah(p.price)} {p.available ? '' : '(habis)'}
            </li>
          ))}
          {products.length === 0 && <li className="text-slate-500">Belum ada menu.</li>}
        </ul>
      </div>
      <p className="text-xs text-slate-500">
        {posts.length} konten terbaru tercatat
        {business.verified_at ? ` · diverifikasi ${business.verified_at}` : ''}
        {business.verified_by ? ` oleh ${business.verified_by}` : ''}
      </p>
    </div>
  )
}

export default AdminUmkm
