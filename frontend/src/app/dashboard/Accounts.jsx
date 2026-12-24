import { useCallback, useEffect, useState } from 'react'
import { api } from '../../lib/api.js'
import { Note, Panel } from './shared.jsx'
import { btnPrimary, input } from '../../lib/ui.js'

function Accounts() {
  const [accounts, setAccounts] = useState([])
  const [driver, setDriver] = useState('dry-run')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const res = await api('/api/v1/admin/social-accounts')
    return res
  }, [])

  useEffect(() => {
    let alive = true
    load()
      .then((res) => {
        if (!alive) return
        setAccounts(res.accounts ?? [])
        setDriver(res.driver ?? 'dry-run')
      })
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
      setAccounts(res.accounts ?? [])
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
          account_name: form.get('account_name'),
          external_id: form.get('external_id'),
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
      <Panel title={`Akun media sosial · driver ${driver}`}>
        {accounts.length === 0 ? (
          <p className="text-sm text-slate-500">Belum ada akun.</p>
        ) : (
          <ul className="space-y-2">
            {accounts.map((account) => (
              <li key={account.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3">
                <div className="text-sm">
                  <p className="font-semibold text-slate-900">
                    {account.platform} · {account.account_name}
                  </p>
                  <p className="text-xs text-slate-500">
                    status {account.status} · token {account.token_status || 'mock'} · id {account.external_id || '-'}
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
          Mode mock/dry-run: token tidak dipakai memanggil API Meta, publish hanya menghasilkan remote id palsu.
        </p>
      </Panel>

      <Panel title="Tambah akun">
        <form onSubmit={addAccount} className="grid gap-2 sm:grid-cols-2">
          <select name="platform" className={input} defaultValue="instagram">
            <option value="instagram">instagram</option>
            <option value="facebook">facebook</option>
          </select>
          <input name="account_name" required placeholder="@usaha" className={input} />
          <input name="external_id" placeholder="ID akun (opsional)" className={input} />
          <input name="access_token" placeholder="Access token (opsional, mock)" className={input} />
          <button disabled={busy} className={`sm:col-span-2 ${btnPrimary}`}>
            Simpan akun
          </button>
        </form>
      </Panel>
    </>
  )
}

export default Accounts
