"use client";
// Local address book. Names never go on-chain (privacy) — each member labels
// the people they know on their own device.
import { useCallback, useEffect, useState } from "react";
import { short } from "./orbit";

const KEY = "orbit.names.v1";
const read = (): Record<string, string> => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}");
  } catch {
    return {};
  }
};

export function useNames(me?: { address: string; name: string } | null) {
  const [map, setMap] = useState<Record<string, string>>({});
  useEffect(() => setMap(read()), []);
  const setName = useCallback((addr: string, name: string) => {
    const m = { ...read(), [addr]: name };
    localStorage.setItem(KEY, JSON.stringify(m));
    setMap(m);
  }, []);
  const name = useCallback(
    (addr: string) => (me && addr === me.address ? "You" : map[addr] || short(addr)),
    [map, me],
  );
  const known = useCallback((addr: string) => !!map[addr], [map]);
  return { name, setName, known };
}
