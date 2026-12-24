import { useEffect, useState } from 'react'
import { api } from '../../lib/api.js'
import { setMeta } from '../../lib/meta.js'
import { input } from '../../lib/ui.js'
import BusinessCard from './BusinessCard.jsx'

function PublicExplore() {
  const [filters, setFilters] = useState({ categories: [], cities: [] })
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('')
  const [city, setCity] = useState('')
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    setMeta({
      title: 'Direktori UMKM - Sellora',
      description: 'Cari UMKM berdasarkan nama usaha, nama menu, kategori, dan area.',
    })
    api('/api/v1/public/filters')
      .then((data) => setFilters(data))
      .catch(() => {})
  }, [])

  useEffect(() => {
    const timer = setTimeout(() => {
      const params = new URLSearchParams()
      if (q.trim()) params.set('q', q.trim())
      if (category) params.set('category', category)
      if (city) params.set('city', city)
      setLoading(true)
      api(`/api/v1/public/businesses${params.toString() ? `?${params}` : ''}`)
        .then((list) => {
          setItems(list)
          setError('')
        })
        .catch((err) => setError(err.message))
        .finally(() => setLoading(false))
    }, 250)
    return () => clearTimeout(timer)
  }, [q, category, city])

  const hasFilter = Boolean(q.trim() || category || city)

  return (
    <main className="mx-auto w-full max-w-5xl px-4 pb-12 pt-6 text-left">
      <h1 className="text-2xl font-bold text-slate-900">Direktori UMKM</h1>
      <p className="mt-1 text-sm text-slate-600">Cari nama usaha atau nama menu, saring juga per kategori dan area.</p>

      <div className="mt-4 space-y-3">
        <input
          type="search"
          value={q}
          onChange={(event) => setQ(event.target.value)}
          placeholder="Cari usaha atau menu, misal nasi jamblang"
          className={`${input} w-full`}
          aria-label="Cari UMKM atau menu"
        />
        <div className="grid grid-cols-2 gap-3">
          <select value={category} onChange={(event) => setCategory(event.target.value)} className={input} aria-label="Filter kategori">
            <option value="">Semua kategori</option>
            {filters.categories.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
          <select value={city} onChange={(event) => setCity(event.target.value)} className={input} aria-label="Filter area">
            <option value="">Semua area</option>
            {filters.cities.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && <p className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}

      <p className="mt-5 text-xs font-semibold uppercase tracking-wide text-slate-500">Hasil ({items.length})</p>

      {loading ? (
        <p className="mt-3 text-sm text-slate-500">Memuat…</p>
      ) : items.length === 0 ? (
        <div className="mt-3 rounded-xl border border-dashed border-slate-300 px-4 py-8 text-center">
          <p className="text-sm text-slate-600">
            {hasFilter ? 'Tidak ada UMKM yang cocok dengan pencarianmu.' : 'Belum ada UMKM yang tampil di direktori.'}
          </p>
          {hasFilter && (
            <button
              type="button"
              onClick={() => {
                setQ('')
                setCategory('')
                setCity('')
              }}
              className="mt-3 text-sm font-semibold text-violet-700 hover:underline"
            >
              Hapus semua filter
            </button>
          )}
        </div>
      ) : (
        <ul className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((b) => (
            <li key={b.id}>
              <BusinessCard item={b} />
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}

export default PublicExplore
