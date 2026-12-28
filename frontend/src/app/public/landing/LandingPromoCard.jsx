import { Link } from '../../router.jsx'
import { IconArrowRight, IconSparkle, IconStore } from './Icons.jsx'

function initialsOf(name = '') {
  const words = String(name).trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return 'UM'
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return `${words[0][0]}${words[1][0]}`.toUpperCase()
}

export function LandingPromoCard({ post }) {
  const {
    business_name: businessName = 'UMKM',
    business_slug: slug,
    hook,
    caption,
    hashtags,
    content_type: contentType,
    poster_url: poster,
  } = post

  const href = slug ? `/umkm/${slug}` : null
  const Wrapper = href ? Link : 'div'
  const wrapperProps = href ? { href } : {}
  const initials = initialsOf(businessName)

  return (
    <Wrapper
      {...wrapperProps}
      className="group flex h-full flex-col rounded-sl-lg border border-sl-border bg-sl-surface p-4 md:p-5 shadow-[0_10px_32px_rgba(11,16,32,0.07)] transition-all duration-250 hover:-translate-y-1 hover:border-sl-primary/60 hover:shadow-[0_20px_44px_-16px_rgba(255,107,53,0.28),0_12px_28px_-14px_rgba(11,16,32,0.14)]"
    >
      {/* Header Toko + Badge Promo */}
      <div className="mb-3 flex items-center justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-sl-dawn/75 text-sl-on-surface border border-sl-primary/25">
            <IconStore className="h-4 w-4 text-sl-primary" />
          </span>
          <span className="truncate font-sl-body text-sl-label font-bold text-sl-on-surface">
            {businessName}
          </span>
        </div>

        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-sl-primary/12 px-2.5 py-1 font-sl-body text-sl-label font-semibold text-sl-primary">
          <IconSparkle className="h-3.5 w-3.5" />
          {contentType || 'Promo'}
        </span>
      </div>

      {/* Poster terbingkai rapi */}
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-sl-md border border-sl-border/80 bg-sl-neutral">
        {poster ? (
          <img
            src={poster}
            alt={`Poster ${hook}`}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            loading="lazy"
          />
        ) : (
          <div className="relative flex h-full w-full flex-col justify-between overflow-hidden bg-gradient-to-br from-[#FFE9D2] via-[#FFD9B8] to-[#FF9B6A] p-5">
            <span
              aria-hidden="true"
              className="absolute -right-8 -top-10 h-36 w-36 rounded-full border-[16px] border-white/35"
            />
            <span aria-hidden="true" className="absolute -bottom-12 -left-8 h-32 w-32 rounded-full bg-white/25" />
            <IconSparkle className="relative h-8 w-8 text-sl-night/75" />
            <div className="relative">
              <p className="font-sl-number text-sl-label font-semibold uppercase tracking-[0.16em] text-sl-night/60">
                Promo aktif
              </p>
              <p className="font-sl-display text-[40px] font-extrabold leading-none tracking-[-0.04em] text-sl-night">
                {initials}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Isi Promo */}
      <div className="mt-4 flex flex-1 flex-col">
        <h4 className="line-clamp-2 font-sl-display text-sl-title font-bold leading-snug text-sl-on-surface transition-colors duration-200 group-hover:text-sl-primary">
          {hook}
        </h4>

        {caption && (
          <p className="mt-2 line-clamp-3 font-sl-body text-sl-body text-sl-muted">
            {caption}
          </p>
        )}

        {hashtags && (
          <p className="mt-2.5 line-clamp-1 font-sl-body text-sl-label text-sl-agent">
            {hashtags}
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
    </Wrapper>
  )
}
