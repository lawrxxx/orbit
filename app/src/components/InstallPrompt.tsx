"use client";
import { useEffect, useRef, useState } from "react";
import { Button } from "./ui";

// Offers to add Orbit to the home screen. Mobile only, never once installed or
// dismissed. Android/Chromium gets the real install dialog; iPhone has no
// install API, so it gets the two steps instead.

type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
const KEY = "orbit.install.dismissed";

export function InstallPrompt() {
  const [mode, setMode] = useState<"android" | "ios" | null>(null);
  const [evt, setEvt] = useState<BIP | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  // Reserve the bar's height at the bottom of the page so it never hides content.
  useEffect(() => {
    const el = ref.current, root = document.documentElement;
    if (!el) return;
    const ro = new ResizeObserver(() => root.style.setProperty("--install-h", `${el.offsetHeight}px`));
    ro.observe(el);
    return () => { ro.disconnect(); root.style.removeProperty("--install-h"); };
  }, [mode]);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone;
    const small = window.matchMedia("(max-width: 767px)").matches;
    if (standalone || !small || localStorage.getItem(KEY)) return;
    const onBip = (e: Event) => { e.preventDefault(); setEvt(e as BIP); setMode("android"); };
    window.addEventListener("beforeinstallprompt", onBip);
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
    const t = ios ? setTimeout(() => setMode("ios"), 2500) : undefined;
    const onInstalled = () => { localStorage.setItem(KEY, "installed"); setMode(null); };
    window.addEventListener("appinstalled", onInstalled);
    return () => { window.removeEventListener("beforeinstallprompt", onBip); window.removeEventListener("appinstalled", onInstalled); clearTimeout(t); };
  }, []);

  if (!mode) return null;
  const close = () => { localStorage.setItem(KEY, String(Date.now())); setMode(null); };

  return (
    <div ref={ref} role="dialog" aria-label="Add Orbit to your home screen"
      className="rise border-b border-sand px-6 py-4 shadow-[0_-8px_24px_-16px_rgba(36,39,34,0.35)]">
      <p className="font-semibold text-charcoal">Add Orbit to your home screen</p>
      {mode === "android" ? (
        <p className="mt-1 text-[15px] leading-relaxed text-muted">Open it like an app, without the browser around it.</p>
      ) : (
        <p className="mt-1 text-[15px] leading-relaxed text-muted">Tap Share in Safari, then Add to Home Screen. The first time you open it, sign in with your passkey.</p>
      )}
      <div className="mt-3 flex items-center gap-6">
        {mode === "android" && (
          <Button size="sm" onClick={async () => { await evt?.prompt(); const r = await evt?.userChoice; localStorage.setItem(KEY, r?.outcome === "accepted" ? "installed" : String(Date.now())); setMode(null); }}>Add Orbit</Button>
        )}
        <Button tone="quiet" size="sm" onClick={close}>{mode === "ios" ? "Got it" : "Not now"}</Button>
      </div>
    </div>
  );
}
