import { Link } from '../../router.jsx'
import { IconArrowRight, IconCheckCircle, IconDraft, IconEditNote, IconLayers, IconSchedule, IconSparkle } from './Icons.jsx'

export function StudioSection() {
  return (
    <section
      id="adegan-5"
      className="relative z-20 max-w-[1200px] mx-auto px-sl-md md:px-sl-lg py-sl-xl md:py-sl-xxl md:min-h-[760px] flex flex-col gap-sl-lg md:gap-sl-xl text-sl-on-surface"
    >
      <div className="sl-reveal flex flex-col md:flex-row md:items-end justify-between gap-sl-md">
        <div className="flex flex-col gap-sl-sm md:gap-sl-md max-w-2xl">
          <div className="inline-flex items-center gap-sl-xs self-start px-sl-md py-sl-xs rounded-full bg-sl-surface/85 border border-sl-border">
            <IconSparkle className="w-4 h-4 text-sl-agent" />
            <span className="font-sl-body text-sl-label text-sl-agent">Asisten Konten &amp; Auto-Post</span>
          </div>
          <h2 className="font-sl-display text-sl-headline md:text-sl-display-lg font-extrabold text-sl-on-surface text-balance max-w-[18ch]">
            Jadwal, caption, dan poster siap dalam satu tempat.
          </h2>
        </div>

        <Link
          href="/dashboard"
          className="inline-flex items-center justify-center gap-sl-xs self-start md:self-auto bg-sl-surface text-sl-on-surface border border-sl-border font-sl-body text-sl-label px-sl-md py-sl-sm rounded-full min-h-[44px] shadow-xs transition-transform duration-200 hover:-translate-y-0.5 hover:border-sl-primary whitespace-nowrap"
        >
          Buka Dashboard
          <IconArrowRight className="w-4 h-4 text-sl-primary" />
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-sl-md md:gap-sl-lg items-stretch">
        {/* Pratinjau Poster 4:5 */}
        <article className="sl-reveal lg:col-span-5 bg-sl-surface text-sl-on-surface rounded-sl-lg p-sl-md md:p-sl-lg border border-sl-border shadow-[0_12px_40px_rgba(11,16,32,0.12)] flex flex-col gap-sl-md">
          <div className="flex items-center justify-between">
            <span className="font-sl-body text-sl-label text-sl-muted">Poster 4:5</span>
            <span className="inline-flex items-center gap-sl-xs font-sl-body text-sl-label text-sl-agent">
              <IconLayers className="w-4 h-4" />
              Draf Siap
            </span>
          </div>

          <div className="relative rounded-sl-md overflow-hidden aspect-[4/5] bg-sl-neutral">
            <img
              src="/landing/kopi-susu.jpg"
              alt="Poster promosi Kopi Susu Gula Aren"
              className="w-full h-full object-cover"
              loading="lazy"
            />
            <div className="absolute inset-x-0 bottom-0 p-sl-md bg-sl-night/90 text-sl-on-night">
              <p className="font-sl-body text-sl-label text-sl-dawn">Fresh Batch Pagi Ini</p>
              <p className="font-sl-display text-sl-title font-bold text-sl-on-night">Kopi Susu Gula Aren 1L</p>
              <p className="font-sl-number text-sl-body text-sl-secondary tabular-nums">Rp85.000</p>
            </div>
          </div>
        </article>

        {/* Caption & Kalender Mingguan */}
        <div className="sl-reveal lg:col-span-7 flex flex-col gap-sl-md md:gap-sl-lg">
          <article className="bg-sl-surface text-sl-on-surface rounded-sl-lg p-sl-md md:p-sl-lg border border-sl-border shadow-[0_12px_40px_rgba(11,16,32,0.12)] flex flex-col gap-sl-sm md:gap-sl-md">
            <div className="flex items-center justify-between gap-sl-sm">
              <h3 className="font-sl-display text-sl-title font-bold text-sl-on-surface">
                <em>Caption</em> Otomatis
              </h3>
              <span className="inline-flex items-center gap-sl-xs font-sl-body text-sl-label text-sl-agent">
                <IconEditNote className="w-4 h-4" />
                buat_poster()
              </span>
            </div>
            <p className="font-sl-body text-sl-body md:text-sl-body-lg text-sl-on-surface bg-sl-neutral rounded-sl-md p-sl-md border border-sl-border">
              &ldquo;Pagi yang rapi dimulai dari segelas Kopi Susu Gula Aren. Stok baru hari ini terbatas 20 botol, pesan langsung lewat tautan di bio.&rdquo;
            </p>
          </article>

          <article className="bg-sl-surface text-sl-on-surface rounded-sl-lg p-sl-md md:p-sl-lg border border-sl-border shadow-[0_12px_40px_rgba(11,16,32,0.12)] flex flex-col gap-sl-md flex-1">
            <div className="flex items-center justify-between">
              <h3 className="font-sl-display text-sl-title font-bold text-sl-on-surface">Jadwal Mingguan</h3>
              <span className="font-sl-body text-sl-label text-sl-muted">
                Instagram <em>Feed</em>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-sl-sm md:gap-sl-md">
              <div className="rounded-sl-md p-sl-md bg-sl-neutral border border-sl-border flex sm:flex-col items-center sm:items-start justify-between gap-sl-xs">
                <div>
                  <span className="font-sl-body text-sl-label text-sl-muted block">Senin • 09.00</span>
                  <p className="font-sl-display text-sl-body font-bold text-sl-on-surface">Promo Pagi</p>
                </div>
                <span className="inline-flex items-center gap-sl-xs font-sl-body text-sl-label text-sl-success">
                  <IconCheckCircle className="w-4 h-4" />
                  Tayang
                </span>
              </div>

              <div className="rounded-sl-md p-sl-md bg-sl-dawn/60 border border-sl-primary flex sm:flex-col items-center sm:items-start justify-between gap-sl-xs">
                <div>
                  <span className="font-sl-body text-sl-label text-sl-on-surface block">Selasa • 09.00</span>
                  <p className="font-sl-display text-sl-body font-bold text-sl-on-surface">Kopi Susu 1L</p>
                </div>
                <span className="inline-flex items-center gap-sl-xs font-sl-body text-sl-label text-sl-on-warning bg-sl-warning px-sl-sm py-sl-xs rounded-full">
                  <IconSchedule className="w-3.5 h-3.5" />
                  Menunggu
                </span>
              </div>

              <div className="rounded-sl-md p-sl-md bg-sl-neutral border border-sl-border flex sm:flex-col items-center sm:items-start justify-between gap-sl-xs">
                <div>
                  <span className="font-sl-body text-sl-label text-sl-muted block">Kamis • 12.00</span>
                  <p className="font-sl-display text-sl-body font-bold text-sl-on-surface">Matcha Oat</p>
                </div>
                <span className="inline-flex items-center gap-sl-xs font-sl-body text-sl-label text-sl-muted">
                  <IconDraft className="w-4 h-4" />
                  Draf
                </span>
              </div>
            </div>
            <p className="font-sl-body text-sl-label text-sl-muted">
              Contoh tampilan • Data simulasi. Jadwal asli diatur di dashboard UMKM.
            </p>
          </article>
        </div>
      </div>
    </section>
  )
}
