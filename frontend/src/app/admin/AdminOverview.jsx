import { useEffect, useState } from 'react'
import { api } from '../../lib/api.js'
import { Link } from '../router.jsx'

const CARDS = [
  { key: 'total_businesses', label: 'Total UMKM', icon: 'store', group: 'Ekosistem usaha' },
  { key: 'pending', label: 'Menunggu verifikasi', icon: 'clock', group: 'Ekosistem usaha', highlight: true },
  { key: 'verified', label: 'Terverifikasi', icon: 'check', group: 'Ekosistem usaha' },
  { key: 'rejected', label: 'Ditolak', icon: 'close', group: 'Ekosistem usaha' },
  { key: 'suspended', label: 'Disuspend', icon: 'pause', group: 'Ekosistem usaha' },
  { key: 'total_menus', label: 'Total menu', icon: 'menu', group: 'Aktivitas konten' },
  { key: 'posts_this_month', label: 'Konten dibuat bulan ini', icon: 'edit', group: 'Aktivitas konten' },
  { key: 'posted_this_month', label: 'Konten tayang bulan ini', icon: 'send', group: 'Aktivitas konten' },
  { key: 'posted_total', label: 'Total konten tayang', icon: 'stack', group: 'Aktivitas konten' },
]

const ICONS = {
  store: <><path d="M4 10v9.5h16V10M3 10l1.5-5h15L21 10" /><path d="M3 10a2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 3 0" /></>,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3.5 2" /></>,
  check: <><circle cx="12" cy="12" r="8.5" /><path d="m8 12 2.5 2.5L16 9" /></>,
  close: <><circle cx="12" cy="12" r="8.5" /><path d="m9 9 6 6m0-6-6 6" /></>,
  pause: <><circle cx="12" cy="12" r="8.5" /><path d="M10 9v6m4-6v6" /></>,
  menu: <><path d="M5 6h14M5 12h14M5 18h14" /><circle cx="3.5" cy="6" r=".5" fill="currentColor" /><circle cx="3.5" cy="12" r=".5" fill="currentColor" /><circle cx="3.5" cy="18" r=".5" fill="currentColor" /></>,
  edit: <><path d="M4 20h4l10.5-10.5a2.8 2.8 0 0 0-4-4L4 16v4Z" /><path d="m13 7 4 4" /></>,
  send: <><path d="m21 3-7.5 18-3.8-7.7L2 9.5 21 3Z" /><path d="M9.7 13.3 14 9" /></>,
  stack: <><rect x="4" y="4" width="13" height="13" rx="2" /><path d="M8 20h10a2 2 0 0 0 2-2V8" /></>,
}

function MetricIcon({ name, className = '' }) {
  return <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[name]}</svg>
}

function AdminOverview() {
  const [data, setData] = useState(null)
  const [logs, setLogs] = useState([])
  const [queue, setQueue] = useState(null)
  const [pubLogs, setPubLogs] = useState([])
  const [runningQueue, setRunningQueue] = useState(false)
  const [error, setError] = useState('')

  const loadAll = () =>
    Promise.all([
      api('/api/v1/super/overview'),
      api('/api/v1/super/audit-logs?limit=10'),
      api('/api/v1/super/publish/queue'),
      api('/api/v1/super/publish/logs?limit=10'),
    ])

  useEffect(() => {
    let alive = true
    loadAll()
      .then(([overview, audit, q, pLogs]) => {
        if (!alive) return
        setData(overview)
        setLogs(audit)
        setQueue(q)
        setPubLogs(pLogs ?? [])
      })
      .catch((err) => alive && setError(err.message))
    return () => {
      alive = false
    }
  }, [])

  async function runDueNow() {
    setRunningQueue(true)
    try {
      await api('/api/v1/super/publish/run-due?limit=10', { method: 'POST', body: '{}' })
      const [overview, audit, q, pLogs] = await loadAll()
      setData(overview)
      setLogs(audit)
      setQueue(q)
      setPubLogs(pLogs ?? [])
    } catch (err) {
      setError(err.message)
    } finally {
      setRunningQueue(false)
    }
  }

  if (error) {
    return <p role="alert" className="rounded-sl-md border border-sl-error/30 bg-sl-error/10 px-4 py-3 font-sl-body text-sl-body text-sl-error">{error}</p>
  }
  if (!data) {
    return <div className="rounded-sl-lg border border-sl-border bg-sl-surface p-6 font-sl-body text-sl-body text-sl-muted">Memuat ringkasan platform…</div>
  }

  const businessCards = CARDS.filter((card) => card.group === 'Ekosistem usaha')
  const contentCards = CARDS.filter((card) => card.group === 'Aktivitas konten')

  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-sl-lg border border-sl-primary/20 bg-sl-surface shadow-[0_8px_30px_rgba(11,16,32,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-4 bg-sl-dawn/40 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-sl-md bg-sl-primary text-sl-on-primary">
              <MetricIcon name="store" className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-sl-display text-sl-title font-bold text-sl-on-surface">Ekosistem usaha</h2>
              <p className="font-sl-body text-sl-label text-sl-muted">Status dan pertumbuhan UMKM terdaftar</p>
            </div>
          </div>
          <Link href="/admin/umkm" className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-sl-primary/35 bg-sl-surface px-4 font-sl-body text-sl-label font-semibold text-sl-on-surface transition-colors hover:bg-sl-dawn/70">
            Kelola UMKM <span className="text-sl-primary" aria-hidden="true">→</span>
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3 sm:p-5 xl:grid-cols-5">
          {businessCards.map((card) => (
            <div key={card.key} className={`rounded-sl-md border p-4 ${card.highlight && data[card.key] > 0 ? 'border-sl-primary/35 bg-sl-dawn/35' : 'border-sl-border bg-sl-surface'}`}>
              <div className="flex items-start justify-between gap-2">
                <span className={`grid h-9 w-9 place-items-center rounded-sl-md ${card.highlight && data[card.key] > 0 ? 'bg-sl-primary text-sl-on-primary' : 'bg-sl-neutral text-sl-muted'}`}>
                  <MetricIcon name={card.icon} className="h-[18px] w-[18px]" />
                </span>
                {card.highlight && data[card.key] > 0 && <span className="mt-1 h-2 w-2 rounded-full bg-sl-primary" aria-label="Perlu ditinjau" />}
              </div>
              <p className="mt-4 font-sl-display text-[28px] font-extrabold leading-none text-sl-on-surface">{data[card.key] ?? 0}</p>
              <p className="mt-2 font-sl-body text-[13px] font-semibold leading-snug text-sl-muted">{card.label}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="overflow-hidden rounded-sl-lg border border-sl-border bg-sl-surface shadow-[0_8px_30px_rgba(11,16,32,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-sl-border px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-sl-md bg-sl-neutral text-sl-primary"><MetricIcon name="edit" className="h-5 w-5" /></span>
            <div>
              <h2 className="font-sl-display text-sl-title font-bold">Aktivitas konten</h2>
              <p className="font-sl-body text-sl-label text-sl-muted">Ringkasan penerbitan di platform</p>
            </div>
          </div>
          <Link href="/admin/moderation" className="font-sl-body text-sl-label font-semibold text-sl-primary hover:underline">Buka moderasi →</Link>
        </div>
        <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4 sm:p-5">
          {contentCards.map((card) => (
            <div key={card.key} className="flex items-center gap-3 rounded-sl-md border border-sl-border bg-sl-neutral/40 p-4">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-sl-md bg-sl-surface text-sl-primary"><MetricIcon name={card.icon} className="h-[18px] w-[18px]" /></span>
              <div className="min-w-0">
                <p className="font-sl-display text-2xl font-extrabold leading-none">{data[card.key] ?? 0}</p>
                <p className="mt-1.5 font-sl-body text-[12px] font-semibold leading-snug text-sl-muted">{card.label}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {data.pending > 0 && (
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-sl-lg border border-sl-primary/30 bg-sl-dawn/35 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-full bg-sl-primary text-sl-on-primary"><MetricIcon name="clock" className="h-5 w-5" /></span>
            <div>
              <p className="font-sl-body text-sl-label font-bold">Ada {data.pending} pendaftar menunggu verifikasi</p>
              <p className="font-sl-body text-[13px] text-sl-muted">Tinjau data usaha untuk menjaga kualitas direktori.</p>
            </div>
          </div>
          <Link href="/admin/umkm" className="inline-flex min-h-[40px] items-center justify-center rounded-full bg-sl-primary px-4 font-sl-body text-sl-label font-semibold text-sl-on-primary hover:opacity-90">Tinjau pendaftar <span className="ml-2" aria-hidden="true">→</span></Link>
        </section>
      )}

      {queue && (
        <section className="rounded-sl-lg border border-sl-border bg-sl-surface p-5 shadow-[0_8px_30px_rgba(11,16,32,0.04)] sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-sl-body text-[11px] font-bold uppercase tracking-[0.15em] text-sl-primary">
                Auto-post & Meta Graph ({(queue.publish_mode || 'mock').toUpperCase()} · {queue.meta_graph_version || 'v21.0'})
              </p>
              <h2 className="mt-1 font-sl-display text-sl-title font-bold">Antrean Publikasi</h2>
            </div>
            <button
              type="button"
              disabled={runningQueue}
              onClick={runDueNow}
              className="inline-flex min-h-[40px] items-center justify-center rounded-full bg-sl-primary px-4 font-sl-body text-sl-label font-semibold text-sl-on-primary hover:opacity-90 disabled:opacity-50"
            >
              {runningQueue ? 'Menjalankan…' : 'Jalankan antrean sekarang'}
            </button>
          </div>
          {!queue.media_https_ok && (
            <p role="alert" className={`rounded-sl-md border px-4 py-3 font-sl-body text-sl-label ${queue.publish_mode === 'live' ? 'border-sl-error/40 bg-sl-error/10 text-sl-error' : 'border-sl-warning/40 bg-sl-warning/15 text-sl-on-surface'}`}>
              <strong>Peringatan PUBLIC_MEDIA_BASE_URL:</strong> <code>{queue.public_media_base_url || 'belum diatur'}</code> belum memakai HTTPS.
            </p>
          )}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              ['Jatuh tempo', queue.due],
              ['Scheduled', queue.scheduled],
              ['Publishing', queue.publishing],
              ['Gagal 24j', queue.failed_24h],
              ['Tayang 24j', queue.posted_24h],
            ].map(([label, val]) => (
              <div key={label} className="rounded-sl-md border border-sl-border bg-sl-neutral/35 p-3">
                <p className="font-sl-display text-2xl font-extrabold text-sl-on-surface">{val ?? 0}</p>
                <p className="mt-1 font-sl-body text-[12px] font-semibold text-sl-muted">{label}</p>
              </div>
            ))}
          </div>
          {pubLogs.length > 0 && (
            <div className="border-t border-sl-border pt-3">
              <p className="mb-2 font-sl-body text-[12px] font-bold text-sl-on-surface">Log Publish Terbaru</p>
              <ul className="space-y-1.5">
                {pubLogs.map((pl) => (
                  <li key={pl.id} className="flex flex-wrap items-center justify-between gap-2 rounded-sl-sm border border-sl-border bg-sl-neutral/25 px-3 py-2 font-sl-body text-[12px]">
                    <span className="text-sl-on-surface">
                      Post #{pl.post_id} · <span className="capitalize">{pl.platform}</span> · <span className="font-bold uppercase">{pl.publish_mode || 'mock'}</span> · {pl.status}
                      {pl.response_code ? ` (${pl.response_code})` : ''}
                    </span>
                    <span className="font-mono text-sl-muted">{pl.published_external_id || pl.error_message || '-'}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      <section className="rounded-sl-lg border border-sl-border bg-sl-surface p-5 shadow-[0_8px_30px_rgba(11,16,32,0.04)] sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <p className="font-sl-body text-[11px] font-bold uppercase tracking-[0.15em] text-sl-primary">Audit trail</p>
            <h2 className="mt-1 font-sl-display text-sl-title font-bold">Aktivitas admin terbaru</h2>
          </div>
          <span className="hidden rounded-full border border-sl-border bg-sl-neutral px-3 py-1 font-sl-body text-[12px] font-semibold text-sl-muted sm:inline-flex">10 aktivitas terakhir</span>
        </div>
        {logs.length === 0 ? (
          <p className="rounded-sl-md border border-dashed border-sl-border px-4 py-6 text-center font-sl-body text-sl-label text-sl-muted">Belum ada aksi tercatat.</p>
        ) : (
          <ol className="space-y-2">
            {logs.map((log) => (
              <li key={log.id} className="flex gap-3 rounded-sl-md border border-sl-border bg-sl-neutral/30 px-3.5 py-3 sm:px-4">
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-sl-primary" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="break-words font-sl-body text-sl-label font-semibold text-sl-on-surface">
                    {log.action} <span className="px-1 text-sl-muted">·</span> {log.target_name || `${log.target_type} #${log.target_id}`}
                  </p>
                  <p className="mt-1 break-words font-sl-body text-[12px] text-sl-muted">
                    {log.actor} · {log.created_at}{log.note ? ` · ${log.note}` : ''}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  )
}

export default AdminOverview
