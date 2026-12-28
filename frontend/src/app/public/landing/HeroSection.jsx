import { useEffect, useRef } from 'react'
import { Link } from '../../router.jsx'
import { IconArrowDown, IconChat, IconMoon, IconQr, IconReceipt, IconSparkle } from './Icons.jsx'

export function HeroSection({ onScrollTo }) {
  const stageRef = useRef(null)

  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const isDesktop = window.matchMedia('(min-width: 1024px)').matches
    if (prefersReduced || !isDesktop) return

    const cards = stage.querySelectorAll('.sl-hero-cursor-card')
    const onMove = (event) => {
      const rect = stage.getBoundingClientRect()
      const dx = event.clientX - (rect.left + rect.width / 2)
      const dy = event.clientY - (rect.top + rect.height / 2)
      cards.forEach((card) => {
        const depth = Number.parseFloat(card.getAttribute('data-depth') || '0.03')
        card.style.transform = `translate3d(${dx * depth}px, ${dy * depth}px, 0)`
      })
    }
    const onLeave = () => {
      cards.forEach((card) => {
        card.style.transform = 'translate3d(0, 0, 0)'
      })
    }

    stage.addEventListener('mousemove', onMove)
    stage.addEventListener('mouseleave', onLeave)
    return () => {
      stage.removeEventListener('mousemove', onMove)
      stage.removeEventListener('mouseleave', onLeave)
    }
  }, [])

  return (
    <section
      id="adegan-1"
      className="relative z-20 w-full min-h-[760px] md:min-h-[860px] flex items-center justify-center overflow-hidden"
    >
      {/* Lapis Belakang (0.3x): Foto meja kerja malam hari */}
      <div
        aria-hidden="true"
        className="sl-parallax-bg pointer-events-none absolute inset-0 -top-12 -bottom-12 will-change-transform"
      >
        <img
          src="/landing/hero-desk.jpg"
          alt=""
          className="w-full h-full object-cover object-center opacity-70"
        />
      </div>

      {/* Scrim menyatu sempurna ke night (#0B1020) */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-sl-night/60 md:bg-sl-night/55" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-48 md:h-64 bg-gradient-to-b from-transparent to-sl-night"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-24 md:h-32 bg-gradient-to-b from-sl-night/80 to-transparent"
      />

      {/* Lapis Tengah (0.6x) + Lapis Depan (1x) */}
      <div
        ref={stageRef}
        className="relative z-20 w-full max-w-[1200px] mx-auto px-sl-lg pt-[120px] pb-[88px] md:pt-[140px] md:pb-[120px] md:min-h-[760px] flex items-center justify-center"
      >
        {/* Kartu melayang khusus desktop */}
        <div className="sl-parallax-mid hidden lg:block pointer-events-none absolute inset-0" aria-hidden="true">
          <div
            className="sl-hero-cursor-card absolute top-28 left-0 xl:left-4 -rotate-3 bg-sl-surface text-sl-on-surface rounded-t-sl-md p-sl-md w-56 shadow-xl sl-receipt-jagged pb-sl-lg transition-transform duration-200"
            data-depth="0.03"
          >
            <div className="flex items-center justify-between gap-sl-sm mb-sl-sm">
              <span className="font-sl-body text-sl-label text-sl-muted">Shopee #8821</span>
              <IconReceipt className="w-4 h-4 text-sl-primary" />
            </div>
            <p className="font-sl-number text-sl-title font-semibold text-sl-on-surface tabular-nums">Rp245.000</p>
            <p className="font-sl-body text-sl-label text-sl-muted">Kopi Susu 1L × 3</p>
          </div>

          <div
            className="sl-hero-cursor-card absolute bottom-24 left-6 xl:left-12 rotate-2 bg-sl-night-raised/95 text-sl-on-night border border-sl-agent-night/35 rounded-sl-lg p-sl-md w-60 shadow-xl transition-transform duration-200"
            data-depth="0.045"
          >
            <div className="flex items-center gap-sl-sm mb-sl-xs">
              <IconChat className="w-4 h-4 text-sl-agent-night" />
              <span className="font-sl-body text-sl-label text-sl-agent-night">Order WhatsApp</span>
            </div>
            <p className="font-sl-number text-sl-title font-semibold text-sl-on-night tabular-nums">Rp170.000</p>
            <p className="font-sl-body text-sl-label text-sl-muted-night">21.38 WIB • Bukti transfer</p>
          </div>

          <div
            className="sl-hero-cursor-card absolute top-32 right-0 xl:right-6 rotate-3 bg-sl-night-raised/95 text-sl-on-night border border-sl-muted-night/25 rounded-sl-lg p-sl-md w-60 shadow-xl transition-transform duration-200"
            data-depth="0.05"
          >
            <div className="flex items-center gap-sl-sm mb-sl-xs">
              <IconQr className="w-4 h-4 text-sl-secondary" />
              <span className="font-sl-body text-sl-label text-sl-secondary">QRIS Masuk</span>
            </div>
            <p className="font-sl-number text-sl-title font-semibold text-sl-on-night tabular-nums">+Rp88.000</p>
            <p className="font-sl-body text-sl-label text-sl-muted-night">21.42 WIB • Belum dicatat</p>
          </div>

          <div
            className="sl-hero-cursor-card absolute bottom-16 right-4 xl:right-14 -rotate-2 bg-sl-surface text-sl-on-surface rounded-t-sl-md p-sl-md w-60 shadow-xl sl-receipt-jagged pb-sl-lg border border-sl-primary/40 transition-transform duration-200"
            data-depth="0.07"
          >
            <div className="flex items-center justify-between gap-sl-sm mb-sl-sm">
              <span className="font-sl-body text-sl-label text-sl-on-surface">Nota Tokopedia</span>
              <IconSparkle className="w-4 h-4 text-sl-primary" />
            </div>
            <p className="font-sl-number text-sl-title font-semibold text-sl-on-surface tabular-nums">Rp312.500</p>
            <p className="font-sl-body text-sl-label text-sl-muted">Contoh alur • Segera hadir</p>
          </div>
        </div>

        {/* Lapis Depan (1x): Teks & CTA Hero */}
        <div className="relative z-30 flex flex-col items-center text-center gap-sl-lg max-w-[600px] mx-auto">
          <div className="sl-hero-item inline-flex items-center gap-sl-sm px-sl-md py-sl-xs rounded-full bg-sl-night-raised/90 border border-sl-muted-night/25 text-sl-on-night">
            <IconMoon className="w-4 h-4 text-sl-secondary shrink-0" />
            <span className="font-sl-body text-sl-label">Untuk UMKM online seller</span>
          </div>

          <h1 className="sl-hero-item font-sl-display text-[44px] leading-[1.08] tracking-[-0.02em] md:text-sl-display-xl font-extrabold text-sl-on-night text-balance max-w-[14ch]">
            Pembukuan yang bisa jualan.
          </h1>

          <p className="sl-hero-item font-sl-body text-sl-body md:text-sl-body-lg text-sl-on-night/90 text-pretty max-w-[46ch]">
            Sellora membantu membuat dan menjadwalkan promosi produk UMKM sekarang, sekaligus menyiapkan asisten pembukuan otomatis. Kamu tinggal setujui.
          </p>

          <div className="sl-hero-item flex flex-wrap items-center justify-center gap-sl-sm md:gap-sl-md pt-sl-xs md:pt-sl-sm">
            <Link
              href="/dashboard"
              className="inline-flex items-center justify-center gap-sl-sm bg-sl-primary text-sl-on-primary font-sl-body text-sl-label px-sl-lg py-sl-sm md:py-sl-md rounded-full min-h-[44px] shadow-md transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-lg whitespace-nowrap"
            >
              Coba Demo
            </Link>

            <a
              href="#adegan-3"
              onClick={(e) => {
                e.preventDefault()
                onScrollTo('adegan-3')
              }}
              className="inline-flex items-center justify-center gap-sl-sm bg-sl-night-raised/90 text-sl-on-night border border-sl-muted-night/30 font-sl-body text-sl-label px-sl-lg py-sl-sm md:py-sl-md rounded-full min-h-[44px] transition-transform duration-200 hover:-translate-y-0.5 whitespace-nowrap"
            >
              Lihat Cara Kerja
            </a>
          </div>

          <div className="sl-hero-item flex flex-wrap items-center justify-center gap-x-sl-lg gap-y-sl-sm pt-sl-sm">
            <a
              href="#adegan-2"
              onClick={(e) => {
                e.preventDefault()
                onScrollTo('adegan-2')
              }}
              className="inline-flex items-center gap-sl-xs font-sl-body text-sl-label text-sl-muted-night hover:text-sl-on-night transition-colors duration-200"
            >
              <IconArrowDown className="w-4 h-4 text-sl-primary" />
              Gulir mengikuti Benang Cuan
            </a>
            <Link
              href="/umkm"
              className="inline-flex items-center gap-sl-xs font-sl-body text-sl-label text-sl-secondary hover:underline"
            >
              Jelajahi UMKM
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}
