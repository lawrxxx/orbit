/** Wordmark: an open ring with one member-dot, set beside a serif name. */
export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 text-forest ${className}`}>
      <svg viewBox="0 0 24 24" className="size-6" aria-hidden>
        <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="1.6" strokeDasharray="44 6.3" transform="rotate(-62 12 12)" />
        <circle cx="16.2" cy="5.2" r="2.4" fill="#c98264" />
      </svg>
      <span className="font-serif text-[23px] font-medium leading-none tracking-[-0.02em]">orbit</span>
    </span>
  );
}
