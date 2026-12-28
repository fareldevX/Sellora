export function SelloraLogo({ size = 20, strokeColor = 'currentColor', dotColor = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M3.5 15C7 15 8.5 8.5 12 8.5C15.5 8.5 17 15 20.5 15"
        stroke={strokeColor}
        strokeWidth="2.3"
        strokeLinecap="round"
      />
      <circle cx="12" cy="15" r="2.4" fill={dotColor} />
    </svg>
  )
}
