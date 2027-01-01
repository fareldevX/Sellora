const svgProps = (className = 'w-5 h-5') => ({
  className,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
})

export function IconFileImport({ className }) {
  return <svg {...svgProps(className)}>
    <path d="M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10l-7-7Z" />
    <path d="M13 3v7h7M8 15h8m-3-3 3 3-3 3" />
  </svg>
}

export function IconImageScan({ className }) {
  return <svg {...svgProps(className)}>
    <path d="M8 3H4a1 1 0 0 0-1 1v4m13-5h4a1 1 0 0 1 1 1v4M3 16v4a1 1 0 0 0 1 1h4m13-5v4a1 1 0 0 1-1 1h-4" />
    <path d="m6 16 4-5 3 3 2-2 3 4" /><circle cx="15.5" cy="8" r="1.5" />
  </svg>
}

export function IconStore({ className }) {
  return <svg {...svgProps(className)}><path d="M3 9l2-6h14l2 6M4 12v9h16v-9M9 21v-7h6v7" /><path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0" /></svg>
}

export function IconMapPin({ className }) {
  return <svg {...svgProps(className)}><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></svg>
}

export function IconPalette({ className }) {
  return <svg {...svgProps(className)}><path d="M12 3a9 9 0 1 0 0 18h1a2.5 2.5 0 0 0 1.5-4.5 1.5 1.5 0 0 1 1-2.5H18a3 3 0 0 0 3-3c0-4.5-4-8-9-8Z" /><path d="M7.5 10h.01M10 6.5h.01M15 7h.01M18 10h.01" strokeWidth="3" /></svg>
}

export function IconWallet({ className }) {
  return <svg {...svgProps(className)}><path d="M20 8V5a2 2 0 0 0-2-2H6a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3h14V8H6a2 2 0 0 1 0-4" /><path d="M20 12h-5a2 2 0 0 0 0 4h5" /><path d="M16 14h.01" /></svg>
}

export function IconReceivable({ className }) {
  return <svg {...svgProps(className)}><rect x="4" y="3" width="12" height="18" rx="2" /><path d="M8 7h4M8 11h4m3 5 6-6m-4 0h4v4" /></svg>
}

export function IconPayable({ className }) {
  return <svg {...svgProps(className)}><rect x="4" y="3" width="12" height="18" rx="2" /><path d="M8 7h4M8 11h4m9-1-6 6m0-4v4h4" /></svg>
}

export function IconPackage({ className }) {
  return <svg {...svgProps(className)}><path d="m12 3 9 5v8l-9 5-9-5V8l9-5Zm0 18v-8m-9-5 9 5 9-5M7.5 5.5l9 5" /></svg>
}

export function IconSearch({ className }) {
  return <svg {...svgProps(className)}><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" /></svg>
}

export function IconHome({ className }) {
  return (
    <svg {...svgProps(className)}>
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5" />
    </svg>
  )
}

export function IconReceipt({ className }) {
  return (
    <svg {...svgProps(className)}>
      <path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z" />
      <path d="M8 7h8M8 11h8M8 15h5" />
    </svg>
  )
}

export function IconCalendar({ className }) {
  return (
    <svg {...svgProps(className)}>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18" />
    </svg>
  )
}

export function IconTaskAlt({ className }) {
  return (
    <svg {...svgProps(className)}>
      <circle cx="12" cy="12" r="9" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  )
}

export const IconCheckCircle = IconTaskAlt

export function IconBarChart({ className }) {
  return (
    <svg {...svgProps(className)}>
      <path d="M3 3v18h18" />
      <path d="M8 17v-5M13 17V8M18 17v-8" />
    </svg>
  )
}

export function IconSettings({ className }) {
  return (
    <svg {...svgProps(className)}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
    </svg>
  )
}

export function IconBell({ className }) {
  return (
    <svg {...svgProps(className)}>
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  )
}

export function IconChevronRight({ className }) {
  return (
    <svg {...svgProps(className)}>
      <path d="m9 18 6-6-6-6" />
    </svg>
  )
}

export function IconDashboard({ className }) {
  return (
    <svg {...svgProps(className)}>
      <rect x="3" y="3" width="7" height="9" rx="1.5" />
      <rect x="14" y="3" width="7" height="5" rx="1.5" />
      <rect x="14" y="12" width="7" height="9" rx="1.5" />
      <rect x="3" y="16" width="7" height="5" rx="1.5" />
    </svg>
  )
}

export function IconBot({ className }) {
  return (
    <svg {...svgProps(className)}>
      <path d="M12 8V4H8" />
      <rect x="4" y="8" width="16" height="12" rx="3" />
      <path d="M2 14h2M20 14h2M9 14v.01M15 14v.01" />
    </svg>
  )
}

export function IconSparkle({ className }) {
  return (
    <svg {...svgProps(className)}>
      <path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z" />
    </svg>
  )
}

export function IconTrendUp({ className }) {
  return (
    <svg {...svgProps(className)}>
      <path d="m22 7-8.5 8.5-5-5L2 17" />
      <path d="M16 7h6v6" />
    </svg>
  )
}

export function IconWarning({ className }) {
  return (
    <svg {...svgProps(className)}>
      <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
      <path d="M12 9v4M12 17h.01" />
    </svg>
  )
}

export function IconInfo({ className }) {
  return (
    <svg {...svgProps(className)}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 16v-4M12 8h.01" />
    </svg>
  )
}

export function IconClock({ className }) {
  return (
    <svg {...svgProps(className)}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  )
}

export function IconLock({ className }) {
  return (
    <svg {...svgProps(className)}>
      <rect x="3" y="11" width="18" height="11" rx="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  )
}

export function IconPlay({ className }) {
  return (
    <svg {...svgProps(className)}>
      <circle cx="12" cy="12" r="9" />
      <polygon points="10 8 16 12 10 16 10 8" fill="currentColor" stroke="none" />
    </svg>
  )
}

export function IconPause({ className }) {
  return (
    <svg {...svgProps(className)}>
      <circle cx="12" cy="12" r="9" />
      <path d="M10 9v6M14 9v6" />
    </svg>
  )
}

export function IconLogout({ className }) {
  return (
    <svg {...svgProps(className)}>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  )
}

export function IconExternal({ className }) {
  return (
    <svg {...svgProps(className)}>
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
      <polyline points="15 3 21 3 21 9" />
      <line x1="10" y1="14" x2="21" y2="3" />
    </svg>
  )
}

export function IconUpload({ className }) {
  return (
    <svg {...svgProps(className)}>
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </svg>
  )
}

export function IconClose({ className }) {
  return (
    <svg {...svgProps(className)}>
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  )
}
