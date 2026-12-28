import '@fontsource/plus-jakarta-sans/400.css'
import '@fontsource/plus-jakarta-sans/600.css'
import '@fontsource/plus-jakarta-sans/700.css'
import '@fontsource/plus-jakarta-sans/800.css'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/600.css'
import './landing/landing.css'

import { useCallback, useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'

import { api } from '../../lib/api.js'
import { setMeta } from '../../lib/meta.js'
import { AgentSection } from './landing/AgentSection.jsx'
import { ApprovalSection } from './landing/ApprovalSection.jsx'
import { BeforeAfterSection } from './landing/BeforeAfterSection.jsx'
import { BenangCuan } from './landing/BenangCuan.jsx'
import { ChaosSection } from './landing/ChaosSection.jsx'
import { ClosingSection } from './landing/ClosingSection.jsx'
import { HeroSection } from './landing/HeroSection.jsx'
import { InsightSection } from './landing/InsightSection.jsx'
import { LiveDirectorySection } from './landing/LiveDirectorySection.jsx'
import { Navbar } from './landing/Navbar.jsx'
import { ProgressDots } from './landing/ProgressDots.jsx'
import { StudioSection } from './landing/StudioSection.jsx'

gsap.registerPlugin(ScrollTrigger)

const SCENE_IDS = [
  'adegan-1',
  'adegan-2',
  'adegan-3',
  'adegan-4',
  'adegan-5',
  'adegan-6',
  'adegan-7',
  'promo-umkm',
  'adegan-8',
]

const LIGHT_SCENES = new Set(['adegan-5', 'adegan-6', 'adegan-7', 'promo-umkm', 'adegan-8'])

function PublicHome() {
  const rootRef = useRef(null)
  const lenisRef = useRef(null)

  const [businesses, setBusinesses] = useState([])
  const [feed, setFeed] = useState([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [activeScene, setActiveScene] = useState('adegan-1')
  const [reloadTick, setReloadTick] = useState(0)

  const handleScrollTo = useCallback((id) => {
    const el = document.getElementById(id)
    if (!el) return
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (lenisRef.current && !prefersReduced) {
      lenisRef.current.scrollTo(el, { offset: -64, duration: 0.9 })
    } else {
      el.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'start' })
    }
  }, [])

  // Meta + Fetch API
  useEffect(() => {
    setMeta({
      title: 'Sellora — Pembukuan yang bisa jualan.',
      description: 'Temukan UMKM di sekitarmu: katalog menu, promo terbaru, dan alat promosi otomatis untuk pemilik usaha.',
    })
    let alive = true
    Promise.all([api('/api/v1/public/businesses'), api('/api/v1/public/feed?limit=6')])
      .then(([list, promos]) => {
        if (!alive) return
        setBusinesses(Array.isArray(list) ? list : [])
        setFeed(Array.isArray(promos) ? promos : [])
        setError('')
      })
      .catch((err) => alive && setError(err.message))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [reloadTick])

  const handleRetry = () => {
    setLoading(true)
    setError('')
    setReloadTick((n) => n + 1)
  }

  // Lacak adegan aktif untuk indikator progres & kontras navbar
  useEffect(() => {
    const updateActive = () => {
      const scrollMid = window.scrollY + window.innerHeight * 0.4
      let current = SCENE_IDS[0]
      for (const id of SCENE_IDS) {
        const el = document.getElementById(id)
        if (el && el.offsetTop <= scrollMid) current = id
      }
      setActiveScene(current)
    }
    updateActive()
    window.addEventListener('scroll', updateActive, { passive: true })
    window.addEventListener('resize', updateActive)
    return () => {
      window.removeEventListener('scroll', updateActive)
      window.removeEventListener('resize', updateActive)
    }
  }, [loading])

  // GSAP ScrollTrigger + Lenis dengan cleanup penuh
  useEffect(() => {
    const container = rootRef.current
    if (!container) return

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const isDesktop = window.matchMedia('(min-width: 768px)').matches

    if (prefersReduced) {
      return undefined
    }

    const lenis = new Lenis({
      duration: 1.05,
      easing: (t) => 1 - Math.pow(1 - t, 3),
      smoothWheel: true,
    })
    lenisRef.current = lenis
    lenis.on('scroll', ScrollTrigger.update)

    const rafFn = (time) => {
      lenis.raf(time * 1000)
    }
    gsap.ticker.add(rafFn)
    gsap.ticker.lagSmoothing(0)

    const ctx = gsap.context(() => {
      // Hero entrance
      gsap.from('.sl-hero-item', {
        y: 22,
        opacity: 0,
        duration: 0.75,
        stagger: 0.08,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      })

      // Parallax lapis belakang (0.3x)
      gsap.to('.sl-parallax-bg', {
        yPercent: 28,
        ease: 'none',
        scrollTrigger: {
          trigger: '#adegan-1',
          start: 'top top',
          end: 'bottom top',
          scrub: true,
        },
      })

      // Parallax lapis tengah hanya desktop (3 lapis di desktop, 2 lapis di mobile)
      if (isDesktop) {
        gsap.to('.sl-parallax-mid', {
          yPercent: -14,
          ease: 'none',
          scrollTrigger: {
            trigger: '#adegan-1',
            start: 'top top',
            end: 'bottom top',
            scrub: true,
          },
        })
      }

      // Garis cahaya Benang Cuan tergambar mengikuti scroll
      const path = container.querySelector('.sl-benang-path')
      if (path && typeof path.getTotalLength === 'function') {
        const length = path.getTotalLength()
        gsap.set(path, { strokeDasharray: length, strokeDashoffset: length })
        gsap.to(path, {
          strokeDashoffset: 0,
          ease: 'none',
          scrollTrigger: {
            trigger: container,
            start: 'top top',
            end: 'bottom bottom',
            scrub: 0.4,
          },
        })
      }

      // Reveal bertahap maju & mundur
      const reveals = gsap.utils.toArray('.sl-reveal', container)
      reveals.forEach((el) => {
        gsap.fromTo(
          el,
          { y: 26, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.65,
            ease: 'power2.out',
            scrollTrigger: {
              trigger: el,
              start: 'top 88%',
              end: 'top 45%',
              toggleActions: 'play none none reverse',
            },
          },
        )
      })
    }, container)

    return () => {
      ctx.revert()
      gsap.ticker.remove(rafFn)
      lenis.destroy()
      lenisRef.current = null
    }
  }, [])

  // Hitung ulang ScrollTrigger setelah data API dan gambar selesai dimuat
  useEffect(() => {
    if (loading) return
    const timer = setTimeout(() => ScrollTrigger.refresh(), 120)
    const imgs = rootRef.current?.querySelectorAll('img') ?? []
    const onLoad = () => ScrollTrigger.refresh()
    imgs.forEach((img) => {
      if (!img.complete) img.addEventListener('load', onLoad, { once: true })
    })
    return () => {
      clearTimeout(timer)
      imgs.forEach((img) => img.removeEventListener('load', onLoad))
    }
  }, [loading, businesses.length, feed.length])

  const isLightSurface = LIGHT_SCENES.has(activeScene)

  return (
    <div
      ref={rootRef}
      className="sl-landing min-h-screen w-full bg-sl-night text-sl-on-night font-sl-body antialiased selection:bg-sl-primary selection:text-sl-on-primary overflow-x-clip"
    >
      <Navbar onScrollTo={handleScrollTo} isLightSurface={isLightSurface} activeId={activeScene} />
      <ProgressDots activeId={activeScene} isLightSurface={isLightSurface} onScrollTo={handleScrollTo} />

      <main className="relative w-full sl-story-canvas">
        {/* Bintang malam di bagian atas */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[1800px] overflow-hidden opacity-60">
          <svg className="w-full h-full" viewBox="0 0 1280 1800" fill="none" preserveAspectRatio="xMidYMin slice">
            <circle cx="140" cy="120" r="1.5" fill="#F4F1EA" opacity="0.7" />
            <circle cx="320" cy="80" r="2" fill="#FFD9B8" opacity="0.6" />
            <circle cx="540" cy="170" r="1.2" fill="#F4F1EA" opacity="0.5" />
            <circle cx="880" cy="95" r="1.8" fill="#F4F1EA" opacity="0.8" />
            <circle cx="1120" cy="145" r="1.5" fill="#A48FFF" opacity="0.6" />
            <circle cx="210" cy="390" r="1.4" fill="#F4F1EA" opacity="0.5" />
            <circle cx="1040" cy="420" r="2" fill="#FFD9B8" opacity="0.5" />
            <circle cx="760" cy="640" r="1.5" fill="#F4F1EA" opacity="0.4" />
            <circle cx="160" cy="890" r="1.5" fill="#A48FFF" opacity="0.4" />
            <circle cx="1150" cy="950" r="1.8" fill="#F4F1EA" opacity="0.4" />
          </svg>
        </div>

        <BenangCuan />

        <HeroSection onScrollTo={handleScrollTo} />
        <ChaosSection />
        <AgentSection />
        <InsightSection />

        {/* Zona transisi dusk ke dawn tanpa teks agar kontras terjaga */}
        <div aria-hidden="true" className="h-[220px] md:h-[260px] w-full" />

        <StudioSection />
        <ApprovalSection />
        <BeforeAfterSection />
        <LiveDirectorySection
          businesses={businesses}
          feed={feed}
          loading={loading}
          error={error}
          onRetry={handleRetry}
        />
        <ClosingSection onScrollTo={handleScrollTo} />
      </main>
    </div>
  )
}

export default PublicHome
