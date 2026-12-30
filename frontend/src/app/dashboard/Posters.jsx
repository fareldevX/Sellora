import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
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
  DashConfirm
} from './ui/DashPrimitives.jsx'

const EDITABLE_STATUSES = ['draft', 'approved', 'scheduled', 'failed']
const STATUS_FILTERS = [
  { value: 'all', label: 'Semua status' },
  { value: 'draft', label: 'Draf' },
  { value: 'approved', label: 'Disetujui' },
  { value: 'scheduled', label: 'Terjadwal' },
  { value: 'failed', label: 'Gagal' },
]
const EDITABLE_PAGE_SIZE = 8

const STUDIO_FORM = {
  product_id: '',
  template_code: '',
  badge: '',
  headline: '',
  subheadline: '',
  caption: '',
  post_time: '11:30',
}

// Rasio ini mengikuti dimensi kanvas aktual di backend/internal/render/render.go.
// Template baru yang belum punya kode khusus mengikuti cabang default renderer 1080×1080.
const TEMPLATE_PRESENTATION = {
  'minimal-clean': { ratio: '1:1', dimensions: '1080 × 1080', description: 'Kanvas persegi dengan bidang foto di bagian atas dan teks di bawah.' },
  minimal: { ratio: '1:1', dimensions: '1080 × 1080', description: 'Kanvas persegi dengan bidang foto di bagian atas dan teks di bawah.' },
  'bold-promo': { ratio: '4:5', dimensions: '1080 × 1350', description: 'Foto memenuhi kanvas dengan gradasi gelap dan headline besar.' },
  bold: { ratio: '4:5', dimensions: '1080 × 1350', description: 'Foto memenuhi kanvas dengan gradasi gelap dan headline besar.' },
  'warm-culinary': { ratio: '4:5', dimensions: '1080 × 1350', description: 'Foto inset dengan bingkai krem dan bidang teks warna brand.' },
  warm: { ratio: '4:5', dimensions: '1080 × 1350', description: 'Foto inset dengan bingkai krem dan bidang teks warna brand.' },
  'story-flash': { ratio: '9:16', dimensions: '1080 × 1920', description: 'Kanvas vertikal untuk format story.' },
  story: { ratio: '9:16', dimensions: '1080 × 1920', description: 'Kanvas vertikal untuk format story.' },
  'promo-bold': { ratio: '1:1', dimensions: '1080 × 1080', description: 'Layout kompatibilitas persegi dengan bidang foto dan teks.' },
  'menu-card': { ratio: '1:1', dimensions: '1080 × 1080', description: 'Layout kompatibilitas persegi dengan bidang foto dan teks.' },
}

function templatePresentation(template) {
  return TEMPLATE_PRESENTATION[template.code] ?? {
    ratio: '1:1',
    dimensions: '1080 × 1080',
    description: 'Layout default renderer; template ini belum memiliki deskripsi khusus.',
  }
}

function templateKey(form) {
  return JSON.stringify([form.product_id, form.template_code, form.badge, form.headline, form.subheadline])
}

function posterKey(form) {
  return JSON.stringify([form.template_code, form.badge, form.headline, form.subheadline])
}

function TemplateChoice({ template, selected, onSelect, disabled = false }) {
  const presentation = templatePresentation(template)
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onSelect}
      className={`min-h-[88px] flex-1 rounded-sl-md border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-sl-primary focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${
        selected
          ? 'border-sl-primary bg-sl-dawn/55 text-sl-on-surface ring-1 ring-sl-primary/25'
          : 'border-sl-border bg-sl-surface text-sl-muted hover:border-sl-primary/45 hover:text-sl-on-surface'
      }`}
    >
      <span className="flex items-start justify-between gap-2">
        <span className="font-sl-body text-sl-label font-bold">{template.name}</span>
        {selected && <span className="rounded-full bg-sl-primary/10 px-2 py-0.5 font-sl-body text-[10px] font-bold text-sl-primary">Dipilih</span>}
      </span>
      <span className="mt-1 block font-sl-body text-[11px] font-semibold text-sl-agent">{presentation.ratio} · {presentation.dimensions}</span>
      <span className="mt-1 block font-sl-body text-[11px] leading-relaxed text-sl-muted">{presentation.description}</span>
    </button>
  )
}

function Posters({ preselectedProductId }) {
  const [posts, setPosts] = useState([])
  const [templates, setTemplates] = useState([])
  const [products, setProducts] = useState([])
  const [selected, setSelected] = useState(null)
  const [form, setForm] = useState({ template_code: '', badge: '', headline: '', subheadline: '' })
  const [studio, setStudio] = useState(STUDIO_FORM)
  const [newPreview, setNewPreview] = useState(null)
  const [editorPreview, setEditorPreview] = useState(null)
  const [savedDraft, setSavedDraft] = useState(null)
  const [note, setNote] = useState('')
  const [templateError, setTemplateError] = useState('')
  const [templatesLoading, setTemplatesLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [contentPage, setContentPage] = useState(1)
  const [pendingEditorExit, setPendingEditorExit] = useState(null)
  const editorRef = useRef(null)
  const contentListRef = useRef(null)

  const load = useCallback(() => api('/api/v1/admin/posts'), [])

  useEffect(() => {
    let alive = true
    Promise.allSettled([load(), api('/api/v1/templates'), api('/api/v1/admin/products')])
      .then(([postResult, templateResult, productResult]) => {
        if (!alive) return
        if (postResult.status === 'fulfilled') setPosts(postResult.value ?? [])
        else setNote(`Daftar konten gagal dimuat: ${postResult.reason.message}`)
        if (productResult.status === 'fulfilled') {
          const items = productResult.value ?? []
          setProducts(items)
          if (preselectedProductId) {
            const matched = items.find((item) => String(item.id) === String(preselectedProductId))
            if (matched) setStudio((current) => ({
              ...current,
              product_id: Number(matched.id),
              headline: matched.name ?? '',
              subheadline: matched.price ? `Rp${Number(matched.price).toLocaleString('id-ID')}` : '',
              badge: 'Rekomendasi',
            }))
          }
        } else setNote((current) => current || `Daftar menu gagal dimuat: ${productResult.reason.message}`)

        if (templateResult.status === 'fulfilled') {
          const items = templateResult.value ?? []
          setTemplates(items)
          setTemplateError(items.length ? '' : 'Belum ada template yang tersedia dari server.')
          setStudio((current) => ({
            ...current,
            template_code: items.some((item) => item.code === current.template_code)
              ? current.template_code
              : (items[0]?.code ?? ''),
          }))
        } else setTemplateError(`Template gagal dimuat: ${templateResult.reason.message}`)
        setTemplatesLoading(false)
      })
      .catch((err) => {
        if (alive) setNote(err.message)
      })
    return () => { alive = false }
  }, [load, preselectedProductId])

  const allEditablePosts = useMemo(() => posts
    .filter((post) => EDITABLE_STATUSES.includes(post.status))
    .sort((a, b) => b.id - a.id), [posts])

  const editablePosts = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('id-ID')
    return allEditablePosts
      .filter((post) => statusFilter === 'all' || post.status === statusFilter)
      .filter((post) => !query || String(post.id).includes(query) || (post.hook ?? '').toLocaleLowerCase('id-ID').includes(query))
  }, [allEditablePosts, search, statusFilter])

  const contentPageCount = Math.max(1, Math.ceil(editablePosts.length / EDITABLE_PAGE_SIZE))
  const currentContentPage = Math.min(contentPage, contentPageCount)
  const pageEditablePosts = editablePosts.slice((currentContentPage - 1) * EDITABLE_PAGE_SIZE, currentContentPage * EDITABLE_PAGE_SIZE)

  const studioKey = templateKey(studio)
  const studioPreviewReady = Boolean(newPreview && newPreview.key === studioKey)
  const editorKey = posterKey(form)
  const editorPreviewReady = Boolean(editorPreview && editorPreview.key === editorKey)
  const originalEditorForm = selected ? {
    template_code: templates.find((template) => template.id === selected.template_id)?.code ?? templates[0]?.code ?? '',
    badge: selected.badge_text ?? '',
    headline: selected.hook ?? '',
    subheadline: selected.visual_text ?? '',
  } : null
  const editorFormChanged = Boolean(originalEditorForm && Object.keys(originalEditorForm).some((key) => form[key] !== originalEditorForm[key]))
  const editorHasUnappliedChanges = editorFormChanged || Boolean(editorPreview)
  const selectedProduct = products.find((product) => String(product.id) === String(studio.product_id))
  const automaticHeadline = studio.headline.trim() || selectedProduct?.name?.trim() || ''
  const automaticCaption = automaticHeadline
    ? `${automaticHeadline} — order lewat WhatsApp toko kami.`
    : ''
  const captionToSave = studio.caption.trim() || automaticCaption
  function pick(post) {
    setSelected(post)
    const currentTemplate = templates.find((template) => template.id === post.template_id)
    setForm({
      template_code: currentTemplate?.code ?? templates[0]?.code ?? '',
      badge: post.badge_text ?? '',
      headline: post.hook ?? '',
      subheadline: post.visual_text ?? '',
    })
    setEditorPreview(null)
  }

  function scrollToEditor() {
    window.requestAnimationFrame(() => {
      editorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      editorRef.current?.focus({ preventScroll: true })
    })
  }

  function requestPick(post) {
    if (selected?.id === post.id) {
      scrollToEditor()
      return
    }
    if (selected && editorHasUnappliedChanges) {
      setPendingEditorExit({ type: 'select', post })
      return
    }
    pick(post)
    scrollToEditor()
  }

  function changeContentFilters(nextSearch = search, nextStatus = statusFilter) {
    const query = nextSearch.trim().toLocaleLowerCase('id-ID')
    const selectedStillMatches = selected && allEditablePosts.some((post) =>
      post.id === selected.id &&
      (nextStatus === 'all' || post.status === nextStatus) &&
      (!query || String(post.id).includes(query) || (post.hook ?? '').toLocaleLowerCase('id-ID').includes(query)),
    )
    if (selected && !selectedStillMatches) {
      if (editorHasUnappliedChanges) {
        setPendingEditorExit({ type: 'filters', search: nextSearch, statusFilter: nextStatus })
        return
      }
      setSelected(null)
      setEditorPreview(null)
    }
    setSearch(nextSearch)
    setStatusFilter(nextStatus)
    setContentPage(1)
  }

  function requestCloseEditor() {
    if (editorHasUnappliedChanges) {
      setPendingEditorExit({ type: 'close' })
      return
    }
    setSelected(null)
    setEditorPreview(null)
  }

  function confirmEditorExit() {
    const next = pendingEditorExit
    setPendingEditorExit(null)
    setEditorPreview(null)
    if (next?.type === 'select' && next.post) {
      pick(next.post)
      scrollToEditor()
    } else if (next?.type === 'filters') {
      setSearch(next.search)
      setStatusFilter(next.statusFilter)
      setContentPage(1)
      setSelected(null)
    } else setSelected(null)
  }

  function pickProduct(id) {
    const product = products.find((item) => String(item.id) === String(id))
    setStudio((current) => ({
      ...current,
      product_id: id ? Number(id) : '',
      headline: product?.name ?? '',
      subheadline: product?.price ? `Rp${Number(product.price).toLocaleString('id-ID')}` : '',
    }))
    setNewPreview(null)
    setSavedDraft(null)
  }

  async function renderStudio(event) {
    event.preventDefault()
    if (!studio.product_id || !studio.template_code) {
      toast('Pilih menu dan template sebelum melihat preview.', 'error')
      return
    }
    setBusy('new-preview')
    setNewPreview(null)
    setSavedDraft(null)
    try {
      const result = await api('/api/v1/admin/posters/preview', {
        method: 'POST', body: JSON.stringify(studio),
      })
      setNewPreview({ url: result.url, key: studioKey })
      toast('Preview poster siap ditinjau.', 'success')
    } catch (err) {
      toast(`Preview gagal dibuat: ${err.message}`, 'error')
    } finally {
      setBusy('')
    }
  }

  async function saveStudio() {
    if (!studioPreviewReady || !newPreview) return
    setBusy('save-new')
    try {
      const post = await api('/api/v1/admin/posts', {
        method: 'POST',
        body: JSON.stringify({ ...studio, caption: captionToSave, content_type: 'PROMO', badge_text: studio.badge }),
      })
      setPosts((current) => [post, ...current.filter((item) => item.id !== post.id)])
      setSelected(post)
      setSavedDraft(post)
      setNewPreview(null)
      toast(`Poster disimpan sebagai Draf #${post.id} di Kalender Konten.`, 'success')
      load().then(setPosts).catch(() => {})
    } catch (err) {
      toast(`Draf belum tersimpan: ${err.message}`, 'error')
    } finally {
      setBusy('')
    }
  }

  function startNewPoster() {
    setStudio({ ...STUDIO_FORM, template_code: templates[0]?.code ?? '' })
    setNewPreview(null)
    setSavedDraft(null)
    setSelected(null)
  }

  function updateEditor(field, value) {
    setForm((current) => ({ ...current, [field]: value }))
  }

  async function previewExisting(event) {
    event.preventDefault()
    if (!selected || !form.template_code) {
      toast('Pilih template sebelum membuat preview.', 'error')
      return
    }
    setBusy('edit-preview')
    setEditorPreview(null)
    try {
      const result = await api(`/api/v1/admin/posts/${selected.id}/render-preview`, {
        method: 'POST', body: JSON.stringify(form),
      })
      setEditorPreview({ url: result.poster_url, key: editorKey })
      toast('Preview baru siap. Poster aktif belum berubah.', 'success')
    } catch (err) {
      toast(`Preview gagal dibuat: ${err.message}`, 'error')
    } finally {
      setBusy('')
    }
  }

  async function applyPoster() {
    if (!selected || !editorPreviewReady) return
    setBusy('apply-poster')
    try {
      const updated = await api(`/api/v1/admin/posts/${selected.id}/render`, {
        method: 'POST', body: JSON.stringify(form),
      })
      setPosts((current) => current.map((post) => post.id === updated.id ? updated : post))
      setSelected(updated)
      setEditorPreview(null)
      toast(`Poster konten #${updated.id} berhasil diterapkan.`, 'success')
      load().then(setPosts).catch(() => {})
    } catch (err) {
      toast(`Poster aktif belum berubah: ${err.message}`, 'error')
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap gap-2">
        <Link href="/dashboard/calendar" className="rounded-full px-4 py-2 min-h-[44px] inline-flex items-center font-sl-body text-sl-label font-semibold bg-sl-surface text-sl-muted border border-sl-border hover:text-sl-on-surface">Kalender Konten</Link>
        <Link href="/dashboard/posters" className="rounded-full px-4 py-2 min-h-[44px] inline-flex items-center font-sl-body text-sl-label font-semibold bg-sl-dawn/70 text-sl-on-surface border border-sl-primary/40">Studio Poster</Link>
        <Link href="/dashboard/menus" className="rounded-full px-4 py-2 min-h-[44px] inline-flex items-center font-sl-body text-sl-label font-semibold bg-sl-surface text-sl-muted border border-sl-border hover:text-sl-on-surface">Daftar Menu</Link>
      </div>

      <DashNote text={note} tone={note ? 'error' : 'info'} />

      <DashPanel title="Studio Poster" subtitle="Pilih menu, tentukan template, edit teks, lihat preview, lalu simpan sebagai draf konten.">
        <div className="grid gap-5 lg:grid-cols-2">
          <form onSubmit={renderStudio} className="space-y-4">
            <div className="rounded-sl-md border border-sl-border bg-sl-neutral/30 p-4">
              <p className="font-sl-body text-[11px] font-bold uppercase tracking-[0.14em] text-sl-primary">Langkah 1 · Pilih menu</p>
              <label className="mt-2 block font-sl-body text-sl-label font-semibold text-sl-on-surface" htmlFor="poster-product">Menu sumber foto</label>
              <select id="poster-product" value={studio.product_id} onChange={(event) => pickProduct(event.target.value)} className={`mt-1.5 ${dashInput}`}>
                <option value="">— pilih menu —</option>
                {products.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.photo_path ? 'berfoto' : 'tanpa foto'}</option>)}
              </select>
              {selectedProduct && !selectedProduct.photo_path && (
                <div role="status" className="mt-3 rounded-sl-sm border border-sl-primary/20 bg-sl-dawn/35 px-3 py-2.5 font-sl-body text-[12px] leading-relaxed text-sl-on-surface">
                  Menu ini belum memiliki foto. Renderer tetap dapat membuat poster: bagian foto akan memakai warna template dengan bidang gelap, bukan gambar produk. Untuk memakai foto asli, tambahkan foto di{' '}
                  <Link href="/dashboard/menus" className="font-bold text-sl-primary underline underline-offset-2">Daftar Menu</Link>.
                </div>
              )}
            </div>

            <section className="rounded-sl-md border border-sl-border bg-sl-neutral/30 p-4" aria-labelledby="new-template-title">
              <p className="font-sl-body text-[11px] font-bold uppercase tracking-[0.14em] text-sl-primary">Langkah 2 · Pilih template</p>
              <h3 id="new-template-title" className="mt-1 font-sl-body text-sl-label font-bold text-sl-on-surface">Rasio dan gaya desain</h3>
              {templatesLoading ? <div className="mt-3"><DashSpinner label="Memuat template…" /></div> : templateError ? (
                <p role="alert" className="mt-3 rounded-sl-sm border border-sl-error/25 bg-sl-error/10 p-3 font-sl-body text-[13px] text-sl-error">{templateError} Coba muat ulang halaman atau periksa koneksi.</p>
              ) : (
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {templates.map((template) => (
                    <TemplateChoice key={template.id} template={template} selected={studio.template_code === template.code} onSelect={() => { setStudio((current) => ({ ...current, template_code: template.code })); setNewPreview(null); setSavedDraft(null) }} />
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-3 rounded-sl-md border border-sl-border bg-sl-surface p-4" aria-labelledby="new-copy-title">
              <p className="font-sl-body text-[11px] font-bold uppercase tracking-[0.14em] text-sl-primary">Langkah 3 · Edit teks poster</p>
              <h3 id="new-copy-title" className="sr-only">Edit teks poster baru</h3>
              <label className="block font-sl-body text-sl-label font-semibold text-sl-on-surface">Headline<input value={studio.headline} onChange={(event) => { setStudio((current) => ({ ...current, headline: event.target.value })); setNewPreview(null); setSavedDraft(null) }} maxLength={60} className={`mt-1.5 ${dashInput}`} /></label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block font-sl-body text-sl-label font-semibold text-sl-on-surface">Sub-headline / harga<input value={studio.subheadline} onChange={(event) => { setStudio((current) => ({ ...current, subheadline: event.target.value })); setNewPreview(null); setSavedDraft(null) }} className={`mt-1.5 ${dashInput}`} /></label>
                <label className="block font-sl-body text-sl-label font-semibold text-sl-on-surface">Badge<input value={studio.badge} onChange={(event) => { setStudio((current) => ({ ...current, badge: event.target.value })); setNewPreview(null); setSavedDraft(null) }} placeholder="PROMO" className={`mt-1.5 ${dashInput}`} /></label>
              </div>
            </section>

            <section className="space-y-2 rounded-sl-md border border-sl-border bg-sl-neutral/30 p-4" aria-labelledby="draft-caption-title">
              <p className="font-sl-body text-[11px] font-bold uppercase tracking-[0.14em] text-sl-primary">Langkah 4 · Caption draf</p>
              <h3 id="draft-caption-title" className="font-sl-body text-sl-label font-bold text-sl-on-surface">Tinjau caption sebelum disimpan</h3>
              <label className="block font-sl-body text-[12px] font-semibold text-sl-muted" htmlFor="poster-draft-caption">Caption konten
                <textarea
                  id="poster-draft-caption"
                  value={studio.caption}
                  onChange={(event) => setStudio((current) => ({ ...current, caption: event.target.value }))}
                  rows={4}
                  placeholder={automaticCaption || 'Tulis caption untuk draf konten'}
                  className={`${dashInput} mt-1.5 resize-y`}
                />
              </label>
              <div className="rounded-sl-sm border border-sl-border bg-sl-surface px-3 py-2.5">
                <p className="font-sl-body text-[10px] font-bold uppercase tracking-[0.12em] text-sl-muted">Caption yang akan disimpan · {studio.caption.trim() ? 'Kustom' : 'Otomatis'}</p>
                <p className="mt-1 whitespace-pre-wrap font-sl-body text-[13px] leading-relaxed text-sl-on-surface">{captionToSave || 'Caption akan dibuat dari headline saat disimpan.'}</p>
              </div>
            </section>

            <div className="flex flex-wrap gap-2">
              <button disabled={Boolean(busy) || templatesLoading || Boolean(templateError) || !studio.product_id || !studio.template_code} className={dashBtnDark}>
                {busy === 'new-preview' ? 'Membuat preview…' : 'Lihat preview'}
              </button>
              <button type="button" disabled={Boolean(busy) || !studioPreviewReady} onClick={saveStudio} className={dashBtnPrimary}>
                {busy === 'save-new' ? 'Menyimpan draf…' : 'Simpan sebagai draf'}
              </button>
              {savedDraft && <button type="button" disabled={Boolean(busy)} onClick={startNewPoster} className={dashBtnGhost}>Buat poster baru</button>}
            </div>
            <p className="font-sl-body text-[12px] leading-relaxed text-sl-muted">Simpan akan membuat satu konten berstatus Draf di Kalender Konten. Setelah tersimpan, preview ini ditutup agar tidak tersimpan ganda.</p>
          </form>

          <div className={`flex min-h-[300px] flex-col rounded-sl-lg border border-sl-border bg-sl-neutral/40 p-3 sm:p-4 lg:self-start ${newPreview || busy === 'new-preview' ? 'lg:sticky lg:top-20 lg:h-[calc(100vh-6rem)] lg:max-h-[720px]' : ''}`}>
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <p className="font-sl-body text-[11px] font-bold uppercase tracking-[0.14em] text-sl-primary">Preview poster baru</p>
                <p className="mt-0.5 font-sl-body text-[12px] text-sl-muted">Gambar ini belum masuk kalender.</p>
              </div>
              {studioPreviewReady && <span className="rounded-full bg-sl-success/10 px-2.5 py-1 font-sl-body text-[11px] font-semibold text-sl-success">Siap disimpan</span>}
            </div>
            <div className="flex flex-1 items-center justify-center overflow-hidden rounded-sl-md border border-sl-border bg-sl-surface p-2">
              {busy === 'new-preview' ? <DashSpinner label="Merender poster…" /> : newPreview ? (
                <img src={newPreview.url} alt={`Preview poster baru${studio.headline ? `: ${studio.headline}` : ''}`} className="max-h-[62vh] w-full rounded-sl-sm object-contain lg:max-h-[560px]" />
              ) : <p className="max-w-sm text-center font-sl-body text-sl-label leading-relaxed text-sl-muted">Pilih menu dan template, edit teks, lalu pilih “Lihat preview” untuk memeriksa hasilnya.</p>}
            </div>
            {savedDraft && <p role="status" className="mt-3 rounded-sl-sm border border-sl-success/20 bg-sl-success/10 px-3 py-2 font-sl-body text-[13px] text-sl-success">Draf #{savedDraft.id} sudah masuk Kalender Konten.</p>}
          </div>
        </div>
      </DashPanel>

      <div ref={contentListRef} tabIndex={-1} className="scroll-mt-20 focus:outline-none">
      <DashPanel title="Pilih konten untuk diedit" subtitle="Konten Tayang, Diarsipkan, dan yang sedang diproses tidak ditampilkan karena posternya tidak bisa diedit.">
        <div className="grid gap-3 rounded-sl-md border border-sl-border bg-sl-neutral/30 p-3 sm:grid-cols-[minmax(0,1fr)_220px] sm:p-4">
          <label className="block font-sl-body text-[12px] font-semibold text-sl-muted" htmlFor="poster-search">Cari judul atau ID konten
            <input id="poster-search" type="search" value={search} onChange={(event) => changeContentFilters(event.target.value, statusFilter)} placeholder="Contoh: nasi jamblang atau 18" className={`mt-1.5 ${dashInput}`} />
          </label>
          <label className="block font-sl-body text-[12px] font-semibold text-sl-muted" htmlFor="poster-status">Filter status
            <select id="poster-status" value={statusFilter} onChange={(event) => changeContentFilters(search, event.target.value)} className={`mt-1.5 ${dashInput}`}>
              {STATUS_FILTERS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>
        </div>
        <p role="status" className="mt-3 font-sl-body text-[13px] text-sl-muted">{editablePosts.length} hasil dari {allEditablePosts.length} konten yang dapat diedit</p>
        {editablePosts.length ? (
          <>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {pageEditablePosts.map((post) => (
              <li key={post.id}>
                <button
                  type="button"
                  aria-pressed={selected?.id === post.id}
                  aria-label={`Pilih konten #${post.id}, ${post.hook || 'tanpa judul'}${selected?.id === post.id ? ', sedang diedit' : ''}`}
                  onClick={() => requestPick(post)}
                  className={`relative w-full space-y-2 rounded-sl-md border p-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-sl-primary focus-visible:outline-offset-2 ${selected?.id === post.id ? 'border-sl-primary bg-sl-dawn/45 ring-2 ring-sl-primary/30 shadow-[0_8px_24px_rgba(255,101,53,0.12)]' : 'border-sl-border bg-sl-surface hover:border-sl-primary/50'}`}
                >
                  {post.poster_url && <img src={post.poster_url} alt={`Poster aktif konten #${post.id}: ${post.hook || 'tanpa judul'}`} className="aspect-[4/3] w-full rounded-sl-sm bg-sl-neutral object-contain" />}
                  <p className="truncate font-sl-body text-sl-label font-semibold text-sl-on-surface">#{post.id} {post.hook || 'Konten tanpa judul'}</p>
                  <DashStatusBadge status={post.status} />
                  {selected?.id === post.id && <span className="block font-sl-body text-[11px] font-bold text-sl-primary">Sedang dipilih</span>}
                </button>
              </li>
            ))}
          </ul>
          <nav aria-label="Pagination konten Studio Poster" className="mt-4 flex flex-col gap-3 border-t border-sl-border pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="font-sl-body text-[13px] text-sl-muted" aria-live="polite">Halaman <span className="font-semibold text-sl-on-surface">{currentContentPage}</span> dari {contentPageCount} <span className="mx-1.5" aria-hidden="true">·</span> Menampilkan {(currentContentPage - 1) * EDITABLE_PAGE_SIZE + 1}–{Math.min(currentContentPage * EDITABLE_PAGE_SIZE, editablePosts.length)} dari {editablePosts.length} hasil</p>
            <div className="flex w-full gap-2 sm:w-auto">
              <button type="button" aria-label="Halaman sebelumnya" disabled={currentContentPage <= 1} onClick={() => setContentPage(Math.max(1, currentContentPage - 1))} className={`${dashBtnGhost} flex-1 disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none`}>← Sebelumnya</button>
              <button type="button" aria-label="Halaman berikutnya" disabled={currentContentPage >= contentPageCount} onClick={() => setContentPage(Math.min(contentPageCount, currentContentPage + 1))} className={`${dashBtnPrimary} flex-1 disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none`}>Berikutnya →</button>
            </div>
          </nav>
          </>
        ) : (
          <div className="mt-3 rounded-sl-md border border-dashed border-sl-border bg-sl-neutral/25 px-5 py-8 text-center">
            <p className="font-sl-body text-sl-label font-semibold text-sl-on-surface">Tidak ada konten yang cocok</p>
            <p className="mt-1 font-sl-body text-[13px] text-sl-muted">Ubah kata pencarian atau pilih status lain. Konten Tayang dan Diarsipkan tidak dapat diedit.</p>
          </div>
        )}
      </DashPanel>
      </div>

      {selected && EDITABLE_STATUSES.includes(selected.status) && (
        <div ref={editorRef} tabIndex={-1} className="scroll-mt-20 focus:outline-none">
        <DashPanel
          title={`Editor poster #${selected.id}`}
          subtitle={`${selected.hook || 'Konten tanpa judul'} · Status saat ini: ${selected.status}`}
          action={<div className="flex flex-wrap gap-2"><button type="button" disabled={Boolean(busy)} onClick={() => { contentListRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); contentListRef.current?.focus({ preventScroll: true }) }} className={dashBtnGhost}>Pilih konten lain</button><button type="button" disabled={Boolean(busy)} onClick={requestCloseEditor} className={dashBtnGhost}>Tutup editor</button></div>}
        >
          <form onSubmit={previewExisting} className="space-y-4">
            <section className="rounded-sl-md border border-sl-border bg-sl-neutral/30 p-4" aria-labelledby="edit-template-title">
              <p className="font-sl-body text-[11px] font-bold uppercase tracking-[0.14em] text-sl-primary">Langkah 1 · Pilih template</p>
              <h3 id="edit-template-title" className="mt-1 font-sl-body text-sl-label font-bold text-sl-on-surface">Pilih gaya poster</h3>
              {templatesLoading ? <div className="mt-3"><DashSpinner label="Memuat template…" /></div> : templateError ? (
                <p role="alert" className="mt-3 rounded-sl-sm border border-sl-error/25 bg-sl-error/10 p-3 font-sl-body text-[13px] text-sl-error">{templateError}</p>
              ) : (
                <div className="mt-3 grid gap-2 md:grid-cols-3">
                  {templates.map((template) => (
                    <TemplateChoice key={template.id} template={template} selected={form.template_code === template.code} disabled={Boolean(busy)} onSelect={() => { updateEditor('template_code', template.code); setEditorPreview(null) }} />
                  ))}
                </div>
              )}
            </section>
            <section className="grid gap-3 rounded-sl-md border border-sl-border bg-sl-surface p-4 sm:grid-cols-2" aria-label="Teks poster">
              <label className="font-sl-body text-sl-label font-semibold text-sl-on-surface">Headline
                <input value={form.headline} onChange={(event) => updateEditor('headline', event.target.value)} maxLength={60} className={`mt-1.5 ${dashInput}`} />
              </label>
              <label className="font-sl-body text-sl-label font-semibold text-sl-on-surface">Sub-headline
                <input value={form.subheadline} onChange={(event) => updateEditor('subheadline', event.target.value)} className={`mt-1.5 ${dashInput}`} />
              </label>
              <label className="font-sl-body text-sl-label font-semibold text-sl-on-surface sm:col-span-2">Badge
                <input value={form.badge} onChange={(event) => updateEditor('badge', event.target.value)} placeholder="PROMO" className={`mt-1.5 ${dashInput}`} />
              </label>
            </section>

            <div className="flex flex-wrap gap-2">
              <button disabled={Boolean(busy) || templatesLoading || Boolean(templateError) || !form.template_code} className={dashBtnDark}>
                {busy === 'edit-preview' ? 'Membuat preview…' : 'Lihat preview baru'}
              </button>
              <button type="button" disabled={Boolean(busy) || !editorPreviewReady} onClick={applyPoster} className={dashBtnPrimary}>
                {busy === 'apply-poster' ? 'Menerapkan poster…' : 'Terapkan poster ke kalender'}
              </button>
            </div>
            {editorPreviewReady && <div role="status" className="rounded-sl-md border border-sl-primary/25 bg-sl-dawn/30 px-3.5 py-3 font-sl-body text-[13px] leading-relaxed text-sl-on-surface"><span className="font-bold">Preview baru siap, poster aktif belum berubah.</span> Periksa hasilnya, lalu pilih “Terapkan poster ke kalender” untuk mengganti poster aktif.</div>}

            <div className="grid gap-4 lg:grid-cols-2">
              <section className="rounded-sl-md border border-sl-border bg-sl-neutral/35 p-3 sm:p-4" aria-labelledby="active-poster-title">
                <h3 id="active-poster-title" className="font-sl-body text-sl-label font-bold text-sl-on-surface">Poster aktif</h3>
                <p className="mb-3 mt-0.5 font-sl-body text-[12px] text-sl-muted">Masih digunakan oleh konten kalender.</p>
                {selected.poster_url ? <img src={selected.poster_url} alt={`Poster aktif konten #${selected.id}: ${selected.hook || 'tanpa judul'}`} className="mx-auto max-h-[60vh] w-full rounded-sl-md border border-sl-border bg-sl-surface object-contain" /> : <p className="rounded-sl-md border border-dashed border-sl-border p-8 text-center font-sl-body text-[13px] text-sl-muted">Poster aktif belum tersedia.</p>}
              </section>
              <section className="rounded-sl-md border border-sl-primary/25 bg-sl-dawn/20 p-3 sm:p-4" aria-labelledby="new-poster-preview-title">
                <h3 id="new-poster-preview-title" className="font-sl-body text-sl-label font-bold text-sl-on-surface">Hasil preview baru</h3>
                <p className="mb-3 mt-0.5 font-sl-body text-[12px] text-sl-muted">Preview tidak mengubah poster aktif sampai diterapkan.</p>
                {busy === 'edit-preview' ? <div className="flex min-h-48 items-center justify-center"><DashSpinner label="Merender preview baru…" /></div> : editorPreview ? <img src={editorPreview.url} alt={`Preview poster baru untuk konten #${selected.id}: ${form.headline || 'tanpa judul'}`} className="mx-auto max-h-[60vh] w-full rounded-sl-md border border-sl-border bg-sl-surface object-contain" /> : <div className="flex min-h-48 items-center justify-center rounded-sl-md border border-dashed border-sl-primary/25 bg-sl-surface/60 px-5 text-center font-sl-body text-[13px] leading-relaxed text-sl-muted">Edit teks dan template, lalu pilih “Lihat preview baru”. Setelah hasilnya cocok, pilih “Terapkan poster ke kalender”.</div>}
                {editorPreview && !editorPreviewReady && <p role="status" className="mt-2 font-sl-body text-[12px] font-semibold text-sl-warning">Input berubah setelah preview. Buat preview baru sebelum menerapkan.</p>}
                {editorPreviewReady && <p role="status" className="mt-2 font-sl-body text-[12px] font-semibold text-sl-success">Preview siap diterapkan.</p>}
              </section>
            </div>
          </form>
        </DashPanel>
        </div>
      )}
      {selected && !EDITABLE_STATUSES.includes(selected.status) && (
        <DashNote text={`Poster konten berstatus ${selected.status} tidak bisa diedit.`} tone="error" />
      )}
      <DashConfirm
        open={Boolean(pendingEditorExit)}
        title={pendingEditorExit?.type === 'select' ? 'Ganti konten yang sedang diedit?' : pendingEditorExit?.type === 'filters' ? 'Terapkan pencarian atau filter baru?' : 'Tutup editor poster?'}
        message={pendingEditorExit?.type === 'select' ? 'Perubahan atau preview yang belum diterapkan akan dibuang sebelum konten baru dibuka.' : pendingEditorExit?.type === 'filters' ? 'Konten terpilih tidak cocok dengan pencarian atau filter baru. Perubahan dan preview yang belum diterapkan akan dibuang saat daftar diperbarui.' : 'Perubahan atau preview yang belum diterapkan akan dibuang saat editor ditutup.'}
        confirmLabel={pendingEditorExit?.type === 'select' ? 'Buang & pilih konten' : pendingEditorExit?.type === 'filters' ? 'Buang & terapkan filter' : 'Buang & tutup editor'}
        danger
        busy={Boolean(busy)}
        onCancel={() => setPendingEditorExit(null)}
        onConfirm={confirmEditorExit}
      />
    </div>
  )
}

export default Posters
