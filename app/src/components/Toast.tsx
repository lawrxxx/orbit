"use client";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { CheckCircle2, AlertTriangle, ExternalLink } from "lucide-react";
import { config } from "@/lib/config";

type T = { id: number; kind: "ok" | "err"; text: string; hash?: string };
const Ctx = createContext<(t: Omit<T, "id">) => void>(() => {});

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
      <div className="fixed inset-x-0 top-3 z-50 flex flex-col items-center gap-2 px-4 pointer-events-none">
        {items.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto w-full max-w-md rounded-2xl px-4 py-3 shadow-lg flex items-start gap-3 ${
              t.kind === "ok" ? "bg-ink text-cream" : "bg-rose text-white"
            }`}
          >
            {t.kind === "ok" ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-leaf-soft" /> : <AlertTriangle className="mt-0.5 size-5 shrink-0" />}
            <div className="text-sm">
              <p>{t.text}</p>
              {t.hash && (
                <a className="mt-1 inline-flex items-center gap-1 underline opacity-80" href={config.explorerTx(t.hash)} target="_blank" rel="noreferrer">
                  View on Stellar Expert <ExternalLink className="size-3" />
                </a>
              )}
            </div>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
