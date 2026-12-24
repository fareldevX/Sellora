import { STATUS_LABEL, STATUS_STYLE } from '../../lib/ui.js'

export function StatusBadge({ status }) {
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[status] ?? ''}`}>
      {STATUS_LABEL[status] ?? status}
    </span>
  )
}

export function Panel({ title, action, children }) {
  return (
    <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold text-slate-900">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

export function Note({ text }) {
  if (!text) return null
  return (
    <p role="status" className="rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700">
      {text}
    </p>
  )
}
