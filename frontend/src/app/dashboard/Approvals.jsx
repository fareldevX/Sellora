import { useEffect, useRef, useState } from 'react'
import { api, rupiah } from '../../lib/api.js'
import { toast } from '../../lib/toast.js'
import { IconCalendar, IconClock, IconTaskAlt } from './ui/DashIcons.jsx'
import { ApprovalJournalCard, ApprovalPostCard, ApprovalHistoryDialog } from './ApprovalCards.jsx'
import { useDashList } from './ui/useDashList.js'
import { DashListControls, DashListFooter, DashListEmpty } from './ui/DashListControls.jsx'
import {
  DashConfirm,
  DashPanel,
  DashStatusBadge,
  dashBtnGhost,
} from './ui/DashPrimitives.jsx'

const approvalText = x => [x.item.id, x.item.title, x.item.hook, x.item.entry_date, x.item.platform, x.item.status].join(' ')
const approvalKind = x => x.kind
const approvalStatus = x => x.item.status
const decisionOptions = [['locked','Terkunci'], ['rejected','Ditolak'], ['approved','Disetujui'], ['scheduled','Terjadwal'], ['posted','Tayang'], ['archived','Diarsipkan'], ['failed','Gagal']]

function Approvals({ business, posts = [], journals = [], onChanged }) {
  const [busyId, setBusyId] = useState('')
  const [rejectTarget, setRejectTarget] = useState(null)
  const [approveTarget, setApproveTarget] = useState(null)
  const [historyTarget, setHistoryTarget] = useState(null)
  const [logs, setLogs] = useState([])
  const [logsBusy, setLogsBusy] = useState(false)
  const [logsError, setLogsError] = useState('')
  const historyDialog = useRef(null)
  const historyRequest = useRef(0)
  useEffect(() => {
    if (!historyTarget) return
    const previous = document.activeElement
    const node = historyDialog.current
    const focusable = () => [...(node?.querySelectorAll('button:not(:disabled), a[href], [tabindex="0"]') ?? [])]
    focusable()[0]?.focus()
    const keydown = e => {
      if (e.key === 'Escape') { historyRequest.current++; setHistoryTarget(null); return }
      if (e.key !== 'Tab') return
      const elements = focusable()
      if (!elements.length) { e.preventDefault(); return }
      if (e.shiftKey && document.activeElement === elements[0]) { e.preventDefault(); elements.at(-1).focus() }
      else if (!e.shiftKey && document.activeElement === elements.at(-1)) { e.preventDefault(); elements[0].focus() }
    }
    document.addEventListener('keydown', keydown)
    return () => { document.removeEventListener('keydown', keydown); if (previous instanceof HTMLElement && previous.isConnected) previous.focus() }
  }, [historyTarget])

  const verified = (business?.verification_status ?? 'verified') === 'verified'
  const pendingPosts = posts.filter((p) => p.status === 'draft')
  const pendingJournals = journals.filter((j) => j.status === 'draft')
  const decidedPosts = posts.filter((p) => ['approved', 'scheduled', 'posted', 'archived', 'failed'].includes(p.status))
  const decidedJournals = journals.filter((j) => j.status !== 'draft')
  const queue = useDashList([...pendingJournals.map(item => ({ kind: 'journal', item })), ...pendingPosts.map(item => ({ kind: 'post', item }))], approvalText, approvalKind)
  const history = useDashList([...decidedJournals.map(item => ({ kind: 'journal', item })), ...decidedPosts.map(item => ({ kind: 'post', item }))], approvalText, approvalStatus)

  async function approvePost(post) {
    if (!verified) {
      toast('Persetujuan konten terkunci sampai usaha diverifikasi admin', 'error')
      return
    }
    setBusyId(`post-${post.id}`)
    try {
      await api(`/api/v1/admin/posts/${post.id}/approve`, {
        method: 'POST',
        body: JSON.stringify({ note: 'disetujui dari Antrean Persetujuan' }),
      })
      toast(`Konten #${post.id} disetujui`, 'success')
      await onChanged?.()
      return true
    } catch (err) {
      toast(`Gagal menyetujui: ${err.message}`, 'error')
      return false
    } finally {
      setBusyId('')
    }
  }

  async function rejectPost(post) {
    setBusyId(`post-${post.id}`)
    try {
      await api(`/api/v1/admin/posts/${post.id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ note: 'ditolak dari Antrean Persetujuan' }),
      })
      toast(`Konten #${post.id} diarsipkan`, 'success')
      setRejectTarget(null)
      await onChanged?.()
    } catch (err) {
      toast(`Gagal menolak: ${err.message}`, 'error')
    } finally {
      setBusyId('')
    }
  }

  async function approveJournal(j) {
    setBusyId(`journal-${j.id}`)
    try {
      await api(`/api/v1/admin/bookkeeping/journals/${j.id}/approve`, {
        method: 'POST',
        body: JSON.stringify({ note: 'dikunci oleh pemilik dari Antrean Persetujuan' }),
      })
      toast(`Jurnal #${j.id} dikunci`, 'success')
      await onChanged?.()
      return true
    } catch (err) {
      toast(`Gagal mengunci jurnal: ${err.message}`, 'error')
      return false
    } finally {
      setBusyId('')
    }
  }

  async function rejectJournal(j) {
    setBusyId(`journal-${j.id}`)
    try {
      await api(`/api/v1/admin/bookkeeping/journals/${j.id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ note: 'ditolak dari Antrean Persetujuan' }),
      })
      toast(`Jurnal #${j.id} ditolak`, 'success')
      setRejectTarget(null)
      await onChanged?.()
    } catch (err) {
      toast(`Gagal menolak jurnal: ${err.message}`, 'error')
    } finally {
      setBusyId('')
    }
  }

  async function openHistory(kind, item) {
    const request = ++historyRequest.current
    setHistoryTarget({ kind, item })
    setLogs([])
    setLogsError('')
    setLogsBusy(true)
    try {
      const path =
        kind === 'journal'
          ? `/api/v1/admin/bookkeeping/journals/${item.id}/logs`
          : `/api/v1/admin/posts/${item.id}/logs`
      const list = await api(path)
      if (request === historyRequest.current) setLogs(list ?? [])
    } catch (err) {
      if (request === historyRequest.current) { setLogsError(err.message); toast(`Gagal memuat riwayat: ${err.message}`, 'error') }
    } finally {
      if (request === historyRequest.current) setLogsBusy(false)
    }
  }

  const totalPending = pendingJournals.length + pendingPosts.length

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-sl-display text-sl-headline font-bold text-sl-on-surface">
            Antrean Persetujuan
          </h1>
          <p className="font-sl-body text-sl-body text-sl-muted mt-0.5">
            Semua aksi penting menunggu izinmu: penayangan konten &amp; penguncian jurnal.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-sl-warning px-3.5 py-1.5 font-sl-body text-sl-label font-semibold text-sl-on-warning">
          <IconClock className="w-4 h-4" />
          {totalPending} Menunggu
        </span>
      </header>

      {totalPending === 0 ? (
        <div className="rounded-sl-lg border border-dashed border-sl-border bg-sl-surface p-8 text-center">
          <IconTaskAlt className="w-9 h-9 text-sl-success mx-auto mb-2" />
          <p className="font-sl-display text-sl-title font-bold text-sl-on-surface">
            Semua persetujuan sudah selesai
          </p>
          <p className="mt-1 font-sl-body text-sl-body text-sl-muted">
            Konten baru dari Kalender atau draf jurnal dari Agen Pembukuan akan masuk ke sini.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <DashListControls list={queue} label="Cari judul atau ID antrean" placeholder="Contoh: nasi jamblang atau 18" filterLabel="Filter jenis" options={[[ 'journal', 'Jurnal' ], [ 'post', 'Konten' ]]} surface variant="calendar" />
          {queue.total === 0 && <DashListEmpty list={queue} />}
          {queue.visible.filter(x => x.kind === 'journal').map(({ item }) => (
            <ApprovalJournalCard key={item.id} item={item} busyId={busyId} setApproveTarget={setApproveTarget} setRejectTarget={setRejectTarget} openHistory={openHistory} />
          ))}

          {queue.visible.filter(x => x.kind === 'post').map(({ item }) => (
            <ApprovalPostCard key={item.id} item={item} busyId={busyId} setApproveTarget={setApproveTarget} setRejectTarget={setRejectTarget} openHistory={openHistory} />
          ))}
          {queue.total > 0 && <DashListFooter list={queue} variant="calendar" noun="antrean" />}
        </div>
      )}

      {/* Riwayat Keputusan Terakhir */}
      <DashPanel title="Riwayat Keputusan Terbaru" subtitle="Ringkasan keputusan yang sudah dibuat. Buka riwayat untuk melihat perjalanan status lengkap.">
        {decidedJournals.length === 0 && decidedPosts.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-sl-lg border border-dashed border-sl-border bg-sl-neutral/25 px-5 py-8 text-center">
            <span className="mb-2 grid h-11 w-11 place-items-center rounded-2xl bg-sl-dawn/45 text-sl-primary"><IconClock className="h-5 w-5" /></span>
            <p className="font-sl-display text-sl-body font-bold text-sl-on-surface">Belum ada keputusan tercatat</p>
            <p className="mt-1 font-sl-body text-[13px] text-sl-muted">Konten dan jurnal yang sudah diputuskan akan muncul di sini.</p>
          </div>
        ) : (
          <div className="grid gap-3">
            <DashListControls list={history} label="Cari judul atau ID riwayat" placeholder="Contoh: nasi jamblang atau 18" filterLabel="Filter status" options={decisionOptions} variant="calendar" />
            {history.total === 0 && <DashListEmpty list={history} />}
            {history.visible.filter(x => x.kind === 'journal').map(({ item: j }) => (
              <article key={`dj-${j.id}`} className="flex min-w-0 flex-wrap items-center gap-3 rounded-xl border border-sl-border bg-sl-surface px-3.5 py-3 transition-colors hover:border-sl-primary/25 hover:bg-sl-neutral/15">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-sl-neutral/60 text-sl-muted"><svg aria-hidden="true" viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M5 4h14v16H5zM8 8h8M8 12h8M8 16h5"/></svg></span>
                <div className="min-w-0 flex-1">
                  <p className="break-words font-sl-body text-sl-label font-semibold text-sl-on-surface">{j.title || `Jurnal #${j.id}`}</p>
                  <p className="mt-0.5 font-sl-body text-[12px] text-sl-muted">Jurnal #{j.id} · {rupiah(j.total_debit)}{j.approved_by ? ` · ${j.approved_by}` : ''}</p>
                </div>
                <div className="ml-auto flex flex-wrap items-center gap-2"><DashStatusBadge status={j.status} /><button type="button" onClick={() => openHistory('journal', j)} className={`${dashBtnGhost} !min-h-9 !px-3 text-[12px]`}><IconClock className="h-4 w-4" />Riwayat</button></div>
              </article>
            ))}
            {history.visible.filter(x => x.kind === 'post').map(({ item: p }) => (
              <article key={`dp-${p.id}`} className="flex min-w-0 flex-wrap items-center gap-3 rounded-xl border border-sl-border bg-sl-surface px-3.5 py-3 transition-colors hover:border-sl-primary/25 hover:bg-sl-neutral/15">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-sl-neutral/60 text-sl-muted"><IconCalendar className="h-[18px] w-[18px]" /></span>
                <div className="min-w-0 flex-1">
                  <p className="break-words font-sl-body text-sl-label font-semibold text-sl-on-surface">{p.hook || 'Konten tanpa judul'}</p>
                  <p className="mt-0.5 font-sl-body text-[12px] text-sl-muted">Konten #{p.id} · {p.platform || 'Platform belum dipilih'}{p.content_type ? ` · ${p.content_type}` : ''}</p>
                </div>
                <div className="ml-auto flex flex-wrap items-center gap-2"><DashStatusBadge status={p.status} /><button type="button" onClick={() => openHistory('post', p)} className={`${dashBtnGhost} !min-h-9 !px-3 text-[12px]`}><IconClock className="h-4 w-4" />Riwayat</button></div>
              </article>
            ))}
            {history.total > 0 && <DashListFooter list={history} variant="calendar" noun="keputusan" plain />}
          </div>
        )}
      </DashPanel>

      <ApprovalHistoryDialog historyTarget={historyTarget} setHistoryTarget={setHistoryTarget} historyDialog={historyDialog}
        logs={logs} logsBusy={logsBusy} logsError={logsError} />

      <DashConfirm
        open={Boolean(approveTarget)}
        title={`Setujui ${approveTarget?.kind === 'journal' ? 'jurnal' : 'konten'} #${approveTarget?.item.id ?? ''}?`}
        message={approveTarget?.kind === 'journal' ? 'Jurnal akan dikunci dan masuk laporan keuangan.' : 'Konten akan disetujui untuk melanjutkan alur penayangan.'}
        confirmLabel="Setujui"
        busy={Boolean(busyId)}
        onCancel={() => setApproveTarget(null)}
        onConfirm={async () => {
          if (!approveTarget) return
          const ok = await (approveTarget.kind === 'journal' ? approveJournal(approveTarget.item) : approvePost(approveTarget.item))
          if (ok) setApproveTarget(null)
        }}
      />
      <DashConfirm
        open={Boolean(rejectTarget)}
        title={`Tolak ${rejectTarget?.kind === 'journal' ? 'jurnal' : 'konten'} #${rejectTarget?.item?.id ?? ''}?`}
        message="Keputusan penolakan akan dicatat di riwayat persetujuan."
        confirmLabel="Tolak"
        danger
        busy={Boolean(busyId)}
        onCancel={() => setRejectTarget(null)}
        onConfirm={() => {
          if (rejectTarget?.kind === 'journal') return rejectJournal(rejectTarget.item)
          if (rejectTarget?.kind === 'post') return rejectPost(rejectTarget.item)
          return null
        }}
      />
    </div>
  )
}

export default Approvals
