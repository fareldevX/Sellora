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
    setDetail({ business: row, products: [], posts: [] })
    setReason('')
    try {
      const data = await api(`/api/v1/super/businesses/${row.id}`)
      setDetail(data)
    } catch (err) {
      toast(err.message, 'error')
      setDetail(null)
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
        setDetail(await api(`/api/v1/super/businesses/${target.id}`))
      }
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  function ask(action, row, label, extra = {}) {
    setConfirm({ action, row, label, ...extra })
  }

  const actionsFor = (row) => (
    <div className="flex flex-wrap gap-2">
      {row.verification_status !== 'verified' && (
        <button disabled={busy} onClick={() => ask('verify', row, 'Setujui (Verify)')} className={btnPrimary}>
          Setujui (Verify)
        </button>
      )}
      <button
        disabled={busy}
        onClick={() => ask('reject', row, 'Tolak pengajuan', { danger: true })}
        className="rounded-lg border border-rose-300 px-3 py-1.5 text-sm font-semibold text-rose-700 disabled:opacity-50"
      >
        Tolak
      </button>
      {row.verification_status === 'suspended' ? (
        <button disabled={busy} onClick={() => ask('activate', row, 'Aktifkan Kembali')} className={btnGhost}>
          Aktifkan Kembali
        </button>
      ) : (
        <button
          disabled={busy}
          onClick={() => ask('suspend', row, 'Suspend usaha', { danger: true })}
          className={btnGhost}
        >
          Suspend
        </button>
      )}
    </div>
  )

  return (
    <>
      <Panel title="Antrean verifikasi & manajemen UMKM">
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
                <button onClick={() => openDetail(row)} className={btnGhost}>
                  Tinjau
                </button>
              </div>
            </li>
          ))}
        </ul>
      </Panel>

      {detail?.business && (
        <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/40" onClick={() => setDetail(null)}>
          <aside
            className="h-full w-full max-w-md overflow-y-auto bg-white p-4 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-3">
                {detail.business.logo_url ? (
                  <img src={detail.business.logo_url} alt="" className="h-12 w-12 rounded-lg object-cover" />
                ) : (
                  <span className="flex h-12 w-12 items-center justify-center rounded-lg bg-violet-100 text-lg font-bold text-violet-700">
                    {detail.business.name?.slice(0, 1)}
                  </span>
                )}
                <div>
                  <p className="font-semibold text-slate-900">{detail.business.name}</p>
                  <p className="text-xs text-slate-500">{detail.business.slug}</p>
                </div>
              </div>
              <button onClick={() => setDetail(null)} className="rounded-lg border border-slate-300 px-3 py-1 text-sm font-semibold text-slate-700">
                Tutup
              </button>
            </div>

            <p className="mt-3 text-sm text-slate-700">
              {detail.business.category || '-'} · {detail.business.city || '-'}
            </p>
            <p className="text-sm text-slate-600">Alamat: {detail.business.address || '-'}</p>
            <p className="text-sm text-slate-600">Jam buka: {detail.business.open_hours || '-'}</p>
            <p className="text-sm text-slate-600">Kontak: WA {detail.business.whatsapp || '-'}</p>
            {detail.business.description && <p className="mt-1 text-sm text-slate-600">{detail.business.description}</p>}
            <p className={`mt-2 inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${VERIFY_STYLE[detail.business.verification_status] ?? ''}`}>
              {VERIFY_LABEL[detail.business.verification_status] ?? detail.business.verification_status}
            </p>
            {detail.business.rejection_reason && (
              <p className="mt-2 text-sm text-rose-700">Alasan penolakan terakhir: {detail.business.rejection_reason}</p>
            )}

            <div className="mt-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Menu terupload ({detail.products?.length ?? 0})
              </p>
              {(detail.products?.length ?? 0) === 0 ? (
                <p className="mt-1 text-sm text-slate-500">Belum ada menu.</p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {detail.products.map((product) => (
                    <li key={product.id} className="flex items-center gap-2 rounded-lg border border-slate-200 p-2">
                      {product.photo_url ? (
                        <img src={product.photo_url} alt="" className="h-12 w-12 rounded object-cover" />
                      ) : (
                        <span className="flex h-12 w-12 items-center justify-center rounded bg-slate-100 text-xs text-slate-400">
                          no foto
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">{product.name}</p>
                        <p className="text-xs text-slate-500">
                          {rupiah(product.price)} {product.available ? '' : '· habis'}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <label className="mt-4 block text-xs font-semibold uppercase tracking-wide text-slate-500">
              Alasan penolakan / catatan admin
              <textarea
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                rows={2}
                placeholder="Wajib diisi kalau mau menolak"
                className={`${input} mt-1`}
              />
            </label>
            <div className="mt-3">{actionsFor(detail.business)}</div>
            <p className="mt-3 text-xs text-slate-500">
              {detail.posts?.length ?? 0} konten terbaru tercatat
              {detail.business.verified_at ? ` · diverifikasi ${detail.business.verified_at}` : ''}
              {detail.business.verified_by ? ` oleh ${detail.business.verified_by}` : ''}
            </p>
          </aside>
        </div>
      )}

      <Confirm
        open={Boolean(confirm)}
        title={`${confirm?.label ?? ''} - ${confirm?.row?.name ?? ''}`}
        message={
          confirm?.action === 'reject' && !reason.trim()
            ? 'Alasan penolakan masih kosong. Tulis alasan di kotak catatan dulu.'
            : confirm?.message ?? 'Aksi ini tercatat di audit log admin.'
        }
        confirmLabel="Lanjutkan"
        danger={confirm?.danger}
        busy={busy}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          if (confirm.action === 'reject' && !reason.trim()) {
            toast('Alasan penolakan wajib diisi', 'error')
            setConfirm(null)
            return
          }
          const body = confirm.action === 'reject' ? { reason } : confirm.action === 'verify' || confirm.action === 'suspend' ? { note: reason } : {}
          runAction(confirm.action, confirm.row, body, `${confirm.label} berhasil`)
        }}
      />
    </>
  )
}

export default AdminUmkm
