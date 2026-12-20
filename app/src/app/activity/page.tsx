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
      <div className="max-w-[46rem]">
      <h1 className="t-title mt-4">Receipts</h1>
      <p className="mt-3 max-w-[52ch] text-muted">Every line is a confirmed transaction on the Stellar test network. Tap one to see the public record.</p>

      {err && <p className="mt-10 text-clay-deep">We couldn't read the ledger just now. Try again in a moment.</p>}
      {!items && !err && <p className="mt-10 text-muted">Reading the ledger…</p>}
      {items?.length === 0 && <p className="mt-10 text-muted">Nothing in the last seven days — the network keeps recent activity for about a week.</p>}

      {[...byDay.entries()].map(([day, list]) => (
        <section key={day} className="mt-10">
          <h2 className="border-b border-sand-deep pb-2 text-[15px] font-semibold text-charcoal">{day}</h2>
          <ul>
            {list.map((h, i) => (
              <li key={h.hash + i} className="border-b border-sand last:border-0">
                <a href={config.explorerTx(h.hash)} target="_blank" rel="noreferrer" className="group grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-4 py-3.5 sm:grid-cols-[5rem_minmax(0,1fr)_auto]">
                  <time className="num pt-0.5 text-[13px] text-olive">{new Date(h.at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}</time>
                  <span className="text-[15px] group-hover:underline group-hover:decoration-forest/30 group-hover:underline-offset-4">{describe(h, name, local)}</span>
                  <span className="num col-start-2 text-[13px] text-olive sm:col-start-3">ORBIT-{h.circleId}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
      </div>
    </Shell>
  );
}
