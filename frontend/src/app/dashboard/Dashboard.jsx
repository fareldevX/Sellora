import { useEffect, useState } from 'react'
import { api, setToken, getToken, setRole } from '../../lib/api.js'
import { navigate } from '../router.js'
import { toast } from '../../lib/toast.js'
import Layout from './layout.jsx'
import Overview from './Overview.jsx'
import Profile from './Profile.jsx'
import Menus from './Menus.jsx'
import Calendar from './Calendar.jsx'
import Posters from './Posters.jsx'
import Accounts from './Accounts.jsx'
import Settings from './Settings.jsx'
import VerifyBanner from './VerifyBanner.jsx'
import { Note, Panel, Spinner } from './shared.jsx'
import { btnPrimary, btnGhost, input } from '../../lib/ui.js'

const PAGES = {
  '/dashboard': Overview,
  '/dashboard/profile': Profile,
  '/dashboard/menus': Menus,
  '/dashboard/calendar': Calendar,
  '/dashboard/posters': Posters,
  '/dashboard/accounts': Accounts,
  '/dashboard/settings': Settings,
}

function Auth({ onLogin }) {
  const [mode, setMode] = useState('login')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setNote('')
    try {
      const path = mode === 'login' ? '/api/v1/auth/login' : '/api/v1/auth/register'
      const body =
        mode === 'login'
          ? { slug: form.get('slug'), password: form.get('password') }
          : { name: form.get('name'), slug: form.get('slug'), password: form.get('password') }
      const data = await api(path, { method: 'POST', body: JSON.stringify(body) })
      setToken(data.token)
      setRole(data.role)
      if (data.role === 'SUPER_ADMIN') {
        navigate('/admin')
        return
      }
      onLogin(data.business)
      toast(mode === 'login' ? 'Berhasil masuk' : 'Pendaftaran terkirim, menunggu verifikasi admin', 'success')
    } catch (err) {
      setNote(err.message)
      toast(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto w-full max-w-md px-4 py-12 text-left">
      <p className="text-xs font-semibold uppercase tracking-widest text-violet-600">Sellora · Dashboard UMKM</p>
      <h1 className="mt-1 text-2xl font-bold text-slate-900">
        {mode === 'login' ? 'Masuk sebagai pemilik usaha' : 'Daftar usaha baru'}
      </h1>
      <Panel
        title={mode === 'login' ? 'Login' : 'Registrasi UMKM'}
        action={
          <button
            type="button"
            onClick={() => {
              setMode(mode === 'login' ? 'register' : 'login')
              setNote('')
            }}
            className="text-xs font-semibold text-violet-700 hover:underline"
          >
            {mode === 'login' ? 'Belum punya akun? Daftar' : 'Sudah punya akun? Masuk'}
          </button>
        }
      >
        <form onSubmit={submit} className="space-y-2">
          {mode === 'register' && (
            <input name="name" required placeholder="Nama usaha, misal Warung Bu Sri" className={input} />
          )}
          <input
            name="slug"
            required
            placeholder={mode === 'login' ? 'slug usaha (warung-bu-sri)' : 'slug halaman publik (warung-bu-sri)'}
            className={input}
            defaultValue={mode === 'login' ? 'warung-bu-sri' : ''}
          />
          <input name="password" required type="password" placeholder={mode === 'login' ? 'password (demo123)' : 'password minimal 6 karakter'} className={input} />
          <button disabled={busy} className={`w-full ${btnPrimary}`}>
            {busy ? 'Memproses…' : mode === 'login' ? 'Masuk' : 'Daftar'}
          </button>
        </form>
        {busy && <Spinner label="Menghubungi server…" />}
        <Note text={note} />
        <p className="text-xs text-slate-500">
          {mode === 'login'
            ? 'Akun contoh hasil seed: slug warung-bu-sri, password demo123. Pengelola platform masuk lewat halaman /admin.'
            : 'Usaha baru berstatus PENDING: bisa isi profil & menu, tapi belum tampil di direktori sampai diverifikasi admin.'}
        </p>
        <button type="button" onClick={() => navigate('/admin')} className={`w-full ${btnGhost}`}>
          Masuk sebagai Super Admin
        </button>
      </Panel>
    </main>
  )
}

function Dashboard({ path }) {
  const [business, setBusiness] = useState(null)
  const [checking, setChecking] = useState(Boolean(getToken()))

  useEffect(() => {
    if (!getToken()) return
    let alive = true
    api('/api/v1/auth/me')
      .then((me) => {
        if (!alive) return
        if (me.role === 'SUPER_ADMIN') {
          navigate('/admin')
          return
        }
        if (me.role) setRole(me.role)
        setBusiness(me.business ?? null)
      })
      .catch(() => {
        if (!alive) return
        setToken('')
        setRole('')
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
      // token sudah tidak valid, abaikan
    }
    setToken('')
    setRole('')
    setBusiness(null)
  }

  if (checking) return <main className="px-4 py-12 text-sm text-slate-500">Memeriksa sesi…</main>
  if (!business) return <Auth onLogin={setBusiness} />

  const Page = PAGES[path] ?? Overview
  return (
    <Layout path={path} business={business} onLogout={logout}>
      <VerifyBanner business={business} onUpdated={setBusiness} />
      <Page business={business} onSaved={setBusiness} />
    </Layout>
  )
}

export default Dashboard
