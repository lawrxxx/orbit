# AGENTS.md — working on Orbit

Guidance for AI agents and humans contributing to this repo.

## Layout
- `contracts/orbit` — Soroban contract (Rust, soroban-sdk 30.1). `src/lib.rs` (logic), `src/test.rs` (tests).
- `packages/orbit-client` — TypeScript bindings **generated** by `stellar contract bindings typescript`. Don't hand-edit; regenerate with `ORBIT_CONTRACT_ID=… npm run bindings`, then set its `@stellar/stellar-sdk` dep to `^17.5.0`.
- `app` — Next.js 16 App Router (client components). Server routes: `api/faucet` (test USDC), `api/relay` (fee sponsor).
- `scripts` — testnet tooling (`e2e.ts`, `fund-treasury.ts`, `ui-e2e.cjs`). Keys live in `scripts/.keys/` (gitignored).

## Rules
- Never commit secrets. `TREASURY_SECRET`/`SPONSOR_SECRET` are server-only env vars. Never prefix them `NEXT_PUBLIC_`.
- Never fake financial state. The UI shows success only after the tx is confirmed and state is re-read from the contract.
- Contract changes need tests: run `cargo test` in `contracts/`. Keep the `held == token balance` invariant assertions.
- After a contract redeploy, update the id in `.env.example`, `app/src/lib/config.ts`, `scripts/lib.ts`, README, then regenerate the bindings.
- Use checked arithmetic (`add`/`sub`/`inc` helpers) and emit an event for every state change.
- `/api/relay` must stay narrowly scoped: Orbit methods, smart-wallet deploys, `add_context_rule`/`remove_context_rule` on an approved-WASM wallet authorised by that wallet itself (backup passkeys), and USDC `transfer` where `from` is an approved-WASM wallet that alone authorises it (Send USDC). No source-account auth.
- Next.js 16 differs from older versions. Read `node_modules/next/dist/docs/` before using unfamiliar APIs.

## Commands
```bash
npm install                 # also builds orbit-client
npm run contract:test       # cargo test
npm run contract:build      # stellar contract build
npm run e2e                 # real testnet flow with G-accounts (~2 min)
npm run build && npm start -w app
```

## Design
Read `DESIGN.md` before touching UI. In short:
- Use the existing palette and tokens only (`globals.css`). No new colours, gradients, glows, or dark mode.
- Fonts: Source Serif 4 for headings and key figures, Public Sans for UI. Apply `num` to every figure.
- Labels are sentence case (`t-label`). No uppercase eyebrows, badges, pills, or decorative icons.
- Use primitives from `components/ui.tsx`: Button (6px radius), Options (the only selected state), Section, Line, Note. Don't add a component for a one-off.
- Containers: `narrow` for forms, `wide` for dashboard/detail. Navigation is the bottom bar on mobile and inline in the header from `md` up.
- The ring appears only on orbit detail and the labelled landing illustration.
- Check mobile (390px) and desktop (1366px) screenshots after each UI change, then run `npm run ui-e2e`.

## Copy
Read `COPY_GUIDE.md` before writing UI text. Use plain words and short sentences, with no em dashes. Use one vocabulary: orbit, payment, payout, deposit, round. Every error says whether money moved.
