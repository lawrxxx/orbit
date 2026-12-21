"use client";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { config } from "@/lib/config";

type T = { id: number; kind: "ok" | "err"; text: string; hash?: string };
const Ctx = createContext<(t: Omit<T, "id">) => void>(() => {});

/** Confirmation notices. Success appears only after the network confirms and state is re-read. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<T[]>([]);
  const push = useCallback((t: Omit<T, "id">) => {
    const id = Date.now() + Math.random();
    setItems((x) => [...x, { ...t, id }]);
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), t.kind === "err" ? 9000 : 7000);
  }, []);
  return (
    <Ctx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-50 flex flex-col items-center gap-2 px-4 pt-[max(0.75rem,env(safe-area-inset-top))]">
        {items.map((t) => (
          <div key={t.id} role="status" data-kind={t.kind}
            className={`rise pointer-events-auto w-full max-w-md rounded-r-[var(--radius-control)] border-l-[3px] bg-ivory px-4 py-3 shadow-[0_8px_24px_-12px_rgba(36,39,34,0.35)] ${t.kind === "ok" ? "border-forest" : "border-clay-deep"}`}>
            <p className="mb-0.5 text-[13px] font-semibold text-forest">{t.kind === "err" ? "Didn't go through" : t.hash ? "Confirmed" : "Done"}</p>
            <p className="text-[15px] text-charcoal">{t.text}</p>
            {t.hash && (
              <a className="tap mt-1 inline-block text-sm text-forest underline decoration-forest/30 underline-offset-4" href={config.explorerTx(t.hash)} target="_blank" rel="noreferrer">
                View receipt ↗
              </a>
            )}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
