import { useEffect, useRef, useState } from 'react'
import { IconCheckCircle, IconError, IconHourglass, IconInfo, IconShield, IconSun } from './Icons.jsx'

const CIRCUMFERENCE = 56.55

export function ApprovalSection() {
  const [status, setStatus] = useState('pending') // pending | approved | edit | rejected
  const [progress, setProgress] = useState(0)
  const [armedKeyboard, setArmedKeyboard] = useState(false)
  const rafRef = useRef(null)
  const startRef = useRef(0)

  const cancelHold = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
  }

  useEffect(() => cancelHold, [])

  const finishApproval = () => {
    cancelHold()
    setProgress(1)
    setStatus('approved')
    setArmedKeyboard(false)
  }

  const startHold = () => {
    if (status === 'approved') return
    cancelHold()
    startRef.current = performance.now()
    const tick = () => {
      const pct = Math.min(1, (performance.now() - startRef.current) / 1000)
      setProgress(pct)
      if (pct >= 1) {
        finishApproval()
      } else {
        rafRef.current = requestAnimationFrame(tick)
      }
    }
    rafRef.current = requestAnimationFrame(tick)
  }

  const stopHold = () => {
    if (status === 'approved') return
    cancelHold()
    setProgress(0)
  }

  const handleKeyDown = (event) => {
    if (status === 'approved') return
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      if (!armedKeyboard) {
        setArmedKeyboard(true)
      } else {
        finishApproval()
      }
    }
  }

  const handleReset = () => {
    cancelHold()
    setStatus('pending')
    setProgress(0)
    setArmedKeyboard(false)
  }

  const dashOffset = CIRCUMFERENCE * (1 - progress)

  const badgeConfig = {
    pending: {
      className: 'bg-sl-warning text-sl-on-warning',
      icon: <IconHourglass className="w-3.5 h-3.5" />,
      label: 'Menunggu',
    },
    approved: {
      className: 'bg-sl-success text-sl-surface',
      icon: <IconCheckCircle className="w-3.5 h-3.5" />,
      label: 'Tayang',
    },
    edit: {
      className: 'bg-sl-dawn text-sl-on-surface border border-sl-primary',
      icon: <IconInfo className="w-3.5 h-3.5" />,
      label: 'Ubah draf',
    },
    rejected: {
      className: 'bg-sl-surface text-sl-error border border-sl-error/40',
      icon: <IconError className="w-3.5 h-3.5" />,
      label: 'Ditolak',
    },
  }[status]

  const phoneStatus = {
    pending: { color: 'text-sl-success', icon: <IconSun className="w-4 h-4" />, label: 'Siap Tayang' },
    approved: { color: 'text-sl-success', icon: <IconCheckCircle className="w-4 h-4" />, label: 'Tayang' },
    edit: { color: 'text-sl-primary', icon: <IconInfo className="w-4 h-4" />, label: 'Menunggu Revisi' },
    rejected: { color: 'text-sl-error', icon: <IconError className="w-4 h-4" />, label: 'Dibatalkan' },
  }[status]

  const holdLabel =
    status === 'approved'
      ? 'Disetujui & Terjadwal'
      : armedKeyboard
        ? 'Tekan sekali lagi'
        : progress > 0
          ? 'Terus tahan…'
          : 'Tahan Setujui'

  return (
    <section
      id="adegan-6"
      className="relative z-20 max-w-[1200px] mx-auto px-sl-md md:px-sl-lg py-sl-xl md:py-sl-xxl md:min-h-[720px] grid grid-cols-1 lg:grid-cols-12 gap-sl-lg lg:gap-sl-xl items-center text-sl-on-surface"
    >
      <div className="sl-reveal lg:col-span-6 flex flex-col items-start gap-sl-md md:gap-sl-lg">
        <div className="flex flex-wrap items-center gap-sl-sm">
          <div className="inline-flex items-center gap-sl-xs px-sl-md py-sl-xs rounded-full bg-sl-warning text-sl-on-warning">
            <IconShield className="w-4 h-4" />
            <span className="font-sl-body text-sl-label">Persetujuan Pemilik</span>
          </div>
          <span className="inline-flex items-center gap-sl-xs px-sl-md py-sl-xs rounded-full bg-sl-surface border border-sl-border font-sl-body text-sl-label text-sl-muted">
            <IconInfo className="w-3.5 h-3.5" />
            Demo interaktif • Data simulasi
          </span>
        </div>

        <h2 className="font-sl-display text-sl-headline md:text-sl-display-lg font-extrabold text-sl-on-surface text-balance max-w-[16ch]">
          Tidak ada yang tayang tanpa izinmu.
        </h2>

        <p className="font-sl-body text-sl-body md:text-sl-body-lg text-sl-muted text-pretty max-w-[48ch]">
          Untuk aksi penting seperti <em>auto-post</em>, tahan tombol <strong>Setujui</strong> selama 1 detik (atau tekan Enter/Spasi dua kali lewat keyboard).
        </p>

        {/* Kartu Persetujuan interaktif */}
        <article className="w-full max-w-md bg-sl-surface text-sl-on-surface rounded-sl-lg p-sl-md md:p-sl-lg border border-sl-border shadow-[0_12px_40px_rgba(11,16,32,0.12)] flex flex-col gap-sl-md">
          <header className="flex items-start justify-between gap-sl-sm md:gap-sl-md">
            <div>
              <h3 className="font-sl-display text-sl-title font-bold text-sl-on-surface">
                Tayangkan ke Instagram <em>Feed</em>
              </h3>
              <p className="font-sl-body text-sl-label md:text-sl-body text-sl-muted">
                Selasa, 09.00 WIB • @kopinusantara.id
              </p>
            </div>
            <span
              className={`inline-flex items-center gap-sl-xs font-sl-body text-sl-label px-sl-sm py-sl-xs rounded-full whitespace-nowrap shrink-0 ${badgeConfig.className}`}
              role="status"
              aria-live="polite"
            >
              {badgeConfig.icon}
              {badgeConfig.label}
            </span>
          </header>

          <p className="font-sl-body text-sl-body text-sl-on-surface">
            Poster Kopi Susu Gula Aren 1L dan <em>caption</em> siap dijadwalkan otomatis.
          </p>

          <footer className="flex flex-wrap items-center gap-sl-sm pt-sl-xs">
            <button
              type="button"
              onPointerDown={startHold}
              onPointerUp={stopHold}
              onPointerLeave={stopHold}
              onPointerCancel={stopHold}
              onKeyDown={handleKeyDown}
              disabled={status === 'approved'}
              aria-label="Tahan selama 1 detik untuk menyetujui penayangan, atau tekan Enter dua kali"
              className={`relative inline-flex items-center justify-center gap-sl-sm font-sl-body text-sl-label px-sl-lg py-sl-sm rounded-full min-h-[44px] shadow-md transition-transform duration-200 select-none touch-none ${
                status === 'approved'
                  ? 'bg-sl-success text-sl-surface cursor-default'
                  : 'bg-sl-primary text-sl-on-primary hover:-translate-y-0.5 cursor-pointer'
              }`}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" className="-rotate-90 shrink-0" aria-hidden="true">
                <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2.5" fill="none" />
                <circle
                  cx="12"
                  cy="12"
                  r="9"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  fill="none"
                  strokeDasharray={CIRCUMFERENCE}
                  strokeDashoffset={dashOffset}
                  strokeLinecap="round"
                />
              </svg>
              <span>{holdLabel}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                cancelHold()
                setProgress(0)
                setArmedKeyboard(false)
                setStatus('edit')
              }}
              className="inline-flex items-center justify-center bg-sl-neutral text-sl-on-surface border border-sl-border font-sl-body text-sl-label px-sl-md py-sl-sm rounded-full min-h-[44px] hover:bg-sl-dawn/50 transition-colors duration-200 cursor-pointer"
            >
              Ubah
            </button>

            <button
              type="button"
              onClick={() => {
                cancelHold()
                setProgress(0)
                setArmedKeyboard(false)
                setStatus('rejected')
              }}
              className="inline-flex items-center justify-center bg-sl-surface text-sl-muted border border-sl-border font-sl-body text-sl-label px-sl-md py-sl-sm rounded-full min-h-[44px] hover:text-sl-error transition-colors duration-200 cursor-pointer"
            >
              Tolak
            </button>

            {status !== 'pending' && (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center justify-center font-sl-body text-sl-label text-sl-muted underline px-sl-sm py-sl-xs min-h-[44px] hover:text-sl-on-surface cursor-pointer"
              >
                Ulangi demo
              </button>
            )}
          </footer>
        </article>
      </div>

      {/* Layar HP menampilkan pratinjau postingan */}
      <div className="sl-reveal lg:col-span-6 flex items-center justify-center">
        <div className="relative w-full max-w-[300px] bg-sl-surface text-sl-on-surface rounded-sl-lg border-4 border-sl-on-surface/90 p-sl-md shadow-[0_12px_40px_rgba(11,16,32,0.16)] flex flex-col gap-sl-md">
          <div className="flex items-center justify-between gap-sl-sm">
            <div className="flex items-center gap-sl-sm">
              <div className="w-8 h-8 rounded-full bg-sl-primary text-sl-on-primary flex items-center justify-center font-sl-body text-sl-label shrink-0">
                KN
              </div>
              <div>
                <p className="font-sl-body text-sl-label text-sl-on-surface">kopinusantara.id</p>
                <p className="font-sl-body text-sl-label text-sl-muted">Bandung</p>
              </div>
            </div>
            <span className={`inline-flex items-center gap-sl-xs font-sl-body text-sl-label whitespace-nowrap ${phoneStatus.color}`}>
              {phoneStatus.icon}
              {phoneStatus.label}
            </span>
          </div>

          <div className="rounded-sl-md overflow-hidden aspect-[4/5]">
            <img
              src="/landing/kopi-susu.jpg"
              alt="Pratinjau postingan Instagram Kopi Susu"
              className={`w-full h-full object-cover transition-opacity duration-250 ${
                status === 'rejected' ? 'opacity-45 grayscale' : 'opacity-100'
              }`}
              loading="lazy"
            />
          </div>

          <p className="font-sl-body text-sl-label text-sl-on-surface">
            <strong>kopinusantara.id</strong> Pagi yang rapi dimulai dari segelas Kopi Susu Gula Aren...
          </p>
        </div>
      </div>
    </section>
  )
}
