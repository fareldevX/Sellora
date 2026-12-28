import { useEffect, useState } from 'react'
import { api } from '../../lib/api.js'
import { toast } from '../../lib/toast.js'
import { Link } from '../router.jsx'
import { IconCheckCircle, IconClock, IconWarning } from './ui/DashIcons.jsx'
import { dashBtnPrimary } from './ui/DashPrimitives.jsx'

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

  if (status === 'verified' && allDone) return null

  return (
    <div className="flex flex-col gap-4">
      {status === 'pending' && (
        <div className="rounded-sl-lg border border-sl-warning/60 bg-sl-warning/18 p-4 md:p-5 text-sl-on-warning">
          <div className="flex items-start gap-3">
            <IconClock className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-sl-display text-sl-body font-bold">Akun Anda sedang ditinjau Admin</p>
              <p className="mt-1 font-sl-body text-sl-body">
                Kamu tetap bisa mengisi profil dan menu. Direktori publik dan fitur auto-post terbuka setelah usaha diverifikasi.
              </p>
              <p className="mt-2 font-sl-body text-sl-label font-semibold">
                Progres persiapan: {progress} dari {steps.length} langkah selesai.
              </p>
            </div>
          </div>
        </div>
      )}

      {status === 'rejected' && (
        <div className="rounded-sl-lg border border-sl-error/35 bg-sl-error/10 p-4 md:p-5 text-sl-on-surface">
          <div className="flex items-start gap-3">
            <IconWarning className="w-5 h-5 text-sl-error shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-sl-display text-sl-body font-bold text-sl-error">Pendaftaran ditolak Admin</p>
              <p className="mt-1 font-sl-body text-sl-body text-sl-on-surface">
                Alasan: {business?.rejection_reason || 'tidak disebutkan'}
              </p>
              <button onClick={resubmit} disabled={busy} className={`mt-3 ${dashBtnPrimary}`}>
                {busy ? 'Mengirim…' : 'Perbaiki & Ajukan Ulang'}
              </button>
            </div>
          </div>
        </div>
      )}

      {status === 'suspended' && (
        <div className="rounded-sl-lg border border-sl-border bg-sl-surface p-4 md:p-5 text-sl-on-surface">
          <p className="font-sl-display text-sl-body font-bold text-sl-error">
            Akun dinonaktifkan sementara oleh Admin
          </p>
          <p className="mt-1 font-sl-body text-sl-body text-sl-muted">
            Toko tidak tampil di direktori publik dan fitur promosi dikunci. Hubungi admin platform untuk mengaktifkan kembali akun.
          </p>
        </div>
      )}

      {!allDone && (
        <section className="rounded-sl-lg border border-sl-border bg-sl-surface p-4 md:p-5 shadow-[0_12px_40px_rgba(11,16,32,0.04)]">
          <p className="font-sl-body text-sl-label font-semibold uppercase tracking-wide text-sl-muted">
            Langkah awal ({progress}/{steps.length})
          </p>
          <ol className="mt-3 space-y-2">
            {steps.map((step, index) => (
              <li key={step.label} className="flex items-start gap-2.5 font-sl-body text-sl-body">
                <span
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[12px] font-bold ${
                    step.done ? 'bg-sl-success/15 text-sl-success' : 'bg-sl-neutral border border-sl-border text-sl-muted'
                  }`}
                >
                  {step.done ? <IconCheckCircle className="w-3.5 h-3.5" /> : index + 1}
                </span>
                <span className={step.done ? 'text-sl-muted line-through' : 'text-sl-on-surface'}>
                  {step.href && !step.done ? (
                    <Link href={step.href} className="font-semibold text-sl-primary hover:underline">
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
            <p className="mt-2.5 font-sl-body text-sl-label text-sl-muted">
              Catatan admin sebelumnya: {business.rejection_reason}
            </p>
          )}
        </section>
      )}
    </div>
  )
}

export default VerifyBanner
