export default function PassageSparkle({ size = 20 }: { size?: number }) {
  return (
    <svg className="passage-sparkle" width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 0C12.85 6.18 17.82 11.15 24 12C17.82 12.85 12.85 17.82 12 24C11.15 17.82 6.18 12.85 0 12C6.18 11.15 11.15 6.18 12 0Z" />
    </svg>
  )
}
