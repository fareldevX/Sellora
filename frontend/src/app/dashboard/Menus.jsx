import { useCallback, useEffect, useState } from 'react'
import { API_BASE, api, rupiah, uploadFile } from '../../lib/api.js'
import { toast } from '../../lib/toast.js'
import { Confirm, Note, Panel, Spinner } from './shared.jsx'
import { btnGhost, btnPrimary, input } from '../../lib/ui.js'

const emptyForm = { name: '', price: 0, description: '', photo_path: '' }

function Menus({ business }) {
  const [products, setProducts] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [editing, setEditing] = useState(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [pendingDelete, setPendingDelete] = useState(null)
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
    } catch (err) {
      setNote(`Upload gagal: ${err.message}`)
    } finally {
      setBusy(false)
    }
  }

  const submit = async (event) => {
    event.preventDefault()
    const ok = await run('Tambah menu', () =>
      api('/api/v1/admin/products', {
        method: 'POST',
        body: JSON.stringify({ name: form.name, price: Number(form.price || 0), description: form.description, photo_path: form.photo_path }),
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
    setBusy(true)
    try {
      await run(`Hapus menu ${product.name}`, () => api(`/api/v1/admin/products/${product.id}`, { method: 'DELETE' }))
      setPendingDelete(null)
    } finally {
      setBusy(false)
    }
  }

  const generateIdea = (product) => {
    if (!verified) {
      toast('Generate konten terkunci sampai usaha diverifikasi admin', 'error')
      return
    }
    return run(`Generate ide ${product.name}`, () => api(`/api/v1/admin/products/${product.id}/ideas`, { method: 'POST' }))
  }

  return (
    <>
      <Note text={note} />
      {busy && <Spinner label="Menyimpan perubahan…" />}

      <Panel title="Tambah menu">
        <form onSubmit={submit} className="grid gap-2 sm:grid-cols-2">
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required placeholder="Nama menu" className={input} />
          <input value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} type="number" min="0" placeholder="Harga" className={input} />
          <input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Deskripsi singkat" className={`${input} sm:col-span-2`} />
          <label className="text-xs text-slate-600">
            Foto asli produk
            <input type="file" accept="image/*" disabled={busy} onChange={(e) => pickPhoto(e, (path) => setForm((c) => ({ ...c, photo_path: path })))} className="mt-1 block text-sm" />
            {form.photo_path && <img src={`${API_BASE}/media/${form.photo_path}`} alt="Foto menu baru" className="mt-2 h-20 w-20 rounded-lg object-cover" />}
          </label>
          <div className="flex items-end">
            <button disabled={busy} className={btnPrimary}>
              Simpan menu
            </button>
          </div>
        </form>
      </Panel>

      <Panel title={`Daftar menu (${products.length})`}>
        {products.length === 0 && <p className="text-sm text-slate-500">Belum ada menu.</p>}
        <ul className="grid gap-3 sm:grid-cols-2">
          {products.map((product) => (
            <li key={product.id} className="rounded-xl border border-slate-200 p-3">
              {editing?.id === product.id ? (
                <form onSubmit={saveEdit} className="space-y-2">
                  <input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className={input} />
                  <input value={editing.price} type="number" min="0" onChange={(e) => setEditing({ ...editing, price: e.target.value })} className={input} />
                  <textarea value={editing.description ?? ''} onChange={(e) => setEditing({ ...editing, description: e.target.value })} rows={2} className={input} />
                  <input type="file" accept="image/*" disabled={busy} onChange={(e) => pickPhoto(e, (path) => setEditing((c) => ({ ...c, photo_path: path })))} className="text-sm" />
                  {editing.photo_path && <img src={`${API_BASE}/media/${editing.photo_path}`} alt="Foto menu" className="h-16 w-16 rounded-lg object-cover" />}
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={Boolean(editing.available)} onChange={(e) => setEditing({ ...editing, available: e.target.checked })} />
                    Tersedia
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
                <>
                  <div className="flex gap-3">
                    {product.photo_url ? (
                      <img src={product.photo_url} alt={product.name} className="h-20 w-20 shrink-0 rounded-lg object-cover" />
                    ) : (
                      <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs text-slate-400">no foto</div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">{product.name}</p>
                      <p className="text-sm text-violet-700">{rupiah(product.price)}</p>
                      <p className="line-clamp-2 text-xs text-slate-600">{product.description}</p>
                      {product.review_status === 'need_review' && (
                        <p className="mt-1 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                          perlu ditinjau (dari WhatsApp)
                        </p>
                      )}
                      <p className={`mt-1 text-xs font-semibold ${product.available ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {product.available ? 'tersedia' : 'habis'}
                      </p>
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {product.review_status === 'need_review' && (
                      <button
                        disabled={busy}
                        onClick={() =>
                          run(`Setujui menu ${product.name}`, () =>
                            api(`/api/v1/admin/products/${product.id}`, {
                              method: 'PUT',
                              body: JSON.stringify({ ...product, review_status: 'approved' }),
                            }),
                          )
                        }
                        className={btnPrimary}
                      >
                        Setujui menu
                      </button>
                    )}
                    <button disabled={busy} onClick={() => generateIdea(product)} className={btnPrimary}>
                      Generate Ide dari Menu Ini
                    </button>
                    <button disabled={busy} onClick={() => setEditing({ ...product })} className={btnGhost}>
                      Edit
                    </button>
                    <button disabled={busy} onClick={() => toggleAvailable(product)} className={btnGhost}>
                      {product.available ? 'Tandai habis' : 'Tandai tersedia'}
                    </button>
                    <button disabled={busy} onClick={() => setPendingDelete(product)} className="rounded-lg border border-rose-300 px-3 py-1.5 text-sm font-semibold text-rose-700 disabled:opacity-50">
                      Hapus
                    </button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      </Panel>

      <Confirm
        open={Boolean(pendingDelete)}
        title={`Hapus menu ${pendingDelete?.name ?? ''}?`}
        message="Menu yang dihapus tidak bisa dikembalikan. Konten lama yang memakainya tetap tersimpan."
        confirmLabel="Hapus"
        danger
        busy={busy}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => remove(pendingDelete)}
      />
    </>
  )
}

export default Menus
