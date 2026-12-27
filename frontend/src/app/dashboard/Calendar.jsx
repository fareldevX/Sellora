import { useCallback, useEffect, useState } from 'react'
import { api } from '../../lib/api.js'
import { toast } from '../../lib/toast.js'
import { Confirm, Note, Panel, Spinner, StatusBadge } from './shared.jsx'
import { btnDark, btnGhost, btnPrimary, input } from '../../lib/ui.js'

const FILTERS = ['all', 'draft', 'approved', 'scheduled', 'publishing', 'posted', 'failed', 'archived']

function Calendar() {
  const [posts, setPosts] = useState([])
  const [quota, setQuota] = useState(null)
  const [filter, setFilter] = useState('all')
  const [editing, setEditing] = useState(null)
  const [preview, setPreview] = useState(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [pendingArchive, setPendingArchive] = useState(null)

  const load = useCallback(() => api('/api/v1/admin/posts'), [])

  useEffect(() => {
    let alive = true
    Promise.all([load(), api('/api/v1/admin/overview')])
      .then(([items, overview]) => {
        if (!alive) return
        setPosts(items)
        setQuota(overview)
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
      api('/api/v1/admin/overview')
        .then(setQuota)
        .catch(() => {})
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

  const generate = () =>
    run('Buat jadwal 7 hari', () => api('/api/v1/admin/schedule', { method: 'POST', body: JSON.stringify({ days: 7 }) }))

  const rejectPost = async (post) => {
    await action(post, 'reject', 'Reject', { note: 'ditolak dari dashboard' })
    setPendingArchive(null)
  }

  const visible = filter === 'all' ? posts : posts.filter((post) => post.status === filter)
  const ordered = [...visible].sort((a, b) => (a.day_index || 99) - (b.day_index || 99) || a.id - b.id)

  return (
    <>
      <Note text={note} />
      {busy && <Spinner label="Menghubungi AI / menyimpan…" />}

      <Panel
        title="Kalender konten 7 hari"
        action={
          <button disabled={busy} onClick={generate} className={btnDark}>
            Buat jadwal 7 hari
          </button>
        }
      >
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((item) => (
            <button
              key={item}
              onClick={() => setFilter(item)}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                filter === item ? 'bg-violet-600 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              {item}
            </button>
          ))}
        </div>
        <p className="text-xs text-slate-500">
          {ordered.length} konten ditampilkan. Validasi: caption wajib, jam HH:MM, minimal 1 gambar.
        </p>
        {quota && (
          <p className="text-xs font-semibold text-violet-700">
            Sisa kuota AI: {quota.ai_left} dari {quota.ai_quota} generate bulan ini (mode {quota.ai_mode})
          </p>
        )}

        {ordered.length === 0 && <p className="text-sm text-slate-500">Belum ada konten untuk filter ini.</p>}

        <ul className="grid gap-4 md:grid-cols-2">
          {ordered.map((post) => (
            <li key={post.id} className="space-y-2 rounded-xl border border-slate-200 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {post.day_index ? `Hari ${post.day_index} · ${post.post_time}` : 'Ide baru · ' + post.post_time} · #{post.id}
                </span>
                <StatusBadge status={post.status} />
              </div>

              {post.poster_url && (
                <button type="button" onClick={() => setPreview(post)} aria-label={`Perbesar poster hari ${post.day_index}`} className="block w-full">
                  <img src={post.poster_url} alt={`Poster ${post.hook}`} className="aspect-square w-full rounded-lg border border-slate-200 object-cover" />
                </button>
              )}

              <p className="text-sm font-semibold text-slate-900">{post.hook}</p>
              <p className="text-sm text-slate-600">{post.caption}</p>
              <p className="text-xs text-violet-600">{post.hashtags}</p>
              {post.show_on_directory && <p className="text-xs font-semibold text-emerald-700">tampil di direktori publik</p>}
              {post.error_message && <p className="text-xs text-rose-600">{post.error_message}</p>}
              {(post.attempts > 0 || post.next_retry_at || post.posted_at) && (
                <p className="text-xs text-slate-500">
                  {post.attempts > 0 && `percobaan ${post.attempts}/${post.max_retries || 3}`}
                  {post.next_retry_at && ` · coba lagi ${post.next_retry_at}`}
                  {post.posted_at && ` · tayang ${post.posted_at}`}
                  {post.remote_post_id && ` · id ${post.remote_post_id}`}
                </p>
              )}

              {editing?.id === post.id ? (
                <form onSubmit={saveEdit} className="space-y-2">
                  <input value={editing.hook ?? ''} onChange={(e) => setEditing({ ...editing, hook: e.target.value })} placeholder="Hook" className={input} />
                  <textarea value={editing.caption ?? ''} onChange={(e) => setEditing({ ...editing, caption: e.target.value })} rows={3} placeholder="Caption" className={input} />
                  <input value={editing.hashtags ?? ''} onChange={(e) => setEditing({ ...editing, hashtags: e.target.value })} placeholder="#hashtag" className={input} />
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input value={editing.post_time ?? ''} onChange={(e) => setEditing({ ...editing, post_time: e.target.value })} placeholder="11:30" className={input} />
                    <input value={editing.visual_text ?? ''} onChange={(e) => setEditing({ ...editing, visual_text: e.target.value })} placeholder="Sub-headline poster" className={input} />
                  </div>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={Boolean(editing.show_on_directory)} onChange={(e) => setEditing({ ...editing, show_on_directory: e.target.checked })} />
                    Tampil di direktori publik
                  </label>
                  <div className="flex gap-2">
                    <button disabled={busy} className={btnPrimary}>
                      Simpan
                    </button>
                    <button type="button" onClick={() => setEditing(null)} className={btnGhost}>
                      Batal
                    </button>
                  </div>
                </form>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {post.status !== 'posted' && post.status !== 'archived' && (
                    <button disabled={busy} onClick={() => setEditing({ ...post })} className={btnGhost}>
                      Edit
                    </button>
                  )}
                  {post.status !== 'posted' && post.status !== 'archived' && (
                    <button disabled={busy} onClick={() => action(post, 'regenerate', 'Regenerate slot')} className={btnGhost}>
                      Regenerate 1 Slot
                    </button>
                  )}
                  {post.status === 'draft' && (
                    <button disabled={busy} onClick={() => action(post, 'approve', 'Approve')} className={btnPrimary}>
                      Approve
                    </button>
                  )}
                  {post.status === 'approved' && (
                    <button disabled={busy} onClick={() => action(post, 'schedule', 'Schedule')} className={btnDark}>
                      Schedule
                    </button>
                  )}
                  {['approved', 'scheduled'].includes(post.status) && (
                    <button disabled={busy} onClick={() => action(post, 'publish', 'Publish now')} className={btnPrimary}>
                      Publish Now (Mock/Test)
                    </button>
                  )}
                  {post.status === 'failed' && (
                    <button disabled={busy} onClick={() => action(post, 'retry', 'Retry')} className={btnPrimary}>
                      Retry
                    </button>
                  )}
                  {post.status !== 'posted' && post.status !== 'archived' && (
                    <button disabled={busy} onClick={() => setPendingArchive(post)} className="rounded-lg border border-rose-300 px-3 py-1.5 text-sm font-semibold text-rose-700 disabled:opacity-50">
                      Reject/Archive
                    </button>
                  )}
                  {post.status === 'scheduled' && <span className="self-center text-xs text-slate-500">Menunggu worker…</span>}
                </div>
              )}
            </li>
          ))}
        </ul>
      </Panel>

      {preview && (
        <Panel
          title={`Detail poster #${preview.id}`}
          action={
            <button onClick={() => setPreview(null)} className="text-sm text-violet-700 underline">
              tutup
            </button>
          }
        >
          <img src={preview.poster_url} alt={`Poster detail ${preview.id}`} className="mx-auto max-h-[80vh] w-full rounded-lg border border-slate-200 object-contain" />
          <p className="text-xs text-slate-600">
            {preview.day_index ? `Hari ${preview.day_index} · ${preview.post_time} · ${preview.content_type}` : preview.platform}
          </p>
        </Panel>
      )}
      <Confirm
        open={Boolean(pendingArchive)}
        title={`Arsipkan konten #${pendingArchive?.id ?? ''}?`}
        message="Konten akan berstatus archived dan hilang dari direktori publik."
        confirmLabel="Arsipkan"
        danger
        busy={busy}
        onCancel={() => setPendingArchive(null)}
        onConfirm={() => rejectPost(pendingArchive)}
      />
    </>
  )
}

export default Calendar
