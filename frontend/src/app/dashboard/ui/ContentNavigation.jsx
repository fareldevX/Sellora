import { Link } from '../../router.jsx'
import { IconCalendar, IconSparkle, IconReceipt } from './DashIcons.jsx'

const sections = [
  ['calendar', 'Kalender Konten', 'Kelola jadwal dan publikasi', IconCalendar],
  ['posters', 'Studio Poster', 'Buat dan edit visual poster', IconSparkle],
  ['menus', 'Daftar Menu', 'Kelola katalog produk', IconReceipt],
]

export default function ContentNavigation({ current }) {
  return <>
    <header>
      <h1 className="font-sl-display text-sl-headline font-bold text-sl-on-surface">Konten</h1>
      <p className="mt-0.5 font-sl-body text-sl-body text-sl-muted">Kelola jadwal publikasi, poster, dan katalog menu dalam satu tempat.</p>
    </header>
    <nav aria-label="Bagian konten" className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
      {sections.map(([key, label, description, Icon]) => <Link key={key} href={'/dashboard/' + key}
        aria-current={current === key ? 'page' : undefined}
        className={`flex min-w-0 items-center gap-3 rounded-sl-md border p-3 transition-colors focus-visible:outline-2 focus-visible:outline-sl-primary ${current === key ? 'border-sl-primary/50 bg-sl-dawn/55' : 'border-sl-border bg-sl-surface hover:bg-sl-neutral/50'}`}>
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${current === key ? 'bg-sl-surface' : 'bg-sl-dawn'} text-sl-primary`}><Icon className="h-5 w-5" /></span>
        <span className="min-w-0"><span className="block font-sl-display text-sl-label font-bold text-sl-on-surface">{label}</span>
          <span className="mt-0.5 block font-sl-body text-[12px] text-sl-muted">{description}</span></span>
      </Link>)}
    </nav>
  </>
}
