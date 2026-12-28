import '@fontsource/plus-jakarta-sans/400.css'
import '@fontsource/plus-jakarta-sans/600.css'
import '@fontsource/plus-jakarta-sans/700.css'
import '@fontsource/plus-jakarta-sans/800.css'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/600.css'

import { useEffect, useState } from 'react'
import { api } from '../../lib/api.js'
import { setMeta } from '../../lib/meta.js'
import { SiteFooter } from './landing/ClosingSection.jsx'
import { IconClose, IconError, IconSearch } from './landing/Icons.jsx'
import { LandingBusinessCard } from './landing/LandingBusinessCard.jsx'
import { Navbar } from './landing/Navbar.jsx'

function ExploreSkeleton({ count = 6 }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-sl-md md:gap-sl-lg">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="overflow-hidden rounded-sl-lg border border-sl-border bg-sl-surface p-4 md:p-5 animate-pulse"
          aria-hidden="true"
        >
          <div className="aspect-[16/10] w-full rounded-sl-md bg-sl-dawn/35" />
          <div className="mt-4 flex items-center gap-3">
            <div className="h-11 w-11 shrink-0 rounded-sl-md bg-sl-dawn/50" />
            <div className="flex-1 space-y-2">
              <div className="h-5 w-3/4 rounded-full bg-sl-border" />
              <div className="h-3.5 w-1/2 rounded-full bg-sl-border/70" />
            </div>
          </div>
          <div className="mt-5 flex items-center justify-between border-t border-sl-border pt-3.5">
            <div className="h-4 w-20 rounded-full bg-sl-border" />
            <div className="h-9 w-9 rounded-full bg-sl-border/70" />
          </div>
        </div>
      ))}
    </div>
  )
}

function PublicExplore() {
  const [filters, setFilters] = useState({ categories: [], cities: [] })
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('')
  const [city, setCity] = useState('')
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadTick, setReloadTick] = useState(0)

  useEffect(() => {
    setMeta({
      title: 'Direktori UMKM - Sellora',
      description: 'Cari UMKM berdasarkan nama usaha, nama menu, kategori, dan area.',
    })
    api('/api/v1/public/filters')
      .then((data) => setFilters(data || { categories: [], cities: [] }))
      .catch(() => {})
  }, [])

  useEffect(() => {
    let alive = true
    const timer = setTimeout(() => {
      const params = new URLSearchParams()
      if (q.trim()) params.set('q', q.trim())
      if (category) params.set('category', category)
      if (city) params.set('city', city)
      setLoading(true)
      api(`/api/v1/public/businesses${params.toString() ? `?${params}` : ''}`)
        .then((list) => {
          if (!alive) return
          setItems(Array.isArray(list) ? list : [])
          setError('')
        })
        .catch((err) => alive && setError(err.message))
        .finally(() => alive && setLoading(false))
    }, 250)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [q, category, city, reloadTick])

  const hasFilter = Boolean(q.trim() || category || city)

  const clearAllFilters = () => {
    setQ('')
    setCategory('')
    setCity('')
  }

  return (
    <div className="sl-explore min-h-screen w-full bg-sl-neutral text-sl-on-surface font-sl-body antialiased flex flex-col">
      <Navbar forceLight />

      <main className="flex-1 w-full max-w-[1200px] mx-auto px-sl-md md:px-sl-lg pt-24 pb-16 md:pt-28 md:pb-20">
        {/* Header Direktori ringkas & jelas */}
        <div className="flex flex-col gap-2 pb-6 border-b border-sl-border">
          <h1 className="font-sl-display text-[32px] leading-[1.15] md:text-[42px] font-extrabold tracking-[-0.02em] text-sl-on-surface">
            Direktori UMKM
          </h1>
          <p className="font-sl-body text-sl-body md:text-sl-body-lg text-sl-muted max-w-[54ch]">
            Cari nama usaha atau nama menu, saring juga per kategori dan area.
          </p>
        </div>

        {/* Bar Pencarian & Filter */}
        <div className="mt-6 grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-6 relative">
            <IconSearch className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-sl-muted" />
            <input
              type="search"
              value={q}
              onChange={(event) => setQ(event.target.value)}
              placeholder="Cari usaha atau menu, misal nasi jamblang"
              aria-label="Cari UMKM atau menu"
              className="w-full min-h-[44px] rounded-sl-md border border-sl-border bg-sl-surface pl-10 pr-10 py-2.5 font-sl-body text-sl-body text-sl-on-surface placeholder:text-sl-muted/75 focus:border-sl-primary focus:outline-none transition-colors"
            />
            {q && (
              <button
                type="button"
                onClick={() => setQ('')}
                aria-label="Hapus kata kunci"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 grid h-7 w-7 place-items-center rounded-full text-sl-muted hover:bg-sl-neutral hover:text-sl-on-surface cursor-pointer"
              >
                <IconClose className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 md:col-span-6 gap-3">
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              aria-label="Filter kategori"
              className="w-full min-h-[44px] rounded-sl-md border border-sl-border bg-sl-surface px-3.5 py-2.5 font-sl-body text-sl-body text-sl-on-surface focus:border-sl-primary focus:outline-none transition-colors cursor-pointer"
            >
              <option value="">Semua kategori</option>
              {filters.categories.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>

            <select
              value={city}
              onChange={(event) => setCity(event.target.value)}
              aria-label="Filter area"
              className="w-full min-h-[44px] rounded-sl-md border border-sl-border bg-sl-surface px-3.5 py-2.5 font-sl-body text-sl-body text-sl-on-surface focus:border-sl-primary focus:outline-none transition-colors cursor-pointer"
            >
              <option value="">Semua area</option>
              {filters.cities.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Info Jumlah Hasil & Reset Filter */}
        <div className="mt-6 mb-4 flex flex-wrap items-center justify-between gap-2">
          <p className="font-sl-body text-sl-label text-sl-muted">
            {loading ? 'Memuat direktori…' : `Menampilkan ${items.length} UMKM`}
          </p>
          {hasFilter && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="font-sl-body text-sl-label font-semibold text-sl-primary hover:underline cursor-pointer"
            >
              Hapus semua filter
            </button>
          )}
        </div>

        {/* State Error */}
        {error && (
          <div
            role="alert"
            className="mb-6 rounded-sl-md border border-sl-error/30 bg-sl-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5">
              <IconError className="w-5 h-5 text-sl-error shrink-0 mt-0.5" />
              <div>
                <p className="font-sl-display text-sl-body font-bold text-sl-on-surface">
                  Gagal memuat daftar UMKM
                </p>
                <p className="font-sl-body text-sl-label text-sl-muted">{error}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setReloadTick((n) => n + 1)}
              className="inline-flex items-center justify-center bg-sl-neutral border border-sl-border text-sl-on-surface font-sl-body text-sl-label px-4 py-2 rounded-full min-h-[40px] hover:border-sl-primary cursor-pointer shrink-0"
            >
              Coba lagi
            </button>
          </div>
        )}

        {/* Daftar UMKM */}
        {loading ? (
          <ExploreSkeleton count={6} />
        ) : items.length === 0 ? (
          <div className="rounded-sl-lg border border-dashed border-sl-border bg-sl-surface/80 px-6 py-12 text-center">
            <p className="font-sl-display text-sl-title font-bold text-sl-on-surface">
              {hasFilter ? 'Tidak ada UMKM yang cocok' : 'Belum ada UMKM yang tampil di direktori'}
            </p>
            <p className="mt-1 font-sl-body text-sl-body text-sl-muted">
              {hasFilter
                ? 'Coba ubah kata kunci atau reset filter yang aktif.'
                : 'UMKM yang sudah aktif akan muncul di sini.'}
            </p>
            {hasFilter && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="mt-4 inline-flex items-center justify-center rounded-full bg-sl-primary px-5 py-2.5 min-h-[44px] font-sl-body text-sl-label text-sl-on-primary cursor-pointer"
              >
                Hapus semua filter
              </button>
            )}
          </div>
        ) : (
          <ul className="grid grid-cols-1 items-stretch sm:grid-cols-2 lg:grid-cols-3 gap-sl-md md:gap-sl-lg">
            {items.map((b) => (
              <li key={b.id} className="h-full">
                <LandingBusinessCard item={b} />
              </li>
            ))}
          </ul>
        )}
      </main>

      <SiteFooter />
    </div>
  )
}

export default PublicExplore
