import { useEffect, useState } from 'react'
import { api, setToken, getToken, setRole, getRole } from '../../lib/api.js'
import { navigate } from '../router.js'
import { Link } from '../router.jsx'
import { toast } from '../../lib/toast.js'
import { btnPrimary, input } from '../../lib/ui.js'
import { Note, Panel } from '../dashboard/shared.jsx'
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
  { href: '/admin', label: 'Ringkasan platform' },
  { href: '/admin/umkm', label: 'Verifikasi UMKM' },
  { href: '/admin/moderation', label: 'Moderasi konten' },
  { href: '/admin/ai', label: 'AI & API Key' },
]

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
    <main className="mx-auto w-full max-w-md px-4 py-12 text-left">
      <p className="text-xs font-semibold uppercase tracking-widest text-violet-600">Sellora · Panel Super Admin</p>
      <h1 className="mt-1 text-2xl font-bold text-slate-900">Masuk sebagai pengelola platform</h1>
      <Panel title="Login Super Admin">
        <form onSubmit={submit} className="space-y-2">
          <input name="username" required placeholder="username (admin)" className={input} defaultValue="admin" />
          <input name="password" required type="password" placeholder="password (admin123)" className={input} />
          <button disabled={busy} className={`w-full ${btnPrimary}`}>
            {busy ? 'Memproses…' : 'Masuk'}
          </button>
        </form>
        <Note text={note} />
        <p className="text-xs text-slate-500">Akun bawaan hasil seed: username admin, password admin123.</p>
        <Link href="/" className="block text-xs font-semibold text-violet-700 hover:underline">
          ← Kembali ke halaman publik
        </Link>
      </Panel>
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
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-violet-600">Sellora · Panel Super Admin</p>
            <p className="text-sm font-semibold text-slate-900">Pengelola platform</p>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <Link href="/" className="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold text-slate-700">
              Halaman publik
            </Link>
            <button onClick={logout} className="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold text-slate-700">
              Keluar
            </button>
          </div>
        </div>
        <nav className="mx-auto flex max-w-6xl flex-wrap gap-2 px-4 pb-3">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${
                path === item.href ? 'bg-violet-600 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </header>
      <main className="mx-auto w-full max-w-6xl space-y-5 px-4 py-6 text-left">
        <Page onNavigate={(to) => navigate(to)} />
      </main>
    </div>
  )
}

export default Admin
