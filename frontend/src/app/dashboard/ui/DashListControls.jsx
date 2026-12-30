import { IconChevronRight, IconSearch, IconClose } from './DashIcons.jsx'
import { dashInput, dashBtnGhost } from './DashPrimitives.jsx'

export function DashListControls({ list, label = 'Cari', placeholder, options = [], filterLabel = 'Status' }) {
  return <div className="flex min-w-0 flex-col gap-3 rounded-sl-md border border-sl-border bg-sl-neutral/30 p-3 sm:flex-row sm:items-end">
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

export function DashListFooter({ list }) {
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
