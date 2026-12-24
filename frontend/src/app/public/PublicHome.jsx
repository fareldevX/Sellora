import { useEffect, useState } from 'react'
import { api } from '../../lib/api.js'
import { Link } from '../router.jsx'

function PublicHome() {
  const [businesses, setBusinesses] = useState([])
  const [feed, setFeed] = useState([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let alive = true
    Promise.all([api('/api/v1/public/businesses'), api('/api/v1/public/feed?limit=6')])
      .then(([list, promos]) => {
        if (!alive) return
        setBusinesses(list)
        setFeed(promos)
      })
      .catch((err) => alive && setError(err.message))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [])

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8 text-left">
      <header className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-widest text-violet-600">Sellora</p>
        <h1 className="mt-1 text-3xl font-bold text-slate-900">Direktori UMKM lokal</h1>
        <p className="mt-2 text-sm text-slate-600">
          Cari warung, toko, dan jasa di sekitarmu. Katalog & promo yang tampil di sini sudah dipublikasikan pemiliknya.
        </p>
        <Link href="/dashboard" className="mt-4 inline-block rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white">
          Masuk Dashboard UMKM
        </Link>
      </header>

      {error && <p className="mb-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
      {loading && <p className="text-sm text-slate-500">Memuat direktori…</p>}

      <section className="mb-8">
        <h2 className="mb-3 font-semibold text-slate-900">UMKM aktif ({businesses.length})</h2>
        {businesses.length === 0 && !loading ? (
          <p className="text-sm text-slate-500">Belum ada UMKM yang tampil di direktori.</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {businesses.map((b) => (
              <li key={b.id} className="rounded-xl border border-slate-200 p-4">
                <Link href={`/toko/${b.slug}`} className="text-base font-semibold text-slate-900 underline-offset-2 hover:underline">
                  {b.name}
                </Link>
                <p className="text-xs text-slate-500">
                  {b.category || 'UMKM'} {b.city ? `· ${b.city}` : ''}
                </p>
                {b.description && <p className="mt-2 text-sm text-slate-600">{b.description}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-3 font-semibold text-slate-900">Promo terbaru</h2>
        {feed.length === 0 && !loading ? (
          <p className="text-sm text-slate-500">Belum ada promo yang tayang.</p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {feed.map((post) => (
              <li key={post.id} className="overflow-hidden rounded-xl border border-slate-200">
                {post.poster_url && (
                  <img src={post.poster_url} alt={`Poster ${post.hook}`} className="aspect-square w-full object-cover" />
                )}
                <div className="space-y-1 p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-violet-600">
                    {post.business_name} {post.content_type ? `· ${post.content_type}` : ''}
                  </p>
                  <p className="text-sm font-semibold text-slate-900">{post.hook}</p>
                  <p className="line-clamp-3 text-sm text-slate-600">{post.caption}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  )
}

export default PublicHome
