export const STATUS_STYLE = {
  draft: 'bg-slate-100 text-slate-700',
  approved: 'bg-amber-100 text-amber-800',
  scheduled: 'bg-blue-100 text-blue-800',
  publishing: 'bg-indigo-100 text-indigo-800',
  posted: 'bg-emerald-100 text-emerald-800',
  failed: 'bg-rose-100 text-rose-800',
  archived: 'bg-slate-200 text-slate-500',
}

export const STATUS_LABEL = {
  draft: 'Draft',
  approved: 'Approved',
  scheduled: 'Scheduled',
  publishing: 'Publishing',
  posted: 'Posted',
  failed: 'Failed',
  archived: 'Archived',
}

export const input = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm'
export const btn = 'rounded-lg px-3 py-1.5 text-sm font-semibold disabled:opacity-50'
export const btnPrimary = `${btn} bg-violet-600 text-white`
export const btnDark = `${btn} bg-slate-900 text-white`
export const btnGhost = `${btn} border border-slate-300 text-slate-700`

export const VERIFY_LABEL = {
  pending: 'Menunggu verifikasi',
  verified: 'Terverifikasi',
  rejected: 'Ditolak',
  suspended: 'Disuspend',
}

export const VERIFY_STYLE = {
  pending: 'bg-amber-100 text-amber-800',
  verified: 'bg-emerald-100 text-emerald-800',
  rejected: 'bg-rose-100 text-rose-800',
  suspended: 'bg-slate-200 text-slate-600',
}
