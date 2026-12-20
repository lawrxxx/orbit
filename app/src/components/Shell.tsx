"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useWallet } from "@/lib/wallet";
import { Logo } from "./Logo";

const tabs = [
  { href: "/home", label: "Circles" },
  { href: "/create", label: "Start" },
  { href: "/activity", label: "Receipts" },
  { href: "/profile", label: "Record" },
];

export function Shell({ children, back }: { children: ReactNode; back?: string }) {
  const { session, ready } = useWallet();
  const router = useRouter();
  const path = usePathname();
  useEffect(() => {
    if (ready && !session) router.replace(`/onboard?next=${encodeURIComponent(path)}`);
  }, [ready, session, router, path]);
  if (!ready || !session) return <div className="p-10 text-center text-muted">One moment…</div>;
  return (
    <div className="mx-auto min-h-dvh max-w-[30rem] pb-28">
      <header className="flex items-center justify-between px-6 pb-2 pt-5">
        {back ? (
          <Link href={back} className="text-[15px] text-forest">← Back</Link>
        ) : (
          <Link href="/home" aria-label="Orbit home"><Logo /></Link>
        )}
        <span className="text-[11px] uppercase tracking-[0.14em] text-olive">Testnet</span>
      </header>
      <main className="rise px-6">{children}</main>
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-sand-deep bg-ivory">
        <ul className="mx-auto grid max-w-[30rem] grid-cols-4">
          {tabs.map(({ href, label }) => {
            const active = path === href || (href === "/home" && (path.startsWith("/c/") || path === "/join"));
            return (
              <li key={href}>
                <Link href={href} aria-current={active ? "page" : undefined}
                  className={`flex flex-col items-center gap-1.5 pb-5 pt-3 text-[13px] ${active ? "font-semibold text-forest" : "text-muted"}`}>
                  <span className={`h-[3px] w-5 rounded-full ${active ? "bg-forest" : "bg-transparent"}`} />
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
