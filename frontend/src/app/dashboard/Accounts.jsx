import { useCallback, useEffect, useState } from 'react'
import { api } from '../../lib/api.js'
import { toast } from '../../lib/toast.js'
import { Link } from '../router.jsx'
import { DashNote, DashPanel, dashBtnDanger, dashBtnPrimary, dashInput } from './ui/DashPrimitives.jsx'

function Accounts() {
  const [accounts, setAccounts] = useState([])
  const [driver, setDriver] = useState('dry-run')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => api('/api/v1/admin/social-accounts'), [])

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
      formEl.reset()
    })
  }

  const remove = (account) =>
    run(`Cabut akun ${account.platform}`, () => api(`/api/v1/admin/social-accounts/${account.id}`, { method: 'DELETE' }))

  return (
    <div className="flex flex-col gap-5">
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

      <DashNote text={note} tone={note.includes('gagal') ? 'error' : 'info'} />

      <DashPanel title="Akun Media Sosial" subtitle={`Driver publikasi aktif: ${driver}`}>
        {accounts.length === 0 ? (
          <p className="font-sl-body text-sl-body text-sl-muted">Belum ada akun media sosial terhubung.</p>
        ) : (
          <ul className="space-y-2.5">
            {accounts.map((account) => (
              <li
                key={account.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-sl-md border border-sl-border bg-sl-neutral/50 p-3.5"
              >
                <div>
                  <p className="font-sl-display text-sl-body font-bold text-sl-on-surface capitalize">
                    {account.platform} · {account.account_name}
                  </p>
                  <p className="font-sl-body text-sl-label text-sl-muted">
                    Status {account.status} · token {account.token_status || 'mock'} · id {account.external_id || '-'}
                  </p>
                </div>
                <button disabled={busy} onClick={() => remove(account)} className={dashBtnDanger}>
                  Cabut
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="font-sl-body text-sl-label text-sl-muted">
          Mode saat ini {driver}: publish tidak memanggil API eksternal dan hanya mencatat remote ID simulasi.
        </p>
      </DashPanel>

      <DashPanel title="Tambah Akun Medsos">
        <form onSubmit={addAccount} className="grid gap-3 sm:grid-cols-2">
          <select name="platform" className={dashInput} defaultValue="instagram" aria-label="Platform">
            <option value="instagram">instagram</option>
            <option value="facebook">facebook</option>
          </select>
          <input name="account_name" required placeholder="@usaha" className={dashInput} />
          <input name="external_id" placeholder="ID akun (opsional)" className={dashInput} />
          <input name="access_token" placeholder="Access token (opsional, mock)" className={dashInput} />
          <div className="sm:col-span-2">
            <button disabled={busy} className={dashBtnPrimary}>
              Simpan akun
            </button>
          </div>
        </form>
      </DashPanel>
    </div>
  )
}

export default Accounts
