import { useCallback, useEffect, useState } from 'react'
import { api } from '../../lib/api.js'
import { toast } from '../../lib/toast.js'
import { Link } from '../router.jsx'
import {
  DashNote,
  DashPanel,
  DashSpinner,
  DashStatusBadge,
  dashBtnDark,
  dashBtnGhost,
  dashBtnPrimary,
  dashInput,
} from './ui/DashPrimitives.jsx'

const STUDIO_TEMPLATES = [
  { code: 'minimal-clean', name: 'Minimal Clean', hint: '1:1 · latar putih' },
  { code: 'bold-promo', name: 'Bold Promo', hint: '4:5 · foto penuh' },
  { code: 'warm-culinary', name: 'Warm Culinary', hint: '4:5 · bingkai hangat' },
]

const STUDIO_FORM = {
  product_id: '',
  template_code: 'bold-promo',
  badge: '',
  headline: '',
  subheadline: '',
  caption: '',
  post_time: '11:30',
}

function Posters({ preselectedProductId }) {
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
        if (preselectedProductId) {
          const matched = menus.find((m) => String(m.id) === String(preselectedProductId))
          if (matched) {
            setStudio((curr) => ({
              ...curr,
              product_id: Number(matched.id),
              headline: matched.name ?? '',
              subheadline: matched.price ? `Rp${Number(matched.price).toLocaleString('id-ID')}` : '',
              badge: 'Rekomendasi',
            }))
          }
        }
      })
      .catch((err) => alive && setNote(err.message))
    return () => {
      alive = false
    }
  }, [load, preselectedProductId])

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
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap gap-2">
        <Link
          href="/dashboard/calendar"
          className="rounded-full px-4 py-2 min-h-[44px] inline-flex items-center font-sl-body text-sl-label font-semibold bg-sl-surface text-sl-muted border border-sl-border hover:text-sl-on-surface"
        >
          Kalender Konten
        </Link>
        <Link
          href="/dashboard/posters"
          className="rounded-full px-4 py-2 min-h-[44px] inline-flex items-center font-sl-body text-sl-label font-semibold bg-sl-dawn/70 text-sl-on-surface border border-sl-primary/40"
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

      <DashPanel title="Studio Poster (Uji Cepat)" subtitle="Pilih foto menu, edit headline, dan render poster 4:5 atau 1:1.">
        <div className="grid gap-5 lg:grid-cols-2">
          <form onSubmit={renderStudio} className="space-y-3">
            <label className="block font-sl-body text-sl-label text-sl-muted">
              Pilih menu (foto asli produk)
              <select value={studio.product_id} onChange={(e) => pickProduct(e.target.value)} className={`mt-1.5 ${dashInput}`}>
                <option value="">— pilih menu —</option>
                {products.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} · {item.photo_path ? 'berfoto' : 'tanpa foto'}
                  </option>
                ))}
              </select>
            </label>

            <div>
              <p className="font-sl-body text-sl-label text-sl-muted mb-1.5">Template desain</p>
              <div className="flex flex-wrap gap-2">
                {STUDIO_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.code}
                    type="button"
                    onClick={() => setStudio({ ...studio, template_code: tpl.code })}
                    className={`rounded-sl-md border px-3.5 py-2 text-left min-h-[44px] cursor-pointer transition-colors ${
                      studio.template_code === tpl.code
                        ? 'border-sl-primary bg-sl-dawn/60 text-sl-on-surface'
                        : 'border-sl-border bg-sl-surface text-sl-muted hover:text-sl-on-surface'
                    }`}
                  >
                    <span className="block font-sl-body text-sl-label font-bold">{tpl.name}</span>
                    <span className="text-[11px] opacity-80">{tpl.hint}</span>
                  </button>
                ))}
              </div>
            </div>

            <label className="block font-sl-body text-sl-label text-sl-muted">
              Headline (maks 8 kata)
              <input
                value={studio.headline}
                onChange={(e) => setStudio({ ...studio, headline: e.target.value })}
                maxLength={60}
                className={`mt-1.5 ${dashInput}`}
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block font-sl-body text-sl-label text-sl-muted">
                Sub-headline / harga
                <input
                  value={studio.subheadline}
                  onChange={(e) => setStudio({ ...studio, subheadline: e.target.value })}
                  className={`mt-1.5 ${dashInput}`}
                />
              </label>
              <label className="block font-sl-body text-sl-label text-sl-muted">
                Badge promo
                <input
                  value={studio.badge}
                  onChange={(e) => setStudio({ ...studio, badge: e.target.value })}
                  placeholder="Best Seller"
                  className={`mt-1.5 ${dashInput}`}
                />
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button disabled={busy} className={dashBtnDark}>
                Render Poster
              </button>
              {preview && (
                <a href={preview} target="_blank" rel="noreferrer" className={dashBtnGhost}>
                  Buka / unduh PNG
                </a>
              )}
              {preview && (
                <button type="button" disabled={busy} onClick={saveStudio} className={dashBtnPrimary}>
                  Simpan ke jadwal konten
                </button>
              )}
              {busy && <DashSpinner label="Merender poster…" />}
            </div>
          </form>

          <div className="flex min-h-[240px] items-center justify-center rounded-sl-lg border border-dashed border-sl-border bg-sl-neutral/70 p-4">
            {preview ? (
              <img src={preview} alt="Preview poster hasil render" className="max-h-[60vh] w-full rounded-sl-md object-contain" />
            ) : (
              <p className="font-sl-body text-sl-label text-sl-muted text-center">
                Pilih menu → edit headline → pilih template → Render Poster.
              </p>
            )}
          </div>
        </div>
      </DashPanel>

      <DashPanel title="Pilih Konten untuk Poster">
        <ul className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {posts.map((post) => (
            <li key={post.id}>
              <button
                type="button"
                onClick={() => pick(post)}
                className={`w-full space-y-2 rounded-sl-md border p-2.5 text-left cursor-pointer transition-colors ${
                  selected?.id === post.id
                    ? 'border-sl-primary bg-sl-dawn/45'
                    : 'border-sl-border bg-sl-surface hover:border-sl-primary/50'
                }`}
              >
                {post.poster_url && (
                  <img src={post.poster_url} alt={`Poster ${post.id}`} className="aspect-square w-full rounded-sl-sm object-cover" />
                )}
                <p className="truncate font-sl-body text-sl-label font-semibold text-sl-on-surface">
                  #{post.id} {post.hook}
                </p>
                <DashStatusBadge status={post.status} />
              </button>
            </li>
          ))}
        </ul>
      </DashPanel>

      {selected && (
        <DashPanel title={`Editor Poster #${selected.id}`}>
          <img
            src={selected.poster_url}
            alt={`Preview poster ${selected.id}`}
            className="mx-auto max-h-[60vh] w-full rounded-sl-md border border-sl-border object-contain"
          />
          <form onSubmit={render} className="grid gap-3 sm:grid-cols-2">
            <label className="font-sl-body text-sl-label text-sl-muted">
              Template desain
              <select
                value={form.template_code}
                onChange={(e) => setForm({ ...form, template_code: e.target.value })}
                className={`mt-1.5 ${dashInput}`}
              >
                <option value="">(pertahankan template sekarang)</option>
                {templates.map((tpl) => (
                  <option key={tpl.id} value={tpl.code}>
                    {tpl.name} · {tpl.code}
                  </option>
                ))}
              </select>
            </label>
            <label className="font-sl-body text-sl-label text-sl-muted">
              Badge promo
              <input
                value={form.badge}
                onChange={(e) => setForm({ ...form, badge: e.target.value })}
                placeholder="PROMO"
                className={`mt-1.5 ${dashInput}`}
              />
            </label>
            <label className="font-sl-body text-sl-label text-sl-muted">
              Hook headline
              <input
                value={form.headline}
                onChange={(e) => setForm({ ...form, headline: e.target.value })}
                className={`mt-1.5 ${dashInput}`}
              />
            </label>
            <label className="font-sl-body text-sl-label text-sl-muted">
              Sub-headline
              <input
                value={form.subheadline}
                onChange={(e) => setForm({ ...form, subheadline: e.target.value })}
                className={`mt-1.5 ${dashInput}`}
              />
            </label>
            <div className="sm:col-span-2">
              <button disabled={busy} className={dashBtnPrimary}>
                Render ulang poster
              </button>
            </div>
          </form>
        </DashPanel>
      )}
    </div>
  )
}

export default Posters
