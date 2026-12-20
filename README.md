# Orbit — people everywhere save together.

**One global savings product: start an orbit, everyone puts in each round, one member takes the pot. Trustless and cross-border.**

Orbit is one product for everyone, everywhere. It is inspired by rotating savings circles, which people know by many names (*ajo* and *esusu* in Nigeria, *tanda* in Mexico, *chit fund* in India, *hui* in China, *paluwagan* in the Philippines, *susu* in the Caribbean, *tontine* in West and Central Africa) on Stellar. Members sign in with a **passkey** (Face ID or fingerprint). They never hold XLM, and they see amounts in their **own currency**. A Soroban contract holds the pot, enforces the order, and records who paid.

> Stellar **testnet** only. Test USDC, not real money.

| | |
|---|---|
| Live app | **https://orbit-blue-psi.vercel.app** (verified: passkey sign-up, sponsored wallet deploy, faucet, `create_circle` → [`82dd7173…`](https://stellar.expert/explorer/testnet/tx/82dd717391b4873ff88071a87ebc81aa317eded9ec9e9ccd1533daf63a165c37)) |
| Orbit contract (testnet) | [`CCJGM7YEACQID4H3GIRNLXH7DIVN5SXUTU6FBU4TUSX2CUEUZFWVNAYS`](https://stellar.expert/explorer/testnet/contract/CCJGM7YEACQID4H3GIRNLXH7DIVN5SXUTU6FBU4TUSX2CUEUZFWVNAYS) |
| USDC (Circle testnet, SAC) | [`CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`](https://stellar.expert/explorer/testnet/contract/CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA) (issuer `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`) |

## How it works

1. **Create.** Pick a name, the term your family uses, the amount (USDC), 3–10 members and the round length. The creator is member #1.
2. **Join.** Open the invite link, read the rules, and join. Joining **locks one contribution as collateral**. Payout order is join order.
3. **Contribute.** Each round every member pays the fixed amount before the deadline. The app shows who has paid, who hasn't, and what's left to collect.
4. **Payout.** Once the pot is full, *anyone* can release it to that round's recipient. After the deadline, anyone can trigger default processing. Each unpaid member's collateral covers their share, and a **strike** is written to their on-chain record.
5. **Shortfall.** If someone misses again with no collateral left, the circle moves to an explicit `Defaulted` state and payouts stop. Anyone can then dissolve it: this round's payers get their money back, unused collateral is returned, and consumed collateral stays spent.
6. **Finish.** After everyone has received once, `close_circle` returns unused collateral and adds "circles completed" to every member's record.

Collateral is **not unlimited protection**. It covers one missed round per person. The UI says this before anyone joins.

### Portable reputation
Every address has a public record (`get_reputation`) shared by all circles: **circles joined, circles completed, rounds paid on time, strikes**. Only the contract's own state transitions write it. Each update is tied to a once-only event (a contribution flag, a collateral consumption, a close), so it can't be counted twice. The app shows the raw counts, not a score.

## Architecture

```mermaid
flowchart LR
  subgraph Browser["Next.js app (mobile-first)"]
    UI[Screens: home / create / circle / activity / profile]
    Kit[smart-account-kit 0.11.1<br/>WebAuthn passkey]
    Bind[orbit-client<br/>generated bindings]
  end
  subgraph Server["Next.js server routes"]
    Relay["/api/relay<br/>fee sponsor (Orbit calls + wallet deploys only)"]
    Faucet["/api/faucet<br/>25 test USDC"]
  end
  subgraph Stellar["Stellar testnet (protocol 30)"]
    Wallet[Passkey smart wallet<br/>C-address, OZ stellar-accounts v0.8]
    Orbit[Orbit contract<br/>circles + shared reputation]
    USDC[USDC SAC]
    Verifier[WebAuthn verifier]
  end
  UI --> Bind --> Kit
  Kit -- "signed {func, auth}" --> Relay
  Relay -- "tx source & fee payer" --> Orbit
  Orbit -- "require_auth(member)" --> Wallet
  Wallet -- "__check_auth" --> Verifier
  Orbit -- transfer --> USDC
  Faucet -- transfer --> USDC
  UI -- "simulate reads, getEvents" --> Orbit
```

**Why one contract with many circle ids.** Reputation has to be shared across circles and written only by trusted code. With every circle in one contract, reputation updates are internal storage writes. There are no cross-contract auth hops and no registry of "approved circle contracts" to manage. Circles are isolated by key (`Circle(id)`, `Member(id, addr)`, `Round(id, n)`), and each circle tracks the tokens it holds in `held`. Tests assert `held == token balance`, and no code path moves more than a circle's own `held`. The cost: one upgrade/bug surface for all circles. That's acceptable for a hackathon and is mitigated by keeping the contract small and non-upgradeable.

**Why the token is fixed at deploy.** If circles could pick any token, someone could farm "circles completed" with a worthless token. Fixing USDC keeps the reputation meaningful.

### Contract interface

| Function | Who | What |
|---|---|---|
| `create_circle(creator, name, term, amount, max_members, round_secs) → id` | creator | validates params, creator joins at #1 and locks collateral |
| `join(circle_id, member)` | member | Forming only; no duplicates; not full; locks collateral |
| `start(circle_id, caller)` | creator | ≥3 members; opens round 0, deadline = now + round |
| `contribute(circle_id, member, round)` | member | current round, before deadline, once |
| `payout(circle_id) → Status` | **anyone** | full → pay; after deadline → consume collateral + strikes, or `Defaulted` |
| `close_circle(circle_id, caller) → Status` | anyone (creator if Forming) | Completed → refunds + completed++; Defaulted → dissolve; Forming → cancel |
| `get_circle`, `get_member`, `get_round`, `get_reputation`, `circle_count`, `token` | read | |

Events: `circle_created`, `member_joined`, `circle_started`, `contributed`, `collateral_used`, `circle_defaulted`, `payout`, `refund`, `circle_closed`.
Errors are typed (`Error` enum, codes 1–18), and the app maps each one to plain English.

## Proof: real testnet transactions

Script run (`npm run e2e`, G-accounts, 1 USDC rounds, circle #5 on the current contract):

| Step | Transaction |
|---|---|
| `create_circle` (creator locks collateral) | [`e16bbcd5…`](https://stellar.expert/explorer/testnet/tx/e16bbcd584c2402e67ed6dae44cad30bc5747875c985acae96f71989b2ccbdc5) |
| `start` | [`30298491…`](https://stellar.expert/explorer/testnet/tx/30298491a5a796a94bb72675fc2444950b2a18fe4f8d45ea3fe0a78f890286a1) |
| `contribute` (real USDC) | [`5ded2c27…`](https://stellar.expert/explorer/testnet/tx/5ded2c27fcbad4186c164f021b7590f593ebd5f723cccbf26fa9e577208ddcf8) |
| `payout` after deadline: raj's collateral covers, strike recorded, ada gets the full 3 USDC | [`dd196ae5…`](https://stellar.expert/explorer/testnet/tx/dd196ae59e6e0626be5e36d764bcc3566014814f441b7563314ec8105b24f678) |

Browser run (`scripts/ui-e2e.cjs`: three **passkey** wallets, every tx **fee-sponsored**, circle #4):

| Step | Transaction |
|---|---|
| passkey member joins | [`82c00bbe…`](https://stellar.expert/explorer/testnet/tx/82c00bbe5d06f8269df104243afe6839333831554d3ac4ff00f49281f2f37e23) |
| passkey contribution | [`4173565…`](https://stellar.expert/explorer/testnet/tx/4173565050f80e5cca1d59d72a00c423675ee0f63f31205761268a2c162561a7) |
| release after deadline; collateral covers missed payment | [`ea250121…`](https://stellar.expert/explorer/testnet/tx/ea2501211bc8fa50d0a5b1af568483d400519e6317220714e075e6c06484d7ee) |
| finish & refund collateral | [`810b131f…`](https://stellar.expert/explorer/testnet/tx/810b131f2c3948c2ac9d7c56180295878c98d42eeaccf77ad30ab7545bbc3df5) |

After the run, the passkey wallets' native XLM balance was `0`.

## Run it

Prereqs: Node 22+, Rust (with `rustup target add wasm32v1-none`), [stellar-cli 30.x](https://developers.stellar.org/docs/tools/cli/install-cli).

```bash
git clone https://github.com/lawrxxx/orbit && cd orbit
npm install            # installs workspaces and builds the generated contract client
```

**Contract tests**
```bash
npm run contract:test  # 16 tests: happy path, defaults, insufficient collateral, double payout,
                       # duplicate/late/wrong-round contributions, auth, refunds, isolation, reputation
```

**Real testnet flow (no browser)**: creates and funds keys in `scripts/.keys/`, swaps XLM for Circle testnet USDC on the testnet DEX, and runs a full circle with a default:
```bash
npm run e2e
```

**App**
```bash
npm run fund                              # creates & funds the treasury (faucet + fee sponsor)
cp .env.example app/.env.local            # then paste scripts/.keys/treasury.secret into TREASURY_SECRET
npm run build && npm start -w app         # http://localhost:3000
```
Passkeys work on `localhost` and on HTTPS. To act as several members, use separate browser profiles or devices, or *Onboarding → Advanced → test key*.

**Browser e2e (virtual passkeys)**
```bash
npm i -D playwright && npx playwright install chromium
BASE=http://localhost:3000 npm run ui-e2e   # ~5 min (waits out a 2-minute round)
```

### Environment variables
See [`.env.example`](.env.example). Only `TREASURY_SECRET` (server-only) is required. Every public value has a testnet default in `app/src/lib/config.ts`.

### Deploy the contract yourself
```bash
cd contracts && stellar contract build
stellar keys generate me --network testnet --fund
stellar contract deploy --wasm target/wasm32v1-none/release/orbit.wasm --source me --network testnet \
  -- --token CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA
# keep instance + code alive (rent is not paid in-call to keep user txs cheap)
stellar contract extend --id <ID> --ledgers-to-extend 1000000 --durability persistent --source me --network testnet
ORBIT_CONTRACT_ID=<ID> npm run bindings   # then set NEXT_PUBLIC_ORBIT_CONTRACT_ID
```

### Deployment
Deployed at https://orbit-blue-psi.vercel.app (`TREASURY_SECRET` set for production and preview). To deploy your own:
```bash
npx vercel link              # root directory: app, framework: Next.js
npx vercel env add TREASURY_SECRET production   # and preview
npx vercel --prod
```
Set the Vercel project's root directory to `app`. `app/vercel.json` already runs the install at the repo root, so the `orbit-client` workspace builds. Note: the faucet and relay rate limits are in-memory per server instance. That's fine for a testnet demo, but use a shared store (KV/Redis) before trusting them.

## What's real, mocked, incomplete

| Area | Status |
|---|---|
| Soroban contract: circles, collateral, defaults, strikes, payouts, refunds, reputation | **Implemented & verified on testnet** |
| Real Circle testnet USDC transfers | **Implemented & verified** |
| Passkey smart wallets (smart-account-kit, OZ stellar-accounts v0.8) | **Implemented & verified** in Chromium with virtual authenticators. Real-device testing on iOS/Android not done |
| Fee sponsorship (users hold 0 XLM) | **Implemented & verified** via Orbit's own `/api/relay`. SDF's public relayer can't be used (origin allowlist and `execute`-only) |
| Test USDC faucet | **Implemented** (server treasury, 25 USDC/request, in-memory rate limit). Testnet only |
| Local currency | **Static rates, labelled** "static reference rates (not live)" with a date. No verified testnet FX oracle with NGN/MXN/INR/PHP pairs was found |
| Transaction history | **Real**: Soroban RPC contract events, each linking to Stellar Expert. Limited to the RPC retention window (~7 days) |
| Member names | Local only (per-device address book). Names are never written on-chain, so other members appear as short addresses until you label them |
| Circle discovery | Scans the newest 40 circles via `get_circle`. An indexer would replace this at scale |
| "Advanced → test key" | Browser-stored ed25519 key, pays its own testnet fees (not sponsored). Convenience for multi-account testing |
| Vercel deployment | **Live & verified** at https://orbit-blue-psi.vercel.app |
| Audits | None. smart-account-kit is unaudited integration software (per its README) |
| Stretch: W-address slots, Blend yield, CCTP | Not started |

## Market context

- **Savings circles are among the world's most widespread informal financial institutions.** Economists call them ROSCAs. They have been documented across Africa, Asia and the Americas for decades ([Ardener 1964, *The Comparative Study of Rotating Credit Associations*, JRAI](https://doi.org/10.2307/2844382); [Besley, Coate & Loury 1994, *Rotating Savings and Credit Associations, Credit Markets and Efficiency*, Review of Economic Studies](https://doi.org/10.2307/2297915)).
- **1.4 billion adults are still unbanked**, and many rely on informal saving ([World Bank Global Findex 2021](https://www.worldbank.org/en/publication/globalfindex)).
- **Sending money home is expensive**: the global average cost of a $200 remittance has stayed above the SDG target of 3%, at around 6% ([World Bank Remittance Prices Worldwide](https://remittanceprices.worldbank.org/)). Diaspora members of a family *tanda* or *ajo* pay that every round.
- **The failure mode is trust.** Circles collapse when an early recipient stops paying, or when the organiser holding the cash disappears. Orbit replaces the organiser with a contract, puts collateral and the payout order up front, and makes the defaulter's record portable to the next circle.

Why Stellar: USDC native to the network, ~5-second finality, sub-cent fees that a sponsor can absorb, passkey smart accounts, and anchors for local cash-in/out in the markets these circles come from.

## Repository

```
orbit/
├── contracts/orbit      Soroban contract + tests
├── packages/orbit-client generated TS bindings
├── app/                 Next.js app (+ /api/relay, /api/faucet)
├── scripts/             e2e.ts, fund-treasury.ts, ui-e2e.cjs
├── PLAN.md  AGENTS.md  README.md  .env.example  package.json
```
