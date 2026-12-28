import { IconInsights, IconTrendUp } from './Icons.jsx'

const MARGIN_BARS = [
  { label: 'Croissant', pct: '18%', height: 'h-[36%]', active: false },
  { label: 'Matcha', pct: '24%', height: 'h-[52%]', active: false },
  { label: 'Kopi Susu', pct: '42%', height: 'h-[86%]', active: true },
  { label: 'Cold Brew', pct: '16%', height: 'h-[30%]', active: false },
]

export function InsightSection() {
  return (
    <section
      id="adegan-4"
      className="relative z-20 max-w-[1200px] mx-auto px-sl-md md:px-sl-lg py-sl-xl md:py-sl-xxl md:min-h-[700px] grid grid-cols-1 lg:grid-cols-12 gap-sl-lg lg:gap-sl-xl items-center"
    >
      <div className="sl-reveal lg:col-span-5 flex flex-col items-start gap-sl-sm md:gap-sl-md">
        <div className="flex flex-wrap items-center gap-sl-sm">
          <div className="inline-flex items-center gap-sl-xs px-sl-md py-sl-xs rounded-full bg-sl-night-raised border border-sl-muted-night/25">
            <IconInsights className="w-4 h-4 text-sl-primary" />
            <span className="font-sl-body text-sl-label text-sl-muted-night">Data simulasi</span>
          </div>
          <span className="inline-flex items-center px-sl-md py-sl-xs rounded-full bg-sl-warning text-sl-on-warning font-sl-body text-sl-label">
            Segera hadir
          </span>
        </div>

        <h2 className="font-sl-display text-sl-headline md:text-sl-display-lg font-extrabold text-sl-on-night text-balance max-w-[15ch]">
          Angkamu tahu apa yang harus dijual.
        </h2>

        <p className="font-sl-body text-sl-body md:text-sl-body-lg text-sl-muted-night text-pretty max-w-[48ch]">
          Nantinya dari catatan penjualan, agen menemukan produk dengan margin tertinggi dan stok siap jual untuk langsung dipromosikan.
        </p>
      </div>

      {/* Grafik margin + foto produk Kopi Susu */}
      <div className="sl-reveal lg:col-span-7 grid grid-cols-1 sm:grid-cols-12 gap-sl-lg items-end bg-sl-night-raised border border-sl-muted-night/20 rounded-sl-lg p-sl-md md:p-sl-lg">
        <div className="sm:col-span-7 flex items-end justify-between gap-sl-sm md:gap-sl-md h-48 sm:h-64 pt-sl-md md:pt-sl-lg">
          {MARGIN_BARS.map((bar) => (
            <div key={bar.label} className="flex-1 flex flex-col items-center gap-sl-xs sm:gap-sl-sm h-full justify-end">
              <span
                className={`font-sl-number text-sl-label tabular-nums ${
                  bar.active ? 'text-sl-secondary' : 'text-sl-muted-night'
                }`}
              >
                {bar.pct}
              </span>
              <div
                className={`w-full rounded-t-sl-sm ${bar.height} ${
                  bar.active ? 'bg-sl-primary shadow-lg' : 'bg-sl-dusk border border-sl-muted-night/20'
                }`}
              />
              <span
                className={`font-sl-body text-sl-label text-center sm:whitespace-nowrap ${
                  bar.active ? 'text-sl-on-night' : 'text-sl-muted-night'
                }`}
              >
                {bar.label}
              </span>
            </div>
          ))}
        </div>

        <div className="sm:col-span-5 bg-sl-surface text-sl-on-surface rounded-sl-lg p-sl-md shadow-xl flex flex-col gap-sl-sm">
          <div className="relative rounded-sl-md overflow-hidden aspect-[4/3] sm:aspect-[3/4]">
            <img
              src="/landing/kopi-susu.jpg"
              alt="Foto produk Kopi Susu Gula Aren botol kaca"
              className="w-full h-full object-cover"
              loading="lazy"
            />
          </div>
          <div className="flex items-center justify-between gap-sl-sm">
            <span className="font-sl-display text-sl-body font-bold text-sl-on-surface">Kopi Susu 1L</span>
            <span className="inline-flex items-center gap-sl-xs font-sl-body text-sl-label text-sl-success">
              <IconTrendUp className="w-4 h-4" />
              Laris
            </span>
          </div>
        </div>
      </div>
    </section>
  )
}
