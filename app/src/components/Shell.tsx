"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { Home, Plus, ListOrdered, UserRound } from "lucide-react";
import { useWallet } from "@/lib/wallet";
import { Logo } from "./Logo";

const tabs = [
  { href: "/home", label: "Home", icon: Home },
  { href: "/create", label: "New circle", icon: Plus },
  { href: "/activity", label: "Activity", icon: ListOrdered },
  { href: "/profile", label: "Profile", icon: UserRound },
];

export function Shell({ children, title, back }: { children: ReactNode; title?: string; back?: string }) {
  const { session, ready } = useWallet();
  const router = useRouter();
  const path = usePathname();
  useEffect(() => {
    if (ready && !session) router.replace(`/onboard?next=${encodeURIComponent(path)}`);
  }, [ready, session, router, path]);
  if (!ready || !session) return <div className="p-8 text-center text-muted">Loading…</div>;
  return (
    <div className="mx-auto min-h-screen max-w-md pb-28">
      <header className="sticky top-0 z-30 flex items-center justify-between bg-cream/90 px-5 py-4 backdrop-blur">
        {back ? (
          <Link href={back} className="text-sm font-semibold text-muted">← Back</Link>
        ) : (
          <Link href="/home"><Logo /></Link>
        )}
        {title && <h1 className="text-sm font-semibold">{title}</h1>}
        <span className="pill bg-sky-soft text-sky">Testnet</span>
      </header>
      <main className="px-5">{children}</main>
      <nav className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-md border-t border-line bg-white/95 backdrop-blur">
        <ul className="grid grid-cols-4">
          {tabs.map(({ href, label, icon: Icon }) => {
            const active = path === href || (href === "/home" && path.startsWith("/c/"));
            return (
              <li key={href}>
                <Link href={href} className={`flex flex-col items-center gap-1 py-3 text-[11px] font-medium ${active ? "text-ink" : "text-muted"}`}>
                  <Icon className={`size-5 ${href === "/create" ? "text-sun" : ""}`} />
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
