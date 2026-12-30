import '@fontsource/plus-jakarta-sans/400.css'
import '@fontsource/plus-jakarta-sans/600.css'
import '@fontsource/plus-jakarta-sans/700.css'
import '@fontsource/plus-jakarta-sans/800.css'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/600.css'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api, getToken, setRole, setToken } from '../../lib/api.js'
import { toast } from '../../lib/toast.js'
import { navigate } from '../router.js'
import { Link } from '../router.jsx'
import { SelloraLogo } from '../public/landing/SelloraLogo.jsx'
import Accounts from './Accounts.jsx'
import Approvals from './Approvals.jsx'
import Calendar from './Calendar.jsx'
import Layout from './layout.jsx'
import Ledger from './Ledger.jsx'
import Menus from './Menus.jsx'
import Overview from './Overview.jsx'
import Posters from './Posters.jsx'
import Profile from './Profile.jsx'
import Reports from './Reports.jsx'
import VerifyBanner from './VerifyBanner.jsx'
import {
  DashNote,
  DashPanel,
  DashSpinner,
  dashBtnGhost,
  dashBtnPrimary,
  dashInput,
} from './ui/DashPrimitives.jsx'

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
    <div className="sl-dash min-h-screen w-full bg-sl-neutral text-sl-on-surface font-sl-body antialiased flex flex-col justify-center px-4 py-12">
      <div className="mx-auto w-full max-w-md space-y-5">
        <div className="flex items-center justify-between">
          <Link href="/" className="inline-flex items-center gap-2.5">
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-sl-primary text-sl-on-primary">
              <SelloraLogo size={20} strokeColor="currentColor" dotColor="currentColor" />
            </span>
            <span className="font-sl-display text-sl-title font-bold text-sl-on-surface">Sellora</span>
          </Link>
        </div>

        <div>
          <p className="font-sl-body text-sl-label font-semibold uppercase tracking-widest text-sl-primary">
            Dashboard UMKM
          </p>
          <h1 className="mt-1 font-sl-display text-sl-headline font-extrabold text-sl-on-surface">
            {mode === 'login' ? 'Masuk sebagai pemilik usaha' : 'Daftar usaha baru'}
          </h1>
        </div>

        <DashPanel
          title={mode === 'login' ? 'Login' : 'Registrasi UMKM'}
        >
          <form onSubmit={submit} className="space-y-3">
            {mode === 'register' && (
              <input name="name" required placeholder="Nama usaha, misal Warung Bu Sri" className={dashInput} />
            )}
            <input
              name="slug"
              required
              placeholder={mode === 'login' ? 'slug usaha (warung-bu-sri)' : 'slug halaman publik (warung-bu-sri)'}
              className={dashInput}
              defaultValue={mode === 'login' ? 'warung-bu-sri' : ''}
            />
            <input
              name="password"
              required
              type="password"
              placeholder={mode === 'login' ? 'password (demo123)' : 'password minimal 6 karakter'}
              className={dashInput}
            />
            <button disabled={busy} className={`w-full ${dashBtnPrimary}`}>
              {busy ? 'Memproses…' : mode === 'login' ? 'Masuk' : 'Daftar'}
            </button>
          </form>

          {busy && <DashSpinner label="Menghubungi server…" />}
          <DashNote text={note} tone="error" />

          {mode === 'login' ? (
            <div className="rounded-sl-md border border-sl-border bg-sl-neutral/55 px-4 py-3">
              <p className="font-sl-body text-sl-label font-semibold text-sl-on-surface">Akun demo</p>
              <p className="mt-1 font-sl-body text-sl-label text-sl-muted">
                Slug: <span className="font-semibold text-sl-on-surface">warung-bu-sri</span>
                <span className="mx-2" aria-hidden="true">•</span>
                Password: <span className="font-semibold text-sl-on-surface">demo123</span>
              </p>
              <p className="mt-1 font-sl-body text-[13px] text-sl-muted">
                Pengelola platform dapat masuk melalui halaman <span className="font-semibold">/admin</span>.
              </p>
            </div>
          ) : (
            <div role="note" className="flex gap-3 rounded-sl-md border border-sl-primary/30 bg-sl-dawn/35 px-4 py-3">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-sl-primary/40 bg-sl-surface font-sl-display text-[13px] font-bold text-sl-primary" aria-hidden="true">
                i
              </span>
              <div>
                <p className="font-sl-body text-sl-label font-semibold text-sl-on-surface">Informasi verifikasi</p>
                <p className="mt-1 font-sl-body text-sl-label text-sl-muted">
                  Usaha baru berstatus PENDING. Profil dan menu bisa diisi, tetapi usaha baru tampil di direktori setelah diverifikasi admin.
                </p>
              </div>
            </div>
          )}

          <button type="button" onClick={() => navigate('/admin')} className={`w-full ${dashBtnGhost}`}>
            Masuk sebagai Super Admin
          </button>

          <div className="border-t border-sl-border pt-3 text-center">
            <span className="font-sl-body text-sl-label text-sl-muted">
              {mode === 'login' ? 'Belum punya akun?' : 'Sudah punya akun?'}{' '}
            </span>
            <button
              type="button"
              onClick={() => {
                setMode(mode === 'login' ? 'register' : 'login')
                setNote('')
              }}
              className="font-sl-body text-sl-label font-semibold text-sl-primary hover:underline cursor-pointer"
            >
              {mode === 'login' ? 'Daftar' : 'Masuk'}
            </button>
          </div>
        </DashPanel>

        <Link
          href="/umkm"
          className="group flex items-center justify-between rounded-sl-md border border-sl-border/80 bg-sl-surface/70 px-4 py-3 transition-colors hover:border-sl-primary/50 hover:bg-sl-surface"
        >
          <span>
            <span className="block font-sl-body text-sl-label font-semibold text-sl-on-surface">Jelajahi direktori UMKM</span>
            <span className="mt-0.5 block font-sl-body text-[13px] text-sl-muted">Temukan usaha dan promo lokal</span>
          </span>
          <span className="font-sl-body text-sl-label font-semibold text-sl-primary transition-transform group-hover:translate-x-0.5" aria-hidden="true">→</span>
        </Link>
      </div>
    </div>
  )
}

function Dashboard({ path }) {
  const [business, setBusiness] = useState(null)
  const [checking, setChecking] = useState(Boolean(getToken()))
  const [overview, setOverview] = useState(null)
  const [posts, setPosts] = useState([])
  const [bookkeeping, setBookkeeping] = useState(null)
  const [bookkeepingError, setBookkeepingError] = useState('')
  const [agentPaused, setAgentPaused] = useState(false)
  const [agentRunning, setAgentRunning] = useState(false)
  const agentGuard = useRef(false)
  const pauseGuard = useRef(false)
  const [posterProductId, setPosterProductId] = useState('')
  const [refreshTick, setRefreshTick] = useState(0)

  const refreshData = useCallback(async () => {
    try {
      const [ov, postList, bk] = await Promise.all([
        api('/api/v1/admin/overview'),
        api('/api/v1/admin/posts'),
        api('/api/v1/admin/bookkeeping/state').then(data => ({ data }), error => ({ error })),
      ])
      setOverview(ov)
      setPosts(Array.isArray(postList) ? postList : [])
      if (bk.data) {
        setBookkeeping(bk.data)
        setBookkeepingError('')
        setAgentPaused(Boolean(bk.data.paused))
      } else if (bk.error) {
        setBookkeepingError(bk.error.message)
      }
    } catch (err) {
      setBookkeepingError(err.message)
    }
  }, [])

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

  useEffect(() => {
    if (!business) return
    let alive = true
    Promise.all([
      api('/api/v1/admin/overview'),
      api('/api/v1/admin/posts'),
      api('/api/v1/admin/bookkeeping/state').then(data => ({ data }), error => ({ error })),
    ])
      .then(([ov, postList, bk]) => {
        if (!alive) return
        setOverview(ov)
        setPosts(Array.isArray(postList) ? postList : [])
        if (bk.data) {
          setBookkeeping(bk.data)
          setBookkeepingError('')
          setAgentPaused(Boolean(bk.data.paused))
        } else if (bk.error) {
          setBookkeepingError(bk.error.message)
        }
      })
      .catch(err => { if (alive) setBookkeepingError(err.message) })
    return () => {
      alive = false
    }
  }, [business, refreshTick])

  const triggerRefresh = useCallback(() => {
    setRefreshTick((n) => n + 1)
  }, [])

  async function runAgent() {
    if (agentGuard.current || agentPaused) return
    agentGuard.current = true
    setAgentRunning(true)
    const poll = setInterval(() => { void refreshData() }, 2000)
    try {
      await api('/api/v1/admin/bookkeeping/agent/run', { method: 'POST', body: '{}' })
      toast('Analisis selesai. Periksa usulan agen.', 'success')
    } catch (err) { toast('Analisis gagal: ' + err.message, 'error') }
    finally {
      clearInterval(poll)
      await refreshData()
      agentGuard.current = false
      setAgentRunning(false)
    }
  }

  async function toggleAgentPause() {
    if (pauseGuard.current) return
    pauseGuard.current = true
    const next = !agentPaused
    setAgentPaused(next)
    try {
      const updated = await api('/api/v1/admin/bookkeeping/pause', {
        method: 'POST',
        body: JSON.stringify({ paused: next }),
      })
      if (updated) {
        setBookkeeping((prev) => ({ ...(prev ?? {}), paused: updated.paused }))
      }
      toast(next ? 'Agen dijeda' : 'Agen dilanjutkan', 'success')
    } catch (err) {
      setAgentPaused(!next)
      toast('Gagal mengubah status agen: ' + err.message, 'error')
    } finally {
      pauseGuard.current = false
    }
  }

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

  const pendingPosts = useMemo(() => posts.filter((p) => p.status === 'draft'), [posts])
  const pendingJournals = useMemo(
    () => (bookkeeping?.journals ?? []).filter((j) => j.status === 'draft'),
    [bookkeeping],
  )
  const pendingCount = pendingPosts.length + pendingJournals.length

  const notifications = useMemo(() => {
    const items = []
    pendingJournals.forEach((j) => {
      items.push({
        id: `n-j-${j.id}`,
        title: j.title || `Draf Jurnal #${j.id}`,
        subtitle: 'Menunggu persetujuan pemilik',
      })
    })
    pendingPosts.slice(0, 4).forEach((p) => {
      items.push({
        id: `n-p-${p.id}`,
        title: p.hook || `Draf Konten #${p.id}`,
        subtitle: `${p.post_time || '11:30'} WIB • Menunggu persetujuan`,
      })
    })
    return items
  }, [pendingJournals, pendingPosts])

  const agentLogs = useMemo(() => bookkeeping?.agent_logs ?? [], [bookkeeping])
  const agentStep = useMemo(() => {
    if (agentRunning) return 1
    if (pendingJournals.length > 0 || pendingPosts.length > 0) return 2 // Menunggu Persetujuan
    if (agentLogs[0]?.status === 'done') return 3
    if ((bookkeeping?.journals ?? []).some((j) => j.status === 'locked')) return 3 // Selesai
    if (agentLogs.length > 0) return 1
    return 0
  }, [pendingJournals.length, pendingPosts.length, bookkeeping, agentLogs, agentRunning])

  if (checking) {
    return (
      <div className="sl-dash min-h-screen bg-sl-neutral flex items-center justify-center p-6">
        <DashSpinner label="Memeriksa sesi…" />
      </div>
    )
  }
  if (!business) return <Auth onLogin={setBusiness} />

  const handleCreateContent = (productId) => {
    setPosterProductId(String(productId ?? ''))
    navigate('/dashboard/posters')
  }

  const renderPage = () => {
    if (['/dashboard/ledger', '/dashboard/approvals'].includes(path) && (!bookkeeping || bookkeepingError)) {
      return <DashPanel title="Data pembukuan">
        {bookkeepingError ? <><DashNote tone="error" text={`Data pembukuan gagal dimuat: ${bookkeepingError}`} />
          <button type="button" className={dashBtnGhost} onClick={refreshData}>Coba lagi</button></> : <DashSpinner label="Memuat data pembukuan…" />}
      </DashPanel>
    }
    switch (path) {
      case '/dashboard/profile':
        return <Profile business={business} onSaved={setBusiness} />
      case '/dashboard/menus':
        return <Menus business={business} />
      case '/dashboard/calendar':
        return <Calendar business={business} onChanged={triggerRefresh} />
      case '/dashboard/posters':
        return <Posters preselectedProductId={posterProductId} />
      case '/dashboard/accounts':
        return <Accounts />
      case '/dashboard/ledger':
        return (
          <Ledger
            business={business}
            bookkeeping={bookkeeping}
            agentPaused={agentPaused}
            agentRunning={agentRunning}
            onAgentRun={runAgent}
            onChanged={refreshData}
            onCreateContent={handleCreateContent}
          />
        )
      case '/dashboard/approvals':
        return (
          <Approvals
            business={business}
            posts={posts}
            journals={bookkeeping?.journals ?? []}
            onChanged={refreshData}
          />
        )
      case '/dashboard/reports':
        return <Reports bookkeeping={bookkeeping} onChanged={refreshData} />
      default:
        return (
          <Overview
            business={business}
            overview={overview}
            pendingPosts={pendingPosts}
            pendingJournals={pendingJournals}
            ledgerSummary={bookkeeping?.summary}
            ledgerAccounts={bookkeeping?.accounts ?? []}
            topRecommendation={bookkeeping?.top_recommendation}
            onChanged={triggerRefresh}
            onCreateContentForProduct={handleCreateContent}
          />
        )
    }
  }

  return (
    <Layout
      path={path}
      business={business}
      overview={overview}
      pendingCount={pendingCount}
      notifications={notifications}
      agentPaused={agentPaused}
      onToggleAgentPause={toggleAgentPause}
      agentLogs={agentLogs}
      agentStep={agentStep}
      onLogout={logout}
    >
      <VerifyBanner business={business} onUpdated={setBusiness} />
      {renderPage()}
    </Layout>
  )
}

export default Dashboard
