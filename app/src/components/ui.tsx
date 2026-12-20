"use client";
// Orbit primitives. Keep this file small: if a pattern appears once, it lives in its screen.
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

type Tone = "primary" | "secondary" | "quiet";
const tones: Record<Tone, string> = {
  primary: "bg-forest text-ivory hover:bg-forest-soft",
  secondary: "border border-forest/25 text-forest hover:border-forest",
  quiet: "text-forest underline decoration-forest/30 underline-offset-4 hover:decoration-forest px-0",
};
const base =
  "inline-flex min-h-12 shrink-0 whitespace-nowrap items-center justify-center gap-2 rounded-full px-6 text-[15px] font-semibold tracking-[-0.005em] transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-40";

export function Button({ tone = "primary", wide, pending, children, className = "", ...p }: ComponentProps<"button"> & { tone?: Tone; wide?: boolean; pending?: string | false | null }) {
  return (
    <button {...p} disabled={p.disabled || !!pending} aria-busy={!!pending} className={`${base} ${tones[tone]} ${wide ? "w-full" : ""} ${className}`}>
      {pending ? <><Spinner />{pending}</> : children}
    </button>
  );
}

export function LinkButton({ tone = "primary", wide, className = "", ...p }: ComponentProps<typeof Link> & { tone?: Tone; wide?: boolean }) {
  return <Link {...p} className={`${base} ${tones[tone]} ${wide ? "w-full" : ""} ${className}`} />;
}

export function Spinner() {
  return <span aria-hidden className="size-3.5 animate-spin rounded-full border-[1.5px] border-current border-r-transparent" />;
}

/** Editorial section: small label, hairline, content. No box. */
export function Section({ label, aside, children, className = "" }: { label: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`mt-12 ${className}`}>
      <div className="mb-4 flex items-baseline justify-between gap-4 border-b border-sand-deep pb-2">
        <h2 className="eyebrow">{label}</h2>
        {aside && <div className="text-sm">{aside}</div>}
      </div>
      {children}
    </section>
  );
}

/** Inline note with a left rule — used for collateral & default explanations. */
export function Note({ tone = "neutral", title, children }: { tone?: "neutral" | "clay" | "forest"; title?: string; children: ReactNode }) {
  const bar = tone === "clay" ? "border-clay" : tone === "forest" ? "border-forest" : "border-olive/60";
  return (
    <div className={`border-l-2 ${bar} py-1 pl-4`}>
      {title && <p className="font-semibold text-charcoal">{title}</p>}
      <div className="text-[15px] leading-relaxed text-muted">{children}</div>
    </div>
  );
}

/** Two-column ledger line. */
export function Line({ k, v, strong }: { k: ReactNode; v: ReactNode; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-6 border-b border-sand py-3 last:border-0">
      <span className="text-muted">{k}</span>
      <span className={`num text-right ${strong ? "font-semibold text-charcoal" : "text-charcoal"}`}>{v}</span>
    </div>
  );
}

/** Choice chips (single select). */
export function Choices<T extends string | number>({ value, options, onChange, label }: { value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button key={String(o.value)} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}
          className={`rounded-full border px-4 py-2 text-[15px] transition-colors ${value === o.value ? "border-forest bg-forest text-ivory" : "border-sand-deep text-charcoal hover:border-olive"}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Monogram for a member: initials on sand; the user is forest. Position-based, never random colour. */
export function Monogram({ text, me, size = 36, muted }: { text: string; me?: boolean; size?: number; muted?: boolean }) {
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold ${me ? "bg-forest text-ivory" : muted ? "border border-dashed border-sand-deep text-olive" : "bg-sand text-forest"}`}
      style={{ width: size, height: size, fontSize: size * 0.36 }}>
      {text.slice(0, 2).toUpperCase()}
    </span>
  );
}
