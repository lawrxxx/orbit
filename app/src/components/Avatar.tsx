const COLORS = ["#ff7a45", "#3b5bdb", "#17915f", "#b5179e", "#f59f00", "#0ca678", "#7048e8", "#e8590c", "#1c7ed6", "#c2255c"];
export function Avatar({ address, label, size = 36 }: { address: string; label?: string; size?: number }) {
  let h = 0;
  for (const ch of address) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const bg = COLORS[h % COLORS.length];
  const text = (label ?? address.slice(1, 3)).slice(0, 2).toUpperCase();
  return (
    <span className="inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white" style={{ width: size, height: size, background: bg, fontSize: size * 0.36 }}>
      {text}
    </span>
  );
}
