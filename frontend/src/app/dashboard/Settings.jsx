import { useCallback, useEffect, useState } from 'react'
import { Link } from '../router.jsx'
import { api } from '../../lib/api.js'
import { toast } from '../../lib/toast.js'
import { Confirm, Note, Panel } from './shared.jsx'
import { btnDark, btnGhost, btnPrimary, input } from '../../lib/ui.js'

const LINK_STATUS = {
  verified: 'bg-emerald-100 text-emerald-800',
  pending_verify: 'bg-amber-100 text-amber-800',
  disabled: 'bg-rose-100 text-rose-800',
}
const LINK_LABEL = {
  verified: 'terhubung',
  pending_verify: 'menunggu kode',
  disabled: 'diputus',
}
const DIRECTION_LABEL = { outbound: 'Keluar', inbound: 'Masuk' }
const TYPE_LABEL = {
  approval_request: 'Persetujuan konten',
  reply: 'Balasan',
  media_menu: 'Upload menu',
  system: 'Sistem',
}
const MSG_STATUS = {
  sent: 'bg-emerald-100 text-emerald-800',
  ok: 'bg-emerald-100 text-emerald-800',
  failed: 'bg-rose-100 text-rose-800',
  rate_limited: 'bg-amber-100 text-amber-800',
  rejected: 'bg-rose-100 text-rose-800',
}

// Halaman /dashboard/settings: integrasi WhatsApp (link nomor + OTP, toggle
// notifikasi approval, log pesan terakhir).
function Settings() {
  const [link, setLink] = useState(null)
  const [mode, setMode] = useState('mock')
  const [rateLimit, setRateLimit] = useState(20)
  const [logs, setLogs] = useState([])
  const [profilePhone, setProfilePhone] = useState('')
  const [synced, setSynced] = useState(false)
  const [code, setCode] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmDisable, setConfirmDisable] = useState(false)

  const load = useCallback(async () => {
    const [info, lg] = await Promise.all([
      api('/api/v1/admin/whatsapp'),
      api('/api/v1/admin/whatsapp/logs?limit=20'),
    ])
    return { info, lg }
  }, [])

  const apply = useCallback(({ info, lg }) => {
    setLink(info.link ?? null)
    setProfilePhone(info.profile_phone ?? '')
    setSynced(Boolean(info.synced))
    setMode(info.mode ?? 'mock')
    setRateLimit(info.rate_limit_per_hour ?? 20)
    setLogs(lg ?? [])
  }, [])

  useEffect(() => {
    let alive = true
    load()
      .then((data) => alive && apply(data))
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
      toast(`${label} berhasil`, 'success')
    } catch (err) {
      toast(`${label} gagal: ${err.message}`, 'error')
      setNote(err.message)
    } finally {
      setBusy(false)
    }
  }

  // Nomor diambil dari Profil UMKM; tidak ada input nomor terpisah di sini.
  const requestCode = () =>
    run('Minta kode verifikasi', () => api('/api/v1/admin/whatsapp/link', { method: 'POST' }))

  const verifyCode = (event) => {
    event.preventDefault()
    return run('Verifikasi nomor', () =>
      api('/api/v1/admin/whatsapp/verify', { method: 'POST', body: JSON.stringify({ code }) }),
    )
  }

  const toggleNotify = () =>
    run(link?.notify_approval ? 'Matikan notifikasi approval' : 'Nyalakan notifikasi approval', () =>
      api('/api/v1/admin/whatsapp/notify', {
        method: 'PUT',
        body: JSON.stringify({ enabled: !link?.notify_approval }),
      }),
    )

  const sendNow = () =>
    run('Kirim ringkasan ke WhatsApp', () => api('/api/v1/admin/whatsapp/notify', { method: 'POST' }))

  const disable = async () => {
    await run('Putuskan nomor WhatsApp', () => api('/api/v1/admin/whatsapp/link', { method: 'DELETE' }))
    setConfirmDisable(false)
  }

  const verified = link?.status === 'verified'

  return (
    <>
      <Note text={note} />

      <Panel title="Integrasi WhatsApp">
        <p className="mb-3 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
          Mode pengiriman: <span className="font-semibold">{mode}</span> · batas kirim{' '}
          <span className="font-semibold">{rateLimit} pesan/jam</span> per UMKM.
          {mode === 'mock' && ' Mode mock tidak mengirim pesan asli; kode verifikasi tampil di layar untuk uji lokal.'}
        </p>

        <div className="mb-3 rounded-lg border border-slate-200 px-3 py-2 text-sm">
          <p className="text-slate-700">
            Nomor dari Profil Usaha:{' '}
            <span className="font-semibold text-slate-900">{profilePhone || 'belum diisi'}</span>
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-xs">
            {profilePhone && synced ? (
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-800">
                Tersinkron dengan Profil
              </span>
            ) : profilePhone ? (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-800">
                Belum tersinkron / perlu verifikasi
              </span>
            ) : (
              <span className="rounded-full bg-rose-100 px-2 py-0.5 font-semibold text-rose-800">
                Profil belum punya nomor WhatsApp
              </span>
            )}
            <Link href="/dashboard/profile" className="font-semibold text-violet-700 underline">
              Ubah di Profil Usaha
            </Link>
          </p>
        </div>

        {!profilePhone && (
          <p className="mb-3 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-900">
            Isi nomor WhatsApp di Profil Usaha dulu. Integrasi WA (verifikasi, approval, upload menu) memakai nomor yang sama
            dengan profil, jadi tidak bisa diaktifkan tanpa nomor.
          </p>
        )}

        {profilePhone && (!link || link.status !== 'verified') && (
          <div className="space-y-3">
            {!link && (
              <button disabled={busy} onClick={requestCode} className={btnPrimary}>
                Minta kode verifikasi
              </button>
            )}
            {link && (
              <>
                <p className="text-sm text-slate-700">
                  Nomor <span className="font-semibold">{link.phone_e164}</span> · status{' '}
                  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${LINK_STATUS[link.status] ?? ''}`}>
                    {LINK_LABEL[link.status] ?? link.status}
                  </span>
                </p>
                {link.verify_code ? (
                  <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                    Kode verifikasi (mode mock):{' '}
                    <span className="font-mono font-bold tracking-widest">{link.verify_code}</span>
                  </p>
                ) : (
                  <p className="text-sm text-slate-600">
                    Belum ada kode aktif. Kirim kode verifikasi ke nomor profil ({profilePhone}).
                  </p>
                )}
                <form onSubmit={verifyCode} className="flex flex-col gap-2 sm:flex-row">
                  <input
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    required
                    inputMode="numeric"
                    placeholder="6 digit kode verifikasi"
                    className={input}
                  />
                  <button disabled={busy} className={btnPrimary}>
                    Verifikasi
                  </button>
                </form>
                <button disabled={busy} onClick={requestCode} className={btnGhost}>
                  {link.verify_code ? 'Kirim ulang kode' : 'Kirim kode verifikasi'}
                </button>
              </>
            )}
          </div>
        )}

        {verified && synced && (
          <div className="space-y-3">
            <p className="text-sm text-slate-700">
              Terhubung ke <span className="font-semibold">{link.phone_e164}</span> ·{' '}
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${LINK_STATUS.verified}`}>terhubung</span>
              {link.verified_at ? ` · sejak ${link.verified_at}` : ''}
            </p>
            <div className="flex flex-wrap gap-2">
              <button disabled={busy} onClick={sendNow} className={btnPrimary}>
                Kirim ringkasan ke WhatsApp
              </button>
              <button disabled={busy} onClick={toggleNotify} className={btnDark}>
                {link.notify_approval ? 'Matikan notifikasi approval' : 'Nyalakan notifikasi approval'}
              </button>
              <button disabled={busy} onClick={() => setConfirmDisable(true)} className={btnGhost}>
                Putuskan nomor
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Notifikasi approval: {link.notify_approval ? 'aktif — konten siap tinjau dikirim otomatis' : 'nonaktif'}
            </p>
          </div>
        )}
      </Panel>

      <Panel title="Cara membalas di WhatsApp">
        <ul className="space-y-1 text-sm text-slate-700">
          <li>
            <span className="font-semibold">1 / SETUJU</span> — setujui lalu jadwalkan konten
          </li>
          <li>
            <span className="font-semibold">2 / REGEN</span> — buat ulang konten (pakai kuota AI)
          </li>
          <li>
            <span className="font-semibold">3 / TUNDA</span> — kembalikan ke draf dengan catatan
          </li>
          <li>Kirim foto menu + teks singkat — masuk sebagai menu draf (perlu ditinjau) di halaman Menu</li>
        </ul>
      </Panel>

      <Panel title={`Log pesan terakhir (${logs.length})`}>
        {logs.length === 0 ? (
          <p className="text-sm text-slate-500">Belum ada pesan.</p>
        ) : (
          <ul className="space-y-2">
            {logs.map((log) => (
              <li key={log.id} className="rounded-lg border border-slate-200 px-3 py-2 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-slate-900">{DIRECTION_LABEL[log.direction] ?? log.direction}</span>
                  <span className="text-xs text-slate-600">{TYPE_LABEL[log.message_type] ?? log.message_type}</span>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${MSG_STATUS[log.status] ?? 'bg-slate-100 text-slate-700'}`}>
                    {log.status}
                  </span>
                  {log.post_id ? <span className="text-xs text-slate-500">post #{log.post_id}</span> : null}
                </div>
                <p className="mt-1 break-words text-xs text-slate-600">{log.payload_summary}</p>
                <p className="text-xs text-slate-400">{log.created_at}</p>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Confirm
        open={confirmDisable}
        title="Putuskan nomor WhatsApp?"
        message="Nomor tidak bisa lagi mengirim perintah atau upload menu sampai dihubungkan ulang."
        confirmLabel="Ya, putuskan"
        danger
        busy={busy}
        onConfirm={disable}
        onCancel={() => setConfirmDisable(false)}
      />
    </>
  )
}

export default Settings
