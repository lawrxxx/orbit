import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Apostrophes in JSX text render fine; escaping them hurts readability of the copy.
      "react/no-unescaped-entities": "off",
      // XDR from @stellar/stellar-sdk is loosely typed; `any` is used at those edges only.
      "@typescript-eslint/no-explicit-any": "warn",
      // Reading localStorage after mount (to avoid hydration mismatch) needs setState in an effect.
      "react-hooks/set-state-in-effect": "warn",
    },
  },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts"]),
]);
