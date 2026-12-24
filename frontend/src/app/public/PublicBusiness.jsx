import { useEffect, useState } from 'react'
import { api, rupiah } from '../../lib/api.js'
import { Link } from '../router.jsx'

function PublicBusiness({ slug }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let alive = true
    api(`/api/v1/public/businesses/${slug}`)
      .then((item) => alive && setData(item))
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
        <Link href="/" className="mt-4 inline-block text-sm text-violet-700 underline">
          Kembali ke direktori
        </Link>
      </main>
    )
  }

  const { name, category, city, description, whatsapp, products = [], promos = [] } = data

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8 text-left">
      <Link href="/" className="text-sm text-violet-700 underline">
        ← Direktori
      </Link>
      <header className="mt-3 mb-6">
        <h1 className="text-2xl font-bold text-slate-900">{name}</h1>
        <p className="text-sm text-slate-500">
          {category || 'UMKM'} {city ? `· ${city}` : ''}
        </p>
        {description && <p className="mt-2 text-sm text-slate-600">{description}</p>}
        {whatsapp && (
          <a href={`https://wa.me/${whatsapp}`} className="mt-3 inline-block rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white">
            Chat WhatsApp
          </a>
        )}
      </header>

      <section className="mb-8">
        <h2 className="mb-3 font-semibold text-slate-900">Menu tersedia ({products.length})</h2>
        {products.length === 0 ? (
          <p className="text-sm text-slate-500">Belum ada menu tersedia.</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {products.map((p) => (
              <li key={p.id} className="flex gap-3 rounded-xl border border-slate-200 p-3">
                {p.photo_url && (
                  <img src={p.photo_url} alt={p.name} className="h-20 w-20 shrink-0 rounded-lg object-cover" />
                )}
                <div>
                  <p className="text-sm font-semibold text-slate-900">{p.name}</p>
                  <p className="text-sm text-violet-700">{rupiah(p.price)}</p>
                  {p.description && <p className="text-xs text-slate-600">{p.description}</p>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-3 font-semibold text-slate-900">Promo & postingan ({promos.length})</h2>
        {promos.length === 0 ? (
          <p className="text-sm text-slate-500">Belum ada promo tayang.</p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {promos.map((post) => (
              <li key={post.id} className="overflow-hidden rounded-xl border border-slate-200">
                {post.poster_url && (
                  <img src={post.poster_url} alt={`Poster ${post.hook}`} className="aspect-square w-full object-cover" />
                )}
                <div className="space-y-1 p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-violet-600">{post.content_type}</p>
                  <p className="text-sm font-semibold text-slate-900">{post.hook}</p>
                  <p className="text-sm text-slate-600">{post.caption}</p>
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
