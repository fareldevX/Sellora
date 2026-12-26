import { useCallback, useEffect, useState } from 'react'
import { api } from '../../lib/api.js'
import { toast } from '../../lib/toast.js'
import { Note, Panel, Spinner, StatusBadge } from './shared.jsx'
import { btnDark, btnGhost, btnPrimary, input } from '../../lib/ui.js'

// 3 template desain baru (Tahap 6).
const STUDIO_TEMPLATES = [
  { code: 'minimal-clean', name: 'Minimal Clean', hint: '1:1 · latar putih' },
  { code: 'bold-promo', name: 'Bold Promo', hint: '4:5 · foto penuh' },
  { code: 'warm-culinary', name: 'Warm Culinary', hint: '4:5 · bingkai hangat' },
]

const STUDIO_FORM = { product_id: '', template_code: 'bold-promo', badge: '', headline: '', subheadline: '', caption: '', post_time: '11:30' }

function Posters() {
  const [posts, setPosts] = useState([])
  const [templates, setTemplates] = useState([])
  const [products, setProducts] = useState([])
  const [selected, setSelected] = useState(null)
  const [form, setForm] = useState({ template_code: '', badge: '', headline: '', subheadline: '' })
  const [studio, setStudio] = useState(STUDIO_FORM)
  const [preview, setPreview] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => api('/api/v1/admin/posts'), [])

  useEffect(() => {
    let alive = true
    Promise.all([load(), api('/api/v1/templates'), api('/api/v1/admin/products')])
      .then(([items, tpl, menus]) => {
        if (!alive) return
        setPosts(items)
        setTemplates(tpl)
        setProducts(menus)
      })
      .catch((err) => alive && setNote(err.message))
    return () => {
      alive = false
    }
  }, [load])

  function pick(post) {
    setSelected(post)
    setForm({
      template_code: '',
      badge: post.badge_text ?? '',
      headline: post.hook ?? '',
      subheadline: post.visual_text ?? '',
    })
  }

  function pickProduct(id) {
    const product = products.find((item) => String(item.id) === String(id))
    setStudio({
      ...studio,
      product_id: Number(id),
      headline: product?.name ?? '',
      subheadline: product?.price ? `Rp${Number(product.price).toLocaleString('id-ID')}` : '',
    })
  }

  async function renderStudio(event) {
    event.preventDefault()
    if (!studio.product_id) {
      toast('Pilih menu dulu', 'error')
      return
    }
    setBusy(true)
    setPreview('')
    try {
      const res = await api('/api/v1/admin/posters/preview', { method: 'POST', body: JSON.stringify(studio) })
      setPreview(res.url)
      toast(`Poster ${studio.template_code} dirender`, 'success')
    } catch (err) {
      toast(`Render gagal: ${err.message}`, 'error')
    } finally {
      setBusy(false)
    }
  }

  async function saveStudio() {
    if (!studio.product_id) {
      toast('Pilih menu dulu', 'error')
      return
    }
    setBusy(true)
    try {
      const post = await api('/api/v1/admin/posts', {
        method: 'POST',
        body: JSON.stringify({ ...studio, content_type: 'PROMO', badge_text: studio.badge }),
      })
      setPosts(await load())
      setSelected(post)
      toast(`Masuk jadwal sebagai draft #${post.id}`, 'success')
    } catch (err) {
      toast(`Simpan gagal: ${err.message}`, 'error')
    } finally {
      setBusy(false)
    }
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
      toast(`Poster #${updated.id} dirender ulang`, 'success')
    } catch (err) {
      toast(`Render gagal: ${err.message}`, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Note text={note} />

      <Panel title="Studio poster (uji cepat)">
        <div className="grid gap-4 lg:grid-cols-2">
          <form onSubmit={renderStudio} className="space-y-2">
            <label className="block text-xs text-slate-600">
              Pilih menu (foto asli produk)
              <select value={studio.product_id} onChange={(e) => pickProduct(e.target.value)} className={`mt-1 ${input}`}>
                <option value="">— pilih menu —</option>
                {products.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} · {item.photo_path ? 'berfoto' : 'tanpa foto'}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid gap-2">
              <p className="text-xs text-slate-600">Template desain</p>
              <div className="flex flex-wrap gap-2">
                {STUDIO_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.code}
                    type="button"
                    onClick={() => setStudio({ ...studio, template_code: tpl.code })}
                    className={`rounded-lg border px-3 py-1.5 text-left text-xs ${
                      studio.template_code === tpl.code ? 'border-violet-500 bg-violet-50 text-violet-800' : 'border-slate-300 text-slate-700'
                    }`}
                  >
                    <span className="block font-semibold">{tpl.name}</span>
                    <span className="text-[11px] text-slate-500">{tpl.hint}</span>
                  </button>
                ))}
              </div>
            </div>

            <label className="block text-xs text-slate-600">
              Headline (maks 8 kata)
              <input value={studio.headline} onChange={(e) => setStudio({ ...studio, headline: e.target.value })} maxLength={60} className={`mt-1 ${input}`} />
            </label>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="block text-xs text-slate-600">
                Sub-headline / harga
                <input value={studio.subheadline} onChange={(e) => setStudio({ ...studio, subheadline: e.target.value })} className={`mt-1 ${input}`} />
              </label>
              <label className="block text-xs text-slate-600">
                Badge promo
                <input value={studio.badge} onChange={(e) => setStudio({ ...studio, badge: e.target.value })} placeholder="Best Seller" className={`mt-1 ${input}`} />
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button disabled={busy} className={btnDark}>
                Render Poster
              </button>
              {preview && (
                <a href={preview} target="_blank" rel="noreferrer" className={btnGhost}>
                  Buka / unduh PNG
                </a>
              )}
              {preview && (
                <button type="button" disabled={busy} onClick={saveStudio} className={btnPrimary}>
                  Simpan ke jadwal konten
                </button>
              )}
              {busy && <Spinner label="Merender poster…" />}
            </div>
          </form>

          <div className="flex min-h-[220px] items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3">
            {preview ? (
              <img src={preview} alt="Preview poster hasil render" className="max-h-[60vh] w-full rounded-lg object-contain" />
            ) : (
              <p className="text-xs text-slate-500">Pilih menu → edit headline → pilih template → Render Poster.</p>
            )}
          </div>
        </div>
      </Panel>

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
          <form onSubmit={render} className="grid gap-2 sm:grid-cols-2">
            <label className="text-xs text-slate-600">
              Template desain
              <select value={form.template_code} onChange={(e) => setForm({ ...form, template_code: e.target.value })} className={`mt-1 ${input}`}>
                <option value="">(pertahankan template sekarang)</option>
                {templates.map((tpl) => (
                  <option key={tpl.id} value={tpl.code}>
                    {tpl.name} · {tpl.code}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs text-slate-600">
              Badge promo
              <input value={form.badge} onChange={(e) => setForm({ ...form, badge: e.target.value })} placeholder="PROMO" className={`mt-1 ${input}`} />
            </label>
            <label className="text-xs text-slate-600">
              Hook headline
              <input value={form.headline} onChange={(e) => setForm({ ...form, headline: e.target.value })} className={`mt-1 ${input}`} />
            </label>
            <label className="text-xs text-slate-600">
              Sub-headline
              <input value={form.subheadline} onChange={(e) => setForm({ ...form, subheadline: e.target.value })} className={`mt-1 ${input}`} />
            </label>
            <div className="sm:col-span-2">
              <button disabled={busy} className={btnPrimary}>
                Render ulang poster
              </button>
            </div>
          </form>
          <p className="text-xs text-slate-500">
            Poster memakai foto asli produk + overlay brand color toko. Ganti template di sini untuk lihat gaya lain.
          </p>
        </Panel>
      )}
    </>
  )
}

export default Posters
