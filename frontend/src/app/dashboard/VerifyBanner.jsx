import { useEffect, useState } from 'react'
import { api } from '../../lib/api.js'
import { toast } from '../../lib/toast.js'
import { Link } from '../router.jsx'
import { btnPrimary } from '../../lib/ui.js'

function VerifyBanner({ business, onUpdated }) {
  const [overview, setOverview] = useState(null)
  const [busy, setBusy] = useState(false)
  const status = business?.verification_status ?? 'pending'

  useEffect(() => {
    let alive = true
    api('/api/v1/admin/overview')
      .then((item) => alive && setOverview(item))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [business?.verification_status])

  async function resubmit() {
    setBusy(true)
    try {
      const updated = await api('/api/v1/admin/profile/resubmit', { method: 'POST', body: '{}' })
      onUpdated?.(updated)
      toast('Pengajuan ulang terkirim, menunggu verifikasi admin', 'success')
    } catch (err) {
      toast(`Gagal mengajukan ulang: ${err.message}`, 'error')
    } finally {
      setBusy(false)
    }
  }

  const profileDone = Boolean(business?.name && business?.category && business?.address && business?.whatsapp)
  const menuDone = (overview?.menus_with_photo ?? 0) >= 3
  const verified = status === 'verified'
  const scheduleDone = (overview?.draft_count ?? 0) + (overview?.posted_count ?? 0) > 0
  const steps = [
    { label: 'Lengkapi profil usaha (kategori, alamat, kontak)', done: profileDone, href: '/dashboard/profile' },
    { label: `Upload minimal 3 menu dengan foto asli (${overview?.menus_with_photo ?? 0}/3)`, done: menuDone, href: '/dashboard/menus' },
    {
      label: verified ? 'Sudah diverifikasi Admin' : status === 'rejected' ? 'Ditolak Admin, ajukan ulang' : 'Ajukan / tunggu verifikasi Admin',
      done: verified,
      href: status === 'rejected' ? '/dashboard/profile' : null,
    },
    { label: 'Generate jadwal konten AI pertama', done: scheduleDone, href: '/dashboard/calendar' },
  ]
  const allDone = steps.every((s) => s.done)
  const progress = steps.filter((s) => s.done).length

  return (
    <>
      {status === 'pending' && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-semibold">Akun Anda sedang ditinjau Admin</p>
          <p className="mt-1">
            Kamu tetap bisa mengisi profil dan menu. Direktori publik dan fitur auto-post terbuka setelah usaha
            diverifikasi.
          </p>
          <p className="mt-2 text-xs">
            Progres persiapan: {progress} dari {steps.length} langkah selesai.
          </p>
        </div>
      )}
      {status === 'rejected' && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900">
          <p className="font-semibold">Pendaftaran ditolak Admin</p>
          <p className="mt-1">Alasan: {business?.rejection_reason || 'tidak disebutkan'}</p>
          <button onClick={resubmit} disabled={busy} className={`mt-3 ${btnPrimary}`}>
            {busy ? 'Mengirim…' : 'Perbaiki & Ajukan Ulang'}
          </button>
        </div>
      )}
      {status === 'suspended' && (
        <div className="rounded-xl border border-slate-300 bg-slate-100 p-4 text-sm text-slate-800">
          <p className="font-semibold">Akun dinonaktifkan sementara oleh Admin</p>
          <p className="mt-1">
            Toko tidak tampil di direktori publik dan fitur promosi dikunci. Hubungi admin platform untuk
            mengaktifkan kembali akun.
          </p>
        </div>
      )}

      {!allDone && (
        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Langkah awal</p>
          <ol className="mt-2 space-y-1 text-sm">
            {steps.map((step, index) => (
              <li key={step.label} className="flex items-start gap-2">
                <span
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    step.done ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {step.done ? '✓' : index + 1}
                </span>
                <span className={step.done ? 'text-slate-400 line-through' : 'text-slate-800'}>
                  {step.href && !step.done ? (
                    <Link href={step.href} className="text-violet-700 hover:underline">
                      {step.label}
                    </Link>
                  ) : (
                    step.label
                  )}
                </span>
              </li>
            ))}
          </ol>
          {!verified && business?.rejection_reason && status === 'pending' && (
            <p className="mt-2 text-xs text-slate-500">Catatan admin sebelumnya: {business.rejection_reason}</p>
          )}
        </section>
      )}
    </>
  )
}

export default VerifyBanner
