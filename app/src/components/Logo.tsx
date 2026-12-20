export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-display text-xl font-bold tracking-tight ${className}`}>
      <svg viewBox="0 0 32 32" className="size-7" aria-hidden>
        <circle cx="16" cy="16" r="11" fill="none" stroke="currentColor" strokeWidth="2.5" opacity="0.25" />
        <circle cx="16" cy="16" r="5" fill="#ff7a45" />
        <circle cx="27" cy="16" r="3" fill="currentColor" />
      </svg>
      orbit
    </span>
  );
}
