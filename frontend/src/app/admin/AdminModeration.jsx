import { useEffect, useState } from 'react'
import { api } from '../../lib/api.js'
import { toast } from '../../lib/toast.js'
import { Panel, Spinner } from '../dashboard/shared.jsx'

function AdminModeration() {
  const [posts, setPosts] = useState([])
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)

  async function load() {
    setPosts(await api('/api/v1/super/posts?limit=30'))
  }

  useEffect(() => {
    let alive = true
    api('/api/v1/super/posts?limit=30')
      .then((items) => alive && setPosts(items))
      .catch((err) => alive && toast(err.message, 'error'))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [])

  async function hide(post) {
    setBusy(true)
    try {
      await api(`/api/v1/super/posts/${post.id}/hide`, { method: 'POST', body: JSON.stringify({ note: 'moderasi admin' }) })
      toast(`Konten #${post.id} disembunyikan dari direktori`, 'success')
      await load()
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Panel title="Moderasi konten tayang">
      <p className="text-xs text-slate-500">Daftar postingan berstatus POSTED terbaru. Konten yang ditandai tampil di direktori bisa disembunyikan.</p>
      {loading && <Spinner label="Memuat konten…" />}
      {!loading && posts.length === 0 && <p className="text-sm text-slate-500">Belum ada konten tayang.</p>}
      <ul className="space-y-3">
        {posts.map((post) => (
          <li key={post.id} className="flex flex-col gap-2 rounded-xl border border-slate-200 p-3 sm:flex-row">
            {post.poster_url && <img src={post.poster_url} alt={post.hook} className="h-24 w-24 shrink-0 rounded-lg object-cover" />}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                #{post.id} · {post.business_name} · {post.content_type || post.platform}
              </p>
              <p className="text-sm font-semibold text-slate-900">{post.hook}</p>
              <p className="line-clamp-2 text-sm text-slate-600">{post.caption}</p>
              <p className="text-xs text-slate-500">
                {post.hidden_from_directory
                  ? 'disembunyikan dari direktori'
                  : post.show_on_directory
                    ? 'ditandai tampil di direktori'
                    : 'tayang di direktori publik'}
              </p>
            </div>
            {!post.hidden_from_directory && (
              <button
                disabled={busy}
                onClick={() => hide(post)}
                className="self-start rounded-lg border border-rose-300 px-3 py-1.5 text-sm font-semibold text-rose-700 disabled:opacity-50"
              >
                Hide from Directory
              </button>
            )}
          </li>
        ))}
      </ul>
    </Panel>
  )
}

export default AdminModeration
