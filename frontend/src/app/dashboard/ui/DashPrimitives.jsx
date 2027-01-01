import { useEffect, useId, useRef, useState } from 'react'
import { IconClose } from './DashIcons.jsx'

export const dashInput =
  'w-full min-h-[44px] rounded-sl-md border border-sl-border bg-sl-neutral/55 px-3.5 py-2.5 font-sl-body text-sl-body text-sl-on-surface placeholder:text-sl-muted/75 focus:border-sl-primary focus:bg-sl-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-sl-primary/50 transition-colors duration-200'

export const dashBtnBase =
  'inline-flex items-center justify-center gap-2 rounded-full font-sl-body text-sl-label font-semibold min-h-[44px] px-5 py-2 transition-all duration-200 disabled:opacity-50 disabled:pointer-events-none cursor-pointer focus-visible:outline-2 focus-visible:outline-sl-primary'

export const dashBtnPrimary =
  `${dashBtnBase} bg-sl-primary text-sl-on-primary shadow-sm hover:-translate-y-0.5 hover:shadow-md`

export const dashBtnDark =
  `${dashBtnBase} bg-sl-night text-sl-on-night hover:bg-sl-night-raised`

export const dashBtnSecondary =
  `${dashBtnBase} bg-sl-neutral text-sl-on-surface border border-sl-border hover:bg-sl-dawn/45 hover:border-sl-primary/50`

export const dashBtnGhost =
  `${dashBtnBase} bg-sl-surface text-sl-on-surface border border-sl-border hover:bg-sl-neutral`

export const dashBtnDanger =
  `${dashBtnBase} bg-sl-surface text-sl-error border border-sl-error/35 hover:bg-sl-error/10`

const STATUS_BADGES = {
  valid: { label: 'Valid', cls: 'bg-sl-success/10 text-sl-success' },
  review: { label: 'Perlu diperiksa', cls: 'bg-sl-warning/25 text-sl-on-warning' },
  duplicate: { label: 'Duplikat', cls: 'bg-sl-warning/25 text-sl-on-warning' },
  draft: { label: 'Menunggu', cls: 'bg-sl-warning text-sl-on-warning' },
  approved: { label: 'Disetujui', cls: 'bg-sl-dawn text-sl-on-surface border border-sl-primary/30' },
  scheduled: { label: 'Terjadwal', cls: 'bg-sl-agent/12 text-sl-agent border border-sl-agent/25' },
  posted: { label: 'Tayang', cls: 'bg-sl-success text-sl-surface' },
  failed: { label: 'Gagal', cls: 'bg-sl-error/12 text-sl-error border border-sl-error/30' },
  archived: { label: 'Diarsipkan', cls: 'bg-sl-border/70 text-sl-muted' },
  locked: { label: 'Terkunci', cls: 'bg-sl-success text-sl-surface' },
  pending: { label: 'Menunggu persetujuan', cls: 'bg-sl-warning text-sl-on-warning' },
  recorded: { label: 'Tercatat', cls: 'bg-sl-success text-sl-surface' },
  rejected: { label: 'Ditolak', cls: 'bg-sl-error/12 text-sl-error border border-sl-error/30' },
}

const VERIFY_BADGES = {
  pending: { label: 'Menunggu verifikasi', cls: 'bg-sl-warning text-sl-on-warning' },
  verified: { label: 'Terverifikasi', cls: 'bg-sl-success/12 text-sl-success border border-sl-success/25' },
  rejected: { label: 'Ditolak', cls: 'bg-sl-error/12 text-sl-error border border-sl-error/30' },
  suspended: { label: 'Disuspend', cls: 'bg-sl-border text-sl-muted' },
}

export function DashStatusBadge({ status }) {
  const cfg = STATUS_BADGES[status] ?? { label: status, cls: 'bg-sl-neutral text-sl-muted border border-sl-border' }
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-sl-body text-[12px] font-semibold whitespace-nowrap ${cfg.cls}`}>
      {cfg.label}
    </span>
  )
}

export function DashVerifyBadge({ status }) {
  const cfg = VERIFY_BADGES[status] ?? VERIFY_BADGES.pending
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 font-sl-body text-[12px] font-semibold whitespace-nowrap ${cfg.cls}`}>
      {cfg.label}
    </span>
  )
}

export function DashPanel({ title, subtitle, action, children, className = '' }) {
  return (
    <section
      className={`min-w-0 rounded-sl-lg border border-sl-border bg-sl-surface p-5 md:p-6 shadow-[0_12px_40px_rgba(11,16,32,0.06)] flex flex-col gap-4 ${className}`}
    >
      {(title || action) && (
        <div className="flex flex-wrap items-start justify-between gap-3 min-w-0">
          <div className="min-w-0 flex-1">
            {title && <h2 className="font-sl-display text-sl-title font-bold text-sl-on-surface break-words">{title}</h2>}
            {subtitle && <p className="mt-0.5 font-sl-body text-sl-label text-sl-muted break-words">{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

export function DashNote({ text, tone = 'info' }) {
  if (!text) return null
  const cls =
    tone === 'error'
      ? 'border-sl-error/30 bg-sl-error/10 text-sl-error'
      : 'border-sl-border bg-sl-surface text-sl-on-surface'
  return (
    <p role="status" className={`rounded-sl-md border px-4 py-3 font-sl-body text-sl-body ${cls}`}>
      {text}
    </p>
  )
}

export function DashSpinner({ label = 'Memproses…' }) {
  return (
    <span className="inline-flex items-center gap-2 font-sl-body text-sl-label text-sl-muted">
      <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-sl-border border-t-sl-primary" />
      {label}
    </span>
  )
}

export function DashSkeleton({ rows = 3 }) {
  return (
    <div className="animate-pulse space-y-2.5" aria-hidden="true">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-4 w-full rounded-full bg-sl-border/70" />
      ))}
    </div>
  )
}

export function DashConfirm({
  open,
  title,
  message,
  confirmLabel = 'Ya, lanjutkan',
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}) {
  const titleId = useId()
  const messageId = useId()
  const dialog = useRef(null)
  const handlers = useRef({ busy, onCancel })
  useEffect(() => { handlers.current = { busy, onCancel } }, [busy, onCancel])
  useEffect(() => {
    if (!open) return
    const previous = document.activeElement
    const node = dialog.current
    const focusable = () => [...(node?.querySelectorAll('button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), [tabindex="0"]') ?? [])]
    focusable()[0]?.focus()
    const keydown = e => {
      if (e.key === 'Escape' && !handlers.current.busy) { e.preventDefault(); handlers.current.onCancel?.(); return }
      if (e.key !== 'Tab') return
      const elements = focusable()
      if (!elements.length) { e.preventDefault(); return }
      if (e.shiftKey && document.activeElement === elements[0]) { e.preventDefault(); elements.at(-1).focus() }
      else if (!e.shiftKey && document.activeElement === elements.at(-1)) { e.preventDefault(); elements[0].focus() }
    }
    document.addEventListener('keydown', keydown)
    return () => { document.removeEventListener('keydown', keydown); if (previous instanceof HTMLElement && previous.isConnected) previous.focus() }
  }, [open])
  if (!open) return null
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-sl-night/60 p-4 backdrop-blur-xs sm:items-center"
      role="dialog"
      aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={message ? messageId : undefined}
      onClick={() => !busy && onCancel?.()}
    >
      <div
          ref={dialog}
        className="w-full max-w-md rounded-sl-lg border border-sl-border bg-sl-surface p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
            <h3 id={titleId} className="font-sl-display text-sl-title font-bold text-sl-on-surface">{title}</h3>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            aria-label="Tutup dialog"
            className="grid h-8 w-8 place-items-center rounded-full text-sl-muted hover:bg-sl-neutral cursor-pointer"
          >
            <IconClose className="w-4 h-4" />
          </button>
        </div>
          {message && <p id={messageId} className="mt-2 font-sl-body text-sl-body text-sl-muted">{message}</p>}
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button type="button" onClick={onCancel} disabled={busy} className={dashBtnGhost}>
            Batal
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={
              danger
                ? `${dashBtnBase} bg-sl-error text-sl-surface hover:opacity-95`
                : dashBtnPrimary
            }
          >
            {busy ? 'Memproses…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}

const CIRCUMFERENCE = 56.55

/** Tombol tahan 1 detik untuk aksi berisiko (auto-post / kunci jurnal), mendukung keyboard Enter/Spasi 2x. */
export function HoldApproveButton({
  label = 'Tahan Setujui',
  variant = 'primary',
  disabled = false,
  onApprove,
  icon: ActionIcon,
}) {
  const [progress, setProgress] = useState(0)
  const [armed, setArmed] = useState(false)
  const rafRef = useRef(null)
  const startRef = useRef(0)

  const cancel = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
  }

  useEffect(() => cancel, [])

  const finish = () => {
    cancel()
    setProgress(1)
    setArmed(false)
    onApprove?.()
  }

  const startHold = () => {
    if (disabled) return
    cancel()
    startRef.current = performance.now()
    const tick = () => {
      const pct = Math.min(1, (performance.now() - startRef.current) / 1000)
      setProgress(pct)
      if (pct >= 1) {
        finish()
      } else {
        rafRef.current = requestAnimationFrame(tick)
      }
    }
    rafRef.current = requestAnimationFrame(tick)
  }

  const stopHold = () => {
    cancel()
    setProgress(0)
  }

  const onKeyDown = (e) => {
    if (disabled) return
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      if (!armed) {
        setArmed(true)
      } else {
        finish()
      }
    }
  }

  const offset = CIRCUMFERENCE * (1 - progress)
  const btnCls = variant === 'primary' ? dashBtnPrimary : dashBtnSecondary
  const text = armed ? 'Tekan sekali lagi' : progress > 0 ? 'Terus tahan…' : label

  return (
    <button
      type="button"
      disabled={disabled}
      onPointerDown={startHold}
      onPointerUp={stopHold}
      onPointerLeave={stopHold}
      onPointerCancel={stopHold}
      onKeyDown={onKeyDown}
      onBlur={() => setArmed(false)}
      aria-label={`${label} — tahan 1 detik atau tekan Enter dua kali`}
      className={`${btnCls} select-none touch-none`}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" className="-rotate-90 shrink-0" aria-hidden="true">
        <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2.5" fill="none" />
        <circle
          cx="12"
          cy="12"
          r="9"
          stroke="currentColor"
          strokeWidth="2.5"
          fill="none"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={offset}
          strokeLinecap="round"
        />
      </svg>
      {ActionIcon && <ActionIcon className="h-4 w-4 shrink-0" />}
      <span>{text}</span>
    </button>
  )
}
