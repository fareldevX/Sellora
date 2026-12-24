import { Link } from '../router.jsx'

function BusinessCard({ item }) {
  const { name, slug, category, city, cover_url: cover, promo_count: promoCount = 0 } = item
  return (
    <Link
      href={`/umkm/${slug}`}
      className="group block overflow-hidden rounded-2xl border border-slate-200 bg-white transition hover:border-violet-300 hover:shadow-sm"
    >
      {cover ? (
        <img src={cover} alt={`Foto ${name}`} className="aspect-[4/3] w-full object-cover" loading="lazy" />
      ) : (
        <div className="flex aspect-[4/3] w-full items-center justify-center bg-slate-100 text-sm text-slate-400">
          Belum ada foto
        </div>
      )}
      <div className="space-y-1 p-3">
        <div className="flex items-start justify-between gap-2">
          <p className="font-semibold text-slate-900 group-hover:text-violet-700">{name}</p>
          {promoCount > 0 && (
            <span className="shrink-0 rounded-full bg-violet-100 px-2 py-0.5 text-xs font-semibold text-violet-700">
              {promoCount} promo
            </span>
          )}
        </div>
        <p className="text-xs text-slate-500">
          {category || 'UMKM'}
          {city ? ` · ${city}` : ''}
        </p>
      </div>
    </Link>
  )
}

export default BusinessCard
