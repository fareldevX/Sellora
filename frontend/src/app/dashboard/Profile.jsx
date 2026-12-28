import { useEffect, useState } from 'react'
import { API_BASE, api, uploadFile } from '../../lib/api.js'
import { toast } from '../../lib/toast.js'
import { Link } from '../router.jsx'
import { DashNote, DashPanel, dashBtnPrimary, dashInput } from './ui/DashPrimitives.jsx'

function SettingsSubNav({ current }) {
  return (
    <div className="flex flex-wrap gap-2">
      <Link
        href="/dashboard/profile"
        className={`rounded-full px-4 py-2 min-h-[44px] inline-flex items-center font-sl-body text-sl-label font-semibold transition-colors ${
          current === 'profile'
            ? 'bg-sl-dawn/70 text-sl-on-surface border border-sl-primary/40'
            : 'bg-sl-surface text-sl-muted border border-sl-border hover:text-sl-on-surface'
        }`}
      >
        Profil Toko
      </Link>
      <Link
        href="/dashboard/accounts"
        className={`rounded-full px-4 py-2 min-h-[44px] inline-flex items-center font-sl-body text-sl-label font-semibold transition-colors ${
          current === 'accounts'
            ? 'bg-sl-dawn/70 text-sl-on-surface border border-sl-primary/40'
            : 'bg-sl-surface text-sl-muted border border-sl-border hover:text-sl-on-surface'
        }`}
      >
        Akun Medsos
      </Link>
    </div>
  )
}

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

  if (!form) return <DashNote text={note || 'Memuat profil…'} />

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
      toast('Profil usaha berhasil disimpan', 'success')
    } catch (err) {
      setNote(`Simpan gagal: ${err.message}`)
      toast(`Simpan gagal: ${err.message}`, 'error')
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
      toast('Logo terunggah', 'success')
    } catch (err) {
      setNote(`Upload gagal: ${err.message}`)
      toast(`Upload gagal: ${err.message}`, 'error')
    } finally {
      setBusy(false)
    }
  }

  const logoUrl = form.logo_path ? `${API_BASE}/media/${form.logo_path}` : ''

  return (
    <div className="flex flex-col gap-5">
      <SettingsSubNav current="profile" />
      <DashNote text={note} tone={note.startsWith('Simpan gagal') || note.startsWith('Upload gagal') ? 'error' : 'info'} />

      <DashPanel title="Profil Usaha" subtitle={`Kelola identitas publik untuk ${business?.name ?? 'toko'}`}>
        <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
          <label className="text-sl-body">
            <span className="mb-1.5 block font-sl-body text-sl-label font-semibold text-sl-muted">Nama usaha</span>
            <input value={form.name ?? ''} onChange={set('name')} required className={dashInput} />
          </label>
          <label className="text-sl-body">
            <span className="mb-1.5 block font-sl-body text-sl-label font-semibold text-sl-muted">Kategori</span>
            <input value={form.category ?? ''} onChange={set('category')} placeholder="Kuliner / Fashion / Jasa" className={dashInput} />
          </label>
          <label className="text-sl-body">
            <span className="mb-1.5 block font-sl-body text-sl-label font-semibold text-sl-muted">Kota / area</span>
            <input value={form.city ?? ''} onChange={set('city')} placeholder="Tegal" className={dashInput} />
          </label>
          <label className="text-sl-body">
            <span className="mb-1.5 block font-sl-body text-sl-label font-semibold text-sl-muted">Alamat lengkap</span>
            <input value={form.address ?? ''} onChange={set('address')} placeholder="Jl. Gajah Mada No. 12" className={dashInput} />
          </label>
          <label className="text-sl-body">
            <span className="mb-1.5 block font-sl-body text-sl-label font-semibold text-sl-muted">Jam buka</span>
            <input value={form.open_hours ?? ''} onChange={set('open_hours')} placeholder="Setiap hari 08.00 - 21.00" className={dashInput} />
          </label>
          <label className="text-sl-body">
            <span className="mb-1.5 block font-sl-body text-sl-label font-semibold text-sl-muted">WhatsApp</span>
            <input value={form.whatsapp ?? ''} onChange={set('whatsapp')} placeholder="081234567890" className={dashInput} />
          </label>
          <label className="text-sl-body">
            <span className="mb-1.5 block font-sl-body text-sl-label font-semibold text-sl-muted">Tone of voice</span>
            <select value={form.tone ?? 'santai'} onChange={set('tone')} className={dashInput}>
              <option value="santai">santai</option>
              <option value="ramah">ramah</option>
              <option value="promosional">promosional</option>
              <option value="formal">formal</option>
            </select>
          </label>
          <label className="text-sl-body">
            <span className="mb-1.5 block font-sl-body text-sl-label font-semibold text-sl-muted">Slug halaman publik</span>
            <input value={form.slug ?? ''} onChange={set('slug')} placeholder="warung-bu-sri" className={dashInput} />
          </label>
          <label className="text-sl-body">
            <span className="mb-1.5 block font-sl-body text-sl-label font-semibold text-sl-muted">Brand color</span>
            <div className="flex gap-2 items-center">
              <input
                type="color"
                value={form.brand_color ?? '#4c1d95'}
                onChange={set('brand_color')}
                className="h-11 w-14 rounded-sl-md border border-sl-border bg-sl-surface p-1 cursor-pointer"
              />
              <input value={form.brand_color ?? ''} onChange={set('brand_color')} className={dashInput} />
            </div>
          </label>
          <label className="text-sl-body">
            <span className="mb-1.5 block font-sl-body text-sl-label font-semibold text-sl-muted">Logo</span>
            <input type="file" accept="image/*" onChange={uploadLogo} disabled={busy} className="block w-full font-sl-body text-sl-label text-sl-muted" />
            {logoUrl && (
              <img src={logoUrl} alt="Logo usaha" className="mt-2 h-16 w-16 rounded-sl-md border border-sl-border object-cover" />
            )}
          </label>
          <label className="text-sl-body sm:col-span-2">
            <span className="mb-1.5 block font-sl-body text-sl-label font-semibold text-sl-muted">Deskripsi singkat</span>
            <textarea value={form.description ?? ''} onChange={set('description')} rows={3} className={dashInput} />
          </label>
          <label className="flex items-center gap-2.5 font-sl-body text-sl-body text-sl-on-surface sm:col-span-2 min-h-[44px] cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(form.is_directory_visible)}
              onChange={set('is_directory_visible')}
              className="h-4 w-4 accent-sl-primary"
            />
            <span>Tampil di Direktori Publik</span>
          </label>
          <div className="sm:col-span-2">
            <button disabled={busy} className={dashBtnPrimary}>
              {busy ? 'Menyimpan…' : 'Simpan profil'}
            </button>
          </div>
        </form>
      </DashPanel>
    </div>
  )
}

export default Profile
