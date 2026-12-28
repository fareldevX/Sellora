import { useState } from 'react'
import { api, rupiah } from '../../lib/api.js'
import { toast } from '../../lib/toast.js'
import {
  IconBot,
  IconCheckCircle,
  IconSparkle,
  IconUpload,
} from './ui/DashIcons.jsx'
import {
  DashConfirm,
  DashNote,
  DashPanel,
  DashSpinner,
  DashStatusBadge,
  HoldApproveButton,
  dashBtnDanger,
  dashBtnDark,
  dashBtnGhost,
  dashBtnPrimary,
  dashBtnSecondary,
  dashInput,
} from './ui/DashPrimitives.jsx'

const MATCH_STYLE = {
  matched: { label: 'Cocok', cls: 'bg-sl-success/12 text-sl-success' },
  mismatch: { label: 'Selisih', cls: 'bg-sl-error/12 text-sl-error' },
  uncategorized: { label: 'Belum Dikategorikan', cls: 'bg-sl-warning/35 text-sl-on-warning' },
}

function MatchBadge({ status }) {
  const cfg = MATCH_STYLE[status] ?? MATCH_STYLE.uncategorized
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 font-sl-body text-[12px] font-semibold whitespace-nowrap ${cfg.cls}`}>
      {cfg.label}
    </span>
  )
}

function Ledger({ bookkeeping, agentPaused, onChanged, onCreateContent }) {
  const [mutCsv, setMutCsv] = useState('')
  const [salesCsv, setSalesCsv] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [editingJournal, setEditingJournal] = useState(null)
  const [rejectTarget, setRejectTarget] = useState(null)
  const [tab, setTab] = useState('mutations') // mutations | sales

  const state = bookkeeping ?? {}
  const mutations = state.mutations ?? []
  const sales = state.sales ?? []
  const journals = state.journals ?? []
  const summary = state.summary ?? {}
  const topRec = state.top_recommendation
  const isMock = (state.mode ?? 'mock') === 'mock'

  async function runAction(label, task) {
    setBusy(true)
    setNote('')
    try {
      await task()
      await onChanged?.()
      toast(`${label} berhasil`, 'success')
      return true
    } catch (err) {
      setNote(`${label} gagal: ${err.message}`)
      toast(`${label} gagal: ${err.message}`, 'error')
      return false
    } finally {
      setBusy(false)
    }
  }

  const handleLoadDemo = () =>
    runAction('Muat data sintetis demo', () =>
      api('/api/v1/admin/bookkeeping/demo', { method: 'POST', body: '{}' }),
    )

  const handleImportMutations = async (e) => {
    e.preventDefault()
    if (!mutCsv.trim()) {
      toast('Isi atau pilih file CSV mutasi bank dulu', 'error')
      return
    }
    const ok = await runAction('Upload CSV mutasi bank', () =>
      api('/api/v1/admin/bookkeeping/mutations/import', {
        method: 'POST',
        body: JSON.stringify({ csv: mutCsv }),
      }),
    )
    if (ok) setMutCsv('')
  }

  const handleImportSales = async (e) => {
    e.preventDefault()
    if (!salesCsv.trim()) {
      toast('Isi atau pilih file CSV penjualan dulu', 'error')
      return
    }
    const ok = await runAction('Upload CSV penjualan', () =>
      api('/api/v1/admin/bookkeeping/sales/import', {
        method: 'POST',
        body: JSON.stringify({ csv: salesCsv }),
      }),
    )
    if (ok) setSalesCsv('')
  }

  const readFileInto = (setter) => (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    file.text().then(setter).catch(() => toast('Gagal membaca berkas CSV', 'error'))
    event.target.value = ''
  }

  const handleRunAgent = () =>
    runAction('Jalankan Agen Pembukuan', () =>
      api('/api/v1/admin/bookkeeping/agent/run', { method: 'POST', body: '{}' }),
    )

  const handleApproveJournal = (journal) =>
    runAction(`Kunci jurnal #${journal.id}`, () =>
      api(`/api/v1/admin/bookkeeping/journals/${journal.id}/approve`, {
        method: 'POST',
        body: JSON.stringify({ note: 'disetujui oleh pemilik usaha' }),
      }),
    )

  const handleRejectJournal = async (journal) => {
    const ok = await runAction(`Tolak jurnal #${journal.id}`, () =>
      api(`/api/v1/admin/bookkeeping/journals/${journal.id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ note: 'ditolak dari Transaksi & Jurnal' }),
      }),
    )
    if (ok) setRejectTarget(null)
  }

  const handleSaveJournalEdit = async (e) => {
    e.preventDefault()
    const ok = await runAction(`Simpan perubahan jurnal #${editingJournal.id}`, () =>
      api(`/api/v1/admin/bookkeeping/journals/${editingJournal.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          title: editingJournal.title,
          lines: editingJournal.lines.map((l) => ({
            ...l,
            debit: Number(l.debit || 0),
            credit: Number(l.credit || 0),
          })),
        }),
      }),
    )
    if (ok) setEditingJournal(null)
  }

  return (
    <div className="flex flex-col gap-6 min-w-0">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-sl-display text-sl-headline font-bold text-sl-on-surface">
              Transaksi &amp; Jurnal
            </h1>
            {isMock && (
              <span className="rounded-full bg-sl-warning/30 px-3 py-0.5 font-sl-body text-[12px] font-semibold text-sl-on-warning">
                Mode simulasi
              </span>
            )}
          </div>
          <p className="font-sl-body text-sl-body text-sl-muted mt-0.5">
            Upload CSV mutasi &amp; penjualan, cocokkan transaksi secara deterministik, lalu setujui draf jurnal.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" disabled={busy} onClick={handleLoadDemo} className={dashBtnSecondary}>
            Muat Data Demo
          </button>
          <button
            type="button"
            disabled={busy || agentPaused}
            onClick={handleRunAgent}
            className={dashBtnPrimary}
          >
            <IconBot className="w-4 h-4" />
            {agentPaused ? 'Agen Dijeda' : 'Jalankan Agen Pembukuan'}
          </button>
        </div>
      </header>

      <DashNote text={note} tone={note ? 'error' : 'info'} />
      {busy && <DashSpinner label="Memproses pembukuan…" />}

      {/* Ringkasan Rekonsiliasi */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-sl-lg border border-sl-border bg-sl-surface p-4">
          <p className="font-sl-body text-sl-label text-sl-muted">Mutasi Bank</p>
          <p className="mt-1 font-sl-number text-[24px] font-semibold text-sl-on-surface tabular-nums">
            {summary.mutation_count ?? mutations.length}
          </p>
        </div>
        <div className="rounded-sl-lg border border-sl-border bg-sl-surface p-4">
          <p className="font-sl-body text-sl-label text-sl-muted">Cocok Otomatis</p>
          <p className="mt-1 font-sl-number text-[24px] font-semibold text-sl-success tabular-nums">
            {summary.matched_count ?? 0}
          </p>
        </div>
        <div className="rounded-sl-lg border border-sl-border bg-sl-surface p-4">
          <p className="font-sl-body text-sl-label text-sl-muted">Selisih</p>
          <p className="mt-1 font-sl-number text-[24px] font-semibold text-sl-error tabular-nums">
            {summary.mismatch_count ?? 0}
          </p>
        </div>
        <div className="rounded-sl-lg border border-sl-border bg-sl-surface p-4">
          <p className="font-sl-body text-sl-label text-sl-muted">Belum Dikategorikan</p>
          <p className="mt-1 font-sl-number text-[24px] font-semibold text-sl-on-warning tabular-nums">
            {summary.uncategorized_count ?? 0}
          </p>
        </div>
      </div>

      {/* Upload CSV Mutasi & Penjualan */}
      <div className="grid gap-5 lg:grid-cols-2 min-w-0">
        <DashPanel
          title="Upload CSV Mutasi Bank"
          subtitle="Kolom: tanggal, keterangan, referensi, nominal, arah (in/out), kanal"
          action={
            <button
              type="button"
              onClick={() => setMutCsv(state.mutations_template || '')}
              className="font-sl-body text-sl-label font-semibold text-sl-primary hover:underline cursor-pointer"
            >
              Isi template
            </button>
          }
        >
          <form onSubmit={handleImportMutations} className="flex flex-col gap-3 min-w-0">
            <input type="file" accept=".csv,text/csv" onChange={readFileInto(setMutCsv)} className="block w-full max-w-full text-sl-label text-sl-muted" />
            <textarea
              value={mutCsv}
              onChange={(e) => setMutCsv(e.target.value)}
              rows={4}
              placeholder="tanggal,keterangan,referensi,nominal,arah,kanal"
              className={dashInput}
            />
            <div>
              <button disabled={busy} className={dashBtnDark}>
                <IconUpload className="w-4 h-4" />
                Upload Mutasi
              </button>
            </div>
          </form>
        </DashPanel>

        <DashPanel
          title="Upload CSV Penjualan"
          subtitle="Kolom: tanggal, referensi, produk, qty, nominal, biaya_admin, kanal"
          action={
            <button
              type="button"
              onClick={() => setSalesCsv(state.sales_template || '')}
              className="font-sl-body text-sl-label font-semibold text-sl-primary hover:underline cursor-pointer"
            >
              Isi template
            </button>
          }
        >
          <form onSubmit={handleImportSales} className="flex flex-col gap-3 min-w-0">
            <input type="file" accept=".csv,text/csv" onChange={readFileInto(setSalesCsv)} className="block w-full max-w-full text-sl-label text-sl-muted" />
            <textarea
              value={salesCsv}
              onChange={(e) => setSalesCsv(e.target.value)}
              rows={4}
              placeholder="tanggal,referensi,produk,qty,nominal,biaya_admin,kanal"
              className={dashInput}
            />
            <div>
              <button disabled={busy} className={dashBtnDark}>
                <IconUpload className="w-4 h-4" />
                Upload Penjualan
              </button>
            </div>
          </form>
        </DashPanel>
      </div>

      {/* Draf & Riwayat Jurnal */}
      <DashPanel
        title={`Draf Jurnal Double-Entry (${journals.length})`}
        subtitle="Debit & kredit divalidasi seimbang oleh sistem; hanya terkunci setelah kamu menyetujui."
      >
        {journals.length === 0 ? (
          <p className="font-sl-body text-sl-body text-sl-muted">
            Belum ada draf jurnal. Upload CSV atau muat data demo lalu klik <strong>Jalankan Agen Pembukuan</strong>.
          </p>
        ) : (
          <div className="space-y-4">
            {journals.map((j) => (
              <article key={j.id} className="rounded-sl-lg border border-sl-border bg-sl-neutral/40 p-4 md:p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-sl-display text-sl-title font-bold text-sl-on-surface">{j.title}</h3>
                    <p className="font-sl-number text-sl-label text-sl-muted mt-0.5 tabular-nums">
                      Periode {j.period_label} · Total Debit {rupiah(j.total_debit)} · Total Kredit {rupiah(j.total_credit)}
                    </p>
                  </div>
                  <DashStatusBadge status={j.status} />
                </div>

                {editingJournal?.id === j.id ? (
                  <form onSubmit={handleSaveJournalEdit} className="space-y-3">
                    <input
                      value={editingJournal.title}
                      onChange={(e) => setEditingJournal({ ...editingJournal, title: e.target.value })}
                      className={dashInput}
                    />
                    <div className="space-y-2">
                      {editingJournal.lines.map((line, idx) => (
                        <div key={line.id ?? idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                          <input
                            value={line.account_name}
                            onChange={(e) => {
                              const next = [...editingJournal.lines]
                              next[idx] = { ...line, account_name: e.target.value }
                              setEditingJournal({ ...editingJournal, lines: next })
                            }}
                            className={`${dashInput} sm:col-span-6`}
                          />
                          <input
                            type="number"
                            min="0"
                            value={line.debit}
                            onChange={(e) => {
                              const next = [...editingJournal.lines]
                              next[idx] = { ...line, debit: Number(e.target.value || 0) }
                              setEditingJournal({ ...editingJournal, lines: next })
                            }}
                            aria-label="Debit"
                            className={`${dashInput} sm:col-span-3`}
                          />
                          <input
                            type="number"
                            min="0"
                            value={line.credit}
                            onChange={(e) => {
                              const next = [...editingJournal.lines]
                              next[idx] = { ...line, credit: Number(e.target.value || 0) }
                              setEditingJournal({ ...editingJournal, lines: next })
                            }}
                            aria-label="Kredit"
                            className={`${dashInput} sm:col-span-3`}
                          />
                        </div>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button disabled={busy} className={dashBtnPrimary}>
                        Simpan Jurnal
                      </button>
                      <button type="button" onClick={() => setEditingJournal(null)} className={dashBtnGhost}>
                        Batal
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-sl-border text-sl-label text-sl-muted">
                          <th className="py-2 pr-4">Kode</th>
                          <th className="py-2 pr-4">Akun</th>
                          <th className="py-2 pr-4">Keterangan</th>
                          <th className="py-2 pr-4 text-right">Debit</th>
                          <th className="py-2 text-right">Kredit</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-sl-border/70 font-sl-body text-sl-body">
                        {(j.lines ?? []).map((line) => (
                          <tr key={line.id}>
                            <td className="py-2.5 pr-4 font-sl-number text-sl-label text-sl-muted">{line.account_code}</td>
                            <td className="py-2.5 pr-4 font-semibold text-sl-on-surface">{line.account_name}</td>
                            <td className="py-2.5 pr-4 text-sl-muted">{line.description}</td>
                            <td className="py-2.5 pr-4 text-right font-sl-number tabular-nums">
                              {line.debit > 0 ? rupiah(line.debit) : '-'}
                            </td>
                            <td className="py-2.5 text-right font-sl-number tabular-nums">
                              {line.credit > 0 ? rupiah(line.credit) : '-'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {j.status === 'draft' && editingJournal?.id !== j.id && (
                  <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-sl-border">
                    <HoldApproveButton
                      label="Tahan Setujui & Kunci"
                      disabled={busy}
                      onApprove={() => handleApproveJournal(j)}
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setEditingJournal({ ...j, lines: [...(j.lines ?? [])] })}
                      className={dashBtnGhost}
                    >
                      Ubah
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setRejectTarget(j)}
                      className={dashBtnDanger}
                    >
                      Tolak
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </DashPanel>

      {/* Tabel Rekonsiliasi Mutasi vs Penjualan */}
      <DashPanel
        title="Hasil Pencocokan Transaksi"
        action={
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setTab('mutations')}
              className={`rounded-full px-3.5 py-1.5 font-sl-body text-sl-label font-semibold cursor-pointer ${
                tab === 'mutations' ? 'bg-sl-primary text-sl-on-primary' : 'bg-sl-neutral text-sl-muted'
              }`}
            >
              Mutasi Bank ({mutations.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('sales')}
              className={`rounded-full px-3.5 py-1.5 font-sl-body text-sl-label font-semibold cursor-pointer ${
                tab === 'sales' ? 'bg-sl-primary text-sl-on-primary' : 'bg-sl-neutral text-sl-muted'
              }`}
            >
              Penjualan ({sales.length})
            </button>
          </div>
        }
      >
        {tab === 'mutations' ? (
          mutations.length === 0 ? (
            <p className="font-sl-body text-sl-body text-sl-muted">Belum ada mutasi bank yang diunggah.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-sl-border text-sl-label text-sl-muted">
                    <th className="py-2 pr-3">Tanggal</th>
                    <th className="py-2 pr-3">Keterangan</th>
                    <th className="py-2 pr-3">Ref</th>
                    <th className="py-2 pr-3">Kategori</th>
                    <th className="py-2 pr-3 text-right">Nominal</th>
                    <th className="py-2 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sl-border/60 font-sl-body text-sl-body">
                  {mutations.map((m) => (
                    <tr key={m.id}>
                      <td className="py-2.5 pr-3 font-sl-number text-sl-label text-sl-muted whitespace-nowrap">{m.tx_date}</td>
                      <td className="py-2.5 pr-3">
                        <p className="font-semibold text-sl-on-surface">{m.description}</p>
                        {m.note && <p className="text-[12px] text-sl-muted">{m.note}</p>}
                      </td>
                      <td className="py-2.5 pr-3 font-sl-number text-sl-label text-sl-muted">{m.reference || '-'}</td>
                      <td className="py-2.5 pr-3 text-sl-label text-sl-muted">{m.category || '-'}</td>
                      <td className={`py-2.5 pr-3 text-right font-sl-number tabular-nums ${m.direction === 'out' ? 'text-sl-error' : 'text-sl-on-surface'}`}>
                        {m.direction === 'out' ? '-' : ''}
                        {rupiah(m.amount)}
                      </td>
                      <td className="py-2.5 text-right">
                        <MatchBadge status={m.match_status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : sales.length === 0 ? (
          <p className="font-sl-body text-sl-body text-sl-muted">Belum ada data penjualan yang diunggah.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-sl-border text-sl-label text-sl-muted">
                  <th className="py-2 pr-3">Tanggal</th>
                  <th className="py-2 pr-3">Produk</th>
                  <th className="py-2 pr-3">Ref</th>
                  <th className="py-2 pr-3 text-right">Qty</th>
                  <th className="py-2 pr-3 text-right">Nominal</th>
                  <th className="py-2 pr-3 text-right">Biaya</th>
                  <th className="py-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sl-border/60 font-sl-body text-sl-body">
                {sales.map((sl) => (
                  <tr key={sl.id}>
                    <td className="py-2.5 pr-3 font-sl-number text-sl-label text-sl-muted whitespace-nowrap">{sl.tx_date}</td>
                    <td className="py-2.5 pr-3 font-semibold text-sl-on-surface">{sl.item_name}</td>
                    <td className="py-2.5 pr-3 font-sl-number text-sl-label text-sl-muted">{sl.reference || '-'}</td>
                    <td className="py-2.5 pr-3 text-right font-sl-number tabular-nums">{sl.qty}</td>
                    <td className="py-2.5 pr-3 text-right font-sl-number tabular-nums">{rupiah(sl.amount)}</td>
                    <td className="py-2.5 pr-3 text-right font-sl-number text-sl-muted tabular-nums">{rupiah(sl.fee)}</td>
                    <td className="py-2.5 text-right">
                      <MatchBadge status={sl.match_status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </DashPanel>

      {/* Rekomendasi Promosi dari Penjualan */}
      {topRec && (
        <DashPanel
          title="Rekomendasi Promosi dari Pembukuan"
          subtitle={topRec.reason}
          action={
            <button
              type="button"
              onClick={() => onCreateContent?.(topRec.product_id)}
              className={dashBtnPrimary}
            >
              <IconSparkle className="w-4 h-4" />
              Buat Konten
            </button>
          }
        >
          <div className="flex flex-wrap items-center gap-4 text-sl-body">
            <span className="inline-flex items-center gap-1.5 font-semibold text-sl-on-surface">
              <IconCheckCircle className="w-4 h-4 text-sl-success" />
              {topRec.item_name}
            </span>
            <span className="font-sl-number text-sl-label text-sl-muted">{topRec.qty} terjual</span>
            <span className="font-sl-number text-sl-label font-semibold text-sl-primary">{rupiah(topRec.revenue)}</span>
          </div>
        </DashPanel>
      )}

      <DashConfirm
        open={Boolean(rejectTarget)}
        title={`Tolak draf jurnal #${rejectTarget?.id ?? ''}?`}
        message="Jurnal ini akan ditandai ditolak dan tidak dikunci ke laporan."
        confirmLabel="Tolak"
        danger
        busy={busy}
        onCancel={() => setRejectTarget(null)}
        onConfirm={() => handleRejectJournal(rejectTarget)}
      />
    </div>
  )
}

export default Ledger
