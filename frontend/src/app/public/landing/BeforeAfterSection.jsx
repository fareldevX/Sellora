import { useState } from 'react'
import { IconCheckCircle, IconInfo, IconMoon, IconSun } from './Icons.jsx'

export function BeforeAfterSection() {
  const [value, setValue] = useState(65)

  const beforeOpacity = Math.max(0.35, 1 - value / 140)
  const afterOpacity = Math.max(0.45, 0.35 + (value / 100) * 0.65)

  return (
    <section
      id="adegan-7"
      className="relative z-20 max-w-[1200px] mx-auto px-sl-md md:px-sl-lg py-sl-xl md:py-sl-xxl md:min-h-[680px] flex flex-col gap-sl-lg md:gap-sl-xl text-sl-on-surface"
    >
      <div className="sl-reveal flex flex-col md:flex-row md:items-end justify-between gap-sl-md md:gap-sl-lg">
        <div className="flex flex-col gap-sl-sm">
          <div className="flex flex-wrap items-center gap-sl-sm">
            <span className="inline-flex items-center gap-sl-xs px-sl-md py-sl-xs rounded-full bg-sl-surface border border-sl-border font-sl-body text-sl-label text-sl-muted">
              <IconInfo className="w-4 h-4" />
              Data simulasi
            </span>
          </div>
          <h2 className="font-sl-display text-sl-headline md:text-sl-display-lg font-extrabold text-sl-on-surface text-balance max-w-[16ch]">
            Bangun tidur, tokomu sudah rapi.
          </h2>
        </div>
      </div>

      {/* Perbandingan Sebelum dan Sesudah dengan Slider */}
      <div className="sl-reveal bg-sl-surface rounded-sl-lg border border-sl-border shadow-[0_12px_40px_rgba(11,16,32,0.12)] p-sl-md md:p-sl-lg flex flex-col gap-sl-md md:gap-sl-lg">
        <div className="relative overflow-hidden rounded-sl-md border border-sl-border grid grid-cols-1 md:grid-cols-2">
          {/* Panel Sebelum */}
          <div
            style={{ opacity: beforeOpacity }}
            className="bg-sl-night text-sl-on-night p-sl-md md:p-sl-lg flex flex-col justify-between gap-sl-md md:gap-sl-lg transition-opacity duration-200"
          >
            <div className="flex items-center justify-between gap-sl-sm">
              <span className="inline-flex items-center gap-sl-xs font-sl-body text-sl-label text-sl-muted-night">
                <IconMoon className="w-4 h-4" />
                Sebelum Sellora (Malam)
              </span>
              <span className="font-sl-body text-sl-label text-sl-error bg-sl-surface px-sl-sm py-sl-xs rounded-full whitespace-nowrap">
                Belum rapi
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-sl-sm md:gap-sl-md">
              <div className="bg-sl-night-raised rounded-sl-md p-sl-sm md:p-sl-md">
                <p className="font-sl-body text-sl-label text-sl-muted-night">Nota Menumpuk</p>
                <p className="font-sl-number text-sl-body md:text-sl-title font-semibold text-sl-on-night tabular-nums">
                  14 struk
                </p>
              </div>
              <div className="bg-sl-night-raised rounded-sl-md p-sl-sm md:p-sl-md">
                <p className="font-sl-body text-sl-label text-sl-muted-night">Selisih Kas</p>
                <p className="font-sl-number text-sl-body md:text-sl-title font-semibold text-sl-error bg-sl-surface/95 px-sl-xs sm:px-sl-sm rounded-sl-sm inline-block tabular-nums">
                  Rp185.000
                </p>
              </div>
            </div>
            <p className="font-sl-body text-sl-body text-sl-muted-night">
              0 konten terjadwal, rekap manual makan waktu lama setiap malam.
            </p>
          </div>

          {/* Panel Sesudah */}
          <div
            style={{ opacity: afterOpacity }}
            className="bg-sl-neutral text-sl-on-surface p-sl-md md:p-sl-lg flex flex-col justify-between gap-sl-md md:gap-sl-lg transition-opacity duration-200"
          >
            <div className="flex items-center justify-between gap-sl-sm">
              <span className="inline-flex items-center gap-sl-xs font-sl-body text-sl-label text-sl-success">
                <IconSun className="w-4 h-4" />
                Sesudah Sellora (Pagi)
              </span>
              <span className="inline-flex items-center gap-sl-xs font-sl-body text-sl-label text-sl-success whitespace-nowrap">
                <IconCheckCircle className="w-4 h-4" />
                100% Cocok
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-sl-sm md:gap-sl-md">
              <div className="bg-sl-surface rounded-sl-md p-sl-sm md:p-sl-md border border-sl-border">
                <p className="font-sl-body text-sl-label text-sl-muted">Omzet Tercatat (Contoh)</p>
                <p className="font-sl-number text-sl-body md:text-sl-title font-semibold text-sl-on-surface tabular-nums">
                  Rp12.450.000
                </p>
              </div>
              <div className="bg-sl-surface rounded-sl-md p-sl-sm md:p-sl-md border border-sl-border">
                <p className="font-sl-body text-sl-label text-sl-muted">Konten Terjadwal</p>
                <p className="font-sl-number text-sl-body md:text-sl-title font-semibold text-sl-success tabular-nums">
                  4 postingan
                </p>
              </div>
            </div>
            <p className="font-sl-body text-sl-body text-sl-on-surface">
              Promosi berjalan dengan izinmu. Modul pembukuan otomatis dan estimasi pajak: <strong>segera hadir</strong>.
            </p>
          </div>
        </div>

        {/* Kontrol Slider Perbandingan */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-sl-sm md:gap-sl-md pt-sl-xs">
          <label htmlFor="sl-compare-slider" className="font-sl-body text-sl-label text-sl-muted">
            Geser untuk membandingkan kondisi Malam vs Pagi
          </label>
          <div className="flex items-center gap-sl-sm md:gap-sl-md w-full sm:w-80">
            <button
              type="button"
              onClick={() => setValue(10)}
              className="font-sl-body text-sl-label text-sl-muted hover:text-sl-on-surface cursor-pointer min-h-[36px] px-sl-xs"
            >
              Malam
            </button>
            <input
              id="sl-compare-slider"
              type="range"
              min="0"
              max="100"
              value={value}
              onChange={(e) => setValue(Number.parseInt(e.target.value, 10))}
              aria-label="Perbandingan sebelum dan sesudah Sellora"
              className="w-full accent-sl-primary cursor-pointer"
            />
            <button
              type="button"
              onClick={() => setValue(100)}
              className="font-sl-body text-sl-label text-sl-success hover:underline cursor-pointer min-h-[36px] px-sl-xs"
            >
              Pagi
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}
