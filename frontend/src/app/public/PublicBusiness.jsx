import { useEffect, useState } from 'react'
import { api, API_BASE, rupiah } from '../../lib/api.js'
import { setMeta } from '../../lib/meta.js'
import { Link } from '../router.jsx'

function socialUrl(platform, accountName) {
  const handle = String(accountName ?? '').replace(/^@/, '')
  if (!handle) return ''
  if (platform === 'instagram') return `https://instagram.com/${handle}`
  if (platform === 'facebook') return `https://facebook.com/${handle}`
  return ''
}

function PublicBusiness({ slug }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let alive = true
    api(`/api/v1/public/businesses/${slug}`)
      .then((item) => {
        if (!alive) return
        setData(item)
        const poster = item.promos?.find((p) => p.poster_path)?.poster_path
        const imagePath = poster || item.logo_path || item.products?.find((p) => p.photo_path)?.photo_path
        setMeta({
          title: `${item.name} - ${item.category || 'UMKM'} ${item.city ? `di ${item.city}` : ''}`.trim(),
          description: item.description || `Katalog menu dan promo terbaru ${item.name}.`,
          image: imagePath ? `${API_BASE}/${imagePath.startsWith('posters/') ? 'posters' : 'media'}/${imagePath.replace(/^posters\//, '')}` : undefined,
          url: `${window.location.origin}/umkm/${item.slug}`,
        })
      })
      .catch((err) => alive && setError(err.message))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [slug])

  if (loading) return <main className="mx-auto max-w-5xl px-4 py-8 text-sm text-slate-500">Memuat toko…</main>
  if (error) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-8">
        <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>
        <Link href="/umkm" className="mt-4 inline-block text-sm text-violet-700 underline">
          Kembali ke direktori
        </Link>
      </main>
    )
  }

  const {
    name,
    category,
    city,
    address,
    open_hours: openHours,
    description,
    whatsapp,
    logo_url: logoUrl,
    products = [],
    promos = [],
    accounts = [],
  } = data

  const waNumber = String(whatsapp ?? '').replace(/[^0-9]/g, '')

  return (
    <main className="mx-auto w-full max-w-5xl px-4 pb-12 pt-4 text-left">
      <Link href="/umkm" className="text-sm font-semibold text-violet-700 hover:underline">
        ← Direktori UMKM
      </Link>

      <header className="mt-3 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="flex items-start gap-4">
          {logoUrl ? (
            <img src={logoUrl} alt={`Logo ${name}`} className="h-16 w-16 shrink-0 rounded-xl object-cover" />
          ) : (
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-lg font-bold text-violet-700">
              {name?.slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">{name}</h1>
            <p className="text-sm text-slate-500">
              {category || 'UMKM'}
              {city ? ` · ${city}` : ''}
            </p>
            {description && <p className="mt-2 text-sm text-slate-600">{description}</p>}
          </div>
        </div>

        <dl className="mt-4 space-y-1 text-sm text-slate-600">
          {address && (
            <div className="flex gap-2">
              <dt className="w-16 shrink-0 text-slate-400">Alamat</dt>
              <dd>{address}</dd>
            </div>
          )}
          {openHours && (
            <div className="flex gap-2">
              <dt className="w-16 shrink-0 text-slate-400">Jam buka</dt>
              <dd>{openHours}</dd>
            </div>
          )}
        </dl>

        <div className="mt-4 flex flex-wrap gap-2">
          {waNumber && (
            <a
              href={`https://wa.me/${waNumber}`}
              target="_blank"
              rel="noreferrer"
              className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              Chat WhatsApp
            </a>
          )}
          {accounts.map((acc) => {
            const url = socialUrl(acc.platform, acc.account_handle)
            if (!url) return null
            return (
              <a
                key={acc.id}
                href={url}
                target="_blank"
                rel="noreferrer"
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:border-violet-300"
              >
                {acc.platform === 'instagram' ? 'Instagram' : 'Facebook'} {acc.account_handle}
              </a>
            )
          })}
        </div>
      </header>

      <section className="mt-8">
        <h2 className="mb-3 font-semibold text-slate-900">Katalog menu ({products.length})</h2>
        {products.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500">
            Pemilik usaha belum menambahkan menu.
          </p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {products.map((p) => (
              <li
                key={p.id}
                className={`flex gap-3 rounded-xl border p-3 ${p.available ? 'border-slate-200 bg-white' : 'border-slate-200 bg-slate-50'}`}
              >
                {p.photo_url ? (
                  <img src={p.photo_url} alt={p.name} className={`h-20 w-20 shrink-0 rounded-lg object-cover ${p.available ? '' : 'opacity-50'}`} loading="lazy" />
                ) : (
                  <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs text-slate-400">
                    No foto
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-slate-900">{p.name}</p>
                    {!p.available && (
                      <span className="rounded-full bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-700">Habis</span>
                    )}
                  </div>
                  <p className="text-sm text-violet-700">{rupiah(p.price)}</p>
                  {p.description && <p className="text-xs text-slate-600">{p.description}</p>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-8">
        <h2 className="mb-3 font-semibold text-slate-900">Promo & konten terbaru ({promos.length})</h2>
        {promos.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500">
            Belum ada promo tayang. Konten muncul di sini setelah dipublikasikan dari dashboard.
          </p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {promos.map((post) => (
              <li key={post.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                {post.poster_url && (
                  <img src={post.poster_url} alt={`Poster ${post.hook}`} className="aspect-square w-full object-cover" loading="lazy" />
                )}
                <div className="space-y-1 p-3">
                  {post.content_type && (
                    <p className="text-xs font-semibold uppercase tracking-wide text-violet-600">{post.content_type}</p>
                  )}
                  <p className="text-sm font-semibold text-slate-900">{post.hook}</p>
                  <p className="text-sm text-slate-600">{post.caption}</p>
                  {post.hashtags && <p className="text-xs text-slate-400">{post.hashtags}</p>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  )
}

export default PublicBusiness
