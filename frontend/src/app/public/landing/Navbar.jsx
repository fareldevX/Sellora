import './landing.css'
import { useEffect, useState } from 'react'
import { navigate } from '../../router.js'
import { Link } from '../../router.jsx'
import { SelloraLogo } from './SelloraLogo.jsx'

const NAV_ITEMS = [
  { id: 'adegan-3', label: 'Cara Kerja', num: '01', matches: ['adegan-3', 'adegan-4'] },
  { id: 'adegan-5', label: 'Fitur', num: '02', matches: ['adegan-5'] },
  { id: 'adegan-6', label: 'Keamanan', num: '03', matches: ['adegan-6', 'adegan-7'] },
  { id: 'promo-umkm', label: 'Promo & UMKM', num: '04', matches: ['promo-umkm'] },
]

export function Navbar({ onScrollTo, isLightSurface, forceLight = false, activeId }) {
  const [scrolled, setScrolled] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    if (!menuOpen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [menuOpen])

  const useLightBar = forceLight || (isLightSurface && scrolled)
  const currentPath = typeof window !== 'undefined' ? window.location.pathname : '/'
  const resolvedActiveId =
    activeId ?? (currentPath.startsWith('/umkm') || currentPath.startsWith('/toko') ? 'promo-umkm' : '')

  const pillClass = menuOpen
    ? 'bg-sl-night-raised/95 text-sl-on-night border-sl-muted-night/25 shadow-[0_14px_36px_rgba(11,16,32,0.35)]'
    : useLightBar
      ? 'bg-sl-surface/90 text-sl-on-surface border-sl-border shadow-[0_10px_30px_rgba(11,16,32,0.1)]'
      : scrolled
        ? 'bg-sl-night-raised/90 text-sl-on-night border-sl-muted-night/20 shadow-[0_12px_32px_rgba(11,16,32,0.28)]'
        : 'bg-sl-night/60 text-sl-on-night border-sl-on-night/15 shadow-[0_8px_24px_rgba(11,16,32,0.18)]'

  const handleNavClick = (event, id) => {
    event.preventDefault()
    setMenuOpen(false)
    if (onScrollTo) {
      onScrollTo(id)
      return
    }
    navigate('/')
    setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 80)
  }

  const handleLogoClick = (event) => {
    event.preventDefault()
    setMenuOpen(false)
    if (onScrollTo) {
      onScrollTo('adegan-1')
      return
    }
    navigate('/')
  }

  return (
    <>
      <header
        id="site-navbar"
        className="fixed top-3 md:top-4 inset-x-0 z-50 px-sl-md pointer-events-none"
      >
        <div
          className={`max-w-[1120px] mx-auto pointer-events-auto rounded-full border backdrop-blur-md transition-colors duration-300 sl-ease px-3.5 py-2 md:px-5 md:py-2.5 flex items-center justify-between gap-sl-md ${pillClass}`}
        >
          <a
            href={onScrollTo ? '#adegan-1' : '/'}
            onClick={handleLogoClick}
            className="flex items-center gap-2.5 rounded-full pr-2 shrink-0"
          >
            <span className="inline-flex items-center justify-center w-8 h-8 md:w-9 md:h-9 rounded-full bg-sl-primary text-sl-on-primary shrink-0">
              <SelloraLogo size={20} strokeColor="currentColor" dotColor="currentColor" />
            </span>
            <span className="font-sl-display text-sl-title font-bold tracking-tight">Sellora</span>
          </a>

          <nav aria-label="Navigasi utama" className="hidden md:flex items-center gap-sl-sm lg:gap-sl-md">
            {NAV_ITEMS.map((item) => {
              const isActive = item.matches.includes(resolvedActiveId)
              return (
                <a
                  key={item.id}
                  href={onScrollTo ? `#${item.id}` : `/#${item.id}`}
                  aria-current={isActive ? 'true' : undefined}
                  onClick={(e) => handleNavClick(e, item.id)}
                  className={`font-sl-body text-sl-label px-3.5 py-1.5 rounded-full transition-colors duration-200 whitespace-nowrap ${
                    isActive
                      ? useLightBar && !menuOpen
                        ? 'bg-sl-primary/14 text-sl-primary font-bold'
                        : 'bg-sl-on-night/12 text-sl-primary font-bold'
                      : useLightBar && !menuOpen
                        ? 'text-sl-on-surface/85 hover:text-sl-primary hover:bg-sl-neutral/70'
                        : 'text-sl-on-night/90 hover:text-sl-primary hover:bg-sl-on-night/5'
                  }`}
                >
                  {item.label}
                </a>
              )
            })}
          </nav>

          <div className="flex items-center gap-2">
            <Link
              href="/dashboard"
              onClick={() => setMenuOpen(false)}
              className="inline-flex items-center justify-center gap-sl-xs bg-sl-primary text-sl-on-primary font-sl-body text-sl-label px-4 md:px-5 py-2 rounded-full min-h-[40px] shadow-sm transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md whitespace-nowrap"
            >
              Coba Demo
            </Link>

            {/* Animated Hamburger to Close (X) */}
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              aria-controls="mobile-nav-overlay"
              aria-label={menuOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
              className={`md:hidden inline-flex flex-col items-center justify-center gap-[5px] w-10 h-10 rounded-full border transition-colors duration-250 cursor-pointer ${
                menuOpen
                  ? 'border-sl-primary/50 bg-sl-primary/15 text-sl-on-night'
                  : useLightBar
                    ? 'border-sl-border bg-sl-neutral text-sl-on-surface'
                    : 'border-sl-muted-night/30 bg-sl-night-raised/90 text-sl-on-night'
              }`}
            >
              <span
                aria-hidden="true"
                className={`block h-[2px] w-4 rounded-full bg-current transition-transform duration-300 sl-ease ${
                  menuOpen ? 'translate-y-[7px] rotate-45' : ''
                }`}
              />
              <span
                aria-hidden="true"
                className={`block h-[2px] w-4 rounded-full bg-current transition-all duration-200 sl-ease ${
                  menuOpen ? 'opacity-0 scale-x-0' : 'opacity-100 scale-x-100'
                }`}
              />
              <span
                aria-hidden="true"
                className={`block h-[2px] w-4 rounded-full bg-current transition-transform duration-300 sl-ease ${
                  menuOpen ? '-translate-y-[7px] -rotate-45' : ''
                }`}
              />
            </button>
          </div>
        </div>
      </header>

      {/* Full-Screen Mobile Overlay dengan Clip-Path Reveal & Staggered Entrance */}
      <div
        id="mobile-nav-overlay"
        aria-hidden={!menuOpen}
        style={{
          clipPath: menuOpen
            ? 'circle(150% at calc(100% - 44px) 36px)'
            : 'circle(0% at calc(100% - 44px) 36px)',
        }}
        className={`sl-nav-overlay md:hidden fixed inset-0 z-40 bg-sl-night text-sl-on-night flex flex-col justify-between px-6 pt-28 pb-8 overflow-y-auto ${
          menuOpen ? 'opacity-100 pointer-events-auto visible' : 'opacity-0 pointer-events-none invisible'
        }`}
      >
        <nav aria-label="Navigasi mobile" className="flex flex-col gap-3">
          {NAV_ITEMS.map((item, idx) => {
            const isActive = item.matches.includes(resolvedActiveId)
            return (
              <a
                key={item.id}
                href={onScrollTo ? `#${item.id}` : `/#${item.id}`}
                aria-current={isActive ? 'true' : undefined}
                tabIndex={menuOpen ? 0 : -1}
                onClick={(e) => handleNavClick(e, item.id)}
                style={{
                  transitionDelay: menuOpen ? `${110 + idx * 65}ms` : '0ms',
                }}
                className={`group flex items-baseline gap-4 py-2.5 border-b border-sl-muted-night/15 transition-all duration-400 sl-ease ${
                  menuOpen ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-5'
                }`}
              >
                <span className="font-sl-number text-sl-label font-semibold text-sl-primary tabular-nums">
                  {item.num}
                </span>
                <span
                  className={`font-sl-display text-[32px] sm:text-[38px] leading-[1.12] font-extrabold tracking-[-0.02em] transition-colors ${
                    isActive ? 'text-sl-primary' : 'text-sl-on-night group-hover:text-sl-primary'
                  }`}
                >
                  {item.label}
                </span>
              </a>
            )
          })}
        </nav>

        <div
          style={{
            transitionDelay: menuOpen ? `${110 + NAV_ITEMS.length * 65}ms` : '0ms',
          }}
          className={`pt-6 flex flex-col gap-3 transition-all duration-400 sl-ease ${
            menuOpen ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-5'
          }`}
        >
          <Link
            href="/umkm"
            tabIndex={menuOpen ? 0 : -1}
            onClick={() => setMenuOpen(false)}
            className="flex items-center justify-center min-h-[48px] px-5 rounded-full border border-sl-muted-night/30 bg-sl-night-raised text-sl-on-night font-sl-body text-sl-body font-semibold hover:border-sl-primary transition-colors"
          >
            Jelajahi UMKM
          </Link>
          <Link
            href="/dashboard"
            tabIndex={menuOpen ? 0 : -1}
            onClick={() => setMenuOpen(false)}
            className="flex items-center justify-center min-h-[48px] px-5 rounded-full bg-sl-primary text-sl-on-primary font-sl-body text-sl-body font-bold shadow-md"
          >
            Daftar / Masuk UMKM
          </Link>
        </div>
      </div>
    </>
  )
}
