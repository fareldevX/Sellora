import { useEffect, useState } from 'react'
import { api } from '../../lib/api.js'
import { Link } from '../router.jsx'
import { Panel } from '../dashboard/shared.jsx'
import { toast } from '../../lib/toast.js'
import { btnDark } from '../../lib/ui.js'

const CARDS = [
  { key: 'total_businesses', label: 'Total UMKM' },
  { key: 'pending', label: 'Menunggu verifikasi' },
  { key: 'verified', label: 'Terverifikasi' },
  { key: 'rejected', label: 'Ditolak' },
  { key: 'suspended', label: 'Disuspend' },
  { key: 'total_menus', label: 'Total menu' },
  { key: 'posts_this_month', label: 'Konten dibuat bulan ini' },
  { key: 'posted_this_month', label: 'Konten tayang bulan ini' },
  { key: 'posted_total', label: 'Total konten POSTED' },
]

function AdminOverview() {
  const [data, setData] = useState(null)
  const [logs, setLogs] = useState([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const loadOverview = () => api('/api/v1/super/overview').then(setData)

  async function runDue() {
    setBusy(true)
    try {
      const results = await api('/api/v1/super/publish/run-due', { method: 'POST' })
      const ok = results.filter((r) => r.status === 'posted').length
      toast(`Antrean dijalankan: ${ok}/${results.length} terkirim`, 'success')
      await loadOverview()
    } catch (err) {
      toast(`Jalankan antrean gagal: ${err.message}`, 'error')
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    let alive = true
    Promise.all([api('/api/v1/super/overview'), api('/api/v1/super/audit-logs?limit=10')])
      .then(([overview, audit]) => {
        if (!alive) return
        setData(overview)
        setLogs(audit)
      })
      .catch((err) => alive && setError(err.message))
    return () => {
      alive = false
    }
  }, [])

  if (error) return <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>
  if (!data) return <p className="text-sm text-slate-500">Memuat ringkasan platform…</p>

  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {CARDS.map((card) => (
          <div key={card.key} className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{card.label}</p>
            <p className="mt-1 text-3xl font-bold text-slate-900">{data[card.key] ?? 0}</p>
          </div>
        ))}
      </div>

      {data.pending > 0 && (
        <p className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Ada {data.pending} pendaftar menunggu verifikasi.{' '}
          <Link href="/admin/umkm" className="font-semibold underline">
            Buka daftar pendaftar
          </Link>
        </p>
      )}

      <Panel
        title="Antrean auto-post"
        action={
          <button disabled={busy} onClick={runDue} className={btnDark}>
            Jalankan antrean sekarang
          </button>
        }
      >
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {[
            ['due', 'Jatuh tempo'],
            ['scheduled', 'Scheduled'],
            ['publishing', 'Publishing'],
            ['failed_24h', 'Gagal 24 jam'],
            ['posted_24h', 'Tayang 24 jam'],
          ].map(([key, label]) => (
            <div key={key} className="rounded-lg border border-slate-200 px-3 py-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
              <p className="text-2xl font-bold text-slate-900">{data.publish?.[key] ?? 0}</p>
            </div>
          ))}
        </div>
        {(data.publish?.failed_24h ?? 0) > 0 && (
          <p className="text-xs font-semibold text-rose-700">
            Ada {data.publish.failed_24h} post gagal 24 jam terakhir — cek /admin/moderation atau log publish.
          </p>
        )}
      </Panel>

      <Panel title="WhatsApp companion">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-200 p-3">
            <p className="text-xs text-slate-500">Mode WA</p>
            <p className="text-lg font-bold text-slate-900">{data.whatsapp?.mode ?? 'mock'}</p>
          </div>
          <div className="rounded-xl border border-slate-200 p-3">
            <p className="text-xs text-slate-500">Nomor terhubung</p>
            <p className="text-lg font-bold text-slate-900">{data.whatsapp?.links_verified ?? 0}</p>
          </div>
          <div className="rounded-xl border border-slate-200 p-3">
            <p className="text-xs text-slate-500">Gagal kirim 24 jam</p>
            <p className="text-lg font-bold text-slate-900">{data.whatsapp?.failed_24h ?? 0}</p>
          </div>
          <div className="rounded-xl border border-slate-200 p-3">
            <p className="text-xs text-slate-500">Batas / UMKM / jam</p>
            <p className="text-lg font-bold text-slate-900">{data.whatsapp?.rate_limit_per_hour ?? 20}</p>
          </div>
        </div>
        {(data.whatsapp?.rate_limited_24h ?? 0) > 0 && (
          <p className="mt-2 text-xs font-semibold text-amber-700">
            {data.whatsapp.rate_limited_24h} pesan tertahan rate limit 24 jam terakhir (indikasi spam atau loop webhook).
          </p>
        )}
      </Panel>

      <Panel title="Aktivitas admin terbaru">
        {logs.length === 0 ? (
          <p className="text-sm text-slate-500">Belum ada aksi tercatat.</p>
        ) : (
          <ul className="space-y-2">
            {logs.map((log) => (
              <li key={log.id} className="rounded-lg border border-slate-200 px-3 py-2 text-sm">
                <p className="font-semibold text-slate-900">
                  {log.action} · {log.target_name || `${log.target_type} #${log.target_id}`}
                </p>
                <p className="text-xs text-slate-500">
                  {log.actor} · {log.created_at}
                  {log.note ? ` · ${log.note}` : ''}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  )
}

export default AdminOverview
