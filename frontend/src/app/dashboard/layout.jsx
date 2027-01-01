import { useEffect, useRef, useState } from 'react'
import { Link } from '../router.jsx'
import { SelloraLogo } from '../public/landing/SelloraLogo.jsx'
import {
  IconBarChart,
  IconBell,
  IconBot,
  IconCalendar,
  IconChevronRight,
  IconClose,
  IconDashboard,
  IconExternal,
  IconHome,
  IconLogout,
  IconPause,
  IconPlay,
  IconReceipt,
  IconSettings,
  IconTaskAlt,
  IconClock,
  IconWarning,
} from './ui/DashIcons.jsx'
import { DashVerifyBadge } from './ui/DashPrimitives.jsx'

const SIDEBAR_GROUPS = [
  {
    label: 'Utama',
    items: [{ href: '/dashboard', label: 'Beranda', Icon: IconHome, match: ['/dashboard'] }],
  },
  {
    label: 'Operasional',
    items: [
      { href: '/dashboard/ledger', label: 'Transaksi & Jurnal', Icon: IconReceipt, match: ['/dashboard/ledger'] },
      {
        href: '/dashboard/calendar',
        label: 'Konten',
        Icon: IconCalendar,
        match: ['/dashboard/calendar', '/dashboard/posters', '/dashboard/menus'],
      },
      {
        href: '/dashboard/approvals',
        label: 'Persetujuan',
        Icon: IconTaskAlt,
        match: ['/dashboard/approvals'],
        showBadge: true,
      },
    ],
  },
  {
    label: 'Manajemen',
    items: [
      { href: '/dashboard/reports', label: 'Laporan', Icon: IconBarChart, match: ['/dashboard/reports'] },
      {
        href: '/dashboard/profile',
        label: 'Pengaturan',
        Icon: IconSettings,
        match: ['/dashboard/profile', '/dashboard/accounts'],
      },
    ],
  },
]

const BOTTOM_NAV = [
  { href: '/dashboard', label: 'Beranda', Icon: IconHome, match: ['/dashboard'] },
  { href: '/dashboard/ledger', label: 'Jurnal', Icon: IconReceipt, match: ['/dashboard/ledger'] },
  {
    href: '/dashboard/calendar',
    label: 'Konten',
    Icon: IconCalendar,
    match: ['/dashboard/calendar', '/dashboard/posters', '/dashboard/menus'],
  },
  {
    href: '/dashboard/approvals',
    label: 'Antrean',
    Icon: IconTaskAlt,
    match: ['/dashboard/approvals'],
    showBadge: true,
  },
  {
    href: '/dashboard/reports',
    label: 'Laporan',
    Icon: IconBarChart,
    match: ['/dashboard/reports'],
  },
]

const PAGE_LABELS = {
  '/dashboard': 'Beranda',
  '/dashboard/ledger': 'Transaksi & Jurnal',
  '/dashboard/calendar': 'Konten · Kalender',
  '/dashboard/posters': 'Konten · Studio Poster',
  '/dashboard/menus': 'Konten · Daftar Menu',
  '/dashboard/approvals': 'Persetujuan',
  '/dashboard/reports': 'Laporan',
  '/dashboard/profile': 'Pengaturan · Profil Toko',
  '/dashboard/accounts': 'Pengaturan · Akun Medsos',
}

function AgentStepper({ stepIndex = 0 }) {
  const steps = [
    '1. Rencana',
    '2. Kerjakan',
    '3. Menunggu Persetujuan',
    '4. Selesai',
  ]

  return (
    <div className="rounded-sl-md bg-sl-neutral border border-sl-border p-4 flex flex-col gap-2">
      <span className="font-sl-body text-sl-label font-semibold text-sl-muted">Alur Tugas Saat Ini</span>
      <ol className="flex flex-col gap-1.5">
        {steps.map((label, idx) => {
          const isDone = idx < stepIndex
          const isCurrent = idx === stepIndex
          return (
            <li
              key={label}
              className={`flex items-center gap-2 font-sl-body text-sl-label rounded-sl-sm px-2.5 py-1 ${
                isCurrent
                  ? 'bg-sl-warning text-sl-on-warning font-semibold'
                  : isDone
                    ? 'text-sl-success font-semibold'
                    : 'text-sl-muted'
              }`}
            >
              {isDone ? (
                <IconTaskAlt className="w-4 h-4 shrink-0" />
              ) : isCurrent ? (
                <IconClock className="w-4 h-4 shrink-0" />
              ) : (
                <span className="w-4 h-4 rounded-full border-2 border-current/40 shrink-0" aria-hidden="true" />
              )}
              <span>{label}</span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

function AgentActivityBody({
  agentPaused,
  onTogglePause,
  agentLogs = [],
  agentStep = 0,
}) {
  return (
    <div className="flex flex-col justify-between gap-6 flex-1">
      <div className="flex flex-col gap-5">
        <AgentStepper stepIndex={agentStep} />

        <div className="flex flex-col gap-3">
          <h3 className="font-sl-body text-sl-label font-semibold text-sl-muted">Log Langkah</h3>

          {agentLogs.length === 0 ? (
            <div className="rounded-sl-md border border-dashed border-sl-border bg-sl-neutral/60 p-4">
              <p className="font-sl-body text-sl-label text-sl-muted">
                Belum ada aktivitas pembukuan. Jalankan Agen Pembukuan di <strong>Transaksi &amp; Jurnal</strong> untuk melihat langkah dan lognya.
              </p>
            </div>
          ) : (
            <ul className="flex flex-col gap-3">
              {agentLogs.slice(0, 6).map((log, idx) => (
                <li
                  key={log.id ?? idx}
                  className={`flex items-start gap-2.5 ${idx < agentLogs.length - 1 ? 'pb-3 border-b border-sl-border' : ''}`}
                >
                  {log.status === 'ok' || log.status === 'done' ? (
                    <IconTaskAlt className="w-4 h-4 text-sl-success mt-0.5 shrink-0" />
                  ) : log.status === 'error' ? (
                    <IconWarning className="w-4 h-4 text-sl-error mt-0.5 shrink-0" />
                  ) : (
                    <IconClock className="w-4 h-4 text-sl-agent mt-0.5 shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-sl-number text-sl-label font-semibold text-sl-on-surface truncate">
                        {log.tool}
                      </span>
                      <span className="font-sl-number text-[12px] text-sl-muted tabular-nums shrink-0">
                        {log.time}
                      </span>
                    </div>
                    <p className="mt-0.5 font-sl-body text-sl-label text-sl-muted">{log.summary}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="pt-4 border-t border-sl-border">
        <button
          type="button"
          onClick={onTogglePause}
          className="w-full inline-flex items-center justify-center gap-2 bg-sl-neutral text-sl-on-surface border border-sl-border font-sl-body text-sl-label font-semibold px-5 py-2.5 rounded-full min-h-[44px] hover:bg-sl-dawn/50 transition-colors cursor-pointer"
        >
          {agentPaused ? <IconPlay className="w-4 h-4 text-sl-success" /> : <IconPause className="w-4 h-4" />}
          <span>{agentPaused ? 'Lanjutkan Agen' : 'Jeda Agen'}</span>
        </button>
      </div>
    </div>
  )
}

const AGENT_PAGES = new Set(['/dashboard/ledger', '/dashboard/approvals', '/dashboard/reports'])
const AGENT_PREF_KEY = 'sellora.bookkeeping-agent-panel'

function readAgentPreferences() {
  try {
    const value = JSON.parse(localStorage.getItem(AGENT_PREF_KEY) || '{}')
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {}
  } catch {
    return {}
  }
}

function AgentPanelHeader({ paused, running, onClose }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2">
          <IconBot className="mt-1 h-5 w-5 shrink-0 text-sl-agent" />
          <h2 id="bookkeeping-agent-title" className="min-w-0 font-sl-display text-sl-title font-bold text-sl-on-surface">Aktivitas Agen Pembukuan</h2>
        </div>
        <button type="button" onClick={onClose} aria-label="Tutup Aktivitas Agen Pembukuan"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-sl-border text-sl-muted hover:bg-sl-neutral focus-visible:outline-2 focus-visible:outline-sl-agent">
          <IconClose className="h-5 w-5" />
        </button>
      </div>
      <span className={`inline-flex items-center gap-1 self-start rounded-full px-2.5 py-1 text-[12px] font-semibold ${paused ? 'bg-sl-warning text-sl-on-warning' : 'border border-sl-border bg-sl-neutral text-sl-agent'}`}>
        {paused ? <IconPause className="h-3.5 w-3.5" /> : <IconPlay className="h-3.5 w-3.5" />}
        {paused ? 'Dijeda' : running ? 'Berjalan' : 'Aktif'}
      </span>
    </div>
  )
}

function AgentPanelDrawer({ headerRef, onClose, children }) {
  const dialogRef = useRef(null)
  useEffect(() => {
    const dialog = dialogRef.current
    const position = () => {
      const top = Math.max(0, Math.ceil(headerRef.current?.getBoundingClientRect().bottom ?? 90))
      dialog.style.top = `${top}px`
      dialog.style.height = `calc(100dvh - ${top}px)`
    }
    position()
    dialog.showModal()
    dialog.querySelector('button')?.focus()
    window.addEventListener('resize', position)
    return () => {
      window.removeEventListener('resize', position)
      dialog.close()
    }
  }, [headerRef])
  return (
    <dialog ref={dialogRef} id="bookkeeping-agent-panel" aria-labelledby="bookkeeping-agent-title"
      onCancel={(event) => { event.preventDefault(); onClose() }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose() }}
      className="fixed bottom-0 left-auto right-0 m-0 max-h-none w-[min(360px,100%)] max-w-none overflow-y-auto border-l border-sl-border bg-sl-surface p-0 text-sl-on-surface backdrop:bg-black/40">
      <div className="flex min-h-full flex-col gap-5 p-5">{children}</div>
    </dialog>
  )
}

function Layout({
  path,
  business,
  overview,
  pendingCount = 0,
  notifications = [],
  agentPaused = false,
  agentRunning = false,
  onToggleAgentPause,
  agentLogs = [],
  agentStep = 0,
  onLogout,
  children,
}) {
  const [notifOpen, setNotifOpen] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [agentPreferences, setAgentPreferences] = useState(readAgentPreferences)
  const [isDesktop, setIsDesktop] = useState(() => window.matchMedia('(min-width: 1024px)').matches)
  const mobileHeaderRef = useRef(null)
  const agentOpenerRef = useRef(null)
  const notifRef = useRef(null)

  useEffect(() => {
    const media = window.matchMedia('(min-width: 1024px)')
    const update = () => setIsDesktop(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])

  const supportsAgent = AGENT_PAGES.has(path)
  const agentPreferenceKey = `${path}:${isDesktop ? 'desktop' : 'drawer'}`
  const agentOpen = supportsAgent && (typeof agentPreferences[agentPreferenceKey] === 'boolean'
    ? agentPreferences[agentPreferenceKey]
    : isDesktop && path === '/dashboard/ledger')
  const setAgentOpen = (open) => {
    const next = { ...agentPreferences, [agentPreferenceKey]: open }
    setAgentPreferences(next)
    try { localStorage.setItem(AGENT_PREF_KEY, JSON.stringify(next)) } catch { /* Storage may be unavailable. */ }
    if (open) setMobileMenuOpen(false)
    else if (!isDesktop) requestAnimationFrame(() => agentOpenerRef.current?.focus())
  }
  const agentOpener = (desktop) => supportsAgent && (
    <button type="button" ref={isDesktop === desktop ? agentOpenerRef : undefined}
      onClick={() => setAgentOpen(!agentOpen)} aria-label="Aktivitas Agen" aria-expanded={agentOpen} aria-controls="bookkeeping-agent-panel"
      className="relative inline-flex min-h-11 items-center gap-2 rounded-full border border-sl-border bg-sl-surface px-3 text-sl-label font-semibold text-sl-on-surface hover:bg-sl-neutral focus-visible:outline-2 focus-visible:outline-sl-agent">
      <IconBot className="h-5 w-5 text-sl-agent" />
      <span className="hidden sm:inline">Aktivitas Agen</span>
      <span className="sr-only sm:hidden">Aktivitas Agen</span>
      {agentRunning && <span className="h-2.5 w-2.5 rounded-full bg-sl-success" aria-label="Agen sedang berjalan" />}
    </button>
  )

  const slug = business?.slug
  const accounts = overview?.accounts ?? []
  const pageTitle = PAGE_LABELS[path] ?? 'Beranda'

  useEffect(() => {
    const onDocClick = (e) => {
      if (notifOpen && notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false)
      }
    }
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setNotifOpen(false)
        setMobileMenuOpen(false)
      }
    }
    document.addEventListener('click', onDocClick)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('click', onDocClick)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [notifOpen])

  const connectedSummary =
    accounts.length > 0
      ? accounts.map((a) => `${a.platform} (${a.account_name || a.status})`).join(', ')
      : 'Belum ada akun medsos terhubung'

  return (
    <div className="sl-dash min-h-screen w-full bg-sl-neutral text-sl-on-surface font-sl-body antialiased flex flex-col lg:flex-row">
      {/* =========================================================
          SIDEBAR KIRI DESKTOP (248px)
      ========================================================== */}
      <aside
        aria-label="Menu utama Dashboard"
        className="hidden lg:flex w-[248px] shrink-0 bg-sl-surface border-r border-sl-border p-6 flex-col justify-between gap-6 sticky top-0 h-screen overflow-y-auto"
      >
        <div className="flex flex-col gap-8">
          <div className="flex flex-col gap-3">
            <Link href="/" className="flex items-center gap-2.5 rounded-sl-sm">
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-sl-primary text-sl-on-primary shrink-0">
                <SelloraLogo size={20} strokeColor="currentColor" dotColor="currentColor" />
              </span>
              <div className="min-w-0">
                <span className="font-sl-display text-sl-title font-bold text-sl-on-surface block leading-tight">
                  Sellora
                </span>
                <span className="font-sl-body text-sl-label text-sl-muted block truncate">
                  {business?.name || 'UMKM'}
                </span>
              </div>
            </Link>

          </div>

          <nav aria-label="Navigasi Dashboard" className="flex flex-col gap-5">
            {SIDEBAR_GROUPS.map((group) => (
              <div key={group.label} className="flex flex-col gap-1">
                <p className="px-3.5 pb-1 font-sl-body text-[10px] font-bold uppercase tracking-[0.16em] text-sl-muted/75">
                  {group.label}
                </p>
                {group.items.map((item) => {
                  const Icon = item.Icon
                  const active = item.match.includes(path)
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-sl-md font-sl-body text-sl-label min-h-[44px] transition-colors duration-200 ${
                        active
                          ? 'bg-sl-dawn/65 text-sl-on-surface font-bold'
                          : 'text-sl-muted hover:bg-sl-neutral hover:text-sl-on-surface'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="w-5 h-5 shrink-0" />
                        <span>{item.label}</span>
                      </span>
                      {item.showBadge && pendingCount > 0 && (
                        <span className="inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-full bg-sl-warning text-sl-on-warning font-sl-number text-[12px] font-bold tabular-nums">
                          {pendingCount}
                        </span>
                      )}
                    </Link>
                  )
                })}
              </div>
            ))}
          </nav>
        </div>

        <div className="flex flex-col gap-3">
          <div className="rounded-sl-md bg-sl-neutral border border-sl-border p-3.5 flex flex-col gap-1">
            <div className="flex items-center gap-1.5 text-sl-success">
              <IconTaskAlt className="w-4 h-4 shrink-0" />
              <span className="font-sl-body text-sl-label font-semibold">
                {accounts.length > 0 ? 'Toko Terhubung' : 'Koneksi Medsos'}
              </span>
            </div>
            <p className="font-sl-body text-[12px] text-sl-muted line-clamp-2">{connectedSummary}</p>
            <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-sl-border/70 pt-2">
              <span className="font-sl-body text-[12px] font-medium text-sl-muted">Status usaha</span>
              <DashVerifyBadge status={business?.verification_status} />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            {slug && (
              <Link
                href={`/umkm/${slug}`}
                className="inline-flex items-center justify-center gap-1.5 rounded-full border border-sl-border bg-sl-surface px-3 py-2 min-h-[40px] font-sl-body text-sl-label font-semibold text-sl-on-surface hover:border-sl-primary transition-colors"
              >
                <IconExternal className="w-4 h-4 text-sl-primary" />
                <span>Lihat halaman publik</span>
              </Link>
            )}
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center justify-center gap-1.5 rounded-full border border-sl-border bg-sl-neutral px-3 py-2 min-h-[40px] font-sl-body text-sl-label font-semibold text-sl-muted hover:text-sl-error hover:border-sl-error/40 transition-colors cursor-pointer"
            >
              <IconLogout className="w-4 h-4" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </aside>

      {/* =========================================================
          MOBILE TOP HEADER (< 1024px)
      ========================================================== */}
      <header ref={mobileHeaderRef} className="lg:hidden sticky top-0 z-30 bg-sl-surface border-b border-sl-border px-4 py-2.5 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-sl-primary text-sl-on-primary shrink-0">
              <SelloraLogo size={18} strokeColor="currentColor" dotColor="currentColor" />
            </span>
            <div className="min-w-0">
              <span className="font-sl-display text-sl-body font-bold text-sl-on-surface block truncate">
                {business?.name || 'Sellora'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {agentOpener(false)}
            <button
              type="button"
              onClick={() => setNotifOpen((o) => !o)}
              aria-label="Notifikasi"
              aria-expanded={notifOpen}
              className="relative inline-flex items-center justify-center w-11 h-11 rounded-full bg-sl-neutral border border-sl-border text-sl-on-surface cursor-pointer"
            >
              <IconBell className="w-5 h-5" />
              {pendingCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[20px] h-[20px] px-1 rounded-full bg-sl-primary text-sl-on-primary font-sl-number text-[11px] font-bold grid place-items-center">
                  {pendingCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((o) => !o)}
              aria-label={mobileMenuOpen ? 'Tutup menu' : 'Menu lainnya'}
              aria-expanded={mobileMenuOpen}
              className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-sl-neutral border border-sl-border text-sl-on-surface cursor-pointer"
            >
              {mobileMenuOpen ? <IconClose className="w-5 h-5" /> : <IconSettings className="w-5 h-5" />}
            </button>
          </div>
        </div>

        <nav aria-label="Breadcrumb mobile" className="flex items-center gap-1 pt-1.5 border-t border-sl-border/70 font-sl-body text-sl-label">
          <Link href="/dashboard" className="inline-flex items-center gap-1 text-sl-muted">
            <IconDashboard className="w-3.5 h-3.5" />
            <span>Dashboard</span>
          </Link>
          <IconChevronRight className="w-3.5 h-3.5 text-sl-muted" />
          <span aria-current="page" className="font-semibold text-sl-on-surface truncate">
            {pageTitle}
          </span>
        </nav>

        {mobileMenuOpen && (
          <div className="border-t border-sl-border pt-3 pb-1 flex flex-col gap-1.5">
            <Link
              href="/dashboard/profile"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center justify-between min-h-[44px] px-3 rounded-sl-md bg-sl-neutral font-sl-body text-sl-label font-semibold text-sl-on-surface"
            >
              <span>Profil Toko</span>
              <IconChevronRight className="w-4 h-4 text-sl-muted" />
            </Link>
            <Link
              href="/dashboard/menus"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center justify-between min-h-[44px] px-3 rounded-sl-md bg-sl-neutral font-sl-body text-sl-label font-semibold text-sl-on-surface"
            >
              <span>Daftar Menu</span>
              <IconChevronRight className="w-4 h-4 text-sl-muted" />
            </Link>
            <Link
              href="/dashboard/posters"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center justify-between min-h-[44px] px-3 rounded-sl-md bg-sl-neutral font-sl-body text-sl-label font-semibold text-sl-on-surface"
            >
              <span>Studio Poster</span>
              <IconChevronRight className="w-4 h-4 text-sl-muted" />
            </Link>
            <Link
              href="/dashboard/accounts"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center justify-between min-h-[44px] px-3 rounded-sl-md bg-sl-neutral font-sl-body text-sl-label font-semibold text-sl-on-surface"
            >
              <span>Akun Medsos</span>
              <IconChevronRight className="w-4 h-4 text-sl-muted" />
            </Link>
            <div className="grid grid-cols-2 gap-2 pt-1">
              {slug && (
                <Link
                  href={`/umkm/${slug}`}
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center justify-center gap-1 min-h-[44px] rounded-full border border-sl-border bg-sl-surface font-sl-body text-sl-label font-semibold text-sl-on-surface"
                >
                  <IconExternal className="w-4 h-4 text-sl-primary" />
                  Toko Publik
                </Link>
              )}
              <button
                type="button"
                onClick={onLogout}
                className="flex items-center justify-center gap-1 min-h-[44px] rounded-full border border-sl-error/30 bg-sl-surface font-sl-body text-sl-label font-semibold text-sl-error cursor-pointer"
              >
                <IconLogout className="w-4 h-4" />
                Keluar
              </button>
            </div>
          </div>
        )}
      </header>

      {/* =========================================================
          KONTEN UTAMA
      ========================================================== */}
      <div className="min-w-0 flex-1">
      <header ref={notifRef} className="hidden lg:flex sticky top-0 z-40 h-[68px] min-h-[68px] w-full items-center justify-between gap-4 border-b border-sl-border bg-sl-surface/95 px-6 py-3 backdrop-blur-md xl:px-10">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 font-sl-body text-sl-label">
          <Link href="/dashboard" className="inline-flex items-center gap-1.5 text-sl-muted transition-colors hover:text-sl-on-surface">
            <IconDashboard className="w-4 h-4" />
            <span>Dashboard</span>
          </Link>
          <IconChevronRight className="w-4 h-4 text-sl-muted" />
          <span aria-current="page" className="font-semibold text-sl-on-surface">{pageTitle}</span>
        </nav>
        <div className="flex items-center gap-2">
        {agentOpener(true)}
        <button
          type="button"
          onClick={() => setNotifOpen((o) => !o)}
          aria-label="Notifikasi"
          aria-expanded={notifOpen}
          className="relative inline-flex h-11 w-11 items-center justify-center rounded-full border border-sl-border bg-sl-surface text-sl-on-surface transition-colors hover:bg-sl-dawn/40"
        >
          <IconBell className="w-5 h-5" />
          {pendingCount > 0 && (
            <span className="absolute -right-1 -top-1 inline-flex min-w-[20px] h-[20px] items-center justify-center rounded-full bg-sl-primary px-1 font-sl-number text-[12px] font-bold tabular-nums text-sl-on-primary">
              {pendingCount}
            </span>
          )}
        </button>
        </div>
        {notifOpen && (
          <div role="region" aria-label="Daftar notifikasi" className="absolute right-6 top-[58px] z-50 flex w-80 flex-col gap-3 rounded-sl-lg border border-sl-border bg-sl-surface p-4 text-sl-on-surface shadow-[0_12px_40px_rgba(11,16,32,0.14)] xl:right-10">
            <div className="flex items-center justify-between border-b border-sl-border pb-2">
              <span className="font-sl-display text-sl-body font-bold">Notifikasi</span>
              <span className="font-sl-body text-[12px] text-sl-muted">{notifications.length} item</span>
            </div>
            {notifications.length === 0 ? (
              <p className="py-2 font-sl-body text-sl-label text-sl-muted">Tidak ada pemberitahuan tertunda saat ini.</p>
            ) : (
              <ul className="flex max-h-72 flex-col gap-2.5 overflow-y-auto">
                {notifications.map((n, i) => (
                  <li key={n.id ?? i} className="flex items-start gap-2.5">
                    <IconClock className="mt-0.5 h-4 w-4 shrink-0 text-sl-primary" />
                    <div className="min-w-0">
                      <p className="truncate font-sl-body text-sl-label font-semibold text-sl-on-surface">{n.title}</p>
                      <p className="font-sl-body text-[12px] text-sl-muted">{n.subtitle}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </header>
      <main className="flex-1 min-w-0 px-4 py-6 lg:px-10 lg:py-8 flex flex-col gap-6">
        {/* Popover Notifikasi Mobile */}
        {notifOpen && (
          <div className="lg:hidden rounded-sl-lg border border-sl-border bg-sl-surface p-4 shadow-lg">
            <div className="flex items-center justify-between pb-2 border-b border-sl-border">
              <span className="font-sl-display text-sl-body font-bold">Notifikasi</span>
              <button
                type="button"
                onClick={() => setNotifOpen(false)}
                className="font-sl-body text-sl-label text-sl-primary font-semibold cursor-pointer"
              >
                Tutup
              </button>
            </div>
            {notifications.length === 0 ? (
              <p className="mt-2 font-sl-body text-sl-label text-sl-muted">Belum ada notifikasi baru.</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {notifications.map((n, i) => (
                  <li key={n.id ?? i} className="text-sl-label">
                    <p className="font-semibold text-sl-on-surface">{n.title}</p>
                    <p className="text-[12px] text-sl-muted">{n.subtitle}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {children}
      </main>
      </div>

      {supportsAgent && (agentOpen ? (
        isDesktop ? (
          <aside id="bookkeeping-agent-panel" aria-labelledby="bookkeeping-agent-title"
            className="sticky top-0 flex h-screen w-[320px] shrink-0 flex-col gap-5 overflow-y-auto border-l border-sl-border bg-sl-surface p-6">
            <AgentPanelHeader paused={agentPaused} running={agentRunning} onClose={() => setAgentOpen(false)} />
            <AgentActivityBody agentPaused={agentPaused} onTogglePause={onToggleAgentPause}
              agentLogs={agentLogs} agentStep={agentStep} />
          </aside>
        ) : (
          <AgentPanelDrawer headerRef={mobileHeaderRef} onClose={() => setAgentOpen(false)}>
            <AgentPanelHeader paused={agentPaused} running={agentRunning} onClose={() => setAgentOpen(false)} />
            <AgentActivityBody agentPaused={agentPaused} onTogglePause={onToggleAgentPause}
              agentLogs={agentLogs} agentStep={agentStep} />
          </AgentPanelDrawer>
        )
      ) : <div id="bookkeeping-agent-panel" hidden />)}

      <nav
        aria-label="Navigasi Dashboard Mobile"
        className="lg:hidden sticky bottom-0 z-30 w-full bg-sl-surface border-t border-sl-border px-1 py-1 grid grid-cols-5 items-center"
      >
        {BOTTOM_NAV.map((item) => {
          const Icon = item.Icon
          const active = item.match.includes(path)
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-sl-md min-h-[48px] ${
                active ? 'bg-sl-dawn/60 text-sl-on-surface font-bold' : 'text-sl-muted'
              }`}
            >
              <Icon className="w-5 h-5" />
              {item.showBadge && pendingCount > 0 && (
                <span className="absolute top-0.5 right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-sl-warning text-sl-on-warning font-sl-number text-[11px] font-bold grid place-items-center">
                  {pendingCount}
                </span>
              )}
              <span className="font-sl-body text-[11px] whitespace-nowrap">{item.label}</span>
            </Link>
          )
        })}
      </nav>
    </div>
  )
}

export default Layout
