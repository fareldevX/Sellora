import { useMediaQuery } from './useMediaQuery.js'

const DESKTOP_PATH = `M 900 440
  C 900 620, 640 700, 640 900
  C 640 1120, 320 1180, 320 1420
  C 320 1650, 920 1720, 920 1980
  C 920 2260, 420 2360, 420 2640
  C 420 2920, 760 3040, 760 3380
  C 760 3700, 360 3840, 360 4160
  C 360 4480, 880 4620, 880 4960
  C 880 5320, 640 5540, 640 5920
  C 640 6280, 640 6580, 640 6820`

const MOBILE_PATH = `M 290 520
  C 290 740, 355 820, 355 1060
  C 355 1300, 320 1420, 80 1680
  C 80 1980, 310 2120, 310 2460
  C 310 2800, 110 3020, 110 3380
  C 110 3740, 270 3960, 270 4340
  C 270 4720, 120 4960, 120 5340
  C 120 5720, 250 5980, 250 6380
  C 250 6840, 195 7260, 195 7600`

export function BenangCuan() {
  const isDesktop = useMediaQuery('(min-width: 768px)')

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden z-10">
      <svg
        className="w-full h-full"
        viewBox={isDesktop ? '0 0 1280 7100' : '0 0 390 7800'}
        fill="none"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="sl-benang-cuan-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFD9B8" stopOpacity="0.25" />
            <stop offset="12%" stopColor="#FF6B35" stopOpacity="0.9" />
            <stop offset="32%" stopColor="#A48FFF" stopOpacity="0.95" />
            <stop offset="50%" stopColor="#2EE6A6" stopOpacity="0.95" />
            <stop offset="70%" stopColor="#FF6B35" stopOpacity="0.95" />
            <stop offset="88%" stopColor="#0B7A56" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#FF6B35" stopOpacity="1" />
          </linearGradient>
        </defs>
        <path
          className="sl-benang-path"
          d={isDesktop ? DESKTOP_PATH : MOBILE_PATH}
          stroke="url(#sl-benang-cuan-grad)"
          strokeWidth={isDesktop ? '3.5' : '3'}
          strokeLinecap="round"
        />
      </svg>
    </div>
  )
}
