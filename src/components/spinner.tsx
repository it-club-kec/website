export function Spinner({ size = 20 }: { size?: 16 | 20 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
      className="animate-spin"
    >
      <path d="M10 1a9 9 0 1 1-9 9" />
    </svg>
  )
}
