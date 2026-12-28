import { IconChat, IconError, IconHelp, IconInfo } from './Icons.jsx'

export function ChaosSection() {
  return (
    <section
      id="adegan-2"
      className="relative z-20 max-w-[1200px] mx-auto px-sl-md md:px-sl-lg py-sl-xl md:py-sl-xxl md:min-h-[680px] grid grid-cols-1 lg:grid-cols-12 gap-sl-lg lg:gap-sl-xl items-center"
    >
      {/* Visual kertas berputar dan bertumpuk */}
      <div className="sl-reveal lg:col-span-6 order-2 lg:order-1 relative flex items-center justify-center">
        {/* Mobile stacked list / Desktop overlapping collage */}
        <div className="flex flex-col gap-sl-md w-full lg:hidden">
          <article className="-rotate-1 bg-sl-night-raised text-sl-on-night border border-sl-muted-night/20 rounded-sl-md p-sl-md">
            <div className="flex items-center justify-between gap-sl-sm mb-sl-xs">
              <span className="font-sl-body text-sl-label text-sl-muted-night">Rekap Kasir</span>
              <span className="inline-flex items-center gap-sl-xs font-sl-body text-sl-label text-sl-error bg-sl-surface px-sl-sm py-sl-xs rounded-full">
                <IconError className="w-3.5 h-3.5" />
                Selisih
              </span>
            </div>
            <p className="font-sl-number text-sl-title font-semibold text-sl-on-night tabular-nums">Rp1.420.000</p>
            <p className="font-sl-body text-sl-label text-sl-muted-night">Mutasi bank: Rp1.375.000</p>
          </article>

          <article className="rotate-1 bg-sl-surface text-sl-on-surface rounded-t-sl-md p-sl-md pb-sl-lg sl-receipt-jagged shadow-lg">
            <div className="flex items-center justify-between gap-sl-sm mb-sl-xs">
              <span className="font-sl-body text-sl-label text-sl-muted">Ongkir &amp; Potongan</span>
              <IconHelp className="w-4 h-4 text-sl-error" />
            </div>
            <p className="font-sl-number text-sl-title font-semibold text-sl-on-surface tabular-nums">-Rp45.000</p>
            <p className="font-sl-body text-sl-label text-sl-muted">Belum masuk catatan</p>
          </article>

          <article className="-rotate-1 bg-sl-night-raised text-sl-on-night border border-sl-agent-night/40 rounded-sl-md p-sl-md">
            <div className="flex items-center gap-sl-sm mb-sl-xs">
              <IconChat className="w-4 h-4 text-sl-agent-night" />
              <span className="font-sl-body text-sl-label text-sl-agent-night">Order via WhatsApp</span>
            </div>
            <p className="font-sl-body text-sl-body text-sl-on-night">
              Bukti transfer ketimbun 48 <em>chat</em> pelanggan.
            </p>
          </article>
        </div>

        <div className="hidden lg:block relative w-full max-w-md h-[340px]">
          <article className="absolute top-2 left-2 -rotate-6 bg-sl-night-raised text-sl-on-night border border-sl-muted-night/20 rounded-sl-md p-sl-md w-64 shadow-lg">
            <div className="flex items-center justify-between gap-sl-sm mb-sl-xs">
              <span className="font-sl-body text-sl-label text-sl-muted-night">Rekap Kasir</span>
              <span className="inline-flex items-center gap-sl-xs font-sl-body text-sl-label text-sl-error bg-sl-surface px-sl-sm py-sl-xs rounded-full">
                <IconError className="w-3.5 h-3.5" />
                Selisih
              </span>
            </div>
            <p className="font-sl-number text-sl-title font-semibold text-sl-on-night tabular-nums">Rp1.420.000</p>
            <p className="font-sl-body text-sl-label text-sl-muted-night">Mutasi bank: Rp1.375.000</p>
          </article>

          <article className="absolute top-24 right-2 rotate-3 bg-sl-surface text-sl-on-surface rounded-t-sl-md p-sl-md pb-sl-lg w-60 sl-receipt-jagged shadow-xl">
            <div className="flex items-center justify-between gap-sl-sm mb-sl-xs">
              <span className="font-sl-body text-sl-label text-sl-muted">Ongkir &amp; Potongan</span>
              <IconHelp className="w-4 h-4 text-sl-error" />
            </div>
            <p className="font-sl-number text-sl-title font-semibold text-sl-on-surface tabular-nums">-Rp45.000</p>
            <p className="font-sl-body text-sl-label text-sl-muted">Belum masuk catatan</p>
          </article>

          <article className="absolute bottom-2 left-10 -rotate-2 bg-sl-night-raised text-sl-on-night border border-sl-agent-night/40 rounded-sl-md p-sl-md w-72 shadow-lg">
            <div className="flex items-center gap-sl-sm mb-sl-xs">
              <IconChat className="w-4 h-4 text-sl-agent-night" />
              <span className="font-sl-body text-sl-label text-sl-agent-night">Order via WhatsApp</span>
            </div>
            <p className="font-sl-body text-sl-body text-sl-on-night">
              Bukti transfer ketimbun 48 <em>chat</em> pelanggan.
            </p>
          </article>
        </div>
      </div>

      <div className="sl-reveal lg:col-span-6 order-1 lg:order-2 flex flex-col items-start gap-sl-sm md:gap-sl-md">
        <div className="inline-flex items-center gap-sl-xs px-sl-md py-sl-xs rounded-full bg-sl-night-raised border border-sl-muted-night/25 text-sl-muted-night font-sl-body text-sl-label">
          <IconInfo className="w-3.5 h-3.5" />
          Data simulasi
        </div>
        <h2 className="font-sl-display text-sl-headline md:text-sl-display-lg font-extrabold text-sl-on-night text-balance max-w-[16ch]">
          Jualan jalan terus. Catatannya ke mana?
        </h2>
        <p className="font-sl-body text-sl-body md:text-sl-body-lg text-sl-muted-night text-pretty max-w-[50ch]">
          Penjualan dari <em>marketplace</em>, QRIS, dan WhatsApp menumpuk setiap malam. Saatnya benang pembukuan menyatukan semuanya.
        </p>
      </div>
    </section>
  )
}
