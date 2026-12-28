import '@fontsource/plus-jakarta-sans/400.css'
import '@fontsource/plus-jakarta-sans/600.css'
import '@fontsource/plus-jakarta-sans/700.css'
import '@fontsource/plus-jakarta-sans/800.css'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/600.css'

import { useEffect, useMemo, useState } from 'react'
import { api, API_BASE, rupiah } from '../../lib/api.js'
import { setMeta } from '../../lib/meta.js'
import { navigate } from '../router.js'
import { Link } from '../router.jsx'
import { SiteFooter } from './landing/ClosingSection.jsx'
import {
  IconArrowRight,
  IconChat,
  IconCheckCircle,
  IconClose,
  IconError,
  IconMapPin,
  IconSchedule,
  IconSearch,
  IconSparkle,
  IconStore,
} from './landing/Icons.jsx'
import { Navbar } from './landing/Navbar.jsx'

function socialUrl(platform, accountName) {
  const handle = String(accountName ?? '').replace(/^@/, '')
  if (!handle) return ''
  if (platform === 'instagram') return `https://instagram.com/${handle}`
  if (platform === 'facebook') return `https://facebook.com/${handle}`
  return ''
}

function initialsOf(name = '') {
  const words = String(name).trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return 'UM'
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return `${words[0][0]}${words[1][0]}`.toUpperCase()
}

function whatsappOrderUrl(waNumber, businessName, itemText) {
  const msg = encodeURIComponent(`Halo ${businessName}, saya tertarik dengan ${itemText} dari halaman Sellora.`)
  return `https://wa.me/${waNumber}?text=${msg}`
}

function StoreSkeleton() {
  return (
    <div className="space-y-8 animate-pulse" aria-hidden="true">
      <div className="rounded-sl-lg border border-sl-border bg-sl-surface p-6">
        <div className="flex items-start gap-4">
          <div className="h-20 w-20 shrink-0 rounded-sl-md bg-sl-dawn/50" />
          <div className="flex-1 space-y-3">
            <div className="h-7 w-1/3 rounded-full bg-sl-border" />
            <div className="h-4 w-1/4 rounded-full bg-sl-border/70" />
            <div className="h-4 w-2/3 rounded-full bg-sl-border/60" />
          </div>
        </div>
        <div className="mt-6 pt-5 border-t border-sl-border grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="h-12 rounded-sl-md bg-sl-border/50" />
          <div className="h-12 rounded-sl-md bg-sl-border/50" />
          <div className="h-12 rounded-sl-md bg-sl-border/50" />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="flex gap-3.5 rounded-sl-lg border border-sl-border bg-sl-surface p-4">
            <div className="h-24 w-24 shrink-0 rounded-sl-md bg-sl-dawn/35" />
            <div className="flex-1 space-y-2.5">
              <div className="h-4 w-2/3 rounded-full bg-sl-border" />
              <div className="h-4 w-1/3 rounded-full bg-sl-dawn/60" />
              <div className="h-3.5 w-full rounded-full bg-sl-border/60" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function PublicBusiness({ slug }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [reloadTick, setReloadTick] = useState(0)
  const [topCopied, setTopCopied] = useState(false)

  useEffect(() => {
    let alive = true
    api(`/api/v1/public/businesses/${slug}`)
      .then((item) => {
        if (!alive) return
        setData(item)
        setError('')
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
  }, [slug, reloadTick])

  const handleRetry = () => {
    setLoading(true)
    setError('')
    setReloadTick((n) => n + 1)
  }

  const handleBack = () => {
    if (window.history.length > 1) {
      window.history.back()
      return
    }
    navigate('/umkm')
  }

  const handleQuickShare = () => {
    if (!navigator.clipboard) return
    navigator.clipboard.writeText(window.location.href).then(() => {
      setTopCopied(true)
      setTimeout(() => setTopCopied(false), 2000)
    }).catch(() => {})
  }

  return (
    <div className="sl-store min-h-screen w-full bg-sl-neutral text-sl-on-surface font-sl-body antialiased flex flex-col">
      <Navbar forceLight />

      <main className="flex-1 w-full max-w-[1200px] mx-auto px-sl-md md:px-sl-lg pt-24 pb-16 md:pt-28 md:pb-20">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          {/* Kiri: Tombol Kembali + Path Biasa */}
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={handleBack}
              className="inline-flex items-center gap-1.5 rounded-full border border-sl-border bg-sl-surface px-3.5 py-1.5 font-sl-body text-sl-label font-semibold text-sl-on-surface hover:border-sl-primary transition-colors cursor-pointer shrink-0"
            >
              ← Kembali
            </button>

            <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 font-sl-body text-sl-label text-sl-muted min-w-0">
              <Link href="/" className="hover:text-sl-on-surface transition-colors">
                Beranda
              </Link>
              <span className="text-sl-muted/60">/</span>
              <Link href="/umkm" className="hover:text-sl-on-surface transition-colors">
                Direktori UMKM
              </Link>
              {data?.name && (
                <>
                  <span className="text-sl-muted/60">/</span>
                  <span className="font-semibold text-sl-on-surface truncate">{data.name}</span>
                </>
              )}
            </nav>
          </div>

          {/* Kanan: Info lokasi + Salin tautan cepat */}
          {data && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {data.city && (
                <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-sl-border bg-sl-surface px-3 py-1.5 font-sl-body text-sl-label text-sl-muted">
                  <IconMapPin className="w-3.5 h-3.5 text-sl-primary" />
                  {data.city}
                </span>
              )}
              <button
                type="button"
                onClick={handleQuickShare}
                className="inline-flex items-center gap-1.5 rounded-full border border-sl-border bg-sl-surface px-3.5 py-1.5 font-sl-body text-sl-label font-semibold text-sl-on-surface hover:border-sl-primary transition-colors cursor-pointer"
              >
                {topCopied ? 'Tautan tersalin!' : 'Bagikan toko'}
              </button>
            </div>
          )}
        </div>

        {loading ? (
          <StoreSkeleton />
        ) : error ? (
          <div
            role="alert"
            className="rounded-sl-lg border border-sl-error/30 bg-sl-surface p-5 md:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="flex items-start gap-3">
              <IconError className="w-5 h-5 text-sl-error shrink-0 mt-0.5" />
              <div>
                <p className="font-sl-display text-sl-body font-bold text-sl-on-surface">
                  Toko tidak dapat dimuat
                </p>
                <p className="font-sl-body text-sl-label text-sl-muted">{error}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Link
                href="/umkm"
                className="inline-flex items-center justify-center rounded-full border border-sl-border bg-sl-neutral px-4 py-2 min-h-[42px] font-sl-body text-sl-label text-sl-on-surface hover:border-sl-primary"
              >
                Kembali ke direktori
              </Link>
              <button
                type="button"
                onClick={handleRetry}
                className="inline-flex items-center justify-center rounded-full bg-sl-primary px-4 py-2 min-h-[42px] font-sl-body text-sl-label text-sl-on-primary cursor-pointer"
              >
                Coba lagi
              </button>
            </div>
          </div>
        ) : (
          <StoreContent data={data} />
        )}
      </main>

      <SiteFooter />
    </div>
  )
}

function StoreContent({ data }) {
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

  const [menuQuery, setMenuQuery] = useState('')
  const [onlyAvailable, setOnlyAvailable] = useState(false)
  const [copiedKey, setCopiedKey] = useState('')
  const [lightbox, setLightbox] = useState(null) // { src, title, subtitle }
  const [inquiryItems, setInquiryItems] = useState([]) // [{ key, kind: 'menu'|'promo', name, price, qty }]
  const [inquiryOpen, setInquiryOpen] = useState(false)

  const toggleInquiryItem = (item) => {
    setInquiryItems((prev) => {
      const exists = prev.some((x) => x.key === item.key)
      if (exists) {
        const next = prev.filter((x) => x.key !== item.key)
        if (next.length === 0) setInquiryOpen(false)
        return next
      }
      return [...prev, { ...item, qty: item.qty ?? 1 }]
    })
  }

  const updateInquiryQty = (key, delta) => {
    setInquiryItems((prev) => {
      const next = prev
        .map((x) => (x.key === key ? { ...x, qty: x.qty + delta } : x))
        .filter((x) => x.qty > 0)
      if (next.length === 0) setInquiryOpen(false)
      return next
    })
  }

  const clearInquiry = () => {
    setInquiryItems([])
    setInquiryOpen(false)
  }

  const inquiryMap = useMemo(() => {
    const map = new Map()
    inquiryItems.forEach((item) => map.set(item.key, item))
    return map
  }, [inquiryItems])

  const totalInquiryCount = useMemo(
    () => inquiryItems.reduce((sum, item) => sum + (item.kind === 'menu' ? item.qty : 1), 0),
    [inquiryItems],
  )

  const inquirySubtotal = useMemo(
    () => inquiryItems.reduce((sum, item) => sum + (item.kind === 'menu' ? Number(item.price || 0) * item.qty : 0), 0),
    [inquiryItems],
  )

  const inquiryMessage = useMemo(() => {
    if (inquiryItems.length === 0) return ''
    const lines = inquiryItems.map((item) =>
      item.kind === 'menu'
        ? `- ${item.qty}x ${item.name} (${rupiah(item.price)})`
        : `- Promo: ${item.name}`,
    )
    return `Halo ${name}, saya ingin bertanya / memesan item berikut dari halaman Sellora:\n${lines.join('\n')}\nMohon info ketersediaannya ya. Terima kasih!`
  }, [inquiryItems, name])

  const waNumber = String(whatsapp ?? '').replace(/[^0-9]/g, '')
  const inquiryWaUrl = waNumber && inquiryMessage ? `https://wa.me/${waNumber}?text=${encodeURIComponent(inquiryMessage)}` : ''

  const initials = initialsOf(name)
  const availableCount = products.filter((p) => p.available).length
  const hasUnavailable = products.some((p) => !p.available)
  const coverPreview = promos.find((p) => p.poster_url)?.poster_url || products.find((p) => p.photo_url)?.photo_url || ''

  const filteredProducts = useMemo(() => {
    const q = menuQuery.trim().toLowerCase()
    return products.filter((p) => {
      if (onlyAvailable && !p.available) return false
      if (!q) return true
      return (
        String(p.name || '').toLowerCase().includes(q) ||
        String(p.description || '').toLowerCase().includes(q)
      )
    })
  }, [products, menuQuery, onlyAvailable])

  useEffect(() => {
    if (!lightbox) return
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setLightbox(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [lightbox])

  const copyText = (key, text) => {
    if (!navigator.clipboard) return
    navigator.clipboard.writeText(text).then(() => {
      setCopiedKey(key)
      setTimeout(() => setCopiedKey((curr) => (curr === key ? '' : curr)), 2000)
    }).catch(() => {})
  }

  const mapsUrl = address
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([name, address, city].filter(Boolean).join(', '))}`
    : ''

  return (
    <>
      <div className="flex flex-col gap-10">
        {/* Profil & Informasi Toko Terpadu (Full-Width, tanpa sidebar) */}
        <header className="overflow-hidden rounded-sl-lg border border-sl-border bg-sl-surface">
          {coverPreview ? (
            <div className="relative h-36 sm:h-48 w-full overflow-hidden border-b border-sl-border bg-sl-neutral">
              <img
                src={coverPreview}
                alt={`Suasana ${name}`}
                className="h-full w-full object-cover"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-sl-night/55 via-sl-night/10 to-transparent"
              />
            </div>
          ) : (
            <div className="h-14 w-full border-b border-sl-border bg-gradient-to-r from-sl-dawn/55 via-sl-neutral to-sl-dawn/35" />
          )}

          <div className="p-5 md:p-7">
            <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-5">
              {/* Identitas Toko */}
              <div className="flex flex-col sm:flex-row sm:items-start gap-4 md:gap-5 min-w-0">
                {logoUrl ? (
                  <img
                    src={logoUrl}
                    alt={`Logo ${name}`}
                    className={`h-18 w-18 md:h-20 md:w-20 shrink-0 rounded-sl-md border-2 border-sl-surface bg-sl-surface object-cover shadow-sm ${
                      coverPreview ? '-mt-12 sm:-mt-14 relative z-10' : ''
                    }`}
                  />
                ) : (
                  <div
                    className={`grid h-18 w-18 md:h-20 md:w-20 shrink-0 place-items-center rounded-sl-md border-2 border-sl-surface bg-sl-dawn font-sl-display text-sl-headline font-extrabold text-sl-on-surface shadow-sm ${
                      coverPreview ? '-mt-12 sm:-mt-14 relative z-10' : ''
                    }`}
                  >
                    {initials}
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-sl-success/10 px-2.5 py-0.5 font-sl-body text-sl-label font-semibold text-sl-success">
                      <IconCheckCircle className="w-3.5 h-3.5" />
                      UMKM Terverifikasi
                    </span>
                    <span className="font-sl-body text-sl-label font-semibold text-sl-primary">
                      {category || 'UMKM'}
                      {city ? ` · ${city}` : ''}
                    </span>
                  </div>

                  <h1 className="mt-2 font-sl-display text-[26px] leading-[1.2] md:text-[34px] font-extrabold tracking-[-0.02em] text-sl-on-surface">
                    {name}
                  </h1>

                  {description && (
                    <p className="mt-2 font-sl-body text-sl-body text-sl-muted max-w-[65ch] leading-relaxed">
                      {description}
                    </p>
                  )}
                </div>
              </div>

              {/* Aksi Kontak Langsung */}
              {(waNumber || accounts.length > 0) && (
                <div className="flex flex-wrap items-center gap-2.5 shrink-0 md:pt-1">
                  {waNumber && (
                    <a
                      href={`https://wa.me/${waNumber}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center justify-center gap-2 rounded-full bg-sl-success px-5 py-2.5 min-h-[44px] font-sl-body text-sl-label font-semibold text-sl-surface hover:opacity-95 transition-opacity"
                    >
                      <IconChat className="w-4 h-4" />
                      Chat WhatsApp Toko
                    </a>
                  )}
                  {accounts.map((acc) => {
                    const url = socialUrl(acc.platform, acc.account_name)
                    if (!url) return null
                    return (
                      <a
                        key={acc.id}
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 rounded-full border border-sl-border bg-sl-neutral px-4 py-2 min-h-[44px] font-sl-body text-sl-label font-semibold text-sl-on-surface hover:border-sl-primary transition-colors"
                      >
                        {acc.platform === 'instagram' ? 'Instagram' : 'Facebook'} {acc.account_name}
                        <span className="text-sl-muted">↗</span>
                      </a>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Strip Info Operasional + Statistik Toko */}
            <div className="mt-6 pt-5 border-t border-sl-border grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {address && (
                <div className="flex items-start gap-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-sl-sm bg-sl-neutral border border-sl-border text-sl-primary">
                    <IconMapPin className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-sl-body text-sl-label font-semibold text-sl-muted">Alamat</p>
                    <p className="mt-0.5 font-sl-body text-sl-body text-sl-on-surface">{address}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => copyText('address', address)}
                        className="font-sl-body text-sl-label font-semibold text-sl-primary hover:underline cursor-pointer"
                      >
                        {copiedKey === 'address' ? 'Alamat tersalin!' : 'Salin alamat'}
                      </button>
                      {mapsUrl && (
                        <a
                          href={mapsUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="font-sl-body text-sl-label font-semibold text-sl-success hover:underline"
                        >
                          Buka Maps ↗
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {openHours && (
                <div className="flex items-start gap-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-sl-sm bg-sl-neutral border border-sl-border text-sl-primary">
                    <IconSchedule className="w-4 h-4" />
                  </span>
                  <div>
                    <p className="font-sl-body text-sl-label font-semibold text-sl-muted">Jam buka</p>
                    <p className="mt-0.5 font-sl-body text-sl-body text-sl-on-surface">{openHours}</p>
                    {whatsapp && (
                      <p className="mt-1 font-sl-number text-sl-label text-sl-muted">WA: {whatsapp}</p>
                    )}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between sm:justify-start lg:justify-end gap-5">
                <div className="flex items-center gap-5">
                  <div>
                    <p className="font-sl-body text-sl-label text-sl-muted">Menu tersedia</p>
                    <p className="font-sl-number text-sl-title font-semibold text-sl-on-surface tabular-nums">
                      {availableCount}
                      <span className="text-sl-label font-normal text-sl-muted"> / {products.length}</span>
                    </p>
                  </div>
                  <div className="h-8 w-px bg-sl-border" aria-hidden="true" />
                  <div>
                    <p className="font-sl-body text-sl-label text-sl-muted">Promo aktif</p>
                    <p className="font-sl-number text-sl-title font-semibold text-sl-primary tabular-nums">
                      {promos.length}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Katalog Menu (Full-Width 3 Kolom) */}
        <section id="katalog-menu" className="scroll-mt-24">
          <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-sl-display text-sl-title md:text-[24px] font-bold text-sl-on-surface">
                Katalog Menu ({filteredProducts.length})
              </h2>
              <p className="font-sl-body text-sl-label text-sl-muted">
                Pilih menu untuk melihat detail atau langsung pesan via WhatsApp.
              </p>
            </div>

            {hasUnavailable && (
              <button
                type="button"
                onClick={() => setOnlyAvailable((v) => !v)}
                className={`self-start sm:self-auto inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 font-sl-body text-sl-label font-semibold transition-colors cursor-pointer ${
                  onlyAvailable
                    ? 'border-sl-success bg-sl-success/10 text-sl-success'
                    : 'border-sl-border bg-sl-surface text-sl-muted hover:text-sl-on-surface'
                }`}
              >
                <IconCheckCircle className="w-3.5 h-3.5" />
                Tersedia saja
              </button>
            )}
          </div>

          {products.length > 3 && (
            <div className="mb-5 relative max-w-md">
              <IconSearch className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-sl-muted" />
              <input
                type="search"
                value={menuQuery}
                onChange={(e) => setMenuQuery(e.target.value)}
                placeholder={`Cari menu di ${name}…`}
                aria-label="Cari menu di toko ini"
                className="w-full min-h-[42px] rounded-sl-md border border-sl-border bg-sl-surface pl-10 pr-10 py-2 font-sl-body text-sl-body text-sl-on-surface placeholder:text-sl-muted/75 focus:border-sl-primary focus:outline-none"
              />
              {menuQuery && (
                <button
                  type="button"
                  onClick={() => setMenuQuery('')}
                  aria-label="Hapus pencarian menu"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 grid h-7 w-7 place-items-center rounded-full text-sl-muted hover:bg-sl-neutral cursor-pointer"
                >
                  <IconClose className="w-4 h-4" />
                </button>
              )}
            </div>
          )}

          {products.length === 0 ? (
            <div className="rounded-sl-lg border border-dashed border-sl-border bg-sl-surface/80 px-6 py-10 text-center">
              <IconStore className="w-8 h-8 text-sl-muted/60 mx-auto mb-2" />
              <p className="font-sl-body text-sl-body text-sl-muted">
                Pemilik usaha belum menambahkan menu.
              </p>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="rounded-sl-lg border border-dashed border-sl-border bg-sl-surface/80 px-6 py-10 text-center">
              <p className="font-sl-body text-sl-body text-sl-muted">
                Tidak ada menu yang cocok dengan filter saat ini.
              </p>
              <button
                type="button"
                onClick={() => {
                  setMenuQuery('')
                  setOnlyAvailable(false)
                }}
                className="mt-3 font-sl-body text-sl-label font-semibold text-sl-primary hover:underline cursor-pointer"
              >
                Tampilkan semua menu
              </button>
            </div>
          ) : (
            <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredProducts.map((p) => {
                const itemKey = `menu-${p.id}`
                const selected = inquiryMap.get(itemKey)
                return (
                  <li
                    key={p.id}
                    className={`flex flex-col justify-between gap-3 rounded-sl-lg border p-4 transition-colors ${
                      selected
                        ? 'border-sl-primary bg-sl-surface ring-2 ring-sl-primary/20'
                        : p.available
                          ? 'border-sl-border bg-sl-surface hover:border-sl-primary/50'
                          : 'border-sl-border bg-sl-surface/60 opacity-75'
                    }`}
                  >
                    <div className="flex gap-3.5">
                      {p.photo_url ? (
                        <button
                          type="button"
                          onClick={() =>
                            setLightbox({
                              src: p.photo_url,
                              title: p.name,
                              subtitle: `${rupiah(p.price)} · ${name}`,
                            })
                          }
                          className="h-24 w-24 shrink-0 overflow-hidden rounded-sl-md border border-sl-border/80 bg-sl-neutral cursor-zoom-in"
                        >
                          <img
                            src={p.photo_url}
                            alt={p.name}
                            className={`h-full w-full object-cover ${p.available ? '' : 'grayscale'}`}
                            loading="lazy"
                          />
                        </button>
                      ) : (
                        <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-sl-md border border-sl-border/80 bg-sl-neutral font-sl-body text-sl-label text-sl-muted">
                          No foto
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-sl-display text-sl-body font-bold text-sl-on-surface leading-snug">
                            {p.name}
                          </h3>
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 font-sl-body text-[12px] font-semibold ${
                              p.available
                                ? 'bg-sl-success/10 text-sl-success'
                                : 'bg-sl-error/10 text-sl-error'
                            }`}
                          >
                            {p.available ? 'Tersedia' : 'Habis'}
                          </span>
                        </div>

                        <p className="mt-1 font-sl-number text-[17px] font-semibold text-sl-primary tabular-nums">
                          {rupiah(p.price)}
                        </p>

                        {p.description && (
                          <p className="mt-1.5 line-clamp-2 font-sl-body text-sl-label text-sl-muted">
                            {p.description}
                          </p>
                        )}
                      </div>
                    </div>

                    {p.available && (
                      <div className="pt-2.5 border-t border-sl-border/80 flex items-center justify-between gap-2">
                        {selected ? (
                          <div className="inline-flex items-center gap-1 rounded-full border border-sl-primary/40 bg-sl-dawn/45 px-1.5 py-0.5">
                            <button
                              type="button"
                              onClick={() => updateInquiryQty(itemKey, -1)}
                              aria-label={`Kurangi jumlah ${p.name}`}
                              className="grid h-7 w-7 place-items-center rounded-full bg-sl-surface font-sl-number text-sl-body font-bold text-sl-on-surface hover:bg-sl-neutral cursor-pointer"
                            >
                              -
                            </button>
                            <span className="min-w-[1.5rem] text-center font-sl-number text-sl-label font-semibold text-sl-on-surface tabular-nums">
                              {selected.qty}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateInquiryQty(itemKey, 1)}
                              aria-label={`Tambah jumlah ${p.name}`}
                              className="grid h-7 w-7 place-items-center rounded-full bg-sl-primary font-sl-number text-sl-body font-bold text-sl-on-primary hover:opacity-90 cursor-pointer"
                            >
                              +
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              toggleInquiryItem({
                                key: itemKey,
                                kind: 'menu',
                                name: p.name,
                                price: p.price,
                              })
                            }
                            className="inline-flex items-center gap-1.5 rounded-full border border-sl-border bg-sl-neutral px-3 py-1.5 font-sl-body text-sl-label font-semibold text-sl-on-surface hover:border-sl-primary hover:text-sl-primary transition-colors cursor-pointer"
                          >
                            + Daftar tanya
                          </button>
                        )}

                        {waNumber && (
                          <a
                            href={whatsappOrderUrl(waNumber, name, `menu ${p.name} (${rupiah(p.price)})`)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-sl-body text-sl-label font-semibold text-sl-success hover:underline"
                          >
                            WhatsApp
                            <IconArrowRight className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        {/* Promo & Konten Terbaru (Full-Width 3 Kolom) */}
        <section id="promo-toko" className="scroll-mt-24">
          <div className="mb-4">
            <h2 className="font-sl-display text-sl-title md:text-[24px] font-bold text-sl-on-surface">
              Promo &amp; Konten Terbaru ({promos.length})
            </h2>
            <p className="font-sl-body text-sl-label text-sl-muted">
              Klik poster untuk memperbesar tampilan.
            </p>
          </div>

          {promos.length === 0 ? (
            <div className="rounded-sl-lg border border-dashed border-sl-border bg-sl-surface/80 px-6 py-10 text-center">
              <p className="font-sl-body text-sl-body text-sl-muted">
                Belum ada promo tayang. Konten muncul di sini setelah dipublikasikan dari dashboard.
              </p>
            </div>
          ) : (
            <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-5">
              {promos.map((post) => {
                const promoKey = `promo-${post.id}`
                const isSelected = inquiryMap.has(promoKey)
                return (
                  <li
                    key={post.id}
                    className={`flex flex-col rounded-sl-lg border p-4 transition-colors ${
                      isSelected
                        ? 'border-sl-primary bg-sl-surface ring-2 ring-sl-primary/20'
                        : 'border-sl-border bg-sl-surface'
                    }`}
                  >
                    {post.poster_url && (
                      <button
                        type="button"
                        onClick={() =>
                          setLightbox({
                            src: post.poster_url,
                            title: post.hook,
                            subtitle: name,
                          })
                        }
                        className="mb-3.5 aspect-[4/3] w-full overflow-hidden rounded-sl-md border border-sl-border/80 bg-sl-neutral cursor-zoom-in"
                      >
                        <img
                          src={post.poster_url}
                          alt={`Poster ${post.hook}`}
                          className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.03]"
                          loading="lazy"
                        />
                      </button>
                    )}

                    <div className="flex flex-1 flex-col">
                      <div className="mb-2 flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-sl-primary/12 px-2.5 py-0.5 font-sl-body text-sl-label font-semibold text-sl-primary">
                          <IconSparkle className="w-3.5 h-3.5" />
                          {post.content_type || 'Promo'}
                        </span>
                        {post.local_moment && (
                          <span className="rounded-full bg-sl-neutral border border-sl-border px-2.5 py-0.5 font-sl-body text-[12px] text-sl-muted">
                            {post.local_moment}
                          </span>
                        )}
                      </div>

                      <h3 className="font-sl-display text-sl-title font-bold leading-snug text-sl-on-surface">
                        {post.hook}
                      </h3>

                      <p className="mt-2 font-sl-body text-sl-body text-sl-muted whitespace-pre-line">
                        {post.caption}
                      </p>

                      {post.hashtags && (
                        <p className="mt-2.5 font-sl-body text-sl-label text-sl-agent">
                          {post.hashtags}
                        </p>
                      )}

                      <div className="mt-auto pt-4">
                        <div className="border-t border-sl-border pt-3 flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              toggleInquiryItem({
                                key: promoKey,
                                kind: 'promo',
                                name: post.hook,
                                price: 0,
                              })
                            }
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-sl-body text-sl-label font-semibold transition-colors cursor-pointer ${
                              isSelected
                                ? 'border-sl-primary bg-sl-primary text-sl-on-primary'
                                : 'border-sl-border bg-sl-neutral text-sl-on-surface hover:border-sl-primary hover:text-sl-primary'
                            }`}
                          >
                            {isSelected ? '✓ Di daftar tanya' : '+ Tanya promo'}
                          </button>

                          {waNumber && (
                            <a
                              href={whatsappOrderUrl(waNumber, name, `promo "${post.hook}"`)}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 font-sl-body text-sl-label font-semibold text-sl-success hover:underline"
                            >
                              WhatsApp
                              <IconArrowRight className="w-3.5 h-3.5" />
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Bar Mengambang Daftar Tanya Multi-Pilih */}
      {inquiryItems.length > 0 && (
        <div className="fixed bottom-4 inset-x-0 z-40 px-sl-md pointer-events-none">
          <div className="max-w-[960px] mx-auto pointer-events-auto rounded-sl-lg border border-sl-border bg-sl-surface shadow-[0_20px_50px_rgba(11,16,32,0.22)] overflow-hidden">
            {inquiryOpen && (
              <div className="border-b border-sl-border bg-sl-neutral/70 p-4 max-h-[45vh] overflow-y-auto">
                <div className="flex items-center justify-between gap-3 mb-3">
                  <p className="font-sl-display text-sl-body font-bold text-sl-on-surface">
                    Item dalam Daftar Tanya ({totalInquiryCount})
                  </p>
                  <button
                    type="button"
                    onClick={clearInquiry}
                    className="font-sl-body text-sl-label font-semibold text-sl-error hover:underline cursor-pointer"
                  >
                    Kosongkan semua
                  </button>
                </div>

                <ul className="divide-y divide-sl-border">
                  {inquiryItems.map((item) => (
                    <li key={item.key} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-sl-body text-sl-body font-semibold text-sl-on-surface truncate">
                          {item.kind === 'promo' ? `Promo: ${item.name}` : item.name}
                        </p>
                        {item.kind === 'menu' && (
                          <p className="font-sl-number text-sl-label text-sl-muted tabular-nums">
                            {rupiah(item.price)} × {item.qty} = {rupiah(Number(item.price || 0) * item.qty)}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {item.kind === 'menu' && (
                          <div className="inline-flex items-center gap-1 rounded-full border border-sl-border bg-sl-surface px-1 py-0.5">
                            <button
                              type="button"
                              onClick={() => updateInquiryQty(item.key, -1)}
                              aria-label={`Kurangi ${item.name}`}
                              className="grid h-6 w-6 place-items-center rounded-full font-sl-number text-sl-label font-bold text-sl-on-surface hover:bg-sl-neutral cursor-pointer"
                            >
                              -
                            </button>
                            <span className="min-w-[1.25rem] text-center font-sl-number text-sl-label font-semibold tabular-nums">
                              {item.qty}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateInquiryQty(item.key, 1)}
                              aria-label={`Tambah ${item.name}`}
                              className="grid h-6 w-6 place-items-center rounded-full bg-sl-primary font-sl-number text-sl-label font-bold text-sl-on-primary cursor-pointer"
                            >
                              +
                            </button>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => toggleInquiryItem(item)}
                          aria-label={`Hapus ${item.name} dari daftar tanya`}
                          className="grid h-7 w-7 place-items-center rounded-full text-sl-muted hover:bg-sl-surface hover:text-sl-error cursor-pointer"
                        >
                          <IconClose className="w-4 h-4" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="p-3.5 md:px-5 md:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center justify-between sm:justify-start gap-3">
                <div>
                  <p className="font-sl-display text-sl-body font-bold text-sl-on-surface">
                    Daftar Tanya ({totalInquiryCount} item)
                  </p>
                  <p className="font-sl-body text-sl-label text-sl-muted">
                    {inquirySubtotal > 0 ? (
                      <>
                        Estimasi menu:{' '}
                        <span className="font-sl-number font-semibold text-sl-primary tabular-nums">
                          {rupiah(inquirySubtotal)}
                        </span>
                      </>
                    ) : (
                      'Siap dikirim ke pemilik usaha'
                    )}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setInquiryOpen((o) => !o)}
                  aria-expanded={inquiryOpen}
                  className="rounded-full border border-sl-border bg-sl-neutral px-3 py-1.5 font-sl-body text-sl-label font-semibold text-sl-on-surface hover:border-sl-primary cursor-pointer"
                >
                  {inquiryOpen ? 'Tutup rincian' : 'Lihat rincian'}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => copyText('inquiry', inquiryMessage)}
                  className="inline-flex flex-1 sm:flex-none items-center justify-center rounded-full border border-sl-border bg-sl-neutral px-4 py-2 min-h-[42px] font-sl-body text-sl-label font-semibold text-sl-on-surface hover:border-sl-primary cursor-pointer"
                >
                  {copiedKey === 'inquiry' ? 'Pesan tersalin!' : 'Salin pesan'}
                </button>

                {inquiryWaUrl && (
                  <a
                    href={inquiryWaUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex flex-1 sm:flex-none items-center justify-center gap-2 rounded-full bg-sl-success px-5 py-2 min-h-[42px] font-sl-body text-sl-label font-semibold text-sl-surface hover:opacity-95 transition-opacity"
                  >
                    <IconChat className="w-4 h-4" />
                    Tanya via WhatsApp
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Pratinjau Gambar/Poster */}
      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightbox.title}
          onClick={() => setLightbox(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-sl-night/80 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-lg overflow-hidden rounded-sl-lg border border-sl-border bg-sl-surface shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setLightbox(null)}
              aria-label="Tutup pratinjau"
              className="absolute right-3 top-3 z-10 grid h-9 w-9 place-items-center rounded-full bg-sl-night/75 text-sl-on-night hover:bg-sl-night cursor-pointer"
            >
              <IconClose className="w-5 h-5" />
            </button>
            <img src={lightbox.src} alt={lightbox.title} className="max-h-[75vh] w-full object-contain bg-sl-night" />
            <div className="p-4 border-t border-sl-border">
              <p className="font-sl-display text-sl-title font-bold text-sl-on-surface">{lightbox.title}</p>
              {lightbox.subtitle && (
                <p className="font-sl-body text-sl-label text-sl-muted mt-0.5">{lightbox.subtitle}</p>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}

export default PublicBusiness
