"use client";
import { useEffect, useState } from "react";
import { Shell } from "@/components/Shell";
import { useLocal } from "@/components/Money";
import { useWallet } from "@/lib/wallet";
import { useNames } from "@/lib/names";
import { getHistory, type HistoryItem } from "@/lib/orbit";
import { describe } from "@/lib/describe";
import { config } from "@/lib/config";

export default function ActivityPage() {
  const { session } = useWallet();
  const { name } = useNames(session);
  const local = useLocal();
  const [items, setItems] = useState<HistoryItem[] | null>(null);
  const [err, setErr] = useState(false);

  useEffect(() => {
    if (!session) return;
    getHistory({ address: session.address }).then(setItems).catch(() => setErr(true));
  }, [session]);

  const byDay = new Map<string, HistoryItem[]>();
  for (const h of items ?? []) {
    const d = new Date(h.at).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
    byDay.set(d, [...(byDay.get(d) ?? []), h]);
  }

  return (
    <Shell>
      <h1 className="mt-6 font-serif text-[2.4rem] font-medium tracking-[-0.025em] text-forest">Receipts</h1>
      <p className="mt-2 max-w-sm text-muted">Every line is a confirmed transaction on the Stellar test network. Tap one to see the public record.</p>

      {err && <p className="mt-10 text-clay-deep">We couldn't read the ledger just now. Try again in a moment.</p>}
      {!items && !err && <p className="mt-10 text-muted">Reading the ledger…</p>}
      {items?.length === 0 && <p className="mt-10 text-muted">Nothing in the last seven days — the network keeps recent activity for about a week.</p>}

      {[...byDay.entries()].map(([day, list]) => (
        <section key={day} className="mt-10">
          <h2 className="eyebrow border-b border-sand-deep pb-2">{day}</h2>
          <ul>
            {list.map((h, i) => (
              <li key={h.hash + i} className="border-b border-sand last:border-0">
                <a href={config.explorerTx(h.hash)} target="_blank" rel="noreferrer" className="flex items-baseline justify-between gap-4 py-3.5">
                  <span className="text-[15px]">{describe(h, name, local)}<span className="ml-2 text-xs text-olive">ORBIT-{h.circleId}</span></span>
                  <span className="num shrink-0 text-xs text-olive">{new Date(h.at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })} ↗</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Shell>
  );
}
