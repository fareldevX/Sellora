import { useCallback, useEffect, useState } from 'react'
import { API_BASE, api, getToken, rupiah, uploadFile } from '../../lib/api.js'
import { toast } from '../../lib/toast.js'
import { Link } from '../router.jsx'
import { IconSparkle, IconUpload } from './ui/DashIcons.jsx'
import {
  DashConfirm,
  DashNote,
  DashPanel,
  DashSpinner,
  dashBtnDanger,
  dashBtnDark,
  dashBtnGhost,
  dashBtnPrimary,
  dashBtnSecondary,
  dashInput,
} from './ui/DashPrimitives.jsx'

const emptyForm = { name: '', price: 0, description: '', photo_path: '' }
const SAMPLE_MENU_CSV = `nama,harga,deskripsi
Nasi Uduk Komplit,16000,Nasi uduk gurih dengan ayam goreng dan sambal
Es Jeruk Peras,7000,Jeruk peras segar dingin`

function ContentSubNav({ current }) {
  const tabs = [
    { key: 'calendar', href: '/dashboard/calendar', label: 'Kalender Konten' },
    { key: 'posters', href: '/dashboard/posters', label: 'Studio Poster' },
    { key: 'menus', href: '/dashboard/menus', label: 'Daftar Menu' },
  ]
  return (
    <div className="flex flex-wrap gap-2">
      {tabs.map((tab) => (
        <Link
          key={tab.key}
          href={tab.href}
          className={`rounded-full px-4 py-2 min-h-[44px] inline-flex items-center font-sl-body text-sl-label font-semibold transition-colors ${
            current === tab.key
              ? 'bg-sl-dawn/70 text-sl-on-surface border border-sl-primary/40'
              : 'bg-sl-surface text-sl-muted border border-sl-border hover:text-sl-on-surface'
          }`}
        >
          {tab.label}
        </Link>
      ))}
    </div>
  )
}

function Menus({ business }) {
  const [products, setProducts] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [editing, setEditing] = useState(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [pendingDelete, setPendingDelete] = useState(null)
  const [csvText, setCsvText] = useState('')
  const [ocrItems, setOcrItems] = useState([])
  const verified = (business?.verification_status ?? 'verified') === 'verified'

  const load = useCallback(() => api('/api/v1/admin/products'), [])

  useEffect(() => {
    let alive = true
    load()
      .then((items) => alive && setProducts(items))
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
      setProducts(await load())
      toast(`${label} berhasil`, 'success')
      return true
    } catch (err) {
      toast(`${label} gagal: ${err.message}`, 'error')
      return false
    } finally {
      setBusy(false)
    }
  }

  async function pickPhoto(event, apply) {
    const file = event.target.files?.[0]
    if (!file) return
    setBusy(true)
    try {
      const res = await uploadFile(file)
      apply(res.path)
      setNote('Foto terunggah')
      toast('Foto terunggah', 'success')
    } catch (err) {
      setNote(`Upload gagal: ${err.message}`)
      toast(`Upload gagal: ${err.message}`, 'error')
    } finally {
      setBusy(false)
    }
  }

  const submit = async (event) => {
    event.preventDefault()
    const ok = await run('Tambah menu', () =>
      api('/api/v1/admin/products', {
        method: 'POST',
        body: JSON.stringify({
          name: form.name,
          price: Number(form.price || 0),
          description: form.description,
          photo_path: form.photo_path,
        }),
      }),
    )
    if (ok) setForm(emptyForm)
  }

  const saveEdit = async (event) => {
    event.preventDefault()
    const ok = await run(`Ubah menu #${editing.id}`, () =>
      api(`/api/v1/admin/products/${editing.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: editing.name,
          price: Number(editing.price || 0),
          description: editing.description,
          photo_path: editing.photo_path,
          available: editing.available,
        }),
      }),
    )
    if (ok) setEditing(null)
  }

  const toggleAvailable = (product) =>
    run(`${product.available ? 'Tandai habis' : 'Tandai tersedia'} ${product.name}`, () =>
      api(`/api/v1/admin/products/${product.id}`, {
        method: 'PUT',
        body: JSON.stringify({ ...product, available: !product.available }),
      }),
    )

  const remove = async (product) => {
    await run(`Hapus menu ${product.name}`, () =>
      api(`/api/v1/admin/products/${product.id}`, { method: 'DELETE' }),
    )
    setPendingDelete(null)
  }

  const generateIdea = (product) => {
    if (!verified) {
      toast('Generate konten terkunci sampai usaha diverifikasi admin', 'error')
      return
    }
    return run(`Generate ide ${product.name}`, () =>
      api(`/api/v1/admin/products/${product.id}/ideas`, { method: 'POST' }),
    )
  }

  const importCsv = async (event) => {
    event.preventDefault()
    if (!csvText.trim()) {
      toast('Isi CSV dulu sebelum import', 'error')
      return
    }
    const ok = await run('Import menu CSV', () =>
      api('/api/v1/admin/products/import', {
        method: 'POST',
        body: JSON.stringify({ csv: csvText }),
      }),
    )
    if (ok) setCsvText('')
  }

  const scanOcr = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    setBusy(true)
    setNote('')
    try {
      const formData = new FormData()
      formData.append('file', file)
      const res = await fetch(`${API_BASE}/api/v1/admin/ocr/menu`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${getToken()}` },
        body: formData,
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.message ?? `HTTP ${res.status}`)
      setOcrItems(body.data?.items ?? [])
      toast('Hasil scan menu (Mode simulasi) siap ditinjau', 'success')
    } catch (err) {
      toast(`Scan OCR gagal: ${err.message}`, 'error')
    } finally {
      setBusy(false)
      event.target.value = ''
    }
  }

  const addOcrItem = (item, idx) =>
    run(`Tambah ${item.name}`, async () => {
      await api('/api/v1/admin/products', {
        method: 'POST',
        body: JSON.stringify({
          name: item.name,
          price: Number(item.price || 0),
          description: item.description,
          photo_path: '',
        }),
      })
      setOcrItems((curr) => curr.filter((_, i) => i !== idx))
    })

  return (
    <div className="flex flex-col gap-5 min-w-0">
      <ContentSubNav current="menus" />
      <DashNote text={note} tone={note.includes('gagal') ? 'error' : 'info'} />
      {busy && <DashSpinner label="Menyimpan perubahan…" />}

      <DashPanel title="Tambah Menu">
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
          <input
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            required
            placeholder="Nama menu"
            className={dashInput}
          />
          <input
            value={form.price}
            onChange={(e) => setForm({ ...form, price: e.target.value })}
            type="number"
            min="0"
            placeholder="Harga"
            className={dashInput}
          />
          <input
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="Deskripsi singkat"
            className={`${dashInput} sm:col-span-2`}
          />
          <label className="font-sl-body text-sl-label text-sl-muted">
            Foto asli produk
            <input
              type="file"
              accept="image/*"
              disabled={busy}
              onChange={(e) => pickPhoto(e, (path) => setForm((c) => ({ ...c, photo_path: path })))}
              className="mt-1.5 block w-full text-sl-label"
            />
            {form.photo_path && (
              <img
                src={`${API_BASE}/media/${form.photo_path}`}
                alt="Foto menu baru"
                className="mt-2 h-20 w-20 rounded-sl-md border border-sl-border object-cover"
              />
            )}
          </label>
          <div className="flex items-end sm:justify-end">
            <button disabled={busy} className={dashBtnPrimary}>
              Simpan menu
            </button>
          </div>
        </form>
      </DashPanel>

      {/* Import CSV & Scan Foto Menu (Mock OCR) */}
      <div className="grid gap-5 lg:grid-cols-2 min-w-0">
        <DashPanel
          title="Import Menu dari CSV"
          subtitle="Format kolom: nama,harga,deskripsi (dipisah koma atau titik koma)"
          action={
            <button
              type="button"
              onClick={() => setCsvText(SAMPLE_MENU_CSV)}
              className="font-sl-body text-sl-label font-semibold text-sl-primary hover:underline cursor-pointer"
            >
              Isi contoh CSV
            </button>
          }
        >
          <form onSubmit={importCsv} className="flex flex-col gap-3">
            <textarea
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              rows={4}
              placeholder="nama,harga,deskripsi&#10;Kopi Susu 1L,85000,Kopi susu gula aren"
              className={dashInput}
            />
            <div>
              <button disabled={busy} className={dashBtnDark}>
                <IconUpload className="w-4 h-4" />
                Import CSV
              </button>
            </div>
          </form>
        </DashPanel>

        <DashPanel
          title="Scan Selebaran Menu (OCR)"
          subtitle="Mode simulasi (mock): menghasilkan contoh item untuk ditinjau sebelum masuk katalog"
        >
          <label className="flex w-full min-w-0 flex-col items-start gap-2 rounded-sl-md border border-dashed border-sl-border bg-sl-neutral/60 p-4 cursor-pointer">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-sl-warning px-2.5 py-0.5 font-sl-body text-[12px] font-semibold text-sl-on-warning">
              Mode simulasi (Mock OCR)
            </span>
            <span className="font-sl-body text-sl-body text-sl-on-surface font-semibold">
              Pilih foto daftar menu
            </span>
            <input type="file" accept="image/*" disabled={busy} onChange={scanOcr} className="block w-full max-w-full text-sl-label text-sl-muted" />
          </label>

          {ocrItems.length > 0 && (
            <ul className="space-y-2">
              {ocrItems.map((item, idx) => (
                <li
                  key={`${item.name}-${idx}`}
                  className="flex items-center justify-between gap-3 rounded-sl-md border border-sl-border bg-sl-neutral/50 p-3"
                >
                  <div className="min-w-0">
                    <p className="font-sl-display text-sl-body font-bold text-sl-on-surface truncate">{item.name}</p>
                    <p className="font-sl-number text-sl-label text-sl-primary">{rupiah(item.price)}</p>
                    <p className="font-sl-body text-[12px] text-sl-muted truncate">{item.description}</p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => addOcrItem(item, idx)}
                    className={dashBtnSecondary}
                  >
                    Tambahkan
                  </button>
                </li>
              ))}
            </ul>
          )}
        </DashPanel>
      </div>

      <DashPanel title={`Daftar Menu (${products.length})`}>
        {products.length === 0 ? (
          <p className="font-sl-body text-sl-body text-sl-muted">Belum ada menu.</p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 min-w-0">
            {products.map((product) => (
              <li key={product.id} className="min-w-0 rounded-sl-lg border border-sl-border bg-sl-neutral/35 p-4 flex flex-col gap-3">
                {editing?.id === product.id ? (
                  <form onSubmit={saveEdit} className="space-y-2.5">
                    <input
                      value={editing.name}
                      onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                      className={dashInput}
                    />
                    <input
                      value={editing.price}
                      type="number"
                      min="0"
                      onChange={(e) => setEditing({ ...editing, price: e.target.value })}
                      className={dashInput}
                    />
                    <textarea
                      value={editing.description ?? ''}
                      onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                      rows={2}
                      className={dashInput}
                    />
                    <input
                      type="file"
                      accept="image/*"
                      disabled={busy}
                      onChange={(e) => pickPhoto(e, (path) => setEditing((c) => ({ ...c, photo_path: path })))}
                      className="block w-full max-w-full text-sl-label text-sl-muted"
                    />
                    {editing.photo_path && (
                      <img
                        src={`${API_BASE}/media/${editing.photo_path}`}
                        alt="Foto menu"
                        className="h-16 w-16 rounded-sl-md border border-sl-border object-cover"
                      />
                    )}
                    <label className="flex items-center gap-2 font-sl-body text-sl-body min-h-[44px]">
                      <input
                        type="checkbox"
                        checked={Boolean(editing.available)}
                        onChange={(e) => setEditing({ ...editing, available: e.target.checked })}
                        className="h-4 w-4 accent-sl-primary"
                      />
                      Tersedia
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
                  <>
                    <div className="flex gap-3.5">
                      {product.photo_url ? (
                        <img
                          src={product.photo_url}
                          alt={product.name}
                          className="h-20 w-20 shrink-0 rounded-sl-md border border-sl-border object-cover"
                        />
                      ) : (
                        <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-sl-md border border-sl-border bg-sl-surface font-sl-body text-sl-label text-sl-muted">
                          No foto
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="truncate font-sl-display text-sl-body font-bold text-sl-on-surface">
                            {product.name}
                          </p>
                          <span
                            className={`shrink-0 rounded-full px-2.5 py-0.5 font-sl-body text-[12px] font-semibold ${
                              product.available
                                ? 'bg-sl-success/12 text-sl-success'
                                : 'bg-sl-error/12 text-sl-error'
                            }`}
                          >
                            {product.available ? 'Tersedia' : 'Habis'}
                          </span>
                        </div>
                        <p className="font-sl-number text-sl-body font-semibold text-sl-primary tabular-nums mt-0.5">
                          {rupiah(product.price)}
                        </p>
                        <p className="line-clamp-2 font-sl-body text-sl-label text-sl-muted mt-1">
                          {product.description}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 pt-2 border-t border-sl-border/70">
                      <button disabled={busy} onClick={() => generateIdea(product)} className={dashBtnPrimary}>
                        <IconSparkle className="w-4 h-4" />
                        Generate Ide dari Menu Ini
                      </button>
                      <button disabled={busy} onClick={() => setEditing({ ...product })} className={dashBtnGhost}>
                        Edit
                      </button>
                      <button disabled={busy} onClick={() => toggleAvailable(product)} className={dashBtnGhost}>
                        {product.available ? 'Tandai habis' : 'Tandai tersedia'}
                      </button>
                      <button disabled={busy} onClick={() => setPendingDelete(product)} className={dashBtnDanger}>
                        Hapus
                      </button>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </DashPanel>

      <DashConfirm
        open={Boolean(pendingDelete)}
        title={`Hapus menu ${pendingDelete?.name ?? ''}?`}
        message="Menu yang dihapus tidak bisa dikembalikan. Konten lama yang memakainya tetap tersimpan."
        confirmLabel="Hapus"
        danger
        busy={busy}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => remove(pendingDelete)}
      />
    </div>
  )
}

export default Menus
