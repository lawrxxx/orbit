# Orbit — people everywhere save together.

**One global savings product: start an orbit, everyone puts in each round, one member takes the pot. Trustless and cross-border.**

Orbit is one product for everyone, everywhere. It is inspired by rotating savings circles, which people know by many names (*ajo* and *esusu* in Nigeria, *tanda* in Mexico, *chit fund* in India, *hui* in China, *paluwagan* in the Philippines, *susu* in the Caribbean, *tontine* in West and Central Africa) on Stellar. Members sign in with a **passkey** (Face ID or fingerprint). They never hold XLM, and they see amounts in their **own currency**. A Soroban contract holds the pot, enforces the order, and records who paid.

> Stellar **testnet** only. Test USDC, not real money.

| | |
|---|---|
| Live app | **https://orbit-blue-psi.vercel.app** (verified: passkey sign-up, sponsored wallet deploy, faucet, `create_circle` → [`82dd7173…`](https://stellar.expert/explorer/testnet/tx/82dd717391b4873ff88071a87ebc81aa317eded9ec9e9ccd1533daf63a165c37)) |
| Orbit contract (testnet) | [`CD5QVMKXU6H2WWHTKVIIWABG6JE7OVVHXO6R6SDOSBIBJ2FLSXWTB2FO`](https://stellar.expert/explorer/testnet/contract/CD5QVMKXU6H2WWHTKVIIWABG6JE7OVVHXO6R6SDOSBIBJ2FLSXWTB2FO) |
| USDC (Circle testnet, SAC) | [`CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`](https://stellar.expert/explorer/testnet/contract/CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA) (issuer `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`) |

## How it works

1. **Create.** Pick a name, the term your family uses, the amount (USDC), 3–10 members and the round length. The creator is member #1.
2. **Join.** Open the invite link, read the rules, and join. Joining **locks a deposit** of 1 to (members − 1) payments; the creator picks the size and the app shows the most an honest member could lose for each choice. Payout order is join order. Members can leave and get their deposit back until the orbit starts.
3. **Contribute.** Each round every member pays the fixed amount before the deadline. The app shows who has paid, who hasn't, and what's left to collect.
4. **Payout.** Once the pot is full, *anyone* can release it to that round's recipient. After the deadline, anyone can trigger default processing. Each unpaid member's collateral covers their share, and a **strike** is written to their on-chain record.
5. **Shortfall.** If someone misses again with no collateral left, the circle moves to an explicit `Defaulted` state and payouts stop. Anyone can then dissolve it: this round's payers get their money back, unused collateral is returned, and consumed collateral stays spent.
6. **Finish.** After everyone has received once, `close_circle` returns unused collateral and adds "circles completed" to every member's record.

A deposit covers as many missed payments as it holds. With **full protection** (members − 1 payments) a member who pays every round cannot lose money even if an early recipient stops paying. Smaller deposits leave a bounded risk, which the UI states in money before anyone joins. See [SECURITY_AUDIT.md](SECURITY_AUDIT.md).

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
| `create_circle(creator, name, term, amount, max_members, deposit_rounds, round_secs) → id` | creator | min 1 USDC, deposit 1..members−1 payments; creator joins at #1 and locks the deposit |
| `join(circle_id, member)` | member | Forming only; no duplicates; not full; locks collateral |
| `start(circle_id, caller)` | creator | ≥3 members; opens round 0, deadline = now + round |
| `contribute(circle_id, member, round)` | member | current round, before deadline, once |
| `payout(circle_id) → Status` | **anyone** | full → pay; after deadline → consume collateral + strikes, or `Defaulted` |
| `close_circle(circle_id, caller) → Status` | anyone (creator if Forming) | Completed → refunds + completed++; Defaulted → dissolve; Forming → cancel |
| `get_circle`, `get_member`, `get_round`, `get_reputation`, `circle_count`, `token` | read | |

| `leave(circle_id, member)` | member | Forming only, not the creator; deposit returned, later members move up |
| `claim(circle_id, member) → amount` | member | collects money a payout or refund couldn't deliver (e.g. a frozen account) |

Events: `circle_created`, `member_joined`, `circle_started`, `contributed`, `collateral_used`, `circle_defaulted`, `payout`, `refund`, `owed`, `claimed`, `member_left`, `circle_closed`.
Errors are typed (`Error` enum, codes 1–18), and the app maps each one to plain English.

### Backup passkey

A lost passkey means a lost wallet, and Orbit has no master key. From Profile, members can add a **backup passkey**. It goes into its own rule on the smart wallet, so either passkey can sign alone. The app gives a recovery code that holds only public data. On a new device, "Use your backup passkey" plus the code brings the wallet back, after the kit verifies everything on-chain. `npm run recovery-e2e` tests this on testnet. Details and limits are in [SECURITY_AUDIT.md](SECURITY_AUDIT.md#f-10-passkey-loss-and-account-recovery-medium-mitigated).

## Proof: real testnet transactions

Script run (`npm run e2e`, G-accounts, 1 USDC rounds, 1-payment deposit, orbit #1 on the current contract):

| Step | Transaction |
|---|---|
| `create_circle` (creator locks the deposit) | [`6c51e725…`](https://stellar.expert/explorer/testnet/tx/6c51e72564d34c02b28d36e1f05d643b85448cf2ca70c1c126de8000c2928d76) |
| `start` | [`f9d1c307…`](https://stellar.expert/explorer/testnet/tx/f9d1c307ab4d4c9814fcf56b6f6361c891037f6b6a406d7b83c4b780a71781dd) |
| `contribute` (real USDC) | [`4d4f3df8…`](https://stellar.expert/explorer/testnet/tx/4d4f3df89383f80fef830fcbaa34f9a4f2560e4db1d4a5e960d09890cc7ffa67) |
| `payout` after deadline: raj's deposit covers, strike recorded, ada gets the full 3 USDC | [`2e03e3ca…`](https://stellar.expert/explorer/testnet/tx/2e03e3ca80566a0adcf3739355fb3cee27562155916e532cbd8673e2d11ad3cf) |
| `close_circle`: unused deposits returned, everyone ends at net 0 | [`190e28ed…`](https://stellar.expert/explorer/testnet/tx/190e28ed20e093603943a82644298d018d3c2331f1dadc9f45f2d21b79b3d6af) |

Browser run (`scripts/ui-e2e.cjs`: three **passkey** wallets, every tx **fee-sponsored**, full-protection deposit):

| Step | Transaction |
|---|---|
| start | [`eea273e5…`](https://stellar.expert/explorer/testnet/tx/eea273e58de3162623936328383e15d77dd847f04e701f64242cc6a561059889) |
| passkey contribution | [`6a2acf2b…`](https://stellar.expert/explorer/testnet/tx/6a2acf2bc8c0d8a2bd58805fcca4df1b90357ac86b7909c2c86891638ae893bb) |
| payout after deadline; deposit covers missed payment | [`1fb6ed4c…`](https://stellar.expert/explorer/testnet/tx/1fb6ed4c52bb6e98d9e64b4b6eab97b92674a14d4b7373575aa77976a66ad6ed) |
| close and return deposits | [`47dc781c…`](https://stellar.expert/explorer/testnet/tx/47dc781c33f22659037abe022471b53b6ee50d46e89ad38353c0d669a4dbbc86) |

After the run, the passkey wallets' native XLM balance was `0`.

## Run it

Prereqs: Node 22+, Rust (with `rustup target add wasm32v1-none`), [stellar-cli 30.x](https://developers.stellar.org/docs/tools/cli/install-cli).

```bash
git clone https://github.com/lawrxxx/orbit && cd orbit
npm install            # installs workspaces and builds the generated contract client
```

**Contract tests**
```bash
npm run contract:test  # 35 tests (16 unit + 19 adversarial, incl. 120 randomized orbits): happy path, defaults, insufficient collateral, double payout,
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
