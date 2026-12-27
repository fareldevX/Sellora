import { useCallback, useEffect, useState } from 'react'
import { api } from '../../lib/api.js'
import { Note, Panel } from './shared.jsx'
import { btnPrimary, input } from '../../lib/ui.js'

const ACCOUNT_STATUS = {
  connected: 'bg-emerald-100 text-emerald-800',
  expired: 'bg-amber-100 text-amber-800',
  disconnected: 'bg-rose-100 text-rose-800',
}

const LOG_STATUS = {
  success: 'bg-emerald-100 text-emerald-800',
  failed: 'bg-rose-100 text-rose-800',
  skipped: 'bg-slate-100 text-slate-700',
}

function Accounts() {
  const [accounts, setAccounts] = useState([])
  const [mode, setMode] = useState('mock')
  const [logs, setLogs] = useState([])
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const [acc, lg] = await Promise.all([
      api('/api/v1/admin/social-accounts'),
      api('/api/v1/admin/publish-logs?limit=20'),
    ])
    return { acc, lg }
  }, [])

  const apply = useCallback(({ acc, lg }) => {
    setAccounts(acc.accounts ?? [])
    setMode(acc.publish_mode ?? 'mock')
    setLogs(lg ?? [])
  }, [])

  useEffect(() => {
    let alive = true
    load()
      .then((res) => alive && apply(res))
      .catch((err) => alive && setNote(err.message))
    return () => {
      alive = false
    }
  }, [load, apply])

  async function run(label, task) {
    setBusy(true)
    setNote('')
    try {
      await task()
      apply(await load())
      setNote(`${label} berhasil`)
    } catch (err) {
      setNote(`${label} gagal: ${err.message}`)
    } finally {
      setBusy(false)
    }
  }

  const addAccount = (event) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    run('Tambah akun', async () => {
      await api('/api/v1/admin/social-accounts', {
        method: 'POST',
        body: JSON.stringify({
          platform: form.get('platform'),
          account_handle: form.get('account_handle'),
          external_account_id: form.get('external_account_id'),
          token_expires_at: form.get('token_expires_at'),
          access_token: form.get('access_token'),
        }),
      })
      event.target.reset()
    })
  }

  const remove = (account) =>
    run(`Hapus akun ${account.platform}`, () => api(`/api/v1/admin/social-accounts/${account.id}`, { method: 'DELETE' }))

  return (
    <>
      <Note text={note} />
      <Panel title={`Akun media sosial · publish mode ${mode}`}>
        {accounts.length === 0 ? (
          <p className="text-sm text-slate-500">Belum ada akun.</p>
        ) : (
          <ul className="space-y-2">
            {accounts.map((account) => (
              <li key={account.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3">
                <div className="text-sm">
                  <p className="font-semibold text-slate-900">
                    {account.platform} · {account.account_handle || '-'}
                    <span className={`ml-2 rounded-full px-2 py-0.5 text-xs font-semibold ${ACCOUNT_STATUS[account.status] ?? ''}`}>
                      {account.status}
                    </span>
                  </p>
                  <p className="text-xs text-slate-500">
                    token {account.token_status || 'kosong'}
                    {account.token_expires_at ? ` · kedaluwarsa ${account.token_expires_at}` : ''}
                    {account.external_account_id ? ` · id ${account.external_account_id}` : ''}
                  </p>
                </div>
                <button disabled={busy} onClick={() => remove(account)} className="rounded-lg border border-rose-300 px-3 py-1.5 text-sm font-semibold text-rose-700 disabled:opacity-50">
                  Cabut
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-slate-500">
          {mode === 'meta'
            ? 'Mode meta: token disimpan terenkripsi (AES-256-GCM) dan dipakai memanggil Meta Graph API.'
            : 'Mode mock: token tidak dipakai memanggil API Meta, publish hanya menghasilkan remote id palsu.'}
        </p>
      </Panel>

      <Panel title="Riwayat publish (20 terakhir)">
        {logs.length === 0 ? (
          <p className="text-sm text-slate-500">Belum ada percobaan publish.</p>
        ) : (
          <ul className="space-y-2">
            {logs.map((log) => (
              <li key={log.id} className="rounded-lg border border-slate-200 px-3 py-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">
                    post #{log.post_id} · {log.platform} · percobaan {log.attempt_no}
                  </span>
                  <span className={`rounded-full px-2 py-0.5 font-semibold ${LOG_STATUS[log.status] ?? ''}`}>
                    {log.status}
                    {log.response_code ? ` ${log.response_code}` : ''}
                  </span>
                </div>
                {log.published_external_id && <p className="text-slate-600">id {log.published_external_id}</p>}
                {log.error_message && <p className="text-rose-600">{log.error_message}</p>}
                <p className="text-slate-400">{log.created_at}</p>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Tambah akun">
        <form onSubmit={addAccount} className="grid gap-2 sm:grid-cols-2">
          <select name="platform" className={input} defaultValue="instagram">
            <option value="instagram">instagram</option>
            <option value="facebook">facebook</option>
          </select>
          <input name="account_handle" required placeholder="@usaha" className={input} />
          <input name="external_account_id" placeholder="IG user id / FB page id (opsional)" className={input} />
          <input name="token_expires_at" placeholder="Token kedaluwarsa (RFC3339, opsional)" className={input} />
          <input name="access_token" placeholder="Access token (opsional di mode mock)" className={input} />
          <button disabled={busy} className={`sm:col-span-2 ${btnPrimary}`}>
            Simpan akun
          </button>
        </form>
      </Panel>
    </>
  )
}

export default Accounts
