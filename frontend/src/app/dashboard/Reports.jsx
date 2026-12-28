import { useState } from 'react'
import { api, rupiah } from '../../lib/api.js'
import { toast } from '../../lib/toast.js'
import { Link } from '../router.jsx'
import { IconInfo } from './ui/DashIcons.jsx'
import { DashPanel, DashStatusBadge, dashBtnSecondary } from './ui/DashPrimitives.jsx'

function Reports({ bookkeeping, onChanged }) {
  const [busy, setBusy] = useState(false)

  const state = bookkeeping ?? {}
  const summary = state.summary ?? {}
  const pph = state.pph ?? {}
  const journals = state.journals ?? []
  const lockedJournals = journals.filter((j) => j.status === 'locked')
  const isOP = Boolean(state.is_orang_pribadi ?? true)

  async function toggleOrangPribadi() {
    setBusy(true)
    try {
      await api('/api/v1/admin/bookkeeping/settings', {
        method: 'POST',
        body: JSON.stringify({ is_orang_pribadi: !isOP }),
      })
      await onChanged?.()
      toast('Profil pajak diperbarui', 'success')
    } catch (err) {
      toast(`Gagal memperbarui profil pajak: ${err.message}`, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-sl-display text-sl-headline font-bold text-sl-on-surface">
            Laporan &amp; Estimasi Pajak
          </h1>
          <p className="font-sl-body text-sl-body text-sl-muted mt-0.5">
            Ringkasan omzet, estimasi laba bersih, jurnal terkunci, dan estimasi PPh Final UMKM.
          </p>
        </div>
        <Link href="/dashboard/ledger" className={dashBtnSecondary}>
          Buka Transaksi &amp; Jurnal
        </Link>
      </header>

      {/* Ringkasan Laba Rugi */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-sl-lg border border-sl-border bg-sl-surface p-5">
          <p className="font-sl-body text-sl-label font-semibold text-sl-muted">Total Omzet Tercatat</p>
          <p className="mt-1.5 font-sl-number text-[28px] font-semibold text-sl-on-surface tabular-nums">
            {rupiah(summary.total_revenue)}
          </p>
          <p className="mt-1 font-sl-body text-sl-label text-sl-muted">
            Dari {summary.transaction_count ?? 0} transaksi penjualan
          </p>
        </div>

        <div className="rounded-sl-lg border border-sl-border bg-sl-surface p-5">
          <p className="font-sl-body text-sl-label font-semibold text-sl-muted">Biaya &amp; Potongan</p>
          <p className="mt-1.5 font-sl-number text-[28px] font-semibold text-sl-error tabular-nums">
            {rupiah(summary.total_expenses)}
          </p>
          <p className="mt-1 font-sl-body text-sl-label text-sl-muted">
            Admin marketplace &amp; pengeluaran
          </p>
        </div>

        <div className="rounded-sl-lg border border-sl-border bg-sl-surface p-5">
          <p className="font-sl-body text-sl-label font-semibold text-sl-muted">Estimasi Laba Usaha</p>
          <p className="mt-1.5 font-sl-number text-[28px] font-semibold text-sl-success tabular-nums">
            {rupiah(summary.estimated_profit)}
          </p>
          <p className="mt-1 font-sl-body text-sl-label text-sl-muted">
            Sebelum pajak penghasilan
          </p>
        </div>
      </div>

      {/* Estimasi PPh Final UMKM 0,5% */}
      <DashPanel
        title="Estimasi PPh Final UMKM (0,5%)"
        subtitle="Dihitung otomatis oleh kode backend berdasarkan tarif & batas omzet bebas pajak di konfigurasi."
        action={
          <span className="inline-flex items-center gap-1.5 rounded-full bg-sl-warning/35 px-3 py-1 font-sl-body text-[12px] font-semibold text-sl-on-warning">
            <IconInfo className="w-3.5 h-3.5" />
            {pph.disclaimer || 'Estimasi, mohon dicek kembali'}
          </span>
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-sl-md border border-sl-border bg-sl-neutral/60 p-4">
          <div>
            <p className="font-sl-body text-sl-body font-semibold text-sl-on-surface">
              Status Wajib Pajak: {isOP ? 'UMKM Orang Pribadi' : 'UMKM Badan / Non-OP'}
            </p>
            <p className="font-sl-body text-sl-label text-sl-muted">
              {isOP
                ? `Bagian omzet kumulatif sampai ${rupiah(pph.threshold ?? 500000000)} per tahun tidak dikenai PPh Final.`
                : 'Tarif 0,5% diterapkan atas seluruh omzet bruto.'}
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={toggleOrangPribadi}
            className={dashBtnSecondary}
          >
            Ubah ke {isOP ? 'Badan (Non-OP)' : 'Orang Pribadi'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-sl-md border border-sl-border p-4">
            <p className="font-sl-body text-sl-label text-sl-muted">Omzet Kumulatif</p>
            <p className="mt-1 font-sl-number text-sl-title font-semibold text-sl-on-surface tabular-nums">
              {rupiah(pph.annual_omzet)}
            </p>
          </div>
          <div className="rounded-sl-md border border-sl-border p-4">
            <p className="font-sl-body text-sl-label text-sl-muted">Omzet Kena Pajak</p>
            <p className="mt-1 font-sl-number text-sl-title font-semibold text-sl-on-surface tabular-nums">
              {rupiah(pph.taxable_omzet)}
            </p>
          </div>
          <div className="rounded-sl-md border border-sl-primary/35 bg-sl-dawn/35 p-4">
            <p className="font-sl-body text-sl-label font-semibold text-sl-on-surface">
              Estimasi PPh Final ({pph.rate_percent || '0.5%'})
            </p>
            <p className="mt-1 font-sl-number text-sl-title font-semibold text-sl-primary tabular-nums">
              {rupiah(pph.estimated_pph)}
            </p>
          </div>
        </div>
      </DashPanel>

      {/* Daftar Jurnal Terkunci */}
      <DashPanel title={`Jurnal Terkunci (${lockedJournals.length})`}>
        {lockedJournals.length === 0 ? (
          <p className="font-sl-body text-sl-body text-sl-muted">
            Belum ada jurnal yang dikunci oleh pemilik usaha. Setujui draf di halaman{' '}
            <Link href="/dashboard/approvals" className="font-semibold text-sl-primary underline">
              Antrean Persetujuan
            </Link>
            .
          </p>
        ) : (
          <ul className="divide-y divide-sl-border">
            {lockedJournals.map((j) => (
              <li key={j.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-sl-display text-sl-body font-bold text-sl-on-surface">{j.title}</p>
                  <p className="font-sl-body text-sl-label text-sl-muted">
                    Disetujui oleh {j.approved_by || 'pemilik'} · {j.approved_at}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-sl-number text-sl-body font-semibold text-sl-on-surface tabular-nums">
                    {rupiah(j.total_debit)}
                  </span>
                  <DashStatusBadge status={j.status} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </DashPanel>
    </div>
  )
}

export default Reports
