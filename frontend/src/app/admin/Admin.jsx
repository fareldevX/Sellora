import { useEffect, useState } from 'react'
import { api, setToken, getToken, setRole, getRole } from '../../lib/api.js'
import { navigate } from '../router.js'
import { Link } from '../router.jsx'
import { toast } from '../../lib/toast.js'
import { SelloraLogo } from '../public/landing/SelloraLogo.jsx'
import AdminOverview from './AdminOverview.jsx'
import AdminUmkm from './AdminUmkm.jsx'
import AdminModeration from './AdminModeration.jsx'
import AdminAi from './AdminAi.jsx'

const PAGES = {
  '/admin': AdminOverview,
  '/admin/umkm': AdminUmkm,
  '/admin/moderation': AdminModeration,
  '/admin/ai': AdminAi,
}

const NAV = [
  { href: '/admin', label: 'Ringkasan platform', short: 'Ringkasan', icon: 'grid' },
  { href: '/admin/umkm', label: 'Verifikasi UMKM', short: 'Verifikasi UMKM', icon: 'store' },
  { href: '/admin/moderation', label: 'Moderasi konten', short: 'Moderasi', icon: 'shield' },
  { href: '/admin/ai', label: 'AI & API Key', short: 'AI & API', icon: 'spark' },
]

const PAGE_COPY = {
  '/admin': { eyebrow: 'Pusat kendali', title: 'Ringkasan platform', description: 'Pantau aktivitas dan kondisi ekosistem UMKM Sellora.' },
  '/admin/umkm': { eyebrow: 'Operasional UMKM', title: 'Verifikasi UMKM', description: 'Tinjau pendaftaran dan kelola status usaha di platform.' },
  '/admin/moderation': { eyebrow: 'Kepercayaan platform', title: 'Moderasi konten', description: 'Pantau konten yang tampil di direktori publik.' },
  '/admin/ai': { eyebrow: 'Konfigurasi platform', title: 'AI & API Key', description: 'Kelola provider, akses API, dan aturan routing.' },
}

function NavGlyph({ name, className = 'h-5 w-5' }) {
  const paths = {
    grid: <><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" /></>,
    store: <><path d="M4 10v9.5h16V10M3 10l1.5-5h15L21 10M3 10a2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 3 0" /><path d="M9 19.5v-5h6v5" /></>,
    shield: <><path d="M12 3 19 5.5v5.2c0 4.3-2.8 7.5-7 9.3-4.2-1.8-7-5-7-9.3V5.5L12 3Z" /><path d="m9 12 2 2 4-4" /></>,
    spark: <><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" /><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z" /></>,
  }
  return <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>
}

function AdminLogin({ onLogin }) {
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setNote('')
    try {
      const data = await api('/api/v1/auth/login', {
        method: 'POST',
        body: JSON.stringify({ slug: form.get('username'), password: form.get('password') }),
      })
      if (data.role !== 'SUPER_ADMIN') {
        setNote('Akun ini bukan Super Admin. Pakai /dashboard untuk akun UMKM.')
        return
      }
      setToken(data.token)
      setRole(data.role)
      onLogin()
    } catch (err) {
      setNote(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="sl-dash min-h-screen bg-sl-neutral px-4 py-6 font-sl-body text-sl-on-surface antialiased sm:px-6 lg:flex lg:items-center lg:justify-center lg:py-12">
      <div className="mx-auto grid w-full max-w-5xl overflow-hidden rounded-sl-lg border border-sl-border bg-sl-surface shadow-[0_20px_70px_rgba(11,16,32,0.10)] lg:min-h-[590px] lg:grid-cols-[1.05fr_0.95fr]">
        <section className="relative flex flex-col justify-between overflow-hidden bg-sl-night p-7 text-sl-on-night sm:p-10 lg:p-12">
          <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full border border-sl-primary/25" />
          <div className="pointer-events-none absolute -right-8 -top-12 h-48 w-48 rounded-full border border-sl-primary/20" />
          <div className="relative">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-sl-primary text-sl-on-primary">
                <SelloraLogo size={22} strokeColor="currentColor" dotColor="currentColor" />
              </span>
              <span className="font-sl-display text-sl-title font-bold">Sellora</span>
            </Link>
            <p className="mt-12 font-sl-body text-sl-label font-semibold uppercase tracking-[0.18em] text-sl-primary sm:mt-16">
              Ruang pengelola
            </p>
            <h1 className="mt-3 max-w-md font-sl-display text-[2rem] font-extrabold leading-tight sm:text-4xl">
              Jaga kualitas ekosistem UMKM Sellora.
            </h1>
            <p className="mt-4 max-w-sm font-sl-body text-sl-body leading-relaxed text-sl-on-night/70">
              Masuk ke panel khusus untuk mengelola verifikasi usaha, moderasi konten, dan pengaturan platform.
            </p>
          </div>

          <div className="relative mt-10 grid gap-3 sm:grid-cols-2">
            <div className="rounded-sl-md border border-white/10 bg-white/5 p-4">
              <span className="mb-3 grid h-9 w-9 place-items-center rounded-sl-md bg-sl-primary/15 text-sl-primary" aria-hidden="true">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M12 3.5 19 6v5.2c0 4.3-2.8 7.5-7 9.3-4.2-1.8-7-5-7-9.3V6l7-2.5Z" />
                  <path d="m9 12 2 2 4-4" />
                </svg>
              </span>
              <p className="font-sl-body text-sl-label font-semibold">Akses pengelola</p>
              <p className="mt-1 font-sl-body text-[13px] text-sl-on-night/65">Masuk dengan akun Super Admin.</p>
            </div>
            <div className="rounded-sl-md border border-white/10 bg-white/5 p-4">
              <span className="mb-3 grid h-9 w-9 place-items-center rounded-sl-md bg-white/10 text-sl-on-night" aria-hidden="true">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M4 19.5h16M6.5 16V9m5.5 7V4.5m5.5 11.5v-5" strokeLinecap="round" />
                </svg>
              </span>
              <p className="font-sl-body text-sl-label font-semibold">Kendali platform</p>
              <p className="mt-1 font-sl-body text-[13px] text-sl-on-night/65">Verifikasi, moderasi, dan konfigurasi.</p>
            </div>
          </div>
        </section>

        <section className="flex flex-col justify-center p-6 sm:p-10 lg:p-12">
          <div className="mb-8">
            <h2 className="font-sl-display text-sl-headline font-extrabold text-sl-on-surface">Masuk ke panel</h2>
            <p className="mt-2 font-sl-body text-sl-body text-sl-muted">Gunakan kredensial pengelola platform untuk melanjutkan.</p>
          </div>

          <form onSubmit={submit} className="space-y-4">
            <label className="block">
              <span className="mb-1.5 block font-sl-body text-sl-label font-semibold text-sl-on-surface">Username</span>
              <input
                name="username"
                required
                autoComplete="username"
                placeholder="Masukkan username"
                className="w-full min-h-[48px] rounded-sl-md border border-sl-border bg-sl-neutral/55 px-4 py-3 font-sl-body text-sl-body text-sl-on-surface placeholder:text-sl-muted/75 focus:border-sl-primary focus:bg-sl-surface focus:outline-none focus:ring-2 focus:ring-sl-primary/15 transition-colors"
                defaultValue="admin"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block font-sl-body text-sl-label font-semibold text-sl-on-surface">Password</span>
              <input
                name="password"
                required
                type="password"
                autoComplete="current-password"
                placeholder="Masukkan password"
                className="w-full min-h-[48px] rounded-sl-md border border-sl-border bg-sl-neutral/55 px-4 py-3 font-sl-body text-sl-body text-sl-on-surface placeholder:text-sl-muted/75 focus:border-sl-primary focus:bg-sl-surface focus:outline-none focus:ring-2 focus:ring-sl-primary/15 transition-colors"
              />
            </label>
            {note && <p role="alert" className="rounded-sl-md border border-sl-error/30 bg-sl-error/10 px-4 py-3 font-sl-body text-sl-label text-sl-error">{note}</p>}
            <button
              disabled={busy}
              className="inline-flex w-full min-h-[48px] items-center justify-center gap-2 rounded-sl-md bg-sl-primary px-5 py-3 font-sl-body text-sl-label font-bold text-sl-on-primary shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sl-primary"
            >
              {busy ? 'Memeriksa akses…' : 'Masuk ke panel'}
              {!busy && <span aria-hidden="true">→</span>}
            </button>
          </form>

          <div className="mt-5 rounded-sl-md border border-sl-border bg-sl-neutral/55 px-4 py-3">
            <p className="font-sl-body text-[13px] font-semibold text-sl-on-surface">Akun demo tersedia</p>
            <p className="mt-1 font-sl-body text-[13px] text-sl-muted">Username <span className="font-semibold text-sl-on-surface">admin</span> · Password <span className="font-semibold text-sl-on-surface">admin123</span></p>
          </div>

          <Link
            href="/"
            className="mt-6 inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-sl-md border border-sl-border bg-sl-neutral px-4 py-3 font-sl-body text-sl-label font-semibold text-sl-on-surface transition-colors hover:border-sl-primary/50 hover:bg-sl-dawn/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sl-primary"
          >
            <span aria-hidden="true">←</span> Kembali ke halaman publik
          </Link>
        </section>
      </div>
    </main>
  )
}

function Admin({ path }) {
  const [ready, setReady] = useState(false)
  const [checking, setChecking] = useState(Boolean(getToken()) && getRole() === 'SUPER_ADMIN')

  useEffect(() => {
    if (!getToken()) return
    let alive = true
    api('/api/v1/auth/me')
      .then((me) => {
        if (!alive) return
        if (me.role === 'SUPER_ADMIN') {
          setRole('SUPER_ADMIN')
          setReady(true)
        } else {
          setToken('')
          setRole('')
          setReady(false)
        }
      })
      .catch(() => {
        if (!alive) return
        setToken('')
        setRole('')
        setReady(false)
      })
      .finally(() => alive && setChecking(false))
    return () => {
      alive = false
    }
  }, [])

  async function logout() {
    try {
      await api('/api/v1/auth/logout', { method: 'POST', body: '{}' })
    } catch {
      // abaikan
    }
    setToken('')
    setRole('')
    setReady(false)
    toast('Keluar dari panel admin', 'info')
  }

  if (checking) return <main className="px-4 py-12 text-sm text-slate-500">Memeriksa sesi…</main>
  if (!ready) return <AdminLogin onLogin={() => setReady(true)} />

  const Page = PAGES[path] ?? AdminOverview
  const pageCopy = PAGE_COPY[path] ?? PAGE_COPY['/admin']
  return (
    <div className="sl-dash min-h-screen bg-sl-neutral font-sl-body text-sl-on-surface antialiased lg:flex">
      <aside className="bg-sl-night text-sl-on-night lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-[260px] lg:flex-col">
        <div className="flex items-center justify-between px-5 py-4 lg:px-6 lg:py-6">
          <Link href="/" className="inline-flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-full bg-sl-primary text-sl-on-primary">
              <SelloraLogo size={22} strokeColor="currentColor" dotColor="currentColor" />
            </span>
            <span>
              <span className="block font-sl-display text-sl-title font-bold">Sellora</span>
              <span className="mt-0.5 block font-sl-body text-[11px] font-semibold uppercase tracking-[0.14em] text-sl-on-night/55">Platform control</span>
            </span>
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-sl-primary/30 bg-sl-primary/10 px-2.5 py-1 font-sl-body text-[10px] font-bold uppercase tracking-wider text-sl-primary lg:hidden">
            <span className="h-1.5 w-1.5 rounded-full bg-sl-primary" /> Admin
          </span>
        </div>

        <div className="hidden px-6 pb-4 lg:block">
          <div className="rounded-sl-md border border-white/10 bg-white/5 px-3.5 py-3">
            <p className="font-sl-body text-[11px] font-semibold uppercase tracking-[0.14em] text-sl-on-night/50">Workspace</p>
            <p className="mt-1 font-sl-body text-sl-label font-semibold">Super Admin</p>
            <p className="mt-0.5 font-sl-body text-[12px] text-sl-on-night/55">Kontrol platform Sellora</p>
          </div>
        </div>

        <nav aria-label="Navigasi admin" className="flex gap-2 overflow-x-auto border-t border-white/10 px-4 py-3 lg:flex-col lg:overflow-visible lg:border-0 lg:px-3 lg:py-2">
          <p className="hidden px-3 pb-2 font-sl-body text-[10px] font-bold uppercase tracking-[0.16em] text-sl-on-night/40 lg:block">Menu utama</p>
          {NAV.map((item) => {
            const active = path === item.href
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-sl-md px-3 py-2 font-sl-body text-sl-label font-semibold transition-colors lg:w-full lg:gap-3 lg:px-3.5 ${
                  active ? 'bg-sl-primary text-sl-on-primary shadow-sm' : 'text-sl-on-night/70 hover:bg-white/8 hover:text-sl-on-night'
                }`}
              >
                <NavGlyph name={item.icon} className="h-[18px] w-[18px] shrink-0" />
                <span className="lg:hidden">{item.short}</span>
                <span className="hidden lg:inline">{item.label}</span>
                {active && <span className="ml-auto hidden h-1.5 w-1.5 rounded-full bg-current lg:block" />}
              </Link>
            )
          })}
        </nav>

        <div className="hidden flex-1 lg:block" />
        <div className="hidden border-t border-white/10 p-4 lg:block">
          <Link href="/" className="flex min-h-[42px] items-center gap-3 rounded-sl-md px-3 font-sl-body text-sl-label font-semibold text-sl-on-night/70 transition-colors hover:bg-white/8 hover:text-sl-on-night">
            <span className="grid h-6 w-6 place-items-center rounded-full border border-white/15 text-[13px]" aria-hidden="true">↗</span>
            Buka halaman publik
          </Link>
          <button onClick={logout} className="mt-1 flex min-h-[42px] w-full items-center gap-3 rounded-sl-md px-3 text-left font-sl-body text-sl-label font-semibold text-sl-on-night/70 transition-colors hover:bg-white/8 hover:text-sl-on-night">
            <span className="grid h-6 w-6 place-items-center rounded-full border border-white/15 text-[13px]" aria-hidden="true">⇥</span>
            Keluar dari panel
          </button>
        </div>
      </aside>

      <div className="min-w-0 flex-1 lg:ml-[260px]">
        <header className="sticky top-0 z-20 border-b border-sl-border/80 bg-sl-neutral/90 backdrop-blur-md">
          <div className="flex min-h-[62px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-9">
            <div className="min-w-0">
              <p className="font-sl-body text-[11px] font-semibold uppercase tracking-[0.14em] text-sl-muted">Sellora <span className="px-1 text-sl-primary">/</span> Super Admin</p>
              <p className="truncate font-sl-body text-sl-label font-semibold text-sl-on-surface">{pageCopy.title}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className="hidden items-center gap-2 rounded-full border border-sl-success/25 bg-sl-success/10 px-3 py-1.5 font-sl-body text-[12px] font-semibold text-sl-success sm:inline-flex">
                <span className="h-1.5 w-1.5 rounded-full bg-sl-success" /> Panel aktif
              </span>
              <button onClick={logout} className="inline-flex min-h-[38px] items-center gap-2 rounded-sl-md border border-sl-border bg-sl-surface px-3 font-sl-body text-[13px] font-semibold text-sl-on-surface transition-colors hover:border-sl-primary/40 hover:bg-sl-dawn/40 lg:hidden">
                Keluar
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-9 lg:py-8">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-sl-body text-[12px] font-bold uppercase tracking-[0.16em] text-sl-primary">{pageCopy.eyebrow}</p>
              <h1 className="mt-1 font-sl-display text-sl-headline font-extrabold text-sl-on-surface">{pageCopy.title}</h1>
              <p className="mt-1.5 max-w-2xl font-sl-body text-sl-body text-sl-muted">{pageCopy.description}</p>
            </div>
            <div className="hidden items-center gap-2 rounded-sl-md border border-sl-border bg-sl-surface px-3.5 py-2.5 sm:flex">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-sl-dawn text-sl-primary"><NavGlyph name="shield" className="h-4 w-4" /></span>
              <span>
                <span className="block font-sl-body text-[11px] font-semibold uppercase tracking-wider text-sl-muted">Akses</span>
                <span className="block font-sl-body text-[13px] font-bold">Super Admin</span>
              </span>
            </div>
          </div>
          <div className="space-y-5 text-left">
            <Page onNavigate={(to) => navigate(to)} />
          </div>
        </main>
      </div>
    </div>
  )
}

export default Admin
