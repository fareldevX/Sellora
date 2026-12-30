import { useCallback, useEffect, useState } from 'react'
import { api } from '../../lib/api.js'
import { toast } from '../../lib/toast.js'
import { Link } from '../router.jsx'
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

function Accounts() {
  const [accounts, setAccounts] = useState([])
  const [logs, setLogs] = useState([])
  const [publishMode, setPublishMode] = useState('mock')
  const [mediaBaseURL, setMediaBaseURL] = useState('')
  const [mediaHTTPSOk, setMediaHTTPSOk] = useState(true)
  const [graphVersion, setGraphVersion] = useState('v21.0')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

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
    setLogs(logRes ?? [])
  }

  useEffect(() => {
    let alive = true
    load()
      .then((res) => alive && applyData(res))
      .catch((err) => alive && setNote(err.message))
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

  const addAccount = (event) => {
    event.preventDefault()
    const formEl = event.currentTarget
    const form = new FormData(formEl)
    run('Simpan akun', async () => {
      await api('/api/v1/admin/social-accounts', {
        method: 'POST',
        body: JSON.stringify({
          platform: form.get('platform'),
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

  const expiredAccounts = accounts.filter((a) => a.status === 'expired' || a.status === 'needs_reauth')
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

      {expiredAccounts.length > 0 && (
        <div role="alert" className="rounded-sl-md border border-sl-error/40 bg-sl-error/10 px-4 py-3 font-sl-body text-sl-label text-sl-error">
          <strong>Token Kedaluwarsa / Perlu Otorisasi Ulang:</strong> Akun{' '}
          {expiredAccounts.map((a) => `${a.platform} (${a.account_handle || a.external_account_id || '-'})`).join(', ')}{' '}
          berstatus <code>EXPIRED</code>. Perbarui access token di form bawah agar auto-post kembali berjalan.
        </div>
      )}

      <DashNote text={note} tone={note.includes('gagal') ? 'error' : 'info'} />

      <DashPanel
        title="Akun Media Sosial"
        subtitle={`Mode aktif: ${modeText} · Token dienkripsi AES-256-GCM dan tidak pernah ditampilkan kembali`}
      >
        {accounts.length === 0 ? (
          <p className="font-sl-body text-sl-body text-sl-muted">Belum ada akun media sosial terhubung.</p>
        ) : (
          <ul className="space-y-2.5">
            {accounts.map((account) => {
              const isExpired = account.status === 'expired' || account.status === 'needs_reauth'
              return (
                <li
                  key={account.id}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-sl-md border p-3.5 ${isExpired ? 'border-sl-error/35 bg-sl-error/5' : 'border-sl-border bg-sl-neutral/50'}`}
                >
                  <div>
                    <p className="font-sl-display text-sl-body font-bold text-sl-on-surface capitalize">
                      {account.platform} · {account.account_handle || account.account_name || '-'}
                    </p>
                    <p className="font-sl-body text-sl-label text-sl-muted">
                      Status <span className={`font-semibold ${isExpired ? 'text-sl-error' : 'text-sl-on-surface'}`}>{account.status}</span> · token {account.token_status || 'kosong'} · ID {account.external_account_id || account.external_id || '-'}
                      {account.token_expires_at ? ` · kedaluwarsa ${account.token_expires_at}` : ''}
                    </p>
                  </div>
                  <button disabled={busy} onClick={() => remove(account)} className={dashBtnDanger}>
                    Cabut
                  </button>
                </li>
              )
            })}
          </ul>
        )}
        <p className="font-sl-body text-sl-label text-sl-muted">
          {publishMode === 'live'
            ? 'Mode LIVE aktif: publikasi akan dikirim langsung ke Meta Graph API.'
            : publishMode === 'dry_run'
              ? 'Mode DRY_RUN aktif: payload & URL media divalidasi lalu dicatat sebagai simulasi di log tanpa mengirim ke Meta.'
              : 'Mode MOCK aktif: publikasi disimulasikan secara lokal tanpa memanggil API eksternal.'}
        </p>
      </DashPanel>

      <DashPanel title="Tambah / Perbarui Akun Medsos" subtitle="Access token dienkripsi sebelum disimpan ke database.">
        <form onSubmit={addAccount} autoComplete="off" className="grid gap-3 sm:grid-cols-2">
          <select name="platform" className={dashInput} defaultValue="instagram" aria-label="Platform">
            <option value="instagram">instagram</option>
            <option value="facebook">facebook</option>
          </select>
          <input name="account_handle" required autoComplete="off" placeholder="@usaha atau nama Page" className={dashInput} />
          <input name="external_account_id" autoComplete="off" placeholder="IG User ID / FB Page ID" className={dashInput} />
          <input name="access_token" type="password" autoComplete="new-password" placeholder="Access token Meta (opsional di mock/dry_run)" className={dashInput} />
          <label className="sm:col-span-2 block">
            <span className="mb-1 block font-sl-body text-[12px] font-semibold text-sl-muted">
              Kedaluwarsa token (opsional, tanggal atau RFC3339)
            </span>
            <input name="token_expires_at" type="date" className={dashInput} />
          </label>
          <div className="sm:col-span-2">
            <button disabled={busy} className={dashBtnPrimary}>
              Simpan akun
            </button>
          </div>
        </form>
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
    </div>
  )
}

export default Accounts
