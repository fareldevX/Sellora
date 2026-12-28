import { navigate } from '../../router.js'
import { Link } from '../../router.jsx'
import { SelloraLogo } from './SelloraLogo.jsx'

export function SiteFooter({ onScrollTo }) {
  const handleAnchor = (event, id) => {
    event.preventDefault()
    if (onScrollTo) {
      onScrollTo(id)
      return
    }
    navigate('/')
    setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 80)
  }

  return (
    <footer className="relative z-20 max-w-[1200px] w-full mx-auto px-sl-md md:px-sl-lg py-sl-lg md:py-sl-xl flex flex-col sm:flex-row items-center justify-between gap-sl-md text-center sm:text-left text-sl-on-surface">
      <div className="flex flex-col sm:flex-row items-center gap-sl-xs sm:gap-sl-sm">
        <span className="font-sl-display text-sl-title font-bold text-sl-on-surface">Sellora</span>
        <span className="font-sl-body text-sl-body text-sl-muted">— Pembukuan yang bisa jualan.</span>
      </div>
      <nav aria-label="Navigasi footer" className="flex flex-wrap items-center justify-center gap-sl-md md:gap-sl-lg">
        <a
          href={onScrollTo ? '#adegan-3' : '/#adegan-3'}
          onClick={(e) => handleAnchor(e, 'adegan-3')}
          className="font-sl-body text-sl-label text-sl-muted hover:text-sl-on-surface transition-colors duration-200"
        >
          Cara Kerja
        </a>
        <a
          href={onScrollTo ? '#adegan-5' : '/#adegan-5'}
          onClick={(e) => handleAnchor(e, 'adegan-5')}
          className="font-sl-body text-sl-label text-sl-muted hover:text-sl-on-surface transition-colors duration-200"
        >
          Fitur
        </a>
        <a
          href={onScrollTo ? '#adegan-6' : '/#adegan-6'}
          onClick={(e) => handleAnchor(e, 'adegan-6')}
          className="font-sl-body text-sl-label text-sl-muted hover:text-sl-on-surface transition-colors duration-200"
        >
          Keamanan
        </a>
        <Link href="/umkm" className="font-sl-body text-sl-label text-sl-muted hover:text-sl-on-surface transition-colors duration-200">
          Direktori UMKM
        </Link>
        <Link href="/dashboard" className="font-sl-body text-sl-label text-sl-muted hover:text-sl-on-surface transition-colors duration-200">
          Dashboard
        </Link>
      </nav>
    </footer>
  )
}

export function ClosingSection({ onScrollTo }) {
  return (
    <>
      <section
        id="adegan-8"
        className="relative z-20 max-w-[1200px] mx-auto px-sl-md md:px-sl-lg pt-sl-xl md:pt-sl-xxl pb-sl-lg md:pb-sl-xl md:min-h-[540px] flex flex-col items-center justify-center text-center gap-sl-md md:gap-sl-lg text-sl-on-surface"
      >
        <div className="sl-reveal inline-flex items-center justify-center w-16 h-16 md:w-20 md:h-20 rounded-full bg-sl-surface border border-sl-border shadow-[0_12px_40px_rgba(11,16,32,0.12)]">
          <SelloraLogo size={38} strokeColor="#FF6B35" dotColor="#0B7A56" />
        </div>

        <h2 className="sl-reveal font-sl-display text-[40px] leading-[1.08] md:text-sl-display-xl font-extrabold text-sl-on-surface text-balance max-w-[14ch]">
          Kamu juragannya. Sellora yang kerja.
        </h2>

        <p className="sl-reveal font-sl-body text-sl-body md:text-sl-body-lg text-sl-muted text-pretty max-w-[46ch]">
          Mulai rapikan promosi dan katalog tokomu hari ini dalam satu alur yang tenang.
        </p>

        <div className="sl-reveal flex flex-wrap items-center justify-center gap-sl-sm pt-sl-xs md:pt-sl-sm w-full sm:w-auto">
          <Link
            href="/dashboard"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-sl-sm bg-sl-primary text-sl-on-primary font-sl-body text-sl-label px-sl-xl py-sl-md rounded-full min-h-[44px] shadow-md transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-lg"
          >
            Coba Demo
          </Link>
          <Link
            href="/umkm"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-sl-sm bg-sl-surface text-sl-on-surface border border-sl-border font-sl-body text-sl-label px-sl-lg py-sl-md rounded-full min-h-[44px] transition-transform duration-200 hover:-translate-y-0.5 hover:border-sl-primary"
          >
            Jelajahi UMKM
          </Link>
        </div>
      </section>

      <SiteFooter onScrollTo={onScrollTo} />
    </>
  )
}
