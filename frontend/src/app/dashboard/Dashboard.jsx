import { useEffect, useState } from 'react'
import { api, setToken, getToken } from '../../lib/api.js'
import Layout from './layout.jsx'
import Overview from './Overview.jsx'
import Profile from './Profile.jsx'
import Menus from './Menus.jsx'
import Calendar from './Calendar.jsx'
import Posters from './Posters.jsx'
import Accounts from './Accounts.jsx'
import { Note, Panel } from './shared.jsx'
import { btnPrimary, input } from '../../lib/ui.js'

const PAGES = {
  '/dashboard': Overview,
  '/dashboard/profile': Profile,
  '/dashboard/menus': Menus,
  '/dashboard/calendar': Calendar,
  '/dashboard/posters': Posters,
  '/dashboard/accounts': Accounts,
}

function Login({ onLogin }) {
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
        body: JSON.stringify({ slug: form.get('slug'), password: form.get('password') }),
      })
      setToken(data.token)
      onLogin(data.business)
    } catch (err) {
      setNote(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto w-full max-w-md px-4 py-12 text-left">
      <p className="text-xs font-semibold uppercase tracking-widest text-violet-600">Sellora · Dashboard UMKM</p>
      <h1 className="mt-1 text-2xl font-bold text-slate-900">Masuk sebagai pemilik usaha</h1>
      <Panel title="Login">
        <form onSubmit={submit} className="space-y-2">
          <input name="slug" required placeholder="slug usaha (warung-bu-sri)" className={input} defaultValue="warung-bu-sri" />
          <input name="password" required type="password" placeholder="password (demo123)" className={input} />
          <button disabled={busy} className={`w-full ${btnPrimary}`}>
            Masuk
          </button>
        </form>
        <Note text={note} />
        <p className="text-xs text-slate-500">Akun contoh hasil seed: slug warung-bu-sri, password demo123.</p>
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
    api('/api/v1/admin/profile')
      .then((item) => alive && setBusiness(item))
      .catch(() => alive && setToken(''))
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
    setBusiness(null)
  }

  if (checking) return <main className="px-4 py-12 text-sm text-slate-500">Memeriksa sesi…</main>
  if (!business) return <Login onLogin={setBusiness} />

  const Page = PAGES[path] ?? Overview
  return (
    <Layout path={path} business={business} onLogout={logout}>
      <Page business={business} onSaved={setBusiness} />
    </Layout>
  )
}

export default Dashboard
