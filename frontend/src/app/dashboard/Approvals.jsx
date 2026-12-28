import { useState } from 'react'
import { api, rupiah } from '../../lib/api.js'
import { toast } from '../../lib/toast.js'
import { Link } from '../router.jsx'
import { IconClock, IconClose, IconTaskAlt } from './ui/DashIcons.jsx'
import {
  DashConfirm,
  DashPanel,
  DashSpinner,
  DashStatusBadge,
  HoldApproveButton,
  dashBtnDanger,
  dashBtnGhost,
} from './ui/DashPrimitives.jsx'

function Approvals({ business, posts = [], journals = [], onChanged }) {
  const [busyId, setBusyId] = useState('')
  const [rejectTarget, setRejectTarget] = useState(null)
  const [historyTarget, setHistoryTarget] = useState(null)
  const [logs, setLogs] = useState([])
  const [logsBusy, setLogsBusy] = useState(false)

  const verified = (business?.verification_status ?? 'verified') === 'verified'
  const pendingPosts = posts.filter((p) => p.status === 'draft')
  const pendingJournals = journals.filter((j) => j.status === 'draft')
  const decidedPosts = posts.filter((p) => ['approved', 'scheduled', 'posted', 'archived'].includes(p.status)).slice(0, 8)
  const decidedJournals = journals.filter((j) => j.status !== 'draft').slice(0, 6)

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
    } catch (err) {
      toast(`Gagal menyetujui: ${err.message}`, 'error')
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
    } catch (err) {
      toast(`Gagal mengunci jurnal: ${err.message}`, 'error')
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
    setHistoryTarget({ kind, item })
    setLogs([])
    setLogsBusy(true)
    try {
      const path =
        kind === 'journal'
          ? `/api/v1/admin/bookkeeping/journals/${item.id}/logs`
          : `/api/v1/admin/posts/${item.id}/logs`
      const list = await api(path)
      setLogs(list ?? [])
    } catch (err) {
      toast(`Gagal memuat riwayat: ${err.message}`, 'error')
    } finally {
      setLogsBusy(false)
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
          {pendingJournals.map((j) => {
            const key = `journal-${j.id}`
            return (
              <article key={key} className="rounded-sl-lg border border-sl-border bg-sl-surface p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="font-sl-display text-sl-title font-bold text-sl-on-surface">
                      {j.title || `Kunci Jurnal #${j.id}`}
                    </h2>
                    <p className="mt-1 font-sl-body text-sl-body text-sl-muted">
                      Jurnal seimbang {rupiah(j.total_debit)} · {j.entry_count ?? 0} baris.
                    </p>
                  </div>
                  <DashStatusBadge status="draft" />
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <HoldApproveButton
                    label="Tahan Setujui"
                    disabled={busyId === key}
                    onApprove={() => approveJournal(j)}
                  />
                  <Link href="/dashboard/ledger" className={dashBtnGhost}>
                    Ubah
                  </Link>
                  <button
                    type="button"
                    disabled={busyId === key}
                    onClick={() => setRejectTarget({ kind: 'journal', item: j })}
                    className={dashBtnDanger}
                  >
                    Tolak
                  </button>
                  <button type="button" onClick={() => openHistory('journal', j)} className={dashBtnGhost}>
                    Riwayat
                  </button>
                </div>
              </article>
            )
          })}

          {pendingPosts.map((post) => {
            const key = `post-${post.id}`
            return (
              <article key={key} className="rounded-sl-lg border border-sl-border bg-sl-surface p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="font-sl-display text-sl-title font-bold text-sl-on-surface">
                      {post.hook || `Draf Konten #${post.id}`}
                    </h2>
                    <p className="mt-1 font-sl-body text-sl-body text-sl-muted">
                      {post.day_index ? `Hari ${post.day_index} · ` : ''}
                      {post.post_time || '11:30'} WIB · {post.platform} · {post.content_type || 'PROMO'}
                    </p>
                  </div>
                  <DashStatusBadge status={post.status} />
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <HoldApproveButton
                    label="Tahan Setujui"
                    disabled={busyId === key}
                    onApprove={() => approvePost(post)}
                  />
                  <Link href="/dashboard/calendar" className={dashBtnGhost}>
                    Ubah
                  </Link>
                  <button
                    type="button"
                    disabled={busyId === key}
                    onClick={() => setRejectTarget({ kind: 'post', item: post })}
                    className={dashBtnDanger}
                  >
                    Tolak
                  </button>
                  <button type="button" onClick={() => openHistory('post', post)} className={dashBtnGhost}>
                    Riwayat
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {/* Riwayat Keputusan Terakhir */}
      <DashPanel title="Riwayat Keputusan Terbaru" subtitle="Klik Riwayat pada setiap item untuk jejak perubahan lengkap.">
        {decidedJournals.length === 0 && decidedPosts.length === 0 ? (
          <p className="font-sl-body text-sl-body text-sl-muted">Belum ada keputusan tercatat.</p>
        ) : (
          <ul className="divide-y divide-sl-border">
            {decidedJournals.map((j) => (
              <li key={`dj-${j.id}`} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-sl-body text-sl-body font-semibold text-sl-on-surface">{j.title}</p>
                  <p className="font-sl-body text-sl-label text-sl-muted">
                    Jurnal · {rupiah(j.total_debit)} {j.approved_by ? `· oleh ${j.approved_by}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <DashStatusBadge status={j.status} />
                  <button type="button" onClick={() => openHistory('journal', j)} className={dashBtnGhost}>
                    Riwayat
                  </button>
                </div>
              </li>
            ))}
            {decidedPosts.map((p) => (
              <li key={`dp-${p.id}`} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-sl-body text-sl-body font-semibold text-sl-on-surface">{p.hook}</p>
                  <p className="font-sl-body text-sl-label text-sl-muted">
                    Konten #{p.id} · {p.platform}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <DashStatusBadge status={p.status} />
                  <button type="button" onClick={() => openHistory('post', p)} className={dashBtnGhost}>
                    Riwayat
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </DashPanel>

      {historyTarget && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setHistoryTarget(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-sl-night/70 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-sl-lg border border-sl-border bg-sl-surface p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-sl-display text-sl-title font-bold text-sl-on-surface">
                Riwayat Keputusan #{historyTarget.item.id}
              </h3>
              <button
                type="button"
                onClick={() => setHistoryTarget(null)}
                aria-label="Tutup riwayat"
                className="grid h-9 w-9 place-items-center rounded-full hover:bg-sl-neutral cursor-pointer"
              >
                <IconClose className="w-5 h-5" />
              </button>
            </div>
            {logsBusy ? (
              <DashSpinner label="Memuat riwayat…" />
            ) : logs.length === 0 ? (
              <p className="font-sl-body text-sl-body text-sl-muted">Belum ada catatan perubahan.</p>
            ) : (
              <ul className="space-y-2.5 max-h-80 overflow-y-auto">
                {logs.map((entry) => (
                  <li key={entry.id} className="rounded-sl-md border border-sl-border bg-sl-neutral/50 p-3">
                    <p className="font-sl-body text-sl-label font-semibold text-sl-on-surface">
                      {entry.from_status || 'awal'} → {entry.to_status}
                    </p>
                    <p className="font-sl-body text-[12px] text-sl-muted">
                      {entry.actor} · {entry.created_at}
                    </p>
                    {entry.note && <p className="mt-1 font-sl-body text-sl-label text-sl-on-surface">{entry.note}</p>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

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
