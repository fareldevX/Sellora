import { useEffect, useState } from 'react'
import { API_BASE, api, uploadFile } from '../../lib/api.js'
import { normalizePhoneE164 } from '../../lib/phone.js'
import { Note, Panel } from './shared.jsx'
import { btnPrimary, input } from '../../lib/ui.js'

function Profile({ business, onSaved }) {
  const [form, setForm] = useState(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    api('/api/v1/admin/profile')
      .then((item) => alive && setForm(item))
      .catch((err) => alive && setNote(err.message))
    return () => {
      alive = false
    }
  }, [])

  if (!form) return <Note text={note || 'Memuat profil…'} />

  const set = (key) => (event) => {
    const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value
    setForm((current) => ({ ...current, [key]: value }))
  }

  async function save(event) {
    event.preventDefault()
    setBusy(true)
    setNote('')
    try {
      const saved = await api('/api/v1/admin/profile', {
        method: 'PUT',
        body: JSON.stringify({
          name: form.name,
          category: form.category,
          city: form.city,
          address: form.address,
          open_hours: form.open_hours,
          description: form.description,
          tone: form.tone,
          whatsapp: form.whatsapp,
          slug: form.slug,
          brand_color: form.brand_color,
          logo_path: form.logo_path,
          is_directory_visible: form.is_directory_visible,
        }),
      })
      setForm(saved)
      onSaved?.(saved)
      setNote('Profil tersimpan')
    } catch (err) {
      setNote(`Simpan gagal: ${err.message}`)
    } finally {
      setBusy(false)
    }
  }

  async function uploadLogo(event) {
    const file = event.target.files?.[0]
    if (!file) return
    setBusy(true)
    try {
      const res = await uploadFile(file)
      setForm((current) => ({ ...current, logo_path: res.path }))
      setNote('Logo terunggah, jangan lupa simpan')
    } catch (err) {
      setNote(`Upload gagal: ${err.message}`)
    } finally {
      setBusy(false)
    }
  }

  const logoUrl = form.logo_path ? `${API_BASE}/media/${form.logo_path}` : ''

  return (
    <>
      <Note text={note} />
      <Panel title="Profil usaha">
        <form onSubmit={save} className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Nama usaha</span>
            <input value={form.name ?? ''} onChange={set('name')} required className={input} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Kategori</span>
            <input value={form.category ?? ''} onChange={set('category')} placeholder="Kuliner / Fashion / Jasa" className={input} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Kota / area</span>
            <input value={form.city ?? ''} onChange={set('city')} placeholder="Tegal" className={input} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Alamat lengkap</span>
            <input value={form.address ?? ''} onChange={set('address')} placeholder="Jl. Gajah Mada No. 12" className={input} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Jam buka</span>
            <input value={form.open_hours ?? ''} onChange={set('open_hours')} placeholder="Setiap hari 08.00 - 21.00" className={input} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">WhatsApp</span>
            <input value={form.whatsapp ?? ''} onChange={set('whatsapp')} placeholder="081234567890" className={input} />
            <span className="mt-1 block text-xs text-slate-500">
              Nomor ini juga dipakai untuk integrasi WhatsApp (approval & upload menu). Format 08xx / +62 / spasi / tanda hubung
              disimpan sebagai {normalizePhoneE164(form.whatsapp) || '628xx'}. Mengubah nomor membuat verifikasi WA perlu diulang.
            </span>
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Tone of voice</span>
            <select value={form.tone ?? 'santai'} onChange={set('tone')} className={input}>
              <option value="santai">santai</option>
              <option value="ramah">ramah</option>
              <option value="promosional">promosional</option>
              <option value="formal">formal</option>
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Slug halaman publik</span>
            <input value={form.slug ?? ''} onChange={set('slug')} placeholder="warung-bu-sri" className={input} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Brand color</span>
            <div className="flex gap-2">
              <input type="color" value={form.brand_color ?? '#4c1d95'} onChange={set('brand_color')} className="h-10 w-14 rounded-lg border border-slate-300" />
              <input value={form.brand_color ?? ''} onChange={set('brand_color')} className={input} />
            </div>
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Logo</span>
            <input type="file" accept="image/*" onChange={uploadLogo} disabled={busy} className="text-sm" />
            {logoUrl && <img src={logoUrl} alt="Logo usaha" className="mt-2 h-16 w-16 rounded-lg border border-slate-200 object-cover" />}
          </label>
          <label className="text-sm sm:col-span-2">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Deskripsi singkat</span>
            <textarea value={form.description ?? ''} onChange={set('description')} rows={3} className={input} />
          </label>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" checked={Boolean(form.is_directory_visible)} onChange={set('is_directory_visible')} className="h-4 w-4" />
            Tampil di Direktori Publik
          </label>
          <div className="sm:col-span-2">
            <button disabled={busy} className={btnPrimary}>
              Simpan profil
            </button>
          </div>
        </form>
        <p className="text-xs text-slate-500">Usaha: {business?.name}</p>
      </Panel>
    </>
  )
}

export default Profile
