import { IconBot, IconCheckCircle, IconInfo, IconSync, IconWarning } from './Icons.jsx'
import { useMediaQuery } from './useMediaQuery.js'

const JOURNAL_ROWS = [
  {
    id: 1,
    date: '26/12',
    description: 'Penjualan Kopi Susu 1L (Shopee)',
    account: 'Kas Bank',
    amount: 'Rp2.450.000',
    status: 'matched',
  },
  {
    id: 2,
    date: '26/12',
    description: 'Settlement QRIS Harian',
    account: 'Kas QRIS',
    amount: 'Rp1.320.000',
    status: 'matched',
  },
  {
    id: 3,
    date: '26/12',
    description: 'Potongan Admin Tokopedia',
    account: 'Biaya Layanan',
    amount: 'Rp45.000',
    status: 'check',
  },
  {
    id: 4,
    date: '26/12',
    description: 'Matcha Oat & Cold Brew',
    account: 'Kas Bank',
    amount: 'Rp1.120.000',
    status: 'matched',
  },
]

export function AgentSection() {
  const isDesktop = useMediaQuery('(min-width: 768px)')

  return (
    <section
      id="adegan-3"
      className="relative z-20 max-w-[1200px] mx-auto px-sl-md md:px-sl-lg py-sl-xl md:py-sl-xxl md:min-h-[720px] flex flex-col gap-sl-lg md:gap-sl-xl"
    >
      <div className="sl-reveal flex flex-col md:flex-row md:items-end justify-between gap-sl-md md:gap-sl-lg">
        <div className="flex flex-col gap-sl-sm md:gap-sl-md">
          <div className="flex flex-wrap items-center gap-sl-sm">
            <div className="inline-flex items-center gap-sl-xs px-sl-md py-sl-xs rounded-full bg-sl-night-raised border border-sl-agent-night/40">
              <IconBot className="w-4 h-4 text-sl-agent-night" />
              <span className="font-sl-body text-sl-label text-sl-agent-night">Agen Pembukuan</span>
            </div>
            <span className="inline-flex items-center gap-sl-xs px-sl-md py-sl-xs rounded-full bg-sl-warning text-sl-on-warning font-sl-body text-sl-label">
              Segera hadir
            </span>
          </div>
          <h2 className="font-sl-display text-sl-headline md:text-sl-display-lg font-extrabold text-sl-on-night text-balance max-w-[18ch]">
            Upload sekali, agen yang mencocokkan.
          </h2>
          <p className="font-sl-body text-sl-body text-sl-muted-night max-w-[54ch]">
            Pratinjau konsep modul pembukuan otomatis, rekonsiliasi mutasi, jurnal harian, dan estimasi PPh Final UMKM. Fitur backend belum aktif.
          </p>
        </div>

        <div className="inline-flex items-center gap-sl-xs px-sl-md py-sl-xs rounded-full bg-sl-night-raised border border-sl-muted-night/25 self-start md:self-auto shrink-0">
          <IconInfo className="w-4 h-4 text-sl-muted-night" />
          <span className="font-sl-body text-sl-label text-sl-muted-night">Data simulasi</span>
        </div>
      </div>

      {/* Log aktivitas agen + Draf Jurnal */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-sl-md md:gap-sl-lg items-stretch">
        <div className="sl-reveal lg:col-span-4 bg-sl-night-raised border border-sl-muted-night/20 rounded-sl-lg p-sl-md md:p-sl-lg flex flex-col justify-between gap-sl-md">
          <div className="flex flex-col gap-sl-md">
            <h3 className="font-sl-display text-sl-title font-bold text-sl-on-night">Aktivitas Agen</h3>
            <ul className="flex flex-col gap-sl-sm md:gap-sl-md">
              <li className="flex items-start gap-sl-sm">
                <IconCheckCircle className="w-5 h-5 text-sl-secondary mt-0.5 shrink-0" />
                <div>
                  <p className="font-sl-number text-sl-label text-sl-secondary">baca_mutasi()</p>
                  <p className="font-sl-body text-sl-body text-sl-muted-night">14 mutasi bank dan struk QRIS terbaca.</p>
                </div>
              </li>
              <li className="flex items-start gap-sl-sm">
                <IconCheckCircle className="w-5 h-5 text-sl-secondary mt-0.5 shrink-0" />
                <div>
                  <p className="font-sl-number text-sl-label text-sl-secondary">cocokkan_transaksi()</p>
                  <p className="font-sl-body text-sl-body text-sl-muted-night">13 transaksi cocok otomatis, 1 ditandai.</p>
                </div>
              </li>
              <li className="flex items-start gap-sl-sm">
                <IconSync className="w-5 h-5 text-sl-agent-night mt-0.5 shrink-0" />
                <div>
                  <p className="font-sl-number text-sl-label text-sl-agent-night">hitung_pph_umkm()</p>
                  <p className="font-sl-body text-sl-body text-sl-muted-night">Estimasi PPh Final 0,5% disiapkan.</p>
                </div>
              </li>
            </ul>
          </div>

          <div className="pt-sl-sm md:pt-sl-md border-t border-sl-muted-night/15 flex items-center justify-between">
            <span className="font-sl-body text-sl-label text-sl-muted-night">Total Cocok</span>
            <span className="font-sl-number text-sl-title font-semibold text-sl-secondary tabular-nums">Rp4.890.000</span>
          </div>
        </div>

        {/* Desktop: Tabel Jurnal | Mobile: Daftar Kartu */}
        <div className="sl-reveal lg:col-span-8 bg-sl-night-raised border border-sl-muted-night/20 rounded-sl-lg p-sl-md md:p-sl-lg">
          {isDesktop ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-sl-muted-night/20">
                    <th className="py-sl-sm pr-sl-md font-sl-body text-sl-label text-sl-muted-night">Tanggal</th>
                    <th className="py-sl-sm pr-sl-md font-sl-body text-sl-label text-sl-muted-night">Keterangan</th>
                    <th className="py-sl-sm pr-sl-md font-sl-body text-sl-label text-sl-muted-night">Akun</th>
                    <th className="py-sl-sm pr-sl-md font-sl-body text-sl-label text-sl-muted-night text-right">Debit</th>
                    <th className="py-sl-sm font-sl-body text-sl-label text-sl-muted-night text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sl-muted-night/10">
                  {JOURNAL_ROWS.map((row) => (
                    <tr key={row.id}>
                      <td className="py-sl-md pr-sl-md font-sl-number text-sl-label text-sl-muted-night tabular-nums">
                        {row.date}
                      </td>
                      <td className="py-sl-md pr-sl-md font-sl-body text-sl-body text-sl-on-night">{row.description}</td>
                      <td className="py-sl-md pr-sl-md font-sl-body text-sl-label text-sl-muted-night whitespace-nowrap">
                        {row.account}
                      </td>
                      <td className="py-sl-md pr-sl-md font-sl-number text-sl-body text-sl-on-night text-right tabular-nums">
                        {row.amount}
                      </td>
                      <td className="py-sl-md text-right">
                        {row.status === 'matched' ? (
                          <span className="inline-flex items-center gap-sl-xs font-sl-body text-sl-label text-sl-secondary whitespace-nowrap">
                            <IconCheckCircle className="w-4 h-4" />
                            Cocok
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-sl-xs font-sl-body text-sl-label text-sl-error bg-sl-surface/95 px-sl-sm py-sl-xs rounded-full whitespace-nowrap">
                            <IconWarning className="w-3.5 h-3.5" />
                            Perlu dicek
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="flex flex-col gap-sl-md">
              <div className="flex items-center justify-between">
                <span className="font-sl-body text-sl-label text-sl-muted-night">Draf Jurnal • 26/12</span>
                <span className="font-sl-body text-sl-label text-sl-muted-night">Data simulasi</span>
              </div>
              <ul className="divide-y divide-sl-muted-night/15 flex flex-col">
                {JOURNAL_ROWS.map((row) => (
                  <li key={row.id} className="py-sl-sm flex items-center justify-between gap-sl-sm">
                    <div className="min-w-0">
                      <p className="font-sl-body text-sl-body text-sl-on-night">{row.description}</p>
                      <p className="font-sl-body text-sl-label text-sl-muted-night">{row.account}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-sl-number text-sl-body text-sl-on-night tabular-nums">{row.amount}</p>
                      {row.status === 'matched' ? (
                        <span className="inline-flex items-center gap-sl-xs font-sl-body text-sl-label text-sl-secondary">
                          <IconCheckCircle className="w-3.5 h-3.5" />
                          Cocok
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-sl-xs font-sl-body text-sl-label text-sl-error bg-sl-surface/95 px-sl-sm py-sl-xs rounded-full">
                          <IconWarning className="w-3.5 h-3.5" />
                          Perlu dicek
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
