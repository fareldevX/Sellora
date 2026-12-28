import { Link } from '../../router.jsx'
import { IconArrowRight, IconError, IconSparkle, IconStore } from './Icons.jsx'
import { LandingBusinessCard } from './LandingBusinessCard.jsx'
import { LandingPromoCard } from './LandingPromoCard.jsx'

function CardSkeleton({ count = 3 }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-sl-md md:gap-sl-lg">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="overflow-hidden rounded-sl-lg border border-sl-border bg-sl-surface p-4 md:p-5 shadow-[0_10px_32px_rgba(11,16,32,0.06)] animate-pulse"
          aria-hidden="true"
        >
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-full bg-sl-dawn/50" />
              <div className="h-4 w-24 rounded-full bg-sl-border" />
            </div>
            <div className="h-6 w-16 rounded-full bg-sl-dawn/50" />
          </div>
          <div className="aspect-[4/3] w-full rounded-sl-md bg-sl-dawn/35" />
          <div className="mt-4 space-y-2.5">
            <div className="h-5 w-3/4 rounded-full bg-sl-border" />
            <div className="h-4 w-full rounded-full bg-sl-border/70" />
            <div className="mt-4 flex items-center justify-between border-t border-sl-border pt-3.5">
              <div className="h-4 w-20 rounded-full bg-sl-border" />
              <div className="h-9 w-9 rounded-full bg-sl-border/70" />
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

export function LiveDirectorySection({ businesses, feed, loading, error, onRetry }) {
  return (
    <section
      id="promo-umkm"
      className="relative z-20 max-w-[1200px] mx-auto px-sl-md md:px-sl-lg py-sl-xl md:py-sl-xxl flex flex-col gap-sl-xl text-sl-on-surface"
    >
      {/* Header Promo + CTA */}
      <div className="sl-reveal flex flex-col md:flex-row md:items-end justify-between gap-sl-md">
        <div className="flex flex-col gap-sl-sm">
          <div className="inline-flex items-center gap-sl-xs self-start px-sl-md py-sl-xs rounded-full bg-sl-surface border border-sl-border">
            <IconSparkle className="w-4 h-4 text-sl-primary" />
            <span className="font-sl-body text-sl-label text-sl-on-surface">Aktif di Sellora hari ini</span>
          </div>
          <h2 className="font-sl-display text-sl-headline md:text-sl-display-lg font-extrabold text-sl-on-surface text-balance max-w-[18ch]">
            Promo terbaru dari UMKM sekitar.
          </h2>
          <p className="font-sl-body text-sl-body md:text-sl-body-lg text-sl-muted max-w-[56ch]">
            Konten langsung dari pemilik usaha yang memakai dashboard Sellora. Klik poster untuk melihat katalog dan kontak toko.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-sl-sm shrink-0">
          <Link
            href="/umkm"
            className="inline-flex items-center justify-center gap-sl-xs bg-sl-surface text-sl-on-surface border border-sl-border font-sl-body text-sl-label px-sl-lg py-sl-sm rounded-full min-h-[44px] shadow-xs transition-transform duration-200 hover:-translate-y-0.5 hover:border-sl-primary whitespace-nowrap"
          >
            Semua UMKM
            <IconArrowRight className="w-4 h-4" />
          </Link>
          <Link
            href="/dashboard"
            className="inline-flex items-center justify-center gap-sl-xs bg-sl-primary text-sl-on-primary font-sl-body text-sl-label px-sl-lg py-sl-sm rounded-full min-h-[44px] shadow-md transition-transform duration-200 hover:-translate-y-0.5 whitespace-nowrap"
          >
            Daftar / Masuk UMKM
          </Link>
        </div>
      </div>

      {/* State Error */}
      {error && (
        <div
          role="alert"
          className="rounded-sl-lg border border-sl-error/30 bg-sl-surface p-sl-md md:p-sl-lg flex flex-col sm:flex-row sm:items-center justify-between gap-sl-md shadow-xs"
        >
          <div className="flex items-start gap-sl-sm">
            <IconError className="w-5 h-5 text-sl-error shrink-0 mt-0.5" />
            <div>
              <p className="font-sl-display text-sl-body font-bold text-sl-on-surface">
                Gagal memuat data promo dan UMKM
              </p>
              <p className="font-sl-body text-sl-label text-sl-muted">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center justify-center bg-sl-neutral border border-sl-border text-sl-on-surface font-sl-body text-sl-label px-sl-md py-sl-sm rounded-full min-h-[44px] hover:border-sl-primary cursor-pointer shrink-0"
          >
            Coba lagi
          </button>
        </div>
      )}

      {/* Promo terbaru hari ini */}
      <div className="flex flex-col gap-sl-md">
        <div className="flex items-center justify-between gap-sl-sm">
          <h3 className="font-sl-display text-sl-title font-bold text-sl-on-surface">Promo terbaru hari ini</h3>
          <Link href="/umkm" className="font-sl-body text-sl-label text-sl-success hover:underline">
            Jelajahi UMKM
          </Link>
        </div>

        {loading ? (
          <CardSkeleton count={3} />
        ) : feed.length === 0 ? (
          <div className="rounded-sl-lg border border-dashed border-sl-border bg-sl-surface/80 px-sl-lg py-sl-xl text-center">
            <p className="font-sl-body text-sl-body text-sl-muted">
              Belum ada promo yang tayang. Promo muncul di sini setelah pemilik usaha mempublikasikan konten.
            </p>
          </div>
        ) : (
          <ul className="grid grid-cols-1 items-stretch sm:grid-cols-2 lg:grid-cols-3 gap-sl-md md:gap-sl-lg">
            {feed.map((post) => (
              <li key={post.id} className="h-full">
                <LandingPromoCard post={post} />
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* UMKM aktif */}
      <div className="flex flex-col gap-sl-md pt-sl-md">
        <div className="flex items-center justify-between gap-sl-sm">
          <h3 className="inline-flex items-center gap-sl-sm font-sl-display text-sl-title font-bold text-sl-on-surface">
            <IconStore className="w-5 h-5 text-sl-primary" />
            UMKM aktif ({businesses.length})
          </h3>
          <Link href="/umkm" className="font-sl-body text-sl-label text-sl-success hover:underline">
            Semua UMKM
          </Link>
        </div>

        {loading ? (
          <CardSkeleton count={3} />
        ) : businesses.length === 0 ? (
          <div className="rounded-sl-lg border border-dashed border-sl-border bg-sl-surface/80 px-sl-lg py-sl-xl text-center">
            <p className="font-sl-body text-sl-body text-sl-muted">
              Belum ada UMKM yang tampil di direktori.
            </p>
          </div>
        ) : (
          <ul className="grid grid-cols-1 items-stretch sm:grid-cols-2 lg:grid-cols-3 gap-sl-md md:gap-sl-lg">
            {businesses.map((b) => (
              <li key={b.id} className="h-full">
                <LandingBusinessCard item={b} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
