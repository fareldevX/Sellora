import { useCallback, useEffect, useState } from 'react'
import { api } from '../../lib/api.js'
import { Note, Panel, StatusBadge } from './shared.jsx'
import { btnPrimary, input } from '../../lib/ui.js'

function Posters() {
  const [posts, setPosts] = useState([])
  const [templates, setTemplates] = useState([])
  const [selected, setSelected] = useState(null)
  const [form, setForm] = useState({ template_code: '', badge: '', headline: '' })
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => api('/api/v1/admin/posts'), [])

  useEffect(() => {
    let alive = true
    Promise.all([load(), api('/api/v1/templates')])
      .then(([items, tpl]) => {
        if (!alive) return
        setPosts(items)
        setTemplates(tpl)
      })
      .catch((err) => alive && setNote(err.message))
    return () => {
      alive = false
    }
  }, [load])

  function pick(post) {
    setSelected(post)
    setForm({ template_code: '', badge: post.content_type ?? '', headline: post.visual_text ?? '' })
  }

  async function render(event) {
    event.preventDefault()
    setBusy(true)
    setNote('')
    try {
      const updated = await api(`/api/v1/admin/posts/${selected.id}/render`, {
        method: 'POST',
        body: JSON.stringify(form),
      })
      setPosts(await load())
      setSelected(updated)
      setNote(`Poster #${updated.id} dirender ulang`)
    } catch (err) {
      setNote(`Render gagal: ${err.message}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Note text={note} />

      <Panel title="Pilih konten untuk poster">
        <ul className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {posts.map((post) => (
            <li key={post.id}>
              <button
                type="button"
                onClick={() => pick(post)}
                className={`w-full space-y-1 rounded-xl border p-2 text-left ${selected?.id === post.id ? 'border-violet-500 bg-violet-50' : 'border-slate-200'}`}
              >
                {post.poster_url && <img src={post.poster_url} alt={`Poster ${post.id}`} className="aspect-square w-full rounded-lg object-cover" />}
                <p className="truncate text-xs font-semibold text-slate-900">#{post.id} {post.hook}</p>
                <StatusBadge status={post.status} />
              </button>
            </li>
          ))}
        </ul>
      </Panel>

      {selected && (
        <Panel title={`Editor poster #${selected.id}`}>
          <img src={selected.poster_url} alt={`Preview poster ${selected.id}`} className="mx-auto max-h-[60vh] w-full rounded-lg border border-slate-200 object-contain" />
          <form onSubmit={render} className="grid gap-2 sm:grid-cols-3">
            <label className="text-xs text-slate-600">
              Template overlay
              <select value={form.template_code} onChange={(e) => setForm({ ...form, template_code: e.target.value })} className={`mt-1 ${input}`}>
                <option value="">(pertahankan template sekarang)</option>
                {templates.map((tpl) => (
                  <option key={tpl.id} value={tpl.code}>
                    {tpl.code} · {tpl.layout}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs text-slate-600">
              Badge promo
              <input value={form.badge} onChange={(e) => setForm({ ...form, badge: e.target.value })} placeholder="PROMO" className={`mt-1 ${input}`} />
            </label>
            <label className="text-xs text-slate-600">
              Teks utama poster
              <input value={form.headline} onChange={(e) => setForm({ ...form, headline: e.target.value })} className={`mt-1 ${input}`} />
            </label>
            <div className="sm:col-span-3">
              <button disabled={busy} className={btnPrimary}>
                Render ulang poster
              </button>
            </div>
          </form>
          <p className="text-xs text-slate-500">
            Poster memakai foto asli produk dari halaman Menu + template overlay. Posisi teks mengikuti layout template.
          </p>
        </Panel>
      )}
    </>
  )
}

export default Posters
