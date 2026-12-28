const SCENES = [
  { id: 'adegan-1', label: '1. Malam' },
  { id: 'adegan-2', label: '2. Kekacauan' },
  { id: 'adegan-3', label: '3. Agen Bekerja' },
  { id: 'adegan-4', label: '4. Titik Temu' },
  { id: 'adegan-5', label: '5. Studio Konten' },
  { id: 'adegan-6', label: '6. Kendali di Tanganmu' },
  { id: 'adegan-7', label: '7. Pagi' },
  { id: 'promo-umkm', label: '8. Promo & UMKM' },
  { id: 'adegan-8', label: '9. Penutup' },
]

export function ProgressDots({ activeId, isLightSurface, onScrollTo }) {
  return (
    <aside
      aria-label="Progres cerita halaman"
      className="fixed right-5 top-1/2 -translate-y-1/2 z-40 hidden lg:flex flex-col items-center"
    >
      <div
        className={`flex flex-col items-center gap-sl-md py-sl-sm px-sl-xs rounded-full border backdrop-blur-sm transition-colors duration-250 ${
          isLightSurface
            ? 'bg-sl-surface/70 border-sl-border shadow-xs'
            : 'bg-sl-night-raised/50 border-sl-on-night/15'
        }`}
      >
        {SCENES.map((scene) => {
          const isActive = activeId === scene.id
          return (
            <a
              key={scene.id}
              href={`#${scene.id}`}
              title={scene.label}
              aria-label={`Lompat ke adegan ${scene.label}`}
              aria-current={isActive ? 'true' : undefined}
              onClick={(e) => {
                e.preventDefault()
                onScrollTo(scene.id)
              }}
              className={`rounded-full transition-transform duration-200 hover:scale-125 ${
                isActive
                  ? 'w-3 h-3 bg-sl-primary ring-4 ring-sl-primary/25'
                  : isLightSurface
                    ? 'w-2.5 h-2.5 bg-sl-muted/45 hover:bg-sl-on-surface/70'
                    : 'w-2.5 h-2.5 bg-sl-muted-night/55 hover:bg-sl-on-night'
              }`}
            />
          )
        })}
      </div>
    </aside>
  )
}
