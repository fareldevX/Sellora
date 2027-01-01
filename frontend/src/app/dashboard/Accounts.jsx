import { useCallback, useEffect, useState } from 'react'
import { api } from '../../lib/api.js'
import { toast } from '../../lib/toast.js'
import SettingsNavigation, { SettingsSectionHeading, SettingsField } from './ui/SettingsNavigation.jsx'
import { IconExternal, IconTaskAlt, IconReceipt } from './ui/DashIcons.jsx'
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
      <SettingsNavigation current="accounts" />

      <DashNote text={note} tone={note.includes('gagal') ? 'error' : 'info'} />

      <DashPanel title={<span className="inline-flex items-center gap-2.5"><span className="grid h-10 w-10 place-items-center rounded-xl bg-sl-dawn text-sl-primary"><IconTaskAlt className="h-5 w-5" /></span>Akun Media Sosial</span>} subtitle={`Driver publikasi aktif: ${driver}`}>
        {accounts.length === 0 ? (
          <div className="rounded-sl-md border border-dashed border-sl-border bg-sl-neutral/25 p-4">
            <p className="font-semibold text-sl-on-surface">Belum ada akun terhubung</p>
            <p className="mt-1 text-sl-label text-sl-muted">Gunakan form di bawah untuk menambahkan akun media sosial.</p>
          </div>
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

      <DashPanel title={<span className="inline-flex items-center gap-2.5"><span className="grid h-10 w-10 place-items-center rounded-xl bg-sl-agent/10 text-sl-agent"><IconExternal className="h-5 w-5" /></span>Tambah Akun Medsos</span>} subtitle="Isi informasi akun yang ingin ditambahkan.">
        <form onSubmit={addAccount} className="space-y-4">
          <section className="space-y-4 rounded-sl-lg border border-sl-border p-4 sm:p-5">
          <SettingsSectionHeading icon={IconReceipt} title="Informasi akun" description="Pilih platform dan isi nama akun toko." />
          <div className="grid gap-4 sm:grid-cols-2">
          <SettingsField label="Platform"><select name="platform" className={dashInput} defaultValue="instagram">
            <option value="instagram">instagram</option>
            <option value="facebook">facebook</option>
          </select></SettingsField>
          <SettingsField label="Nama akun"><input name="account_name" required placeholder="@usaha" className={dashInput} /></SettingsField>
          <SettingsField label="ID akun (opsional)"><input name="external_id" placeholder="ID akun" className={dashInput} /></SettingsField>
          <SettingsField label="Access token (opsional, mock)"><input name="access_token" placeholder="Access token" className={dashInput} /></SettingsField>
          </div>
          </section>
          <div className="flex justify-end border-t border-sl-border pt-4">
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
