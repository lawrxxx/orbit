// Orbit names stay off-chain. The contract stores a generic name; the real
// name lives on this device and travels in the invite link's #fragment,
// which browsers never send to a server.
const key = (id: number) => `orbit:name:${id}`;

export function localOrbitName(id: number): string | null {
  if (typeof window === "undefined") return null;
  try { return window.localStorage.getItem(key(id)); } catch { return null; }
}

export function saveOrbitName(id: number, name: string) {
  const n = name.trim().slice(0, 48);
  if (!n || typeof window === "undefined") return;
  try { window.localStorage.setItem(key(id), n); } catch {}
}

/** Reads `#n=<name>` from the current URL, saves it, and removes it from the address bar. */
export function adoptNameFromHash(id: number) {
  if (typeof window === "undefined") return;
  const m = window.location.hash.match(/[#&]n=([^&]+)/);
  if (!m) return;
  try { saveOrbitName(id, decodeURIComponent(m[1])); } catch {}
  history.replaceState(null, "", window.location.pathname + window.location.search);
}

export const inviteFragment = (id: number) => {
  const n = localOrbitName(id);
  return n ? `#n=${encodeURIComponent(n)}` : "";
};
