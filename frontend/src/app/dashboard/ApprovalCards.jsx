import { rupiah } from '../../lib/api.js'
import { Link } from '../router.jsx'
import { IconClock, IconClose, IconTaskAlt, IconWarning } from './ui/DashIcons.jsx'
import { DashStatusBadge, DashSpinner, dashBtnDanger, dashBtnGhost, dashBtnPrimary } from './ui/DashPrimitives.jsx'

const APPROVAL_HISTORY_STATUS = {
  draft: { label: 'Draf', tone: 'bg-sl-neutral text-sl-muted border-sl-border' },
  approved: { label: 'Disetujui', tone: 'bg-sl-success/10 text-sl-success border-sl-success/20' },
  scheduled: { label: 'Terjadwal', tone: 'bg-sl-agent/10 text-sl-agent border-sl-agent/20' },
  posted: { label: 'Tayang', tone: 'bg-sl-success text-sl-surface border-sl-success' },
  failed: { label: 'Gagal', tone: 'bg-sl-error/10 text-sl-error border-sl-error/20' },
  archived: { label: 'Diarsipkan', tone: 'bg-sl-neutral text-sl-muted border-sl-border' },
  locked: { label: 'Terkunci', tone: 'bg-sl-success/10 text-sl-success border-sl-success/20' },
  rejected: { label: 'Ditolak', tone: 'bg-sl-error/10 text-sl-error border-sl-error/20' },
}

function approvalHistoryStatus(status) {
  return APPROVAL_HISTORY_STATUS[status] ?? { label: status || 'Belum ada status', tone: 'bg-sl-neutral text-sl-muted border-sl-border' }
}

function formatApprovalHistoryDate(value) {
  const date = new Date(value)
  if (!value || Number.isNaN(date.getTime())) return value || 'Waktu tidak tersedia'
  return `${new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta' }).format(date)} WIB`
}

export function ApprovalJournalCard({ item: j, busyId, setApproveTarget, setRejectTarget, openHistory }) {
  const key = `journal-${j.id}`
  return <article key={key} className="overflow-hidden rounded-sl-lg border border-sl-agent/25 bg-sl-surface shadow-[0_12px_34px_rgba(11,16,32,0.055)]">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-sl-border bg-sl-surface px-4 py-4 sm:px-5">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sl-agent/12 text-sl-agent"><svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M5 4h14v16H5zM8 8h8M8 12h8M8 16h5"/></svg></span>
                    <div className="min-w-0"><p className="font-sl-body text-[10px] font-bold uppercase tracking-[0.14em] text-sl-agent">Jurnal · #{j.id}</p><h2 className="mt-0.5 break-words font-sl-display text-sl-title font-bold text-sl-on-surface">{j.title || `Jurnal #${j.id}`}</h2><p className="mt-1 font-sl-body text-[13px] text-sl-muted">Periksa ringkasan sebelum jurnal dikunci.</p></div>
                  </div>
                  <DashStatusBadge status="draft" />
                </div>
                <div className="grid gap-2 p-4 sm:grid-cols-2 sm:px-5">
                  <div className="rounded-xl border border-sl-border bg-sl-neutral/35 px-3.5 py-3"><p className="font-sl-body text-[10px] font-bold uppercase tracking-wider text-sl-muted">Total jurnal</p><p className="mt-0.5 font-sl-number text-xl font-bold tabular-nums text-sl-on-surface">{rupiah(j.total_debit)}</p></div>
                  <div className="rounded-xl border border-sl-border bg-sl-neutral/35 px-3.5 py-3"><p className="font-sl-body text-[10px] font-bold uppercase tracking-wider text-sl-muted">Rincian transaksi</p><p className="mt-0.5 font-sl-number text-xl font-bold tabular-nums text-sl-on-surface">{j.entry_count ?? 0} <span className="font-sl-body text-[12px] font-medium text-sl-muted">baris</span></p></div>
                </div>
                <details className="mx-4 mb-4 rounded-xl border border-sl-border p-3 sm:mx-5">
                  <summary className="cursor-pointer font-semibold text-sl-on-surface">Lihat rincian debit dan kredit</summary>
                  <div className="mt-3 space-y-2">
                    {(j.lines ?? []).map((line) => <div key={line.id} className="flex flex-wrap justify-between gap-2 border-t border-sl-border pt-2 text-[13px]">
                      <span className="font-semibold">{line.account_code} · {line.account_name}</span>
                      <span>Debit {rupiah(line.debit)} · Kredit {rupiah(line.credit)}</span>
                    </div>)}
                    <p className="text-[13px] text-sl-muted">Total kredit {rupiah(j.total_credit)}</p>
                  </div>
                </details>
                <div className="flex flex-col gap-3 border-t border-sl-border bg-sl-neutral/20 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                  <p className="font-sl-body text-[12px] text-sl-muted">Setujui untuk mengunci, atau buka jurnal untuk meninjau rinciannya.</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" className={dashBtnPrimary} disabled={Boolean(busyId)} onClick={() => setApproveTarget({ kind: 'journal', item: j })}><IconTaskAlt className="h-4 w-4" />Setujui</button>
                    {!j.subledger && <Link href="/dashboard/ledger" className={dashBtnGhost}><svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m14 5 5 5M4 20l4.2-.8L19 8.4a2.1 2.1 0 0 0-3-3L5.2 16.2 4 20Z"/></svg>Tinjau jurnal</Link>}
                    <button type="button" disabled={busyId === key} onClick={() => setRejectTarget({ kind: 'journal', item: j })} className={dashBtnDanger}><IconClose className="h-4 w-4" />Tolak</button>
                    <button type="button" onClick={() => openHistory('journal', j)} className={dashBtnGhost}><IconClock className="h-4 w-4" />Riwayat</button>
                  </div>
                </div>
              </article>
}

export function ApprovalPostCard({ item: post, busyId, setApproveTarget, setRejectTarget, openHistory }) {
  const key = `post-${post.id}`
  return <article key={key} className="overflow-hidden rounded-sl-lg border border-sl-primary/25 bg-sl-surface shadow-[0_12px_34px_rgba(11,16,32,0.055)]">
                <div className="grid sm:grid-cols-[minmax(0,1fr)_112px]">
                  <div className="min-w-0 p-4 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sl-primary/12 text-sl-primary"><IconClock className="h-5 w-5" /></span>
                        <div className="min-w-0"><p className="font-sl-body text-[10px] font-bold uppercase tracking-[0.14em] text-sl-primary">Konten · #{post.id}</p><h2 className="mt-0.5 break-words font-sl-display text-sl-title font-bold text-sl-on-surface">{post.hook || `Draf Konten #${post.id}`}</h2></div>
                      </div>
                      <DashStatusBadge status={post.status} />
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-sl-border bg-sl-neutral/35 px-3 py-1.5 font-sl-body text-[12px] font-medium text-sl-on-surface"><IconClock className="h-3.5 w-3.5 text-sl-primary" />{post.day_index ? `Hari ${post.day_index} · ` : ''}{post.post_time || '11:30'} WIB</span>
                      <span className="rounded-full border border-sl-border bg-sl-neutral/35 px-3 py-1.5 font-sl-body text-[12px] font-medium text-sl-on-surface">{post.platform || 'Platform belum dipilih'}</span>
                      <span className="rounded-full border border-sl-primary/15 bg-sl-dawn/35 px-3 py-1.5 font-sl-body text-[12px] font-semibold text-sl-primary">{post.content_type || 'PROMO'}</span>
                    </div>
                    {post.caption && <p className="mt-3 line-clamp-2 max-w-3xl font-sl-body text-[13px] leading-relaxed text-sl-muted">{post.caption}</p>}
                  </div>
                  <div className="hidden items-center justify-center border-l border-sl-border bg-sl-neutral/35 p-3 sm:flex">
                    {post.poster_url ? <img src={post.poster_url} alt={`Poster draf konten #${post.id}`} className="max-h-32 w-full rounded-lg border border-sl-border bg-sl-surface object-contain shadow-sm" /> : <span className="flex h-20 w-16 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-sl-primary/25 bg-sl-surface/70 font-sl-body text-[10px] font-semibold text-sl-muted"><IconTaskAlt className="h-5 w-5 text-sl-primary" />Tanpa poster</span>}
                  </div>
                </div>
                <div className="flex flex-col gap-3 border-t border-sl-border bg-sl-neutral/20 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                  <p className="font-sl-body text-[12px] text-sl-muted">Tinjau isi konten sebelum menyetujui penayangan.</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" className={dashBtnPrimary} disabled={Boolean(busyId)} onClick={() => setApproveTarget({ kind: 'post', item: post })}><IconTaskAlt className="h-4 w-4" />Setujui</button>
                    <Link href="/dashboard/calendar" className={dashBtnGhost}><svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m14 5 5 5M4 20l4.2-.8L19 8.4a2.1 2.1 0 0 0-3-3L5.2 16.2 4 20Z"/></svg>Ubah</Link>
                    <button type="button" disabled={busyId === key} onClick={() => setRejectTarget({ kind: 'post', item: post })} className={dashBtnDanger}><IconClose className="h-4 w-4" />Tolak</button>
                    <button type="button" onClick={() => openHistory('post', post)} className={dashBtnGhost}><IconClock className="h-4 w-4" />Riwayat</button>
                  </div>
                </div>
              </article>
}

export function ApprovalHistoryDialog({ historyTarget, setHistoryTarget, historyDialog, logs, logsBusy, logsError }) {
  return historyTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="approval-history-title"
          onClick={() => setHistoryTarget(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-sl-night/70 p-4 backdrop-blur-xs"
        >
          <div
            ref={historyDialog}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-sl-lg border border-sl-border bg-sl-surface shadow-2xl"
          >
            <header className="flex items-center justify-between gap-4 border-b border-sl-border bg-gradient-to-r from-sl-dawn/55 via-sl-surface to-sl-neutral/60 px-5 py-5 sm:px-6">
              <div className="flex min-w-0 items-center gap-3.5">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-sl-md bg-sl-primary text-sl-on-primary shadow-sm"><IconClock className="h-5 w-5" /></span>
                <div className="min-w-0">
                  <p className="font-sl-body text-[10px] font-bold uppercase tracking-[0.16em] text-sl-primary">Riwayat {historyTarget.kind === 'journal' ? 'jurnal' : 'konten'} · #{historyTarget.item.id}</p>
                  <h3 id="approval-history-title" className="mt-0.5 font-sl-display text-sl-title font-bold text-sl-on-surface">Perjalanan status</h3>
                  <p className="mt-1 line-clamp-1 font-sl-body text-sl-label text-sl-muted">{historyTarget.kind === 'journal' ? historyTarget.item.title || `Jurnal #${historyTarget.item.id}` : historyTarget.item.hook || `Konten #${historyTarget.item.id}`}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setHistoryTarget(null)}
                aria-label="Tutup riwayat"
                className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-sl-border bg-sl-surface text-sl-muted transition-colors hover:border-sl-primary/40 hover:bg-sl-dawn/40 hover:text-sl-on-surface"
              >
                <IconClose className="h-4 w-4" />
              </button>
            </header>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-sl-border bg-sl-neutral/35 px-5 py-3 sm:px-6">
              <span className="font-sl-body text-[12px] font-semibold text-sl-on-surface">{historyTarget.kind === 'journal' ? 'Jurnal pembukuan' : historyTarget.item.platform || 'Platform belum dipilih'}</span>
              <span className="font-sl-body text-[12px] text-sl-muted">{historyTarget.kind === 'journal' ? `${rupiah(historyTarget.item.total_debit)} · ${historyTarget.item.entry_count ?? 0} baris` : `${historyTarget.item.day_index ? `Hari ${historyTarget.item.day_index}` : 'Ide konten'} · ${historyTarget.item.post_time || 'Waktu belum diatur'}`}</span>
              <span className={`ml-auto rounded-full border px-2.5 py-1 font-sl-body text-[12px] font-semibold ${approvalHistoryStatus(historyTarget.item.status).tone}`}>{approvalHistoryStatus(historyTarget.item.status).label}</span>
            </div>

            <div className="flex items-center justify-between gap-3 px-5 pt-4 sm:px-6">
              <div><h4 className="font-sl-display text-sl-body font-bold text-sl-on-surface">Perjalanan status</h4><p className="mt-0.5 font-sl-body text-[12px] text-sl-muted">Urutan perubahan terbaru ke terlama.</p></div>
              {!logsBusy && !logsError && logs.length > 0 && <span className="rounded-full bg-sl-dawn/45 px-2.5 py-1 font-sl-body text-[12px] font-semibold text-sl-on-surface">{logs.length} perubahan</span>}
            </div>

            <div className="min-h-0 overflow-y-auto px-5 pb-4 pt-2 sm:px-6">
              {logsBusy ? <div className="flex min-h-32 items-center justify-center rounded-sl-md border border-dashed border-sl-border bg-sl-neutral/25"><DashSpinner label="Memuat riwayat…" /></div>
                : logsError ? <div role="alert" className="rounded-sl-md border border-sl-error/25 bg-sl-error/5 p-4"><p className="font-sl-body text-sl-label font-semibold text-sl-error">Riwayat gagal dimuat.</p><p className="mt-1 font-sl-body text-[12px] text-sl-muted">{logsError}</p></div>
                  : logs.length === 0 ? <div className="flex min-h-36 flex-col items-center justify-center rounded-sl-md border border-dashed border-sl-border bg-sl-neutral/25 px-5 text-center"><span className="mb-2 grid h-10 w-10 place-items-center rounded-full bg-sl-dawn/45 text-sl-primary"><IconClock className="h-5 w-5" /></span><p className="font-sl-body text-sl-label font-semibold text-sl-on-surface">Belum ada perubahan status</p><p className="mt-1 max-w-sm font-sl-body text-[12px] text-sl-muted">Riwayat akan muncul setelah {historyTarget.kind === 'journal' ? 'jurnal disetujui atau ditolak' : 'konten disetujui, dijadwalkan, ditayangkan, atau diarsipkan'}.</p></div>
                    : <ol className="relative space-y-0 before:absolute before:bottom-5 before:left-[17px] before:top-5 before:w-px before:bg-sl-border">
                      {[...logs].reverse().map((entry, index) => {
                        const from = approvalHistoryStatus(entry.from_status)
                        const to = approvalHistoryStatus(entry.to_status)
                        const negative = ['failed', 'rejected'].includes(entry.to_status)
                        const positive = ['approved', 'posted', 'locked'].includes(entry.to_status)
                        return <li key={entry.id} className="relative flex gap-3 pb-4 last:pb-0">
                          <span className={`z-10 mt-0.5 grid h-[35px] w-[35px] shrink-0 place-items-center rounded-full border ${to.tone} ${index === 0 ? 'ring-2 ring-sl-primary/15' : ''}`}>{negative ? <IconWarning className="h-4 w-4" /> : positive ? <IconTaskAlt className="h-4 w-4" /> : <IconClock className="h-4 w-4" />}</span>
                          <div className={`min-w-0 flex-1 rounded-sl-md border px-3.5 py-3 ${index === 0 ? 'border-sl-primary/25 bg-sl-dawn/20' : 'border-sl-border bg-sl-surface'}`}>
                            <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-sl-body text-sl-label font-semibold text-sl-on-surface">{index === 0 ? 'Perubahan terbaru' : `Perubahan ${logs.length - index}`}</span><time className="font-sl-body text-[12px] text-sl-muted">{formatApprovalHistoryDate(entry.created_at)}</time></div>
                            <div className="mt-2 flex flex-wrap items-center gap-2">{entry.from_status ? <span className={`rounded-full border px-2.5 py-1 font-sl-body text-[12px] font-semibold ${from.tone}`}>{from.label}</span> : <span className="font-sl-body text-[12px] text-sl-muted">{historyTarget.kind === 'journal' ? 'Jurnal dibuat' : 'Konten dibuat'}</span>}<span className="font-sl-body font-bold text-sl-primary" aria-hidden="true">→</span><span className={`rounded-full border px-2.5 py-1 font-sl-body text-[12px] font-semibold ${to.tone}`}>{to.label}</span></div>
                            <p className="mt-2 font-sl-body text-[12px] text-sl-muted">Dilakukan oleh <span className="font-semibold text-sl-on-surface">{entry.actor || 'Sistem'}</span></p>
                            {entry.note && <p className="mt-2 rounded-sl-sm bg-sl-neutral/60 px-3 py-2 font-sl-body text-[13px] leading-relaxed text-sl-on-surface">{entry.note}</p>}
                          </div>
                        </li>
                      })}
                    </ol>}
            </div>
            <footer className="border-t border-sl-border bg-sl-neutral/25 px-5 py-3 text-right sm:px-6"><button type="button" onClick={() => setHistoryTarget(null)} className={dashBtnGhost}>Tutup riwayat</button></footer>
          </div>
        </div>
      )
}
