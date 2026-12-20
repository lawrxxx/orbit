# Orbit — build plan & status

Stellar Hacks submission. Deadline: **2026-12-29 15:00 EST**.
Priorities: working product (30%) · innovation (25%) · market fit (25%) · code quality (20%).

## Verified toolchain (2026-12-20)

| Piece | Version | How verified |
|---|---|---|
| Stellar testnet | protocol 30, RPC 30.0.1 | `getVersionInfo` on soroban-testnet.stellar.org |
| soroban-sdk | 30.1.0 | latest on crates.io |
| stellar-cli | 30.1.0 | GitHub release binary |
| Rust | 1.97.0, target `wasm32v1-none` | `rustc --version` |
| @stellar/stellar-sdk | 17.5.0 | npm |
| smart-account-kit | 0.11.1 (stellar-accounts v0.8.0 wallet WASM `c514d35e…`) | npm + repo `demo/.env.example` |
| Next.js | 16.5.3 (App Router, Turbopack), React 19.3, Tailwind 4.3 | create-next-app |
| USDC | Circle testnet USDC `GBBD47IF…LFLA5`, SAC `CBIELTK6…DAMA` | `stellar contract id asset` |
| EURC | SAC exists (`CCUUDM43…MCGZ`) — **not used**, USDC-only scope |

## Verification gates

| # | Gate | Status | Evidence |
|---|---|---|---|
| 1 | Contract compiles, tests pass | ✅ | `cargo test` — 16 tests |
| 2 | Deploys to testnet | ✅ | contract `CCJGM7YE…NAYS` |
| 3 | Real token transfers | ✅ | Circle testnet USDC, `scripts/e2e.ts` |
| 4 | Contributions recorded on-chain | ✅ | `get_round().contributed` |
| 5 | Default processing consumes collateral | ✅ | e2e: raj collateral 1 → 0 |
| 6 | Strikes update reputation | ✅ | e2e: raj strikes 0 → 1 |
| 7 | Correct recipient gets full pot | ✅ | e2e: ada +3 USDC exactly |
| 8 | Unused collateral refunded | ✅ | e2e: `held == 0`, all nets as expected |
| 9 | Passkey invocation | ✅ | `scripts/ui-e2e.cjs` — Chromium virtual authenticator signs `__check_auth` |
| 10 | Sponsored txs, no user XLM | ✅ | passkey wallet native balance `0`; fees paid by `/api/relay` |

## Build order (done)

1. ✅ Inspect repo (empty), verify docs & versions
2. ✅ PLAN.md / AGENTS.md
3. ✅ Contract + tests
4. ✅ Collateral, defaults, reputation
5. ✅ Testnet deploy + scripted verification
6. ✅ Passkeys + sponsorship (own kit-compatible relay; see README "Decisions")
7. ✅ Frontend
8. ✅ Local currency (static, labelled) + on-chain history
9. ⛔ Vercel — blocked: no `VERCEL_TOKEN` in environment
10. ✅ Fresh-clone test from README (local)
11. ✅ Polish

## Decisions log

- **One contract, many circles.** Shared reputation must be written only by trusted code; keeping it in the same contract avoids cross-contract auth for every update. Each circle's balance is tracked in `held`, tested against the real token balance.
- **Token fixed at deploy.** Prevents farming reputation with a worthless token.
- **Default model.** After the deadline anyone calls `payout`. Pass 1 checks whether every unpaid member still has collateral. If yes → consume (once per member, ever), strike, pay. If no → strike all unpaid, status `Defaulted`, no payout; `close_circle` dissolves: current-round payers refunded, unused collateral returned, consumed collateral never refunded.
- **Sponsorship.** SDF's public relayer proxy only allows its own demo origin and wallet `execute` calls, so it can't sponsor Orbit. Orbit ships `/api/relay`, which speaks the kit's relayer protocol and sponsors only Orbit method calls and wallet deployments by the kit's shared deployer. It rejects source-account auth.
- **Rent.** Persistent-entry rent on testnet is expensive. Extending instance/code TTL in-call cost ~40 XLM per tx, so instance/code TTL is maintained by the operator (`stellar contract extend`), and data entries only top up to 14 days when <2 days remain.
- **FX.** No verified on-chain oracle with NGN/MXN/INR/PHP found on testnet → static rates, labelled "static reference rates (not live)" everywhere.

## Stretch (not started — core first)
Personal W-address contribution slots · Blend v2.1 yield on idle collateral · CCTP cross-chain deposits.
