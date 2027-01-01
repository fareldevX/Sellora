import { useCallback, useEffect, useRef, useState } from 'react'
import { ApprovalJournalCard, ApprovalPostCard, ApprovalHistoryDialog } from './ApprovalCards.jsx'
import MetricCards from './ui/MetricCards.jsx'
import { api, rupiah } from '../../lib/api.js'
import { toast } from '../../lib/toast.js'
import { navigate } from '../router.js'
import { Link } from '../router.jsx'
import {
  IconBarChart,
  IconCalendar,
  IconClock,
  IconSparkle,
  IconTaskAlt,
  IconTrendUp,
  IconWallet,
  IconReceivable,
  IconPayable,
  IconPackage,
} from './ui/DashIcons.jsx'
import {
  DashConfirm,
  DashNote,
  DashPanel,
  DashSkeleton,
  dashBtnGhost,
  dashBtnPrimary,
  dashBtnSecondary,
} from './ui/DashPrimitives.jsx'

const CARDS = [
  {
    key: 'total_menus', label: 'Total Menu', href: '/dashboard/menus', hint: 'Menu terdaftar', Icon: IconBarChart,
    tile: 'bg-sl-dawn/55 text-sl-primary',
  },
  {
    key: 'draft_count', label: 'Draft Menunggu Review', href: '/dashboard/calendar', hint: 'Butuh persetujuan', Icon: IconClock,
    tile: 'bg-sl-warning/20 text-sl-on-warning',
  },
  {
    key: 'today_schedule', label: 'Jadwal Hari Ini', href: '/dashboard/calendar', hint: 'Terjadwal WIB', Icon: IconCalendar,
    tile: 'bg-sl-agent/10 text-sl-agent',
  },
  {
    key: 'posted_count', label: 'Konten Tayang', href: '/dashboard/calendar', hint: 'Sudah dipublikasi', Icon: IconTaskAlt,
    tile: 'bg-sl-success/10 text-sl-success',
  },
]

function timeGreeting() {
  const hour = new Date().getHours()
  if (hour < 11) return 'Selamat pagi'
  if (hour < 15) return 'Selamat siang'
  if (hour < 18) return 'Selamat sore'
  return 'Selamat malam'
}

function Overview({
  business,
  overview: propOverview,
  pendingPosts = [],
  pendingJournals = [],
  ledgerSummary,
  topRecommendation,
  onChanged,
  onCreateContentForProduct,
}) {
  const [data, setData] = useState(propOverview ?? null)
  const [products, setProducts] = useState([])
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState('')
  const [rejectTarget, setRejectTarget] = useState(null)
  const [approveTarget, setApproveTarget] = useState(null)
  const [historyTarget, setHistoryTarget] = useState(null)
  const [logs, setLogs] = useState([])
  const [logsBusy, setLogsBusy] = useState(false)
  const [logsError, setLogsError] = useState('')
  const historyDialog = useRef(null)
  const historyRequest = useRef(0)

  async function openHistory(kind, item) {
    const request = ++historyRequest.current
    setHistoryTarget({ kind, item })
    setLogs([])
    setLogsError('')
    setLogsBusy(true)
    try {
      const path = kind === 'journal' ? `/api/v1/admin/bookkeeping/journals/${item.id}/logs` : `/api/v1/admin/posts/${item.id}/logs`
      const list = await api(path)
      if (request === historyRequest.current) setLogs(list ?? [])
    } catch (err) {
      if (request === historyRequest.current) setLogsError(err.message)
    } finally {
      if (request === historyRequest.current) setLogsBusy(false)
    }
  }

  useEffect(() => {
    if (!historyTarget) return
    const previous = document.activeElement
    const node = historyDialog.current
    const focusable = () => [...(node?.querySelectorAll('button:not(:disabled), a[href], [tabindex="0"]') ?? [])]
    focusable()[0]?.focus()
    const keydown = e => {
      if (e.key === 'Escape') { historyRequest.current++; setHistoryTarget(null); return }
      if (e.key !== 'Tab') return
      const elements = focusable()
      if (!elements.length) { e.preventDefault(); return }
      if (e.shiftKey && document.activeElement === elements[0]) { e.preventDefault(); elements.at(-1).focus() }
      else if (!e.shiftKey && document.activeElement === elements.at(-1)) { e.preventDefault(); elements[0].focus() }
    }
    document.addEventListener('keydown', keydown)
    return () => { document.removeEventListener('keydown', keydown); if (previous instanceof HTMLElement && previous.isConnected) previous.focus() }
  }, [historyTarget])
  const [finance, setFinance] = useState(null)
  const [financeError, setFinanceError] = useState('')
  const [financeRetry, setFinanceRetry] = useState(0)
  const [financeUpdated, setFinanceUpdated] = useState(null)

  useEffect(() => {
    let alive = true
    let loading = false
    const refresh = async () => {
      if (loading || document.visibilityState === 'hidden') return
      loading = true
      try {
        const report = await api('/api/v1/admin/bookkeeping/reports')
        if (alive) { setFinance(report); setFinanceError(''); setFinanceUpdated(new Date()) }
      } catch (err) {
        if (alive) setFinanceError(err.message)
      } finally { loading = false }
    }
    refresh()
    const timer = window.setInterval(refresh, 30000)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      alive = false
      window.clearInterval(timer)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [ledgerSummary, financeRetry])

  const verified = (business?.verification_status ?? 'verified') === 'verified'

  const loadLocal = useCallback(async () => {
    try {
      const [ov, prods] = await Promise.all([
        api('/api/v1/admin/overview'),
        api('/api/v1/admin/products'),
      ])
      setData(ov)
      setProducts(prods ?? [])
      setError('')
    } catch (err) {
      setError(err.message)
    }
  }, [])

  useEffect(() => {
    let alive = true
    Promise.all([api('/api/v1/admin/overview'), api('/api/v1/admin/products')])
      .then(([ov, prods]) => {
        if (!alive) return
        setData(ov)
        setProducts(prods ?? [])
      })
      .catch((err) => alive && setError(err.message))
    return () => {
      alive = false
    }
  }, [])

  const totalPending = pendingPosts.length + pendingJournals.length

  async function approvePost(post) {
    if (!verified) {
      toast('Persetujuan publish terkunci sampai usaha diverifikasi admin', 'error')
      return
    }
    setBusyId(`post-${post.id}`)
    try {
      await api(`/api/v1/admin/posts/${post.id}/approve`, {
        method: 'POST',
        body: JSON.stringify({ note: 'disetujui dari beranda' }),
      })
      toast(`Konten #${post.id} disetujui`, 'success')
      await loadLocal()
      onChanged?.()
      return true
    } catch (err) {
      toast(`Gagal menyetujui: ${err.message}`, 'error')
      return false
    } finally {
      setBusyId('')
    }
  }

  async function rejectPost(post) {
    setBusyId(`post-${post.id}`)
    try {
      await api(`/api/v1/admin/posts/${post.id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ note: 'ditolak dari beranda' }),
      })
      toast(`Konten #${post.id} diarsipkan`, 'success')
      setRejectTarget(null)
      await loadLocal()
      onChanged?.()
      return true
    } catch (err) {
      toast(`Gagal menolak: ${err.message}`, 'error')
    } finally {
      setBusyId('')
    }
  }

  async function approveJournal(journal) {
    setBusyId(`journal-${journal.id}`)
    try {
      await api(`/api/v1/admin/bookkeeping/journals/${journal.id}/approve`, {
        method: 'POST',
        body: JSON.stringify({ note: 'dikunci oleh pemilik dari beranda' }),
      })
      toast(`Jurnal #${journal.id} dikunci`, 'success')
      await loadLocal()
      onChanged?.()
      return true
    } catch (err) {
      toast(`Gagal mengunci jurnal: ${err.message}`, 'error')
      return false
    } finally {
      setBusyId('')
    }
  }

  async function rejectJournal(journal) {
    setBusyId(`journal-${journal.id}`)
    try {
      await api(`/api/v1/admin/bookkeeping/journals/${journal.id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ note: 'ditolak pemilik dari beranda' }),
      })
      toast(`Jurnal #${journal.id} ditolak`, 'success')
      setRejectTarget(null)
      await loadLocal()
      onChanged?.()
    } catch (err) {
      toast(`Gagal menolak jurnal: ${err.message}`, 'error')
    } finally {
      setBusyId('')
    }
  }

  if (error) return <DashNote text={error} tone="error" />
  if (!data) return <DashSkeleton rows={5} />

  const fallbackProduct = products.find((p) => p.available) ?? products[0] ?? null
  const promoProduct = topRecommendation?.product ?? fallbackProduct

  return (
    <div className="flex flex-col gap-7">
      {/* Header Sapaan & Ringkasan */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="font-sl-display text-sl-headline font-bold text-sl-on-surface">
            {timeGreeting()}, {business?.name || 'Juragan'}
          </h1>
          <p className="font-sl-body text-sl-body-lg text-sl-muted">
            {totalPending > 0
              ? `${totalPending} hal menunggu persetujuanmu hari ini.`
              : 'Semua antrean persetujuan hari ini sudah rapi.'}
          </p>
        </div>
        <Link href="/dashboard/approvals" className={`${dashBtnSecondary} self-start sm:self-auto`}>
          Lihat semua antrean
        </Link>
      </header>

      {/* Statistik utama tepat setelah header dashboard */}
      <section aria-labelledby="heading-ringkasan" className="flex flex-col gap-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-4 gap-4 items-stretch">
          {CARDS.map((card) => (
            <Link
              key={card.key}
              href={card.href}
              className="h-full bg-sl-surface rounded-sl-lg p-5 border border-sl-border shadow-[0_12px_40px_rgba(11,16,32,0.05)] flex flex-col justify-between gap-3 hover:-translate-y-0.5 hover:shadow-[0_16px_44px_rgba(11,16,32,0.09)] transition-all"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="font-sl-body text-sl-label font-semibold text-sl-muted">{card.label}</span>
                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-sl-md ${card.tile}`}>
                  <card.Icon className="h-[18px] w-[18px]" />
                </span>
              </div>
              <p className="font-sl-number text-[28px] font-semibold text-sl-on-surface tabular-nums">
                {data[card.key] ?? 0}
              </p>
              <p className="font-sl-body text-sl-label text-sl-muted">{card.hint}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* Kuota AI & Koneksi Media Sosial */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <DashPanel
          title={
            <span className="flex items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-sl-md bg-sl-dawn text-sl-primary">
                <IconSparkle className="h-5 w-5" />
              </span>
              <span>Kuota AI Bulan Ini</span>
            </span>
          }
          subtitle={`Mode aktif: ${data.ai_mode ?? 'mock'} · Reset tiap awal bulan`}
          className="border-sl-primary/25 bg-sl-surface"
        >
          <p className="font-sl-number text-[28px] font-semibold text-sl-on-surface tabular-nums">
            {data.ai_left ?? 0}{' '}
            <span className="font-sl-body text-sl-label font-semibold text-sl-muted">
              sisa dari {data.ai_quota ?? 30} generate
            </span>
          </p>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-sl-neutral border border-sl-border">
            <div
              className="h-full rounded-full bg-sl-primary transition-all duration-300"
              style={{
                width: `${Math.min(100, ((data.ai_used ?? 0) / Math.max(1, data.ai_quota ?? 30)) * 100)}%`,
              }}
            />
          </div>
          <p className="font-sl-body text-sl-label text-sl-muted">
            Terpakai {data.ai_used ?? 0} generate bulan ini.
          </p>
        </DashPanel>

        <DashPanel
          title={
            <span className="flex items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-sl-md bg-sl-agent/10 text-sl-agent">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="6" cy="12" r="2.5" />
                  <circle cx="18" cy="6" r="2.5" />
                  <circle cx="18" cy="18" r="2.5" />
                  <path d="m8.2 10.8 7.5-3.6M8.2 13.2l7.5 3.6" />
                </svg>
              </span>
              <span>Koneksi Media Sosial</span>
            </span>
          }
          subtitle={`Driver publikasi: ${data.social_driver || 'dry-run'}`}
          className="border-sl-agent/25 bg-gradient-to-br from-sl-surface via-sl-surface to-sl-agent/5"
          action={
            <Link href="/dashboard/accounts" className="font-sl-body text-sl-label font-semibold text-sl-primary hover:underline">
              Atur akun
            </Link>
          }
        >
          {(data.accounts ?? []).length === 0 ? (
            <p className="font-sl-body text-sl-body text-sl-muted">
              Belum ada akun terhubung.{' '}
              <Link href="/dashboard/accounts" className="font-semibold text-sl-primary underline">
                Tambah akun
              </Link>
            </p>
          ) : (
            <ul className="space-y-2">
              {data.accounts.map((account) => (
                <li
                  key={account.id}
                  className="flex items-center justify-between gap-2 rounded-sl-md border border-sl-border bg-sl-neutral/50 px-3.5 py-2.5"
                >
                  <span className="font-sl-body text-sl-body font-semibold text-sl-on-surface capitalize">
                    {account.platform} · {account.account_name || account.external_id}
                  </span>
                  <span className="rounded-full bg-sl-success/10 px-2.5 py-1 font-sl-body text-[12px] font-semibold text-sl-success">
                    {account.status}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="font-sl-body text-[12px] text-sl-muted">
            Mode saat ini {data.social_driver}: publish mencatat remote ID simulasi tanpa memanggil Meta API.
          </p>
        </DashPanel>
      </div>

      {/* 1. ANTREAN PERSETUJUAN (POSISI PALING ATAS) */}
      <section aria-labelledby="heading-antrean" className="flex flex-col gap-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <h2 id="heading-antrean" className="font-sl-display text-sl-title font-bold text-sl-on-surface">
              Antrean Persetujuan
            </h2>
            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-sl-warning text-sl-on-warning font-sl-body text-[12px] font-semibold">
              <IconClock className="w-3.5 h-3.5" />
              {totalPending} Menunggu
            </span>
          </div>
          <Link href="/dashboard/calendar" className="font-sl-body text-sl-label font-semibold text-sl-primary hover:underline">
            Kelola kalender →
          </Link>
        </div>

        {totalPending === 0 ? (
          <div className="rounded-sl-lg border border-dashed border-sl-border bg-sl-surface/80 p-6 text-center">
            <IconTaskAlt className="w-8 h-8 text-sl-success mx-auto mb-2" />
            <p className="font-sl-display text-sl-body font-bold text-sl-on-surface">
              Belum ada item yang menunggu persetujuan
            </p>
            <p className="mt-1 font-sl-body text-sl-label text-sl-muted">
              Buat jadwal konten di Kalender atau jalankan Agen Pembukuan di Transaksi &amp; Jurnal.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-3.5">
            {pendingJournals.slice(0, 2).map(item => (
              <ApprovalJournalCard key={item.id} item={item} busyId={busyId}
                setApproveTarget={setApproveTarget} setRejectTarget={setRejectTarget} openHistory={openHistory} />
            ))}
            {pendingPosts.slice(0, 3).map(item => (
              <ApprovalPostCard key={item.id} item={item} busyId={busyId}
                setApproveTarget={setApproveTarget} setRejectTarget={setRejectTarget} openHistory={openHistory} />
            ))}
          </div>
        )}
      </section>

      {/* Ringkasan keuangan tambahan */}
      {finance && (
        <section aria-labelledby="heading-ringkasan-keuangan" className="flex flex-col gap-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="heading-ringkasan-keuangan" className="font-sl-display text-sl-title font-bold text-sl-on-surface">Ringkasan Pembukuan · {finance.from} – {finance.to}</h2>
            <div className="flex flex-wrap items-center gap-2">
              {financeUpdated && <span className="text-[12px] text-sl-muted">Terakhir diperbarui {new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(financeUpdated)} WIB</span>}
              <button type="button" onClick={() => setFinanceRetry(n => n + 1)} className="text-sl-label font-semibold text-sl-primary hover:underline focus-visible:outline-2 focus-visible:outline-sl-primary">Perbarui</button>
            </div>
          </div>
          <MetricCards illustrated items={[
            { label: 'Omzet Tercatat', value: finance.revenue - finance.returns, hint: 'Dari transaksi penjualan', href: '/dashboard/reports', icon: IconBarChart, iconTone: 'bg-sl-dawn text-sl-primary' },
            { label: 'Estimasi Laba', value: finance.profit, tone: finance.profit < 0 ? 'text-sl-error' : 'text-sl-success', hint: 'Setelah biaya tercatat', href: '/dashboard/reports', icon: IconTrendUp, iconTone: 'bg-sl-success/10 text-sl-success' },
            { label: 'Saldo Kas & Bank', value: finance.cash_closing, hint: 'Saldo akhir jurnal terkunci', href: '/dashboard/reports', icon: IconWallet, iconTone: 'bg-sl-agent/10 text-sl-agent' },
            ...[['1201', 'Piutang usaha', IconReceivable, 'bg-sl-agent/10 text-sl-agent'], ['2101', 'Utang usaha', IconPayable, 'bg-sl-warning/25 text-sl-on-warning'], ['1301', 'Persediaan', IconPackage, 'bg-sl-success/10 text-sl-success']].map(([code, label, icon, iconTone]) => {
              const account = finance.accounts?.find(a => a.code === code)
              const balance = account == null ? null : ['liability', 'equity', 'revenue'].includes(account.type) ? -account.closing : account.closing
              return { label, value: balance, hint: 'Saldo akun jurnal terkunci', href: '/dashboard/ledger', icon, iconTone }
            }),
          ]} />
        </section>
      )}
      {financeError && <DashPanel title="Ringkasan Pembukuan">
        <DashNote text={`Ringkasan gagal dimuat: ${financeError}`} tone="error" />
        <button type="button" className={dashBtnGhost} onClick={() => setFinanceRetry(n => n + 1)}>Coba lagi</button>
      </DashPanel>}

      {/* 3. KARTU REKOMENDASI PROMOSI */}
      <section aria-labelledby="heading-rekomendasi" className="flex flex-col gap-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 id="heading-rekomendasi" className="font-sl-display text-sl-title font-bold text-sl-on-surface">
            Rekomendasi Promosi
          </h2>
          <Link href="/dashboard/ledger" className="font-sl-body text-sl-label font-semibold text-sl-agent hover:underline">
            Analisis penjualan →
          </Link>
        </div>

        {promoProduct ? (
          <article className="rounded-sl-lg border border-sl-border bg-sl-surface p-4 shadow-[0_12px_40px_rgba(11,16,32,0.06)] sm:p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
            <div className="h-36 w-full shrink-0 overflow-hidden rounded-sl-md border border-sl-border bg-sl-neutral sm:h-32 sm:w-36">
              {promoProduct.photo_url ? (
                <img
                  src={promoProduct.photo_url}
                  alt={promoProduct.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-sl-dawn/30 text-sl-primary">
                  <IconPackage className="h-8 w-8" />
                  <span className="text-[12px] text-sl-muted">Tanpa foto menu</span>
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-2">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-sl-agent/10 px-3 py-1 font-sl-body text-[12px] font-semibold text-sl-agent">
                <IconSparkle className="w-4 h-4" />
                {topRecommendation ? 'Saran berbasis data penjualan' : 'Menu dari katalog'}
              </div>

              <h3 className="break-words font-sl-display text-[22px] font-bold text-sl-on-surface">
                {promoProduct.name}
              </h3>

              {promoProduct.description && <p className="font-sl-body text-sl-label text-sl-muted">{promoProduct.description}</p>}
              {topRecommendation?.reason && <div className="rounded-sl-md border border-sl-agent/20 bg-sl-agent/5 p-3">
                <p className="flex items-center gap-1.5 text-sl-label font-semibold text-sl-agent"><IconBarChart className="h-4 w-4" /> Alasan rekomendasi</p>
                <p className="mt-1 text-sl-label text-sl-muted">{topRecommendation.reason}</p>
              </div>}
            </div>
            </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-sl-border pt-3">
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                  <div><p className="text-[12px] text-sl-muted">Harga menu</p><p className="font-sl-number text-sl-title font-semibold text-sl-on-surface">{rupiah(promoProduct.price)}</p></div>
                  {topRecommendation?.revenue != null && <div><p className="text-[12px] text-sl-muted">Penjualan tercatat</p><p className="font-sl-number text-sl-label font-semibold text-sl-success">{rupiah(topRecommendation.revenue)}</p></div>}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (onCreateContentForProduct) {
                      onCreateContentForProduct(promoProduct.id)
                    } else {
                      navigate('/dashboard/posters')
                    }
                  }}
                  className={dashBtnPrimary}
                >
                  <IconSparkle className="w-4 h-4" />
                  Buat Konten
                </button>
              </div>
          </article>
        ) : (
          <DashPanel title="Belum ada menu untuk direkomendasikan">
            <p className="font-sl-body text-sl-body text-sl-muted">
              Tambahkan menu terlebih dahulu agar Sellora bisa menyiapkan rekomendasi promosi.
            </p>
            <div>
              <Link href="/dashboard/menus" className={dashBtnSecondary}>
                Tambah Menu
              </Link>
            </div>
          </DashPanel>
        )}
      </section>

      <DashConfirm open={Boolean(approveTarget)} title={`Setujui ${approveTarget?.kind === 'journal' ? 'jurnal' : 'konten'} #${approveTarget?.item?.id ?? ''}?`}
        message={approveTarget?.kind === 'journal' ? 'Jurnal akan dikunci dan masuk laporan keuangan.' : 'Konten akan melanjutkan alur persetujuan.'}
        confirmLabel="Setujui" busy={Boolean(busyId)} onCancel={() => setApproveTarget(null)}
        onConfirm={async () => {
          if (!approveTarget) return
          const ok = await (approveTarget.kind === 'journal' ? approveJournal(approveTarget.item) : approvePost(approveTarget.item))
          if (ok) setApproveTarget(null)
        }} />
      <ApprovalHistoryDialog historyTarget={historyTarget} setHistoryTarget={setHistoryTarget} historyDialog={historyDialog}
        logs={logs} logsBusy={logsBusy} logsError={logsError} />
      <DashConfirm
        open={Boolean(rejectTarget)}
        title={`Tolak ${rejectTarget?.kind === 'journal' ? 'jurnal' : 'konten'} #${rejectTarget?.item?.id ?? ''}?`}
        message={
          rejectTarget?.kind === 'journal'
            ? 'Draf jurnal ini akan ditandai ditolak dan tidak dikunci ke laporan.'
            : 'Konten akan berstatus archived.'
        }
        confirmLabel="Tolak"
        danger
        busy={Boolean(busyId)}
        onCancel={() => setRejectTarget(null)}
        onConfirm={() => {
          if (rejectTarget?.kind === 'journal') return rejectJournal(rejectTarget.item)
          if (rejectTarget?.kind === 'post') return rejectPost(rejectTarget.item)
          return null
        }}
      />
    </div>
  )
}

export default Overview
