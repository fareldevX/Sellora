const STATUS_STYLE = {
  draft: 'bg-slate-100 text-slate-700',
  approved: 'bg-amber-100 text-amber-800',
  scheduled: 'bg-blue-100 text-blue-800',
  posted: 'bg-emerald-100 text-emerald-800',
  failed: 'bg-rose-100 text-rose-800',
}

// Kalender mingguan: satu sel per hari_ke, isi jam posting, jenis konten, status.
export default function ContentCalendar({ posts, busy, onApprove, onSchedule, onOpen }) {
  const days = Array.from({ length: 7 }, (_, i) => i + 1)

  return (
    <div className="grid gap-3 md:grid-cols-2">
      {days.map((day) => {
        const dayPosts = posts.filter((post) => post.day_index === day)
        return (
          <div key={day} className="rounded-xl border border-slate-200 p-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Hari {day}</p>
            {dayPosts.length === 0 && <p className="text-xs text-slate-400">belum ada konten</p>}
            {dayPosts.map((post) => (
              <article key={post.id} className="space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-semibold text-violet-700">{post.post_time || '—'}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${STATUS_STYLE[post.status] ?? ''}`}>
                    {post.status}
                  </span>
                </div>
                {post.content_type && <p className="text-[11px] font-semibold text-slate-500">{post.content_type}</p>}
                <p className="text-sm font-semibold text-slate-900">{post.hook}</p>
                {post.poster_url && (
                  <button type="button" onClick={() => onOpen(post)} className="block w-full" aria-label={`Perbesar poster hari ${day}`}>
                    <img src={post.poster_url} alt={`Poster ${post.content_type} hari ${day}`} className="aspect-square w-full rounded-lg border border-slate-200 object-cover" />
                  </button>
                )}
                <p className="text-[11px] text-slate-500 line-clamp-2">{post.caption}</p>
                <div className="flex gap-2 pt-1">
                  {post.status === 'draft' && (
                    <button
                      disabled={busy}
                      onClick={() => onApprove(post)}
                      className="rounded-lg bg-amber-500 px-2 py-1 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      Approve
                    </button>
                  )}
                  {post.status === 'approved' && (
                    <button
                      disabled={busy}
                      onClick={() => onSchedule(post)}
                      className="rounded-lg bg-blue-600 px-2 py-1 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      Jadwalkan
                    </button>
                  )}
                  {post.status === 'scheduled' && <span className="text-[11px] text-slate-500">menunggu worker</span>}
                  <button
                    disabled={!post.poster_url}
                    onClick={() => onOpen(post)}
                    className="ml-auto text-[11px] text-violet-700 underline disabled:opacity-40"
                  >
                    detail
                  </button>
                </div>
              </article>
            ))}
          </div>
        )
      })}
    </div>
  )
}
