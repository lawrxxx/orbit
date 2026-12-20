// The Orbit ring: one arc per member around a shared centre.
// Arcs fill as members contribute; the current recipient is marked in clay;
// members who already received are drawn solid. Driven only by real circle state.
export type RingSeat = { state: "received" | "receiving" | "paid" | "covered" | "missed" | "waiting" | "open"; label?: string; me?: boolean };

export function Ring({ seats, size = 280, children, showLabels = true, turning = false }: { seats: RingSeat[]; size?: number; children?: React.ReactNode; showLabels?: boolean; turning?: boolean }) {
  const n = Math.max(seats.length, 1);
  const c = 100, r = 78, gap = n > 1 ? 7 : 0;
  const polar = (deg: number, rad = r) => [c + rad * Math.cos(((deg - 90) * Math.PI) / 180), c + rad * Math.sin(((deg - 90) * Math.PI) / 180)];
  const arc = (a0: number, a1: number) => {
    const [x0, y0] = polar(a0), [x1, y1] = polar(a1);
    return `M ${x0} ${y0} A ${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1} ${y1}`;
  };
  const style: Record<RingSeat["state"], { stroke: string; w: number; dash?: string }> = {
    received: { stroke: "#183d32", w: 5 },
    receiving: { stroke: "#c98264", w: 7 },
    paid: { stroke: "#2b5446", w: 5 },
    covered: { stroke: "#879078", w: 5, dash: "2 3" },
    missed: { stroke: "#9c5a3f", w: 3, dash: "1 4" },
    waiting: { stroke: "#d8cfbd", w: 3 },
    open: { stroke: "#d8cfbd", w: 1.5, dash: "2 4" },
  };
  return (
    <div className="relative mx-auto" style={{ width: size, height: size }}>
      <svg viewBox="0 0 200 200" className={`absolute inset-0 size-full ${turning ? "slow-turn" : ""}`} aria-hidden>
        <circle cx={c} cy={c} r={r} fill="none" stroke="#e7e0d2" strokeWidth="1" />
        {seats.map((s, i) => {
          const a0 = (360 / n) * i + gap / 2, a1 = (360 / n) * (i + 1) - gap / 2;
          const st = style[s.state];
          const [dx, dy] = polar((a0 + a1) / 2, r);
          return (
            <g key={i}>
              <path d={arc(a0, a1)} fill="none" stroke={st.stroke} strokeWidth={st.w} strokeLinecap="round" strokeDasharray={st.dash} style={{ transition: "stroke 400ms" }} />
              {s.me && <circle cx={dx} cy={dy} r="3.2" fill="#f6f3ea" stroke="#183d32" strokeWidth="1.6" />}
            </g>
          );
        })}
      </svg>
      {showLabels && seats.map((s, i) => {
        const mid = (360 / n) * (i + 0.5);
        const [x, y] = polar(mid, 96);
        return (
          <span key={i} className={`num absolute -translate-x-1/2 -translate-y-1/2 text-[11px] ${s.state === "receiving" ? "font-semibold text-clay-deep" : "text-olive"}`}
            style={{ left: `${(x / 200) * 100}%`, top: `${(y / 200) * 100}%` }}>
            {s.label ?? i + 1}
          </span>
        );
      })}
      <div className="absolute inset-[22%] flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  );
}
