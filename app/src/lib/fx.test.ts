import { describe, expect, it } from "vitest";
import { formatLocal, CURRENCIES } from "./fx";
import { toUnits, fromUnits } from "./config";

describe("fx", () => {
  it("converts usdc to local with static rate", () => {
    expect(formatLocal(10, "USD")).toContain("10.00");
    expect(formatLocal(50, "NGN").replace(/\D/g, "")).toBe(String(50 * CURRENCIES.NGN.rate));
  });
  it("round-trips usdc units", () => {
    expect(toUnits(12.5)).toBe(125000000n);
    expect(fromUnits(125000000n)).toBe(12.5);
  });
});
