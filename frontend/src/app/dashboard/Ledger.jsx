import { useState } from 'react'
import './ledger-forms.css'
import { api, rupiah } from '../../lib/api.js'
import { toast } from '../../lib/toast.js'
import BookkeepingFoundation from './BookkeepingFoundation.jsx'
import SubledgerPanel from './SubledgerPanel.jsx'
import ReconciliationPanel from './ReconciliationPanel.jsx'
import BookkeepingAgent from './BookkeepingAgent.jsx'
import { useDashList } from './ui/useDashList.js'
import { DashListControls, DashListFooter, DashListEmpty } from './ui/DashListControls.jsx'
import {
  IconBot,
  IconCheckCircle,
  IconSparkle,
  IconTaskAlt,
  IconReceipt,
  IconWarning,
  IconSearch,
} from './ui/DashIcons.jsx'
import {
  DashConfirm,
  DashNote,
  DashPanel,
  DashSpinner,
  DashStatusBadge,
  dashBtnDanger,
  dashBtnGhost,
  dashBtnPrimary,
  dashBtnSecondary,
  dashInput,
} from './ui/DashPrimitives.jsx'

const journalText = j => [j.id, j.title, j.entry_date, j.status, ...(j.lines ?? []).map(l => l.account_name)].join(' ')
const journalStatus = j => j.status
const journalOptions = [['draft','Menunggu'], ['locked','Terkunci'], ['rejected','Ditolak']]
const ledgerSections = [
  ['transactions', 'Transaksi & akun', 'Catat transaksi dan kelola akun', IconReceipt],
  ['subledger', 'Subbuku & periode', 'Piutang, utang, stok, dan penutupan', IconCheckCircle],
  ['reconciliation', 'Impor & pencocokan', 'Impor CSV dan cocokkan mutasi', IconTaskAlt],
  ['journals', 'Jurnal', 'Periksa dan kelola jurnal', IconReceipt],
]

function Ledger({ bookkeeping, agentPaused, agentRunning, onAgentRun, onChanged, onCreateContent }) {
  const [section, setSection] = useState('transactions')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [editingJournal, setEditingJournal] = useState(null)
  const [reversal, setReversal] = useState(null)
  const [rejectTarget, setRejectTarget] = useState(null)
  const [approveTarget, setApproveTarget] = useState(null)
  const [discardEdit, setDiscardEdit] = useState(false)


  const state = bookkeeping ?? {}
  const mutations = state.mutations ?? []
  const journals = state.journals ?? []
  const journalList = useDashList(journals, journalText, journalStatus)
  const summary = state.summary ?? {}
  const topRec = state.top_recommendation
  const isMock = (state.mode ?? 'mock') === 'mock'
  const editDebit = (editingJournal?.lines ?? []).reduce((sum, l) => sum + Number(l.debit || 0), 0)
  const editCredit = (editingJournal?.lines ?? []).reduce((sum, l) => sum + Number(l.credit || 0), 0)
  const editAmount = journals.find(j => j.id === editingJournal?.id)?.total_debit ?? 0
  function cancelEdit() {
    const original = journals.find(j => j.id === editingJournal?.id)
    const values = j => JSON.stringify([j?.title, ...(j?.lines ?? []).map(l => [l.account_id, Number(l.debit), Number(l.credit)])])
    if (values(original) !== values(editingJournal)) setDiscardEdit(true)
    else setEditingJournal(null)
  }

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

  const handleReverse = async (event) => {
    event.preventDefault()
    if (!reversal || busy) return
    const ok = await runAction(`Buat pembalikan jurnal #${reversal.id}`, () =>
      api(`/api/v1/admin/bookkeeping/journals/${reversal.id}/reverse`, {
        method: 'POST', body: JSON.stringify({ date: reversal.date, reason: reversal.reason }),
      }),
    )
    if (ok) setReversal(null)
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
          <button type="button" disabled title="Data demo belum tersedia" className={dashBtnSecondary}>Muat Data Demo</button>
          <button type="button" disabled={agentPaused || agentRunning} onClick={onAgentRun} className={dashBtnPrimary}>
            <IconBot className="h-4 w-4" />{agentRunning ? 'Menganalisis…' : agentPaused ? 'Agen Dijeda' : 'Jalankan Agen Pembukuan'}
          </button>
        </div>
      </header>

      <DashNote text={note} tone={note ? 'error' : 'info'} />
      {busy && <DashSpinner label="Memproses pembukuan…" />}
      <nav aria-label="Bagian Transaksi dan Jurnal" className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {ledgerSections.map(([key, label, description, Icon]) => <button key={key} type="button"
          aria-pressed={section === key} onClick={() => setSection(key)}
          className={`flex min-w-0 items-center gap-3 rounded-sl-md border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-sl-primary ${section === key ? 'border-sl-primary/50 bg-sl-dawn/55' : 'border-sl-border bg-sl-surface hover:bg-sl-neutral/50'}`}>
          <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${section === key ? 'bg-sl-surface text-sl-primary' : 'bg-sl-dawn text-sl-primary'}`}><Icon className="h-5 w-5" /></span>
          <span className="min-w-0"><span className="block font-sl-display text-sl-label font-bold text-sl-on-surface">{label}</span>
            <span className="mt-0.5 block font-sl-body text-[12px] text-sl-muted">{description}</span></span>
        </button>)}
      </nav>
      <div hidden={section !== 'transactions'}>
        <BookkeepingFoundation accounts={state.accounts ?? []} transactions={state.transactions ?? []} onChanged={onChanged} />
      </div>
      <div hidden={section !== 'subledger'}>
        <SubledgerPanel accounts={state.accounts ?? []} onChanged={onChanged} />
      </div>
      <div hidden={section !== 'reconciliation'}>
        <ReconciliationPanel state={state} onChanged={onChanged} />
      </div>
      <div hidden={section !== 'journals'} className="space-y-5">

      {/* Ringkasan Rekonsiliasi */}
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        {[
          ['Mutasi Bank', summary.mutation_count ?? mutations.length, 'Mutasi tercatat', IconReceipt, 'bg-sl-primary/10 text-sl-primary'],
          ['Cocok Otomatis', summary.matched_count ?? 0, 'Berhasil dicocokkan', IconCheckCircle, 'bg-sl-success/10 text-sl-success'],
          ['Selisih', summary.mismatch_count ?? 0, 'Perlu ditinjau', IconWarning, 'bg-sl-error/10 text-sl-error'],
          ['Belum Dikategorikan', summary.uncategorized_count ?? 0, 'Perlu kategori', IconSearch, 'bg-sl-warning/25 text-sl-on-warning'],
        ].map(([label, value, description, Icon, tone]) => <div key={label} className="rounded-sl-lg border border-sl-border bg-sl-surface p-4 shadow-sm">
          <div className="flex items-start justify-between gap-2">
            <p className="font-sl-body text-sl-label font-semibold text-sl-muted">{label}</p>
            <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${tone}`}><Icon className="h-5 w-5" /></span>
          </div>
          <p className="mt-2 font-sl-number text-[24px] font-bold tabular-nums text-sl-on-surface">{value}</p>
          <p className="mt-0.5 text-[12px] text-sl-muted">{description}</p>
        </div>)}
      </div>

      {/* Draf & Riwayat Jurnal */}
      <DashPanel
        title={<span className="inline-flex items-center gap-2.5"><span className="grid h-10 w-10 place-items-center rounded-xl bg-sl-dawn text-sl-primary"><IconReceipt className="h-5 w-5" /></span>Jurnal pembukuan</span>}
        subtitle="Periksa akun dan keseimbangan debit kredit sebelum mengunci jurnal."
      >
        <fieldset disabled={Boolean(editingJournal)} className="min-w-0 space-y-3">
          <DashListControls list={journalList} label="Cari jurnal" placeholder="Judul, ID, tanggal, atau akun" options={journalOptions} variant="calendar" />
        </fieldset>
        {editingJournal && <p className="text-sl-label text-sl-muted">Simpan atau batalkan perubahan sebelum berpindah halaman jurnal.</p>}
        {journalList.total === 0 ? (
          <DashListEmpty list={journalList}>Belum ada jurnal. Tambahkan transaksi atau cocokkan mutasi bank.</DashListEmpty>
        ) : (
          <div className="space-y-4">
            {journalList.visible.map((j) => (
              <article key={j.id} className="rounded-sl-lg border border-sl-border bg-sl-surface p-4 md:p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-sl-display text-sl-title font-bold text-sl-on-surface">{j.title}</h3>
                    {j.reversal_of && <p className="text-[12px] text-sl-muted">Pembalikan jurnal #{j.reversal_of}</p>}
                    <p className="font-sl-number text-sl-label text-sl-muted mt-0.5 tabular-nums">
                      #{j.id} · {j.entry_date}
                    </p>
                  </div>
                  <DashStatusBadge status={j.status} />
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {[['Debit', j.total_debit], ['Kredit', j.total_credit]].map(([label, amount]) =>
                    <div key={label} className="rounded-sl-md border border-sl-border bg-sl-neutral/30 px-3 py-2">
                      <p className="text-[12px] text-sl-muted">{label}</p>
                      <p className="font-sl-number font-semibold text-sl-on-surface">{rupiah(amount)}</p>
                    </div>)}
                </div>

                {editingJournal?.id === j.id ? (
                  <form onSubmit={handleSaveJournalEdit} className="ledger-form space-y-3 rounded-sl-md bg-sl-neutral/30 p-3">
                    <label className="block">Judul jurnal<input required
                      value={editingJournal.title}
                      onChange={(e) => setEditingJournal({ ...editingJournal, title: e.target.value })}
                      className={dashInput}
                    /></label>
                    <div className="space-y-2">
                      {editingJournal.lines.map((line, idx) => (
                        <div key={line.id ?? idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                          <select
                            value={line.account_id}
                            aria-label="Akun jurnal"
                            onChange={(e) => {
                              const next = [...editingJournal.lines]
                              next[idx] = { ...line, account_id: Number(e.target.value) }
                              setEditingJournal({ ...editingJournal, lines: next })
                            }}
                            className={`${dashInput} sm:col-span-6`}
                          >
                            {(state.accounts ?? []).filter((a) => (a.active && !['1201','1301','2101'].includes(a.code)) || a.id === line.account_id).map((a) => <option key={a.id} value={a.id}>{a.code} · {a.name}{a.active ? '' : ' (nonaktif)'}</option>)}
                          </select>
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
                    <p role="status" className="text-sl-label text-sl-muted">Debit {rupiah(editDebit)} · Kredit {rupiah(editCredit)} · {editDebit === editAmount && editCredit === editAmount ? 'Seimbang' : 'Total harus sama dengan nominal transaksi ' + rupiah(editAmount)}</p>
                    <div className="flex flex-wrap gap-2">
                      <button disabled={busy || !editDebit || editDebit !== editCredit || editDebit !== editAmount} className={dashBtnPrimary}>
                        Simpan Jurnal
                      </button>
                      <button type="button" onClick={cancelEdit} className={dashBtnGhost}>
                        Batal
                      </button>
                    </div>
                  </form>
                ) : (
                  <details className="rounded-sl-md border border-sl-border bg-sl-surface p-3">
                    <summary className="cursor-pointer font-semibold text-sl-on-surface">Rincian akun debit dan kredit</summary>
                    <p className="my-2 text-sl-label text-sl-muted">{j.total_debit === j.total_credit ? 'Debit dan kredit seimbang' : 'Debit dan kredit perlu diperiksa'}</p>
                  <div className="space-y-2 sm:hidden">
                    {(j.lines ?? []).map(line => <div key={line.id} className="rounded-sl-md border border-sl-border p-3 text-sl-label">
                      <p className="font-semibold">{line.account_code} · {line.account_name}</p>
                      {line.description && <p className="text-sl-muted">{line.description}</p>}
                      <p className="mt-1">Debit {rupiah(line.debit)} · Kredit {rupiah(line.credit)}</p>
                    </div>)}
                  </div>
                  <div className="hidden overflow-x-auto sm:block">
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
                  </details>
                )}

                {j.status === 'draft' && editingJournal?.id !== j.id && (
                  <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-sl-border">
                    <button type="button" disabled={busy || Boolean(editingJournal)} className={dashBtnPrimary} onClick={() => setApproveTarget(j)}><IconTaskAlt className="h-4 w-4" />Setujui &amp; kunci</button>
                    {!j.subledger && !j.reversal_of && !j.reconciliation_id && <button
                      type="button"
                      disabled={busy || Boolean(editingJournal)}
                      onClick={() => setEditingJournal({ ...j, lines: [...(j.lines ?? [])] })}
                      className={dashBtnGhost}
                    >
                      Ubah
                    </button>}
                    <button
                      type="button"
                      disabled={busy || Boolean(editingJournal)}
                      onClick={() => setRejectTarget(j)}
                      className={dashBtnDanger}
                    >
                      Tolak
                    </button>
                  </div>
                )}
                {j.can_reverse && (reversal?.id === j.id ? <form onSubmit={handleReverse} className="space-y-3 rounded-sl-md border border-sl-border p-3">
                  <p className="text-sl-label text-sl-muted">Pembalikan membuat draf jurnal lawan. Setelah disetujui, buat transaksi pengganti bila diperlukan.</p>
                  <label className="block">Tanggal pembalikan (WIB)<input type="date" required className={dashInput} value={reversal.date} onChange={(e) => setReversal({ ...reversal, date: e.target.value })} /></label>
                  <label className="block">Alasan<input required maxLength={300} className={dashInput} value={reversal.reason} onChange={(e) => setReversal({ ...reversal, reason: e.target.value })} /></label>
                  <div className="flex gap-2"><button disabled={busy} className={dashBtnPrimary}>Buat draf pembalikan</button><button type="button" disabled={busy} onClick={() => setReversal(null)} className={dashBtnGhost}>Batal</button></div>
                </form> : <button type="button" disabled={busy} onClick={() => setReversal({ id: j.id, reason: '', date: new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()) })} className={dashBtnGhost}>Buat pembalikan</button>)}
              </article>
            ))}
          </div>
        )}
        {journalList.total > 8 && <fieldset disabled={Boolean(editingJournal)}><DashListFooter list={journalList} variant="calendar" plain /></fieldset>}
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
      </div>

      <BookkeepingAgent state={state} onChanged={onChanged} />
      <DashConfirm
        open={discardEdit} title="Buang perubahan jurnal?" message="Perubahan yang belum disimpan akan hilang."
        confirmLabel="Buang perubahan" danger onCancel={() => setDiscardEdit(false)}
        onConfirm={() => { setDiscardEdit(false); setEditingJournal(null) }}
      />
      <DashConfirm
        open={Boolean(approveTarget)}
        title={`Kunci jurnal #${approveTarget?.id ?? ''}?`}
        message="Jurnal terkunci akan masuk laporan dan tidak dapat diedit langsung."
        confirmLabel="Setujui & kunci"
        busy={busy}
        onCancel={() => setApproveTarget(null)}
        onConfirm={async () => { if (await handleApproveJournal(approveTarget)) setApproveTarget(null) }}
      />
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
