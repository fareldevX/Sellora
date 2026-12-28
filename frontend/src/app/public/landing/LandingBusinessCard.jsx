import { Link } from '../../router.jsx'
import { IconArrowRight, IconMapPin, IconSparkle, IconTag } from './Icons.jsx'

const COVER_TONES = [
  'from-[#FFE9D2] via-[#FFD9B8] to-[#FFA071]',
  'from-[#EAE4FF] via-[#F6F1FF] to-[#FFD9B8]',
  'from-[#D8F7EC] via-[#FFF8EE] to-[#FFD9B8]',
  'from-[#FFF3D9] via-[#FFE0C2] to-[#FFB07C]',
]

function initialsOf(name = '') {
  const words = String(name).trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return 'UM'
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return `${words[0][0]}${words[1][0]}`.toUpperCase()
}

function toneOf(value = '') {
  let hash = 0
  for (let i = 0; i < value.length; i += 1) hash = (hash * 31 + value.charCodeAt(i)) >>> 0
  return COVER_TONES[hash % COVER_TONES.length]
}

export function LandingBusinessCard({ item }) {
  const {
    name = 'UMKM',
    slug,
    category,
    city,
    description,
    cover_url: cover,
    logo_url: logo,
    promo_count: promoCount = 0,
  } = item
  const initials = initialsOf(name)
  const tone = toneOf(slug || name)

  return (
    <Link
      href={`/umkm/${slug}`}
      className="group flex h-full flex-col rounded-sl-lg border border-sl-border bg-sl-surface p-4 md:p-5 shadow-[0_10px_32px_rgba(11,16,32,0.07)] transition-all duration-250 hover:-translate-y-1 hover:border-sl-primary/60 hover:shadow-[0_20px_44px_-16px_rgba(255,107,53,0.28),0_12px_28px_-14px_rgba(11,16,32,0.14)]"
    >
      {/* Cover terbingkai rapi */}
      <div className="relative aspect-[16/10] w-full overflow-hidden rounded-sl-md border border-sl-border/80 bg-sl-neutral">
        {cover ? (
          <img
            src={cover}
            alt={`Foto ${name}`}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
            loading="lazy"
          />
        ) : (
          <div className={`relative flex h-full w-full items-center justify-center overflow-hidden bg-gradient-to-br ${tone}`}>
            <span
              aria-hidden="true"
              className="absolute -right-8 -top-10 h-32 w-32 rounded-full border-[16px] border-white/40"
            />
            <span aria-hidden="true" className="absolute -bottom-10 -left-6 h-28 w-28 rounded-full bg-white/30" />
            <span
              aria-hidden="true"
              className="font-sl-display text-[56px] font-extrabold leading-none tracking-[-0.04em] text-sl-night/18"
            >
              {initials}
            </span>
          </div>
        )}

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-sl-night/35 via-transparent to-transparent"
        />

        <span className="absolute left-3 top-3 inline-flex max-w-[calc(100%_-_7rem)] items-center gap-1.5 rounded-full bg-sl-surface/95 px-2.5 py-1 font-sl-body text-sl-label font-semibold text-sl-on-surface shadow-xs backdrop-blur-sm">
          <IconTag className="h-3.5 w-3.5 shrink-0 text-sl-primary" />
          <span className="truncate">{category || 'UMKM'}</span>
        </span>

        {promoCount > 0 && (
          <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-sl-primary px-2.5 py-1 font-sl-body text-sl-label font-bold text-sl-on-primary shadow-sm">
            <IconSparkle className="h-3.5 w-3.5" />
            {promoCount} promo
          </span>
        )}
      </div>

      {/* Identitas Usaha */}
      <div className="mt-4 flex flex-1 flex-col">
        <div className="flex items-start gap-3">
          {logo ? (
            <img
              src={logo}
              alt={`Logo ${name}`}
              className="h-11 w-11 shrink-0 rounded-sl-md border border-sl-border object-cover"
              loading="lazy"
            />
          ) : (
            <span
              aria-hidden="true"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-sl-md border border-sl-primary/25 bg-sl-dawn/60 font-sl-display text-sl-body font-extrabold text-sl-on-surface"
            >
              {initials}
            </span>
          )}

          <div className="min-w-0 flex-1">
            <h4 className="line-clamp-2 font-sl-display text-sl-title font-bold leading-snug text-sl-on-surface transition-colors duration-200 group-hover:text-sl-primary">
              {name}
            </h4>
            {city && (
              <p className="mt-1 inline-flex items-center gap-1 font-sl-body text-sl-label text-sl-muted">
                <IconMapPin className="h-3.5 w-3.5 shrink-0 text-sl-primary" />
                <span className="truncate">{city}</span>
              </p>
            )}
          </div>
        </div>

        {description && (
          <p className="mt-3 line-clamp-2 font-sl-body text-sl-body text-sl-muted">
            {description}
          </p>
        )}

        <div className="mt-auto pt-4">
          <div className="flex items-center justify-between gap-3 border-t border-sl-border pt-3.5">
            <span className="font-sl-body text-sl-label font-semibold text-sl-success">
              Lihat toko
            </span>
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-sl-border bg-sl-neutral text-sl-on-surface transition-all duration-200 group-hover:border-sl-primary group-hover:bg-sl-primary group-hover:text-sl-on-primary">
              <IconArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
            </span>
          </div>
        </div>
      </div>
    </Link>
  )
}
