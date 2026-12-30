import { useMemo, useState } from 'react'

// Filter the complete client list before slicing it into pages.
export function useDashList(items, getText, getStatus, size = 8) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const needle = query.trim().toLocaleLowerCase('id-ID')
  const filtered = useMemo(() => items.filter(item =>
    (!status || getStatus(item) === status) &&
    (!needle || String(getText(item) ?? '').toLocaleLowerCase('id-ID').includes(needle))
  ), [items, getText, getStatus, status, needle])
  const pages = Math.max(1, Math.ceil(filtered.length / size))
  const current = Math.min(page, pages)
  return {
    query, status, page: current, pages, total: filtered.length,
    start: filtered.length ? (current - 1) * size + 1 : 0,
    end: Math.min(current * size, filtered.length),
    visible: filtered.slice((current - 1) * size, current * size),
    setQuery: value => { setQuery(value); setPage(1) },
    setStatus: value => { setStatus(value); setPage(1) },
    setPage: value => setPage(Math.max(1, Math.min(value, pages))),
    reset: () => { setQuery(''); setStatus(''); setPage(1) },
  }
}
