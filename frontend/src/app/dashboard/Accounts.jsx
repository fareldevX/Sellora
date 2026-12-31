import { useCallback, useEffect, useState } from 'react'
import { api } from '../../lib/api.js'
import { toast } from '../../lib/toast.js'
import { Link } from '../router.jsx'
import { Confirm } from './shared.jsx'
import { DashNote, DashPanel, dashBtnDanger, dashBtnPrimary, dashInput } from './ui/DashPrimitives.jsx'

const MODE_LABEL = {
  live: 'LIVE',
  dry_run: 'DRY_RUN',
  mock: 'MOCK',
}

const MODE_BADGE = {
  live: 'bg-sl-success/15 text-sl-success border-sl-success/30',
  dry_run: 'bg-sl-warning/15 text-sl-on-surface border-sl-warning/40',
  mock: 'bg-sl-neutral text-sl-muted border-sl-border',
}

function daysLeft(iso) {
  if (!iso) return null
  const t = new Date(iso).getTime()
  if (Number.isNaN(t)) return null
  return Math.ceil((t - Date.now()) / 86400000)
}

function Accounts() {
  const [accounts, setAccounts] = useState([])
  const [logs, setLogs] = useState([])
  const [publishMode, setPublishMode] = useState('mock')
  const [mediaBaseURL, setMediaBaseURL] = useState('')
  const [mediaHTTPSOk, setMediaHTTPSOk] = useState(true)
  const [graphVersion, setGraphVersion] = useState('v21.0')
  const [igConfigured, setIgConfigured] = useState(true)
  const [note, setNote] = useState(() => {
    // Hasil redirect OAuth Instagram: ?ig=connected&username=... / ?ig=error&msg=...
    const p = new URLSearchParams(window.location.search)
    if (p.get('ig') === 'connected') {
      return `Instagram berhasil terhubung${p.get('username') ? ` (@${p.get('username')})` : ''}`
    }
    if (p.get('ig') === 'error') return `Gagal menghubungkan Instagram: ${p.get('msg') || 'coba lagi'}`
    return ''
  })
  const [busy, setBusy] = useState(false)
  const [confirmDisconnect, setConfirmDisconnect] = useState(null)
  const [showFacebook, setShowFacebook] = useState(false)

  const load = useCallback(async () => {
    const [acctRes, logRes] = await Promise.all([
      api('/api/v1/admin/social-accounts'),
      api('/api/v1/admin/publish-logs?limit=20'),
    ])
    return { acctRes, logRes }
  }, [])

  const applyData = ({ acctRes, logRes }) => {
    setAccounts(acctRes.accounts ?? [])
    setPublishMode((acctRes.publish_mode ?? 'mock').toLowerCase())
    setMediaBaseURL(acctRes.public_media_base_url ?? '')
    setMediaHTTPSOk(Boolean(acctRes.media_https_ok))
    setGraphVersion(acctRes.meta_graph_version ?? 'v21.0')
    setIgConfigured(acctRes.ig_oauth_configured !== false)
    setLogs(logRes ?? [])
  }

  useEffect(() => {
    let alive = true
    load()
      .then((res) => alive && applyData(res))
      .catch((err) => alive && setNote(err.message))
    // Toast + bersihkan query hasil redirect OAuth (note awal sudah dihitung di useState).
    const params = new URLSearchParams(window.location.search)
    const ig = params.get('ig')
    if (ig === 'connected') {
      toast(`Instagram berhasil terhubung${params.get('username') ? ` (@${params.get('username')})` : ''}`, 'success')
    } else if (ig === 'error') {
      toast(`Gagal menghubungkan Instagram: ${params.get('msg') || 'coba lagi'}`, 'error')
    }
    if (ig) {
      params.delete('ig')
      params.delete('msg')
      params.delete('username')
      const qs = params.toString()
      window.history.replaceState({}, '', `${window.location.pathname}${qs ? `?${qs}` : ''}`)
    }
    return () => {
      alive = false
    }
  }, [load])

  async function run(label, task) {
    setBusy(true)
    setNote('')
    try {
      await task()
      const res = await load()
      applyData(res)
      setNote(`${label} berhasil`)
      toast(`${label} berhasil`, 'success')
    } catch (err) {
      setNote(`${label} gagal: ${err.message}`)
      toast(`${label} gagal: ${err.message}`, 'error')
    } finally {
      setBusy(false)
    }
  }

  // Mulai OAuth: minta URL otorisasi ber-state lalu alihkan browser ke Instagram.
  const connectInstagram = async () => {
    setBusy(true)
    setNote('')
    try {
      const res = await api('/api/v1/admin/social/instagram/connect')
      if (!res?.url) throw new Error('URL otorisasi Instagram tidak tersedia')
      window.location.href = res.url
    } catch (err) {
      const msg = `Gagal memulai login Instagram: ${err.message}`
      setNote(msg)
      toast(msg, 'error')
      setBusy(false)
    }
  }

  const addFacebook = (event) => {
    event.preventDefault()
    const formEl = event.currentTarget
    const form = new FormData(formEl)
    run('Simpan akun Facebook', async () => {
      await api('/api/v1/admin/social-accounts', {
        method: 'POST',
        body: JSON.stringify({
          platform: 'facebook',
          account_handle: form.get('account_handle'),
          external_account_id: form.get('external_account_id'),
          access_token: form.get('access_token'),
          token_expires_at: form.get('token_expires_at'),
        }),
      })
      formEl.reset()
    })
  }

  const remove = (account) =>
    run(`Cabut akun ${account.platform}`, () => api(`/api/v1/admin/social-accounts/${account.id}`, { method: 'DELETE' }))

  const igAccount = accounts.find((a) => a.platform === 'instagram')
  const fbAccounts = accounts.filter((a) => a.platform === 'facebook')
  const igConnected = igAccount?.status === 'connected'
  const igBroken = igAccount && ['expired', 'needs_reauth', 'disconnected'].includes(igAccount.status)
  const igDays = daysLeft(igAccount?.token_expires_at)
  const modeText = MODE_LABEL[publishMode] ?? publishMode.toUpperCase()

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <Link
            href="/dashboard/profile"
            className="rounded-full px-4 py-2 min-h-[44px] inline-flex items-center font-sl-body text-sl-label font-semibold bg-sl-surface text-sl-muted border border-sl-border hover:text-sl-on-surface"
          >
            Profil Toko
          </Link>
          <Link
            href="/dashboard/accounts"
            className="rounded-full px-4 py-2 min-h-[44px] inline-flex items-center font-sl-body text-sl-label font-semibold bg-sl-dawn/70 text-sl-on-surface border border-sl-primary/40"
          >
            Akun Medsos
          </Link>
        </div>
        <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 font-sl-body text-[12px] font-bold ${MODE_BADGE[publishMode] ?? MODE_BADGE.mock}`}>
          Mode Publish: {modeText} ({graphVersion})
        </span>
      </div>

      {!mediaHTTPSOk && (
        <div role="alert" className={`rounded-sl-md border px-4 py-3 font-sl-body text-sl-label ${publishMode === 'live' ? 'border-sl-error/40 bg-sl-error/10 text-sl-error' : 'border-sl-warning/40 bg-sl-warning/15 text-sl-on-surface'}`}>
          <strong>Peringatan URL Media:</strong> <code>PUBLIC_MEDIA_BASE_URL</code> ({mediaBaseURL || 'belum diatur'}) belum menggunakan HTTPS.
          {publishMode === 'live'
            ? ' Mode LIVE akan menolak publikasi ke Meta Graph API sampai URL media publik memakai HTTPS.'
            : ' Pastikan URL media menggunakan HTTPS sebelum beralih ke mode LIVE.'}
        </div>
      )}

      <DashNote text={note} tone={note.toLowerCase().includes('gagal') ? 'error' : 'info'} />

      <DashPanel
        title="Hubungkan Akun Instagram"
        subtitle={`Auto-post ke Instagram · mode ${modeText} · token disimpan terenkripsi dan tidak pernah ditampilkan`}
      >
        {!igConnected && !igBroken && (
          <div className="flex flex-col gap-3">
            <p className="font-sl-body text-sl-body text-sl-on-surface">
              Login dengan akun Instagram Business/Creator Anda untuk mengaktifkan auto-post.
            </p>
            <p className="font-sl-body text-sl-label text-sl-muted">
              Tidak perlu menyalin token atau ID — cukup setujui izin di halaman Instagram, lalu Anda kembali ke halaman ini otomatis.
            </p>
            {!igConfigured && (
              <p className="font-sl-body text-sl-label text-sl-error">
                Server belum diatur: isi <code>META_APP_ID</code> dan <code>META_APP_SECRET</code> di <code>backend/.env</code>.
              </p>
            )}
            <div>
              <button type="button" disabled={busy || !igConfigured} onClick={connectInstagram} className={dashBtnPrimary}>
                Hubungkan ke Instagram
              </button>
            </div>
          </div>
        )}

        {igConnected && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-sl-md border border-sl-success/35 bg-sl-success/5 p-3.5">
              <div>
                <p className="font-sl-display text-sl-body font-bold text-sl-on-surface">
                  {igAccount.account_handle || `@${igAccount.external_account_id || 'instagram'}`}
                </p>
                <p className="font-sl-body text-sl-label text-sl-muted">
                  {igDays != null
                    ? `Token aktif · sisa ${igDays} hari (sampai ${igAccount.token_expires_at})`
                    : 'Token aktif · masa berlaku tidak diketahui'}
                </p>
              </div>
              <span className="inline-flex items-center rounded-full border border-sl-success/30 bg-sl-success/15 px-3 py-1 font-sl-body text-[12px] font-bold text-sl-success">
                Terhubung
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={busy} onClick={connectInstagram} className={dashBtnPrimary}>
                Hubungkan Ulang
              </button>
              <button type="button" disabled={busy} onClick={() => setConfirmDisconnect(igAccount)} className={dashBtnDanger}>
                Putuskan Koneksi
              </button>
            </div>
          </div>
        )}

        {igBroken && (
          <div className="flex flex-col gap-3">
            <div role="alert" className="rounded-sl-md border border-sl-error/40 bg-sl-error/10 px-4 py-3 font-sl-body text-sl-label text-sl-error">
              <strong>Token Instagram perlu diperbarui:</strong> akun{' '}
              {igAccount.account_handle || igAccount.external_account_id || '-'} berstatus <code>{igAccount.status}</code>.
              Login ulang agar auto-post kembali berjalan.
            </div>
            <div>
              <button type="button" disabled={busy || !igConfigured} onClick={connectInstagram} className={dashBtnPrimary}>
                Login Ulang Instagram
              </button>
            </div>
          </div>
        )}

        <p className="mt-3 font-sl-body text-sl-label text-sl-muted">
          {publishMode === 'live'
            ? 'Mode LIVE aktif: publikasi akan dikirim langsung ke Instagram lewat graph.instagram.com.'
            : publishMode === 'dry_run'
              ? 'Mode DRY_RUN aktif: payload & URL media divalidasi lalu dicatat sebagai simulasi di log tanpa mengirim ke Instagram.'
              : 'Mode MOCK aktif: publikasi disimulasikan secara lokal tanpa memanggil API Instagram.'}
        </p>
      </DashPanel>

      <DashPanel title="Opsi Lanjutan / Facebook Page" subtitle="Hanya untuk pengelola Facebook Page yang memakai token manual.">
        <button
          type="button"
          onClick={() => setShowFacebook((v) => !v)}
          className="font-sl-body text-sl-label font-semibold text-sl-muted hover:text-sl-on-surface"
          aria-expanded={showFacebook}
        >
          {showFacebook ? 'Sembunyikan' : 'Tampilkan'} pengaturan Facebook Page {fbAccounts.length > 0 ? `(${fbAccounts.length} terhubung)` : ''}
        </button>

        {showFacebook && (
          <div className="mt-3 flex flex-col gap-4">
            {fbAccounts.length > 0 && (
              <ul className="space-y-2.5">
                {fbAccounts.map((account) => {
                  const isExpired = account.status === 'expired' || account.status === 'needs_reauth'
                  return (
                    <li
                      key={account.id}
                      className={`flex flex-wrap items-center justify-between gap-3 rounded-sl-md border p-3.5 ${isExpired ? 'border-sl-error/35 bg-sl-error/5' : 'border-sl-border bg-sl-neutral/50'}`}
                    >
                      <div>
                        <p className="font-sl-display text-sl-body font-bold text-sl-on-surface">
                          {account.account_handle || account.account_name || '-'}
                        </p>
                        <p className="font-sl-body text-sl-label text-sl-muted">
                          Status <span className={`font-semibold ${isExpired ? 'text-sl-error' : 'text-sl-on-surface'}`}>{account.status}</span> · token {account.token_status || 'kosong'}
                          {account.token_expires_at ? ` · kedaluwarsa ${account.token_expires_at}` : ''}
                        </p>
                      </div>
                      <button type="button" disabled={busy} onClick={() => remove(account)} className={dashBtnDanger}>
                        Cabut
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
            <form onSubmit={addFacebook} autoComplete="off" className="grid gap-3 sm:grid-cols-2">
              <input name="account_handle" required autoComplete="off" placeholder="Nama Facebook Page" className={dashInput} />
              <input name="external_account_id" autoComplete="off" placeholder="FB Page ID" className={dashInput} />
              <input name="access_token" type="password" autoComplete="new-password" placeholder="Page access token" className={dashInput} />
              <label className="block">
                <span className="mb-1 block font-sl-body text-[12px] font-semibold text-sl-muted">
                  Kedaluwarsa token (opsional)
                </span>
                <input name="token_expires_at" type="date" className={dashInput} />
              </label>
              <div className="sm:col-span-2">
                <button type="submit" disabled={busy} className={dashBtnPrimary}>
                  Simpan akun Facebook
                </button>
              </div>
            </form>
          </div>
        )}
      </DashPanel>

      <DashPanel title="Riwayat Publish Terakhir" subtitle="20 percobaan publikasi terbaru beserta mode dan external_post_id.">
        {logs.length === 0 ? (
          <p className="font-sl-body text-sl-body text-sl-muted">Belum ada riwayat publikasi.</p>
        ) : (
          <ul className="space-y-2">
            {logs.map((item) => (
              <li key={item.id} className="rounded-sl-md border border-sl-border bg-sl-neutral/35 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-sl-body text-sl-label font-bold text-sl-on-surface capitalize">
                    Post #{item.post_id} · {item.platform} · percobaan #{item.attempt_no}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full border border-sl-border bg-sl-surface px-2.5 py-0.5 font-sl-body text-[11px] font-bold uppercase text-sl-muted">
                      {item.publish_mode || 'mock'}
                    </span>
                    <span className={`rounded-full px-2.5 py-0.5 font-sl-body text-[11px] font-bold ${item.status === 'success' ? 'bg-sl-success/15 text-sl-success' : item.status === 'skipped' ? 'bg-sl-neutral text-sl-muted' : 'bg-sl-error/15 text-sl-error'}`}>
                      {item.status} {item.response_code ? `(${item.response_code})` : ''}
                    </span>
                  </div>
                </div>
                <p className="mt-1 font-sl-body text-[12px] text-sl-muted break-all">
                  external_post_id: <span className="font-mono text-sl-on-surface">{item.published_external_id || '-'}</span> · {item.created_at}
                </p>
                {item.error_message && (
                  <p className="mt-1 font-sl-body text-[12px] text-sl-error break-words">{item.error_message}</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </DashPanel>

      <Confirm
        open={Boolean(confirmDisconnect)}
        title="Putuskan koneksi Instagram?"
        message={
          confirmDisconnect
            ? `Akun ${confirmDisconnect.account_handle || confirmDisconnect.external_account_id || 'Instagram'} akan dilepas dari toko ini. Auto-post ke Instagram berhenti sampai Anda menghubungkan ulang.`
            : ''
        }
        confirmLabel="Putuskan"
        danger
        busy={busy}
        onConfirm={() => {
          const target = confirmDisconnect
          setConfirmDisconnect(null)
          if (target) remove(target)
        }}
        onCancel={() => setConfirmDisconnect(null)}
      />
    </div>
  )
}

export default Accounts
