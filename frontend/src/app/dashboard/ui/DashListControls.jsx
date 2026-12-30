import { IconChevronRight, IconSearch, IconClose } from './DashIcons.jsx'
import { dashInput, dashBtnGhost, dashBtnPrimary } from './DashPrimitives.jsx'

export function DashListControls({ list, label = 'Cari', placeholder, options = [], filterLabel = 'Status', surface = false, variant = 'default' }) {
  if (variant === 'calendar') return <div className={`grid gap-3 rounded-sl-md border border-sl-border p-3 sm:grid-cols-[minmax(0,1fr)_220px] sm:p-4 ${surface ? 'bg-sl-surface' : 'bg-sl-neutral/30'}`}>
    <label className="block min-w-0 font-sl-body text-[12px] font-semibold text-sl-muted">
      {label}
      <span className="relative mt-1.5 block">
        <IconSearch className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-sl-muted" />
        <input type="text" inputMode="search" autoComplete="off" className={`${dashInput} pl-10 ${list.query ? 'pr-12' : ''}`} value={list.query}
          placeholder={placeholder} onChange={e => list.setQuery(e.target.value)} />
        {list.query && <button type="button" aria-label="Hapus pencarian" title="Hapus pencarian" onClick={() => list.setQuery('')}
          className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-sl-muted transition-colors hover:bg-sl-neutral hover:text-sl-on-surface focus-visible:outline-2 focus-visible:outline-sl-primary"><IconClose className="h-4 w-4" /></button>}
      </span>
    </label>
    {options.length > 0 && <label className="block min-w-0 font-sl-body text-[12px] font-semibold text-sl-muted">
      {filterLabel}<select className={`mt-1.5 ${dashInput}`} value={list.status} onChange={e => list.setStatus(e.target.value)}>
        <option value="">Semua</option>{options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
    </label>}
  </div>
  return <div className={`flex min-w-0 flex-col gap-3 rounded-sl-md border border-sl-border p-3 sm:flex-row sm:items-end ${surface ? 'bg-sl-surface' : 'bg-sl-neutral/30'}`}>
    <label className="flex min-w-0 flex-1 flex-col gap-1 text-sl-label font-semibold">
      {label}
      <span className="relative block">
        <IconSearch className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-sl-muted" />
        <input type="search" className={`${dashInput} !pl-9 ${list.query ? '!pr-10' : ''}`} value={list.query}
          placeholder={placeholder} onChange={e => list.setQuery(e.target.value)} />
        {list.query && <button type="button" aria-label="Hapus pencarian" onClick={() => list.setQuery('')}
          className="absolute right-1 top-1 grid h-9 w-9 place-items-center rounded-full text-sl-muted hover:bg-sl-neutral focus-visible:outline-2 focus-visible:outline-sl-primary"><IconClose className="h-4 w-4" /></button>}
      </span>
    </label>
    {options.length > 0 && <label className="flex min-w-0 flex-col gap-1 text-sl-label font-semibold sm:w-44">
      {filterLabel}<select className={dashInput} value={list.status} onChange={e => list.setStatus(e.target.value)}>
        <option value="">Semua</option>{options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
    </label>}
  </div>
}

export function DashListFooter({ list, variant = 'default', noun = 'hasil', plain = false }) {
  if (variant === 'calendar') return <nav aria-label="Navigasi halaman hasil" className={`flex flex-wrap items-center justify-between gap-3 ${plain ? 'border-t border-sl-border pt-4' : 'mt-3 rounded-sl-md border border-sl-border bg-sl-surface p-3 sm:p-4'}`}>
    <p role="status" aria-live="polite" className="font-sl-body text-sl-label text-sl-muted">
      Halaman <span className="font-semibold text-sl-on-surface">{list.page}</span> dari {list.pages}
      <span className="mx-1.5" aria-hidden="true">·</span>Menampilkan {list.start}–{list.end} dari {list.total} {noun}
    </p>
    {list.pages > 1 && <div className="flex items-center gap-2">
      <button type="button" className={`${dashBtnGhost} disabled:cursor-not-allowed`} disabled={list.page <= 1} onClick={() => list.setPage(list.page - 1)}>← Sebelumnya</button>
      <button type="button" className={`${dashBtnPrimary} disabled:cursor-not-allowed`} disabled={list.page >= list.pages} onClick={() => list.setPage(list.page + 1)}>Berikutnya →</button>
    </div>}
  </nav>
  return <div className="flex flex-wrap items-center justify-between gap-3 text-sl-label text-sl-muted">
    <p role="status" aria-live="polite">Menampilkan {list.start}–{list.end} dari {list.total} hasil</p>
    {list.total > 0 && <nav aria-label="Navigasi halaman hasil" className="flex flex-wrap items-center gap-2">
      <button type="button" className={`${dashBtnGhost} !px-3`} disabled={list.page <= 1} onClick={() => list.setPage(list.page - 1)}>Sebelumnya</button>
      <span>Halaman {list.page} dari {list.pages}</span>
      <button type="button" className={`${dashBtnGhost} !px-3`} disabled={list.page >= list.pages} onClick={() => list.setPage(list.page + 1)}>Berikutnya <IconChevronRight className="h-4 w-4" /></button>
    </nav>}
  </div>
}

export function DashListEmpty({ list, children = 'Belum ada data.' }) {
  const filtered = Boolean(list.query || list.status)
  return <div className="rounded-sl-md border border-dashed border-sl-border bg-sl-neutral/25 p-5 text-center text-sl-label text-sl-muted">
    <p>{filtered ? 'Pencarian atau filter tidak menemukan hasil.' : children}</p>
    {filtered && <button type="button" className={`${dashBtnGhost} mt-3`} onClick={list.reset}>Hapus filter</button>}
  </div>
}
