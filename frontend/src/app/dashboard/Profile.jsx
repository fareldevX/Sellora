import { useEffect, useState } from 'react'
import { api, mediaUrl, uploadFile } from '../../lib/api.js'
import { toast } from '../../lib/toast.js'
import SettingsNavigation, { SettingsSectionHeading, SettingsField } from './ui/SettingsNavigation.jsx'
import { IconStore, IconMapPin, IconPalette, IconExternal } from './ui/DashIcons.jsx'
import { DashNote, DashPanel, dashBtnPrimary, dashInput } from './ui/DashPrimitives.jsx'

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

  const logoUrl = form.logo_path ? `${mediaUrl(form.logo_path)}` : ''

  return (
    <div className="flex flex-col gap-5">
      <SettingsNavigation current="profile" />
      <DashNote text={note} tone={note.startsWith('Simpan gagal') || note.startsWith('Upload gagal') ? 'error' : 'info'} />

      <DashPanel title="Profil Usaha" subtitle={`Kelola identitas publik untuk ${business?.name ?? 'toko'}`}>
        <form onSubmit={save} className="space-y-4">
          <section className="space-y-4 rounded-sl-lg border border-sl-border p-4 sm:p-5">
            <SettingsSectionHeading icon={IconStore} title="Identitas usaha" description="Informasi utama yang dikenali pelanggan." />
            <div className="grid gap-4 sm:grid-cols-2">
              <SettingsField label="Nama usaha"><input value={form.name ?? ''} onChange={set('name')} required className={dashInput} /></SettingsField>
              <SettingsField label="Kategori"><input value={form.category ?? ''} onChange={set('category')} placeholder="Kuliner / Fashion / Jasa" className={dashInput} /></SettingsField>
              <div className="sm:col-span-2"><SettingsField label="Deskripsi singkat"><textarea value={form.description ?? ''} onChange={set('description')} rows={3} placeholder="Ceritakan usaha Anda" className={dashInput} /></SettingsField></div>
            </div>
          </section>
          <section className="space-y-4 rounded-sl-lg border border-sl-border p-4 sm:p-5">
            <SettingsSectionHeading icon={IconMapPin} title="Lokasi dan kontak" description="Bantu pelanggan menemukan dan menghubungi toko." />
            <div className="grid gap-4 sm:grid-cols-2">
              <SettingsField label="Kota / area"><input value={form.city ?? ''} onChange={set('city')} placeholder="Tegal" className={dashInput} /></SettingsField>
              <SettingsField label="Alamat lengkap"><input value={form.address ?? ''} onChange={set('address')} placeholder="Jl. Gajah Mada No. 12" className={dashInput} /></SettingsField>
              <SettingsField label="Jam buka"><input value={form.open_hours ?? ''} onChange={set('open_hours')} placeholder="Setiap hari 08.00 - 21.00" className={dashInput} /></SettingsField>
              <SettingsField label="WhatsApp"><input value={form.whatsapp ?? ''} onChange={set('whatsapp')} placeholder="081234567890" className={dashInput} /></SettingsField>
            </div>
          </section>
          <section className="space-y-4 rounded-sl-lg border border-sl-border p-4 sm:p-5">
            <SettingsSectionHeading icon={IconPalette} title="Tampilan dan komunikasi" description="Atur identitas visual dan gaya bahasa usaha." />
            <div className="grid gap-4 sm:grid-cols-2">
              <SettingsField label="Gaya bahasa"><select value={form.tone ?? 'santai'} onChange={set('tone')} className={dashInput}>
                {['santai', 'ramah', 'promosional', 'formal'].map(tone => <option key={tone} value={tone}>{tone}</option>)}
              </select></SettingsField>
              <SettingsField label="Slug halaman publik" hint="Bagian akhir alamat halaman toko."><input value={form.slug ?? ''} onChange={set('slug')} placeholder="warung-bu-sri" className={dashInput} /></SettingsField>
              <div>
                <span className="text-sl-label font-semibold text-sl-on-surface">Warna merek</span>
                <div className="mt-1.5 flex items-center gap-2">
                  <input aria-label="Pilih warna merek" type="color" value={/^#[0-9a-f]{6}$/i.test(form.brand_color ?? '') ? form.brand_color : '#4c1d95'} onChange={set('brand_color')} className="h-11 w-14 shrink-0 cursor-pointer rounded-sl-md border border-sl-border bg-sl-surface p-1" />
                  <input aria-label="Kode warna merek" value={form.brand_color ?? ''} onChange={set('brand_color')} className={dashInput} />
                </div>
              </div>
              <div className="sm:col-span-2">
                <span className="text-sl-label font-semibold text-sl-on-surface">Logo usaha</span>
                <div className="mt-1.5 flex flex-wrap items-center gap-3 rounded-sl-md border border-sl-border bg-sl-neutral/25 p-3">
                  {logoUrl && <img src={logoUrl} alt="Logo usaha" className="h-12 w-12 rounded-lg border border-sl-border object-cover" />}
                  <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-sl-border bg-sl-surface px-3 text-sl-label font-semibold focus-within:outline-2 focus-within:outline-sl-primary">
                    <IconExternal className="h-4 w-4 text-sl-primary" /> {logoUrl ? 'Ganti logo' : 'Pilih logo'}
                    <input type="file" accept="image/*" onChange={uploadLogo} disabled={busy} className="sr-only" />
                  </label>
                  {logoUrl && <button type="button" disabled={busy}
                    onClick={() => {
                      setForm(current => ({ ...current, logo_path: '' }))
                      setNote('Logo dihapus dari formulir. Simpan profil untuk menerapkan perubahan.')
                    }}
                    className="inline-flex min-h-10 items-center rounded-full border border-sl-error/30 px-3 text-sl-label font-semibold text-sl-error hover:bg-sl-error/5 focus-visible:outline-2 focus-visible:outline-sl-error disabled:opacity-50">
                    Hapus logo
                  </button>}
                </div>
                <p className="mt-1 text-[12px] text-sl-muted">Perubahan logo diterapkan setelah profil disimpan.</p>
              </div>
            </div>
          </section>
          <label className="flex cursor-pointer items-center gap-3 rounded-sl-md border border-sl-border bg-sl-neutral/25 p-3">
            <input type="checkbox" checked={Boolean(form.is_directory_visible)} onChange={set('is_directory_visible')} className="h-4 w-4 accent-sl-primary" />
            <span><span className="block text-sl-label font-semibold text-sl-on-surface">Tampil di Direktori Publik</span>
              <span className="block text-[12px] text-sl-muted">Izinkan toko ditampilkan di direktori sesuai status verifikasi.</span></span>
          </label>
          <div className="flex justify-end border-t border-sl-border pt-4">
            <button disabled={busy} className={dashBtnPrimary}>{busy ? 'Menyimpan…' : 'Simpan profil'}</button>
          </div>
        </form>
      </DashPanel>
    </div>
  )
}

export default Profile
