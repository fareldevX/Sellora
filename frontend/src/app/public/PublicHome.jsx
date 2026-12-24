import { useEffect, useState } from 'react'
import { api } from '../../lib/api.js'
import { setMeta } from '../../lib/meta.js'
import { Link } from '../router.jsx'
import BusinessCard from './BusinessCard.jsx'

function PublicHome() {
  const [businesses, setBusinesses] = useState([])
  const [feed, setFeed] = useState([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setMeta({
      title: 'Sellora - Direktori UMKM & Promo Lokal',
      description: 'Temukan UMKM di sekitarmu: katalog menu, promo terbaru, dan kontak langsung pemilik usaha.',
    })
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
    <main className="mx-auto w-full max-w-5xl px-4 pb-12 text-left">
      <section className="rounded-3xl bg-gradient-to-br from-violet-700 to-violet-500 px-5 py-10 text-white sm:px-10">
        <p className="text-xs font-semibold uppercase tracking-widest text-violet-100">Sellora</p>
        <h1 className="mt-2 text-3xl font-bold leading-tight sm:text-4xl">
          Promo dan katalog UMKM di sekitarmu, di satu tempat
        </h1>
        <p className="mt-3 max-w-xl text-sm text-violet-50">
          Pemilik usaha mengatur menu dan jadwal konten di dashboard. Pengunjung cukup buka direktori untuk lihat menu
          dan promo yang sedang aktif.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/umkm"
            className="rounded-xl bg-white px-5 py-3 text-sm font-semibold text-violet-700 hover:bg-violet-50"
          >
            Jelajahi UMKM
          </Link>
          <Link
            href="/dashboard"
            className="rounded-xl border border-white/60 px-5 py-3 text-sm font-semibold text-white hover:bg-white/10"
          >
            Daftar / Masuk UMKM
          </Link>
        </div>
      </section>

      {error && <p className="mt-6 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}

      <section className="mt-8">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="font-semibold text-slate-900">Promo terbaru hari ini</h2>
          <Link href="/umkm" className="text-xs font-semibold text-violet-700 hover:underline">
            Semua UMKM
          </Link>
        </div>
        {loading ? (
          <p className="text-sm text-slate-500">Memuat promo…</p>
        ) : feed.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500">
            Belum ada promo yang tayang. Promo muncul di sini setelah pemilik usaha mempublikasikan konten.
          </p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {feed.map((post) => (
              <li key={post.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                {post.poster_url && (
                  <Link href={`/umkm/${post.business_slug}`}>
                    <img src={post.poster_url} alt={`Poster ${post.hook}`} className="aspect-square w-full object-cover" />
                  </Link>
                )}
                <div className="space-y-1 p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-violet-600">{post.business_name}</p>
                  <p className="text-sm font-semibold text-slate-900">{post.hook}</p>
                  <p className="line-clamp-3 text-sm text-slate-600">{post.caption}</p>
                  {post.business_slug && (
                    <Link href={`/umkm/${post.business_slug}`} className="inline-block text-xs font-semibold text-violet-700 hover:underline">
                      Lihat toko
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-10">
        <h2 className="mb-3 font-semibold text-slate-900">UMKM aktif ({businesses.length})</h2>
        {loading ? (
          <p className="text-sm text-slate-500">Memuat direktori…</p>
        ) : businesses.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500">
            Belum ada UMKM yang tampil di direktori.
          </p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {businesses.map((b) => (
              <li key={b.id}>
                <BusinessCard item={b} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  )
}

export default PublicHome
