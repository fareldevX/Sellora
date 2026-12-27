import { Link } from '../router.jsx'
import { VERIFY_LABEL, VERIFY_STYLE } from '../../lib/ui.js'

const NAV = [
  { href: '/dashboard', label: 'Ringkasan' },
  { href: '/dashboard/profile', label: 'Profil toko' },
  { href: '/dashboard/menus', label: 'Menu' },
  { href: '/dashboard/calendar', label: 'Kalender konten' },
  { href: '/dashboard/posters', label: 'Poster' },
  { href: '/dashboard/accounts', label: 'Akun medsos' },
  { href: '/dashboard/settings', label: 'Integrasi WA' },
]

function Layout({ path, business, onLogout, children }) {
  const slug = business?.slug

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-violet-600">Sellora · Dashboard UMKM</p>
            <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">
              {business?.name}
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${VERIFY_STYLE[business?.verification_status] ?? ''}`}>
                {VERIFY_LABEL[business?.verification_status] ?? business?.verification_status}
              </span>
            </p>
          </div>
          <div className="flex items-center gap-2 text-sm">
            {slug && (
              <Link href={`/umkm/${slug}`} className="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold text-slate-700">
                Lihat halaman publik
              </Link>
            )}
            <button onClick={onLogout} className="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold text-slate-700">
              Keluar
            </button>
          </div>
        </div>
        <nav className="mx-auto flex max-w-6xl flex-wrap gap-2 px-4 pb-3">
          {NAV.map((item) => {
            const active = path === item.href
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${
                  active ? 'bg-violet-600 text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                {item.label}
              </Link>
            )
          })}
        </nav>
      </header>
      <main className="mx-auto w-full max-w-6xl space-y-5 px-4 py-6 text-left">{children}</main>
    </div>
  )
}

export default Layout
