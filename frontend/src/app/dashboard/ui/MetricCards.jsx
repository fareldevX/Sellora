import { Link } from '../../router.jsx'
import { rupiah } from '../../../lib/api.js'

export default function MetricCards({ items, illustrated = false }) {
  return <div className={illustrated ? 'grid gap-3 sm:grid-cols-2 xl:grid-cols-3' : 'grid gap-3 sm:grid-cols-2 xl:grid-cols-4'}>
    {items.map(({ label, value, tone, hint, href, icon: Icon, iconTone }) => {
      const content = <>
        <div className="flex items-start justify-between gap-3">
          <p className="text-sl-label text-sl-muted">{label}</p>
          {Icon && <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${iconTone || 'bg-sl-dawn text-sl-primary'}`}><Icon className="h-5 w-5" /></span>}
        </div>
        <p className={`mt-1 break-words font-sl-number text-[22px] font-semibold tabular-nums ${tone || 'text-sl-on-surface'}`}>
          {value == null ? 'Belum tersedia' : rupiah(value === 0 ? 0 : value)}
        </p>
        {hint && <p className="mt-1 text-[12px] text-sl-muted">{hint}</p>}
      </>
      const style = illustrated
        ? 'rounded-sl-lg border border-sl-border bg-sl-surface p-4 sm:p-5'
        : 'rounded-sl-lg border border-sl-border bg-sl-surface p-4'
      return href
        ? <Link key={label} href={href} className={`${style} ${illustrated ? 'transition-all hover:-translate-y-0.5 hover:shadow-[0_16px_44px_rgba(11,16,32,0.09)]' : 'transition-colors hover:border-sl-primary/60'} focus-visible:outline-2 focus-visible:outline-sl-primary`}>{content}</Link>
        : <div key={label} className={style}>{content}</div>
    })}
  </div>
}
