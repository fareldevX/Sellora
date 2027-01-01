import { Link } from '../../router.jsx'
import { IconStore, IconExternal, IconSettings } from './DashIcons.jsx'

const sections = [
  ['profile', 'Profil Toko', 'Identitas dan informasi usaha', IconStore],
  ['accounts', 'Akun Medsos', 'Kelola akun media sosial', IconExternal],
]

export default function SettingsNavigation({ current }) {
  return <>
    <header>
      <h1 className="font-sl-display text-sl-headline font-bold text-sl-on-surface">Pengaturan</h1>
      <p className="mt-0.5 font-sl-body text-sl-body text-sl-muted">Kelola profil usaha dan akun media sosial toko.</p>
    </header>
    <nav aria-label="Bagian pengaturan" className="grid gap-2 sm:grid-cols-2">
      {sections.map(([key, label, description, Icon]) => <Link key={key} href={'/dashboard/' + key}
        aria-current={current === key ? 'page' : undefined}
        className={`flex min-w-0 items-center gap-3 rounded-sl-md border p-3 transition-colors focus-visible:outline-2 focus-visible:outline-sl-primary ${current === key ? 'border-sl-primary/50 bg-sl-dawn/55' : 'border-sl-border bg-sl-surface hover:bg-sl-neutral/50'}`}>
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl text-sl-primary ${current === key ? 'bg-sl-surface' : 'bg-sl-dawn'}`}><Icon className="h-5 w-5" /></span>
        <span className="min-w-0"><span className="block font-sl-display text-sl-label font-bold text-sl-on-surface">{label}</span>
          <span className="mt-0.5 block font-sl-body text-[12px] text-sl-muted">{description}</span></span>
      </Link>)}
    </nav>
  </>
}

export function SettingsSectionHeading({ icon: Icon = IconSettings, title, description }) {
  return <div className="flex items-start gap-3">
    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-sl-dawn text-sl-primary"><Icon className="h-5 w-5" /></span>
    <div><h3 className="font-sl-display text-sl-body font-bold text-sl-on-surface">{title}</h3>
      {description && <p className="mt-0.5 text-[12px] text-sl-muted">{description}</p>}</div>
  </div>
}

export function SettingsField({ label, hint, children }) {
  return <label className="block min-w-0 text-sl-label font-semibold text-sl-on-surface">
    {label}
    <span className="mt-1.5 block">{children}</span>
    {hint && <span className="mt-1 block text-[12px] font-normal text-sl-muted">{hint}</span>}
  </label>
}
