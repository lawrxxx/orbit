"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useWallet } from "@/lib/wallet";
import { Logo } from "./Logo";
import { BackLink } from "./ui";
import { InstallPrompt } from "./InstallPrompt";

const tabs = [
  { href: "/home", label: "Orbits" },
  { href: "/create", label: "Start" },
  { href: "/activity", label: "Receipts" },
  { href: "/profile", label: "Record" },
];

export const containers = { narrow: "max-w-[34rem]", wide: "max-w-[68rem]" };

export function Shell({ children, back, width = "wide" }: { children: ReactNode; back?: string; width?: keyof typeof containers }) {
  const { session, ready } = useWallet();
  const router = useRouter();
  const path = usePathname();
  useEffect(() => {
    if (ready && !session) router.replace(`/onboard?next=${encodeURIComponent(path)}`);
  }, [ready, session, router, path]);
  if (!ready || !session) return <div className="p-10 text-center text-muted">One moment…</div>;
  const isActive = (href: string) => path === href || (href === "/home" && (path.startsWith("/c/") || path === "/join"));

  return (
    <div className="min-h-dvh pb-[calc(7rem+env(safe-area-inset-bottom)+var(--install-h,0px))] md:pb-16">
      <header className="mx-auto flex max-w-[68rem] items-center justify-between gap-6 px-6 py-5 md:px-10 md:py-7">
        <Link href="/home" aria-label="Orbit home" className="tap"><Logo /></Link>
        <nav aria-label="Main" className="hidden md:block">
          <ul className="flex items-center gap-8">
            {tabs.map(({ href, label }) => (
              <li key={href}>
                <Link href={href} aria-current={isActive(href) ? "page" : undefined}
                  className={`tap text-[15px] underline-offset-[10px] transition-colors ${isActive(href) ? "font-semibold text-forest underline decoration-2" : "text-muted hover:text-forest"}`}>
                  {label}
                </Link>
              </li>
            ))}
            <li className="border-l border-sand-deep pl-8 text-[13px] text-muted">Testnet</li>
          </ul>
        </nav>
        <span className="text-[13px] text-muted md:hidden">Testnet</span>
      </header>

      <main className={`rise mx-auto px-6 md:px-10 ${containers[width]} ${width === "narrow" ? "md:box-content" : ""}`}>
        {back && <BackLink href={back} />}
        {children}
      </main>

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 border-t border-sand-deep bg-ivory md:hidden">
        {path === "/home" && <InstallPrompt />}
        <ul className="mx-auto grid max-w-[34rem] grid-cols-4">
          {tabs.map(({ href, label }) => (
            <li key={href}>
              <Link href={href} aria-current={isActive(href) ? "page" : undefined}
                className={`-mt-px flex min-h-14 justify-center border-t-2 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3.5 text-[13px] ${isActive(href) ? "border-forest font-semibold text-forest" : "border-transparent text-muted"}`}>
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
