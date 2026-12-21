"use client";
// Orbit primitives (see /DESIGN.md). Keep this file small: if a pattern appears once, it lives in its screen.
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

type Tone = "primary" | "secondary" | "quiet";
const tones: Record<Tone, string> = {
  primary: "bg-forest text-ivory hover:bg-forest-soft disabled:bg-sand disabled:text-olive",
  secondary: "bg-sand text-forest hover:bg-sand-deep disabled:text-olive",
  quiet: "tap !min-h-0 !px-0 text-forest underline decoration-forest/30 underline-offset-[5px] hover:decoration-forest disabled:text-olive disabled:no-underline",
};
const base =
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[var(--radius-control)] font-semibold transition-colors duration-150 disabled:cursor-not-allowed";
const sizes = { md: "min-h-12 px-6 text-[15px]", sm: "min-h-10 px-4 text-sm" };

type Extra = { tone?: Tone; wide?: boolean; size?: keyof typeof sizes };
const cls = ({ tone = "primary", wide, size = "md" }: Extra, extra = "") => `${base} ${sizes[size]} ${tones[tone]} ${wide ? "w-full" : ""} ${extra}`;

export function Button({ tone, wide, size, pending, children, className = "", ...p }: ComponentProps<"button"> & Extra & { pending?: string | false | null }) {
  return (
    <button {...p} disabled={p.disabled || !!pending} aria-busy={!!pending} className={cls({ tone, wide, size }, className)}>
      {pending ? <><Spinner />{pending}</> : children}
    </button>
  );
}

export function LinkButton({ tone, wide, size, className = "", ...p }: ComponentProps<typeof Link> & Extra) {
  return <Link {...p} className={cls({ tone, wide, size }, className)} />;
}

export function Spinner() {
  return <span aria-hidden className="size-3.5 animate-spin rounded-full border-[1.5px] border-current border-r-transparent" />;
}

/** A rule, a serif title, optional quiet action. No box. */
export function Section({ title, aside, children, className = "" }: { title?: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`mt-12 border-t border-sand-deep pt-6 md:mt-16 ${className}`}>
      {(title || aside) && (
        <div className="mb-4 flex items-baseline justify-between gap-4">
          {title && <h2 className="t-section">{title}</h2>}
          {aside && <div className="text-sm">{aside}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

/** Consequences people must understand: collateral, defaults. */
export function Note({ tone = "neutral", title, children }: { tone?: "neutral" | "clay" | "forest"; title?: string; children: ReactNode }) {
  const bar = tone === "clay" ? "border-clay" : tone === "forest" ? "border-forest" : "border-olive/60";
  return (
    <div className={`border-l-2 ${bar} py-0.5 pl-4`}>
      {title && <p className="font-semibold text-charcoal">{title}</p>}
      <div className="max-w-[62ch] text-[15px] leading-relaxed text-muted">{children}</div>
    </div>
  );
}

/** Two-column ledger row. */
export function Line({ k, v, strong }: { k: ReactNode; v: ReactNode; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-6 border-b border-sand py-3 last:border-0">
      {/* The label takes the free space and wraps; the figure keeps up to 60% of the row. */}
      <span className="min-w-0 flex-1 text-muted">{k}</span>
      <span className={`num max-w-[60%] text-right text-charcoal ${strong ? "font-semibold" : ""}`}>{v}</span>
    </div>
  );
}

/** Single choice. The only selected-state pattern in Orbit: wash fill, filled radio mark, forest text. */
export function Options<T extends string | number>({ value, options, onChange, label, columns = 2 }: { value: T; options: { value: T; label: ReactNode; hint?: ReactNode }[]; onChange: (v: T) => void; label: string; columns?: 1 | 2 | 3 }) {
  const grid = columns === 1 ? "" : columns === 2 ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-3";
  return (
    <div role="radiogroup" aria-label={label} className={`grid gap-1 ${grid}`}>
      {options.map((o) => {
        const on = value === o.value;
        return (
          <button key={String(o.value)} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.value)}
            className={`flex min-h-11 items-center gap-3 rounded-[var(--radius-control)] px-3 text-left text-[15px] transition-colors ${on ? "bg-wash font-semibold text-forest" : "text-charcoal hover:bg-wash/70"}`}>
            <span aria-hidden className={`grid size-4 shrink-0 place-items-center rounded-full border-[1.5px] ${on ? "border-forest" : "border-olive/70"}`}>
              {on && <span className="size-2 rounded-full bg-forest" />}
            </span>
            <span className="min-w-0">
              <span className="block truncate">{o.label}</span>
              {o.hint && <span className="block text-xs font-normal text-muted">{o.hint}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Native select styled as a field — for long settings lists. */
export function Select({ label, value, onChange, children }: { label: string; value: string; onChange: (v: string) => void; children: ReactNode }) {
  return (
    <label className="block">
      <span className="t-label">{label}</span>
      <select className="field mt-1 cursor-pointer appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2212%22 height=%228%22><path d=%22M1 1l5 5 5-5%22 fill=%22none%22 stroke=%22%23183d32%22 stroke-width=%221.5%22/></svg>')] bg-[right_2px_center] bg-no-repeat pr-6 text-base" value={value} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
    </label>
  );
}

export function BackLink({ href }: { href: string }) {
  return <Link href={href} className="tap inline-block py-2 text-[15px] text-forest hover:underline hover:underline-offset-4">← Back</Link>;
}
