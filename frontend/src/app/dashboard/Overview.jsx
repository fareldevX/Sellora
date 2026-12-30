import { useCallback, useEffect, useState } from 'react'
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
} from './ui/DashIcons.jsx'
import {
  DashConfirm,
  DashNote,
  DashPanel,
  DashSkeleton,
  DashStatusBadge,
  dashBtnDanger,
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
  ledgerAccounts = [],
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
  const [finance, setFinance] = useState(null)
  const [financeError, setFinanceError] = useState('')
  const [financeRetry, setFinanceRetry] = useState(0)

  useEffect(() => {
    let alive = true
    api('/api/v1/admin/bookkeeping/reports')
      .then(report => { if (alive) { setFinance(report); setFinanceError('') } })
      .catch(err => { if (alive) { setFinance(null); setFinanceError(err.message) } })
    return () => { alive = false }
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
          className="border-sl-primary/25 bg-gradient-to-br from-sl-surface via-sl-surface to-sl-dawn/30"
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
            {pendingJournals.slice(0, 2).map((j) => {
              const key = `journal-${j.id}`
              return (
                <article
                  key={key}
                  className="bg-sl-surface rounded-sl-lg p-5 border border-sl-border shadow-[0_12px_40px_rgba(11,16,32,0.06)] flex flex-col gap-4"
                >
                  <header className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div>
                      <h3 className="font-sl-display text-sl-title font-bold text-sl-on-surface">
                        {j.title || `Kunci Jurnal #${j.id}`}
                      </h3>
                      <p className="mt-1 font-sl-body text-sl-body text-sl-muted">
                        Total debit/kredit {rupiah(j.total_debit)} · {j.entry_count ?? 0} baris transaksi.
                      </p>
                    </div>
                    <DashStatusBadge status="draft" />
                  </header>

                  <footer className="flex flex-wrap items-center gap-2.5">
                    <button type="button" className={dashBtnPrimary} disabled={Boolean(busyId)} onClick={() => setApproveTarget({ kind: 'journal', item: j })}>
                      <IconTaskAlt className="h-4 w-4" />Setujui &amp; kunci
                    </button>
                    <Link href="/dashboard/ledger" className={dashBtnGhost}>
                      Ubah
                    </Link>
                    <button
                      type="button"
                      disabled={busyId === key}
                      onClick={() => setRejectTarget({ kind: 'journal', item: j })}
                      className={dashBtnDanger}
                    >
                      Tolak
                    </button>
                  </footer>
                </article>
              )
            })}

            {pendingPosts.slice(0, 3).map((post) => {
              const key = `post-${post.id}`
              return (
                <article
                  key={key}
                  className="bg-sl-surface rounded-sl-lg p-5 border border-sl-border shadow-[0_12px_40px_rgba(11,16,32,0.06)] flex flex-col gap-4"
                >
                  <header className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div>
                      <h3 className="font-sl-display text-sl-title font-bold text-sl-on-surface">
                        {post.hook || `Draf Konten #${post.id}`}
                      </h3>
                      <p className="mt-1 font-sl-body text-sl-body text-sl-muted">
                        {post.day_index ? `Hari ${post.day_index} · ` : ''}
                        {post.post_time || '11:30'} WIB · {post.platform} · {post.content_type || 'PROMO'}
                      </p>
                    </div>
                    <DashStatusBadge status={post.status} />
                  </header>

                  <footer className="flex flex-wrap items-center gap-2.5">
                    <button type="button" className={dashBtnPrimary} disabled={Boolean(busyId)} onClick={() => setApproveTarget({ kind: 'post', item: post })}>
                      <IconTaskAlt className="h-4 w-4" />Setujui
                    </button>
                    <Link href="/dashboard/calendar" className={dashBtnGhost}>
                      Ubah
                    </Link>
                    <button
                      type="button"
                      disabled={busyId === key}
                      onClick={() => setRejectTarget({ kind: 'post', item: post })}
                      className={dashBtnDanger}
                    >
                      Tolak
                    </button>
                  </footer>
                </article>
              )
            })}
          </div>
        )}
      </section>

      {/* Ringkasan keuangan tambahan */}
      {finance && (
        <section aria-labelledby="heading-ringkasan-keuangan" className="flex flex-col gap-3.5">
          <h2 id="heading-ringkasan-keuangan" className="font-sl-display text-sl-title font-bold text-sl-on-surface">Ringkasan Pembukuan · {finance.from} – {finance.to}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-stretch">
            <Link
              href="/dashboard/reports"
              className="bg-sl-surface rounded-sl-lg p-5 border border-sl-border flex flex-col gap-1 hover:border-sl-primary/60"
            >
              <span className="font-sl-body text-sl-label font-semibold text-sl-muted">Omzet Tercatat</span>
              <p className="font-sl-number text-sl-title font-semibold text-sl-on-surface tabular-nums">
                {rupiah(finance.revenue - finance.returns)}
              </p>
              <span className="font-sl-body text-[12px] text-sl-muted">Dari transaksi penjualan</span>
            </Link>
            <Link
              href="/dashboard/reports"
              className="bg-sl-surface rounded-sl-lg p-5 border border-sl-border flex flex-col gap-1 hover:border-sl-primary/60"
            >
              <span className="font-sl-body text-sl-label font-semibold text-sl-muted">Estimasi Laba</span>
              <p className="font-sl-number text-sl-title font-semibold text-sl-success tabular-nums">
                {rupiah(finance.profit)}
              </p>
              <span className="font-sl-body text-[12px] text-sl-muted">Setelah biaya tercatat</span>
            </Link>
            <Link
              href="/dashboard/reports"
              className="bg-sl-surface rounded-sl-lg p-5 border border-sl-border flex flex-col gap-1 hover:border-sl-primary/60"
            >
              <span className="font-sl-body text-sl-label font-semibold text-sl-muted">Saldo Kas &amp; Bank</span>
              <p className="font-sl-number text-sl-title font-semibold text-sl-on-surface tabular-nums">{rupiah(finance.cash_closing)}</p>
              <span className="font-sl-body text-[12px] text-sl-muted">Saldo akhir jurnal terkunci</span>
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {[['1201','Piutang usaha'], ['2101','Utang usaha'], ['1301','Persediaan']].map(([code, label]) => {
              const account = ledgerAccounts.find(a => a.code === code)
              return <Link key={code} href="/dashboard/ledger" className="flex flex-col gap-1 rounded-sl-lg border border-sl-border bg-sl-surface p-4 hover:border-sl-primary/60">
                <span className="text-sl-label font-semibold text-sl-muted">{label}</span>
                <span className="font-sl-number text-sl-title font-semibold">{account ? rupiah(account.balance) : 'Belum tersedia'}</span>
                <span className="text-[12px] text-sl-muted">Saldo akun jurnal terkunci</span>
              </Link>
            })}
          </div>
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
          <article className="bg-sl-surface rounded-sl-lg p-5 md:p-6 border border-sl-border shadow-[0_12px_40px_rgba(11,16,32,0.06)] grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
            <div className="sm:col-span-4 rounded-sl-md overflow-hidden aspect-[4/3] sm:aspect-square bg-sl-neutral border border-sl-border">
              {promoProduct.photo_url ? (
                <img
                  src={promoProduct.photo_url}
                  alt={promoProduct.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center font-sl-body text-sl-label text-sl-muted">
                  <IconBarChart className="w-8 h-8 opacity-40" />
                </div>
              )}
            </div>

            <div className="sm:col-span-8 flex flex-col items-start gap-3">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sl-neutral border border-sl-border font-sl-body text-sl-label font-semibold text-sl-agent">
                <IconSparkle className="w-4 h-4" />
                {topRecommendation ? 'Saran berbasis data penjualan' : 'Menu unggulan toko'}
              </div>

              <h3 className="font-sl-display text-[22px] font-bold text-sl-on-surface">
                {promoProduct.name}
              </h3>

              <p className="font-sl-body text-sl-body text-sl-muted">
                {topRecommendation?.reason ||
                  promoProduct.description ||
                  `Harga ${rupiah(promoProduct.price)}. Siap dibuatkan draf konten promosi di Studio Poster.`}
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    if (onCreateContentForProduct) {
                      onCreateContentForProduct(promoProduct.id)
                    } else {
                      navigate('/dashboard/posters')
                    }
                  }}
                  className={dashBtnSecondary}
                >
                  <IconSparkle className="w-4 h-4 text-sl-agent" />
                  Buat Konten
                </button>

                <span className="font-sl-number text-sl-label font-semibold text-sl-primary tabular-nums">
                  {topRecommendation?.revenue
                    ? `Penjualan tercatat: ${rupiah(topRecommendation.revenue)}`
                    : rupiah(promoProduct.price)}
                </span>
              </div>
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
