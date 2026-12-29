import { useCallback, useEffect, useState } from 'react'
import { api } from '../../lib/api.js'
import { toast } from '../../lib/toast.js'
import { Link } from '../router.jsx'
import { IconClose } from './ui/DashIcons.jsx'
import {
  DashConfirm,
  DashNote,
  DashPanel,
  DashSpinner,
  DashStatusBadge,
  dashBtnDark,
  dashBtnDanger,
  dashBtnGhost,
  dashBtnPrimary,
  dashInput,
} from './ui/DashPrimitives.jsx'

const FILTERS = ['all', 'draft', 'approved', 'scheduled', 'posted', 'failed', 'archived']

// Nilai untuk <input type="datetime-local"> (waktu lokal browser).
function toLocalInput(iso) {
  const d = new Date(iso)
  if (!iso || Number.isNaN(d.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

// Default jadwal: pakai saran AI/slot (scheduled_at) kalau ada; kalau kosong
// (mis. ide baru tanpa tanggal) pakai jam posting berikutnya supaya valid.
function defaultSchedule(post) {
  if (post.scheduled_at) return toLocalInput(post.scheduled_at)
  const m = /^(\d{1,2}):(\d{2})$/.exec((post.post_time ?? '').trim())
  if (!m) return ''
  const d = new Date()
  d.setHours(Number(m[1]), Number(m[2]), 0, 0)
  if (d.getTime() <= Date.now()) d.setDate(d.getDate() + 1)
  return toLocalInput(d.toISOString())
}

function Calendar({ business, onChanged }) {
  const [posts, setPosts] = useState([])
  const [templates, setTemplates] = useState([])
  const [quota, setQuota] = useState(null)
  const [filter, setFilter] = useState('all')
  const [platform, setPlatform] = useState('instagram')
  const [templateCode, setTemplateCode] = useState('')
  const [editing, setEditing] = useState(null)
  const [preview, setPreview] = useState(null)
  const [logsTarget, setLogsTarget] = useState(null)
  const [logs, setLogs] = useState([])
  const [logsLoading, setLogsLoading] = useState(false)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [pendingArchive, setPendingArchive] = useState(null)
  const [scheduleAt, setScheduleAt] = useState({})

  const verified = (business?.verification_status ?? 'verified') === 'verified'
  const load = useCallback(() => api('/api/v1/admin/posts'), [])

  useEffect(() => {
    let alive = true
    Promise.all([load(), api('/api/v1/admin/overview'), api('/api/v1/templates')])
      .then(([items, overview, tpls]) => {
        if (!alive) return
        setPosts(items)
        setQuota(overview)
        setTemplates(tpls ?? [])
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
      setPosts(await load())
      api('/api/v1/admin/overview').then(setQuota).catch(() => {})
      onChanged?.()
      toast(`${label} berhasil`, 'success')
      return true
    } catch (err) {
      toast(`${label} gagal: ${err.message}`, 'error')
      return false
    } finally {
      setBusy(false)
    }
  }

  const action = (post, verb, label, body) =>
    run(`${label} post #${post.id}`, () =>
      api(`/api/v1/admin/posts/${post.id}/${verb}`, { method: 'POST', body: JSON.stringify(body ?? {}) }),
    )

  const saveEdit = async (event) => {
    event.preventDefault()
    const ok = await run(`Simpan post #${editing.id}`, () =>
      api(`/api/v1/admin/posts/${editing.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          hook: editing.hook,
          caption: editing.caption,
          hashtags: editing.hashtags,
          post_time: editing.post_time,
          visual_text: editing.visual_text,
          show_on_directory: editing.show_on_directory,
        }),
      }),
    )
    if (ok) setEditing(null)
  }

  const generate = () => {
    if (!verified) {
      toast('Generate jadwal terkunci sampai usaha diverifikasi admin', 'error')
      return
    }
    return run('Buat jadwal 7 hari', () =>
      api('/api/v1/admin/schedule', {
        method: 'POST',
        body: JSON.stringify({ days: 7, platform, template_code: templateCode }),
      }),
    )
  }

  const schedulePost = (post) => {
    const value = scheduleAt[post.id] ?? defaultSchedule(post)
    const when = new Date(value)
    if (!value || Number.isNaN(when.getTime())) {
      toast(`Pilih tanggal & jam jadwal post #${post.id} dulu`, 'error')
      return
    }
    return action(post, 'schedule', 'Schedule', { scheduled_at: when.toISOString() })
  }

  const rejectPost = async (post) => {
    await action(post, 'reject', 'Reject', { note: 'ditolak dari dashboard' })
    setPendingArchive(null)
  }

  const openLogs = async (post) => {
    setLogsTarget(post)
    setLogs([])
    setLogsLoading(true)
    try {
      const items = await api(`/api/v1/admin/posts/${post.id}/logs`)
      setLogs(items ?? [])
    } catch (err) {
      toast(`Gagal memuat riwayat: ${err.message}`, 'error')
    } finally {
      setLogsLoading(false)
    }
  }

  const visible = filter === 'all' ? posts : posts.filter((post) => post.status === filter)
  const ordered = [...visible].sort((a, b) => (a.day_index || 99) - (b.day_index || 99) || a.id - b.id)

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap gap-2">
        <Link
          href="/dashboard/calendar"
          className="rounded-full px-4 py-2 min-h-[44px] inline-flex items-center font-sl-body text-sl-label font-semibold bg-sl-dawn/70 text-sl-on-surface border border-sl-primary/40"
        >
          Kalender Konten
        </Link>
        <Link
          href="/dashboard/posters"
          className="rounded-full px-4 py-2 min-h-[44px] inline-flex items-center font-sl-body text-sl-label font-semibold bg-sl-surface text-sl-muted border border-sl-border hover:text-sl-on-surface"
        >
          Studio Poster
        </Link>
        <Link
          href="/dashboard/menus"
          className="rounded-full px-4 py-2 min-h-[44px] inline-flex items-center font-sl-body text-sl-label font-semibold bg-sl-surface text-sl-muted border border-sl-border hover:text-sl-on-surface"
        >
          Daftar Menu
        </Link>
      </div>

      <DashNote text={note} tone={note ? 'error' : 'info'} />
      {busy && <DashSpinner label="Menghubungi AI / menyimpan…" />}

      <DashPanel
        title="Kalender Konten 7 Hari"
        subtitle="Atur platform, template, edit copywriting, lalu setujui sebelum tayang."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={platform}
              onChange={(e) => setPlatform(e.target.value)}
              aria-label="Platform jadwal"
              className="min-h-[44px] rounded-full border border-sl-border bg-sl-neutral px-3.5 font-sl-body text-sl-label text-sl-on-surface"
            >
              <option value="instagram">Instagram</option>
              <option value="facebook">Facebook</option>
            </select>
            <select
              value={templateCode}
              onChange={(e) => setTemplateCode(e.target.value)}
              aria-label="Template poster jadwal"
              className="min-h-[44px] rounded-full border border-sl-border bg-sl-neutral px-3.5 font-sl-body text-sl-label text-sl-on-surface"
            >
              <option value="">Template bawaan</option>
              {templates.map((tpl) => (
                <option key={tpl.id} value={tpl.code}>
                  {tpl.name}
                </option>
              ))}
            </select>
            <button disabled={busy} onClick={generate} className={dashBtnDark}>
              Buat jadwal 7 hari
            </button>
          </div>
        }
      >
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setFilter(item)}
              className={`rounded-full px-3.5 py-1.5 min-h-[36px] font-sl-body text-sl-label font-semibold capitalize transition-colors cursor-pointer ${
                filter === item
                  ? 'bg-sl-primary text-sl-on-primary'
                  : 'bg-sl-neutral text-sl-muted border border-sl-border hover:text-sl-on-surface'
              }`}
            >
              {item}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-sl-label">
          <p className="font-sl-body text-sl-muted">
            {ordered.length} konten ditampilkan. Validasi: caption wajib, jam HH:MM, minimal 1 gambar.
          </p>
          {quota && (
            <p className="font-sl-body font-semibold text-sl-agent">
              Sisa kuota AI: {quota.ai_left} dari {quota.ai_quota} generate bulan ini (mode {quota.ai_mode})
            </p>
          )}
        </div>

        {ordered.length === 0 ? (
          <p className="rounded-sl-md border border-dashed border-sl-border p-6 text-center font-sl-body text-sl-body text-sl-muted">
            Belum ada konten untuk filter ini.
          </p>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2">
            {ordered.map((post) => (
              <li
                key={post.id}
                className="flex flex-col justify-between gap-3 rounded-sl-lg border border-sl-border bg-sl-neutral/35 p-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-sl-number text-sl-label font-semibold text-sl-muted">
                      {post.day_index ? `Hari ${post.day_index} · ${post.post_time}` : `Ide baru · ${post.post_time}`} · #{post.id} · {post.platform}
                    </span>
                    <DashStatusBadge status={post.status} />
                  </div>

                  {post.poster_url && (
                    <button
                      type="button"
                      onClick={() => setPreview(post)}
                      aria-label={`Perbesar poster hari ${post.day_index}`}
                      className="block w-full overflow-hidden rounded-sl-md border border-sl-border cursor-zoom-in"
                    >
                      <img
                        src={post.poster_url}
                        alt={`Poster ${post.hook}`}
                        className="aspect-square w-full object-cover"
                        loading="lazy"
                      />
                    </button>
                  )}

                  <p className="font-sl-display text-sl-title font-bold text-sl-on-surface">{post.hook}</p>
                  <p className="font-sl-body text-sl-body text-sl-muted">{post.caption}</p>
                  {post.hashtags && <p className="font-sl-body text-sl-label text-sl-agent">{post.hashtags}</p>}
                  {post.show_on_directory && (
                    <p className="font-sl-body text-sl-label font-semibold text-sl-success">
                      Tampil di direktori publik
                    </p>
                  )}
                  {post.error_message && (
                    <p className="font-sl-body text-sl-label text-sl-error">{post.error_message}</p>
                  )}
                </div>

                {editing?.id === post.id ? (
                  <form onSubmit={saveEdit} className="space-y-2.5 pt-2 border-t border-sl-border">
                    <input
                      value={editing.hook ?? ''}
                      onChange={(e) => setEditing({ ...editing, hook: e.target.value })}
                      placeholder="Hook"
                      className={dashInput}
                    />
                    <textarea
                      value={editing.caption ?? ''}
                      onChange={(e) => setEditing({ ...editing, caption: e.target.value })}
                      rows={3}
                      placeholder="Caption"
                      className={dashInput}
                    />
                    <input
                      value={editing.hashtags ?? ''}
                      onChange={(e) => setEditing({ ...editing, hashtags: e.target.value })}
                      placeholder="#hashtag"
                      className={dashInput}
                    />
                    <div className="grid gap-2 sm:grid-cols-2">
                      <input
                        value={editing.post_time ?? ''}
                        onChange={(e) => setEditing({ ...editing, post_time: e.target.value })}
                        placeholder="11:30"
                        className={dashInput}
                      />
                      <input
                        value={editing.visual_text ?? ''}
                        onChange={(e) => setEditing({ ...editing, visual_text: e.target.value })}
                        placeholder="Sub-headline poster"
                        className={dashInput}
                      />
                    </div>
                    <label className="flex items-center gap-2 font-sl-body text-sl-body min-h-[44px]">
                      <input
                        type="checkbox"
                        checked={Boolean(editing.show_on_directory)}
                        onChange={(e) => setEditing({ ...editing, show_on_directory: e.target.checked })}
                        className="h-4 w-4 accent-sl-primary"
                      />
                      Tampil di direktori publik
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <button disabled={busy} className={dashBtnPrimary}>
                        Simpan
                      </button>
                      <button type="button" onClick={() => setEditing(null)} className={dashBtnGhost}>
                        Batal
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-sl-border/80">
                    {post.status !== 'posted' && post.status !== 'archived' && (
                      <button disabled={busy} onClick={() => setEditing({ ...post })} className={dashBtnGhost}>
                        Edit
                      </button>
                    )}
                    {post.status !== 'posted' && post.status !== 'archived' && (
                      <button
                        disabled={busy}
                        onClick={() => action(post, 'regenerate', 'Regenerate slot')}
                        className={dashBtnGhost}
                      >
                        Regenerate 1 Slot
                      </button>
                    )}
                    {post.status === 'draft' && (
                      <button disabled={busy} onClick={() => action(post, 'approve', 'Approve')} className={dashBtnPrimary}>
                        Approve
                      </button>
                    )}
                    {post.status === 'approved' && (
                      <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                        <input
                          type="datetime-local"
                          aria-label={`Tanggal dan jam jadwal post #${post.id}`}
                          value={scheduleAt[post.id] ?? defaultSchedule(post)}
                          onChange={(e) => setScheduleAt({ ...scheduleAt, [post.id]: e.target.value })}
                          className={dashInput}
                        />
                        <button
                          type="button"
                          disabled={busy || !(scheduleAt[post.id] ?? defaultSchedule(post))}
                          onClick={() => schedulePost(post)}
                          className={dashBtnDark}
                        >
                          Schedule
                        </button>
                      </div>
                    )}
                    {['approved', 'scheduled', 'failed'].includes(post.status) && (
                      <button
                        disabled={busy}
                        onClick={() => action(post, 'publish', 'Publish now')}
                        className={dashBtnPrimary}
                      >
                        Publish Now (Mock)
                      </button>
                    )}
                    {post.status !== 'posted' && post.status !== 'archived' && (
                      <button disabled={busy} onClick={() => setPendingArchive(post)} className={dashBtnDanger}>
                        Reject/Archive
                      </button>
                    )}
                    <button type="button" onClick={() => openLogs(post)} className={dashBtnGhost}>
                      Riwayat
                    </button>
                    {post.status === 'scheduled' && (
                      <span className="self-center font-sl-body text-sl-label text-sl-muted">Menunggu worker…</span>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </DashPanel>

      {preview && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setPreview(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-sl-night/75 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-sl-lg border border-sl-border bg-sl-surface p-5 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-sl-display text-sl-title font-bold text-sl-on-surface">Detail Poster #{preview.id}</h3>
              <button
                type="button"
                onClick={() => setPreview(null)}
                aria-label="Tutup preview"
                className="grid h-9 w-9 place-items-center rounded-full hover:bg-sl-neutral cursor-pointer"
              >
                <IconClose className="w-5 h-5" />
              </button>
            </div>
            <img
              src={preview.poster_url}
              alt={`Poster detail ${preview.id}`}
              className="mx-auto max-h-[68vh] w-full rounded-sl-md border border-sl-border object-contain"
            />
            <p className="font-sl-body text-sl-label text-sl-muted">
              {preview.day_index ? `Hari ${preview.day_index} · ${preview.post_time} · ${preview.content_type}` : preview.platform}
            </p>
          </div>
        </div>
      )}

      {logsTarget && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setLogsTarget(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-sl-night/70 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-sl-lg border border-sl-border bg-sl-surface p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-sl-display text-sl-title font-bold text-sl-on-surface">
                Riwayat Keputusan #{logsTarget.id}
              </h3>
              <button
                type="button"
                onClick={() => setLogsTarget(null)}
                aria-label="Tutup riwayat"
                className="grid h-9 w-9 place-items-center rounded-full hover:bg-sl-neutral cursor-pointer"
              >
                <IconClose className="w-5 h-5" />
              </button>
            </div>

            {logsLoading ? (
              <DashSpinner label="Memuat riwayat…" />
            ) : logs.length === 0 ? (
              <p className="font-sl-body text-sl-body text-sl-muted">Belum ada catatan perubahan status.</p>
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
        open={Boolean(pendingArchive)}
        title={`Arsipkan konten #${pendingArchive?.id ?? ''}?`}
        message="Konten akan berstatus archived dan hilang dari direktori publik."
        confirmLabel="Arsipkan"
        danger
        busy={busy}
        onCancel={() => setPendingArchive(null)}
        onConfirm={() => rejectPost(pendingArchive)}
      />
    </div>
  )
}

export default Calendar
