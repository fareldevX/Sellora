import { useEffect, useState } from 'react'
import { api } from '../../lib/api.js'
import { Link } from '../router.jsx'
import { Panel } from './shared.jsx'

const CARDS = [
  { key: 'total_menus', label: 'Total menu', href: '/dashboard/menus' },
  { key: 'draft_count', label: 'Draft menunggu review', href: '/dashboard/calendar' },
  { key: 'today_schedule', label: 'Jadwal hari ini', href: '/dashboard/calendar' },
  { key: 'posted_count', label: 'Konten tayang', href: '/dashboard/calendar' },
]

function Overview() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    api('/api/v1/admin/overview')
      .then((item) => alive && setData(item))
      .catch((err) => alive && setError(err.message))
    return () => {
      alive = false
    }
  }, [])

  if (error) return <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>
  if (!data) return <p className="text-sm text-slate-500">Memuat ringkasan…</p>

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {CARDS.map((card) => (
          <Link key={card.key} href={card.href} className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{card.label}</p>
            <p className="mt-1 text-3xl font-bold text-slate-900">{data[card.key] ?? 0}</p>
          </Link>
        ))}
      </div>

      <Panel title={`Koneksi media sosial (driver: ${data.social_driver})`}>
        {data.accounts.length === 0 ? (
          <p className="text-sm text-slate-500">
            Belum ada akun terhubung.{' '}
            <Link href="/dashboard/accounts" className="text-violet-700 underline">
              Tambah akun
            </Link>
          </p>
        ) : (
          <ul className="space-y-2">
            {data.accounts.map((account) => (
              <li key={account.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm">
                <span className="font-semibold text-slate-900">
                  {account.platform} · {account.account_name || account.external_id}
                </span>
                <span className="text-xs font-semibold text-slate-600">{account.status}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-slate-500">Mode saat ini mock/dry-run: publish hanya mencatat remote id palsu.</p>
      </Panel>
    </>
  )
}

export default Overview
