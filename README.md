# Orbit — people everywhere save together.

**One global savings product: start an orbit, everyone puts in each round, one member gets the payout. Trustless and cross-border.**

Orbit is one product for everyone, everywhere. It is inspired by rotating savings circles, which people know by many names (*ajo* and *esusu* in Nigeria, *tanda* in Mexico, *chit fund* in India, *hui* in China, *paluwagan* in the Philippines, *susu* in the Caribbean, *tontine* in West and Central Africa) on Stellar. Members sign in with a **passkey** (Face ID or fingerprint). They never hold XLM, and they see amounts in their **own currency**. A Soroban contract holds the pot, enforces the order, and records who paid.

> Stellar **testnet** only. Test USDC, not real money.

## Who it's for

People who already save in rotating groups (ajo, tanda, chit fund, susu, paluwagan) and want to keep doing it when the group is spread across countries.

- **Families and friends abroad.** An *ajo* with cousins in Lagos, Houston and London today means one person collecting cash or bank transfers, and paying transfer fees every round. In Orbit everyone pays in USDC from wherever they are, and the payout lands straight in the recipient's wallet.
- **Groups that have been burned before.** The usual way a circle fails is that someone takes their payout early and stops paying, or the organiser holding the money disappears. In Orbit no person holds the money. Each member locks a deposit that covers what they still owe after their payout, so running off doesn't pay.
- **People new to crypto.** Sign in with Face ID or a fingerprint. No seed phrase, no XLM for fees, and amounts shown in your own currency.

It is not for strangers looking for a loan or a return on savings. It is the same circle people already trust, without the risky parts.

## For judges: 5 minutes

1. **Use it live:** https://orbit-blue-psi.vercel.app. Sign up with a passkey, tap "Add test USDC", start an orbit. Open the invite link in a second browser profile to join as someone else. Pick the "2 min (demo)" round length to see a deadline pass.
2. **Check the books:** https://orbit-blue-psi.vercel.app/proof reads the contract live and checks that what every orbit says it holds adds up to the contract's real USDC balance.
3. **Run it yourself:** `npm install && npm run demo`. This one command creates a testnet treasury key, funds it, writes `app/.env.local`, builds and starts the app on http://localhost:3000.
4. **Rounds move on their own:** a payout timer (`/api/crank`) runs every 10 minutes and sends any payout the contract says is due, so nobody has to press the button. See [Payout timer](#payout-timer).
5. **Run the proofs:** `npm run contract:test` (33 tests, 200 randomized orbits), `npm run e2e` (a full orbit on testnet with a missed payment, ~2 min).

### What's real and what isn't

| | |
|---|---|
| Money | Circle's testnet USDC, moved by a Soroban contract on testnet. No mocks, no fake balances. |
| Fees | Paid by Orbit's own relay (`/api/relay`), which only signs Orbit calls and wallet setup. Users never hold XLM. |
| Passkeys | Real WebAuthn smart wallets (smart-account-kit). Tested in Chromium with virtual authenticators, and by hand on a real iPhone (Safari) and a real Android phone. |
| Local currency | Static display rates, labelled as estimates. Money always moves in USDC. |
| Names | Orbit and member names stay on your device and in invite links. Nothing personal goes on-chain. |
| "Collect" | When a payout can't reach a frozen account, the money is held for the member to collect later. Covered by contract tests; it can't be triggered on testnet because passkey wallets can't be frozen there. |
| Security | A self-review, not an audit. See [SECURITY_AUDIT.md](SECURITY_AUDIT.md). |

| | |
|---|---|
| Live app | **https://orbit-blue-psi.vercel.app** (full browser flow run against the live site on Dec 21 with four passkey wallets: join, leave, a miss turned IOU [`aef04e99…`](https://stellar.expert/explorer/testnet/tx/aef04e990c6a5fb09ba0a6206c75667b6dad2aff2553d4c28a33bb50a403c32b), close [`ee366288…`](https://stellar.expert/explorer/testnet/tx/ee366288037e4a1115e25321e06ac1ff1104a07d4e7b13b126d83b07fef80774)). Live check of the books: [/proof](https://orbit-blue-psi.vercel.app/proof) |
| Orbit contract (testnet) | [`CCZSBF3BZLNF4WGSIGN2TVLOTWLTE3R44DAV3A5SDQBGJ7HR5KOSREOU`](https://stellar.expert/explorer/testnet/contract/CCZSBF3BZLNF4WGSIGN2TVLOTWLTE3R44DAV3A5SDQBGJ7HR5KOSREOU) |
| USDC (Circle testnet, SAC) | [`CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`](https://stellar.expert/explorer/testnet/contract/CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA) (issuer `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`) |

## How it works

1. **Create.** Pick a name, the term your family uses, the amount (USDC), 3–10 members and the round length. The creator is member #1.
2. **Join.** Open the invite link, read the rules, and join. Payout order is join order. Joining **locks a deposit priced by your place in line**: the member at position r of n locks (n − 1 − r) payments, so the first in line locks the most and the last locks nothing. Deposits are sized for the seat count at join and trimmed when the orbit starts. Members can leave and get their deposit back until the orbit starts; leaving closes that seat.
3. **Contribute.** Each round every member pays the fixed amount before the deadline. The app shows who has paid, who hasn't, and what's left to collect.
4. **Payout.** Once the pot is full, *anyone* can release it to that round's recipient. After the deadline, anyone can release it anyway, and every unpaid member gets a **strike** on their on-chain record:
   - already paid out → their deposit covers the payment (it always holds enough: one payment per round left);
   - still waiting → the payment becomes an **IOU** to this round's recipient, taken from the debtor's own payout later and sent automatically;
   - the recipient themself → they simply receive one payment less.
5. **No pauses.** So the orbit always runs to the end. There is no "defaulted" state.
6. **Finish.** After everyone has received once, `close_circle` returns unused deposits and adds "circles completed" to every member's record.

**What this guarantees** (checked over 200 randomized orbits with random misses, frozen accounts and seat counts in `contracts/orbit/src/audit.rs`): a member who pays every round ends exactly even, a member who misses never ends ahead, every orbit completes, and the contract ends holding nothing. A defaulter can't profit: the most they can do is stop paying and get their own money back late. The cost is that early positions lock more up front. See [SECURITY_AUDIT.md](SECURITY_AUDIT.md).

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
| `create_circle(creator, name, term, amount, max_members, round_secs) → id` | creator | min 1 USDC; creator joins at #1 and locks (max_members − 1) payments |
| `join(circle_id, member)` | member | Forming only; no duplicates; not full; locks (max_members − 1 − position) payments |
| `start(circle_id, caller)` | creator | ≥3 members; opens round 0, deadline = now + round |
| `contribute(circle_id, member, round)` | member | current round, before deadline, once |
| `payout(circle_id) → Status` | **anyone** | full → pay; after deadline → strikes, deposits cover post-payout misses, IOUs for pre-payout misses; repays the recipient's IOUs from their payout |
| `close_circle(circle_id, caller) → Status` | anyone (creator if Forming) | Completed → refunds + completed++; Forming → cancel |
| `get_circle`, `get_member`, `get_round`, `get_reputation`, `circle_count`, `token` | read | |

| `leave(circle_id, member)` | member | Forming only, not the creator; deposit returned, later members move up, seat closed |
| `claim(circle_id, member) → amount` | member | collects money a payout or refund couldn't deliver (e.g. a frozen account) |

Events: `circle_created`, `member_joined`, `circle_started`, `contributed`, `collateral_used`, `deferred`, `repaid`, `payout`, `refund`, `owed`, `claimed`, `member_left`, `circle_closed`.
Errors are typed (`Error` enum, codes 1–18), and the app maps each one to plain English.

### Backup passkey

A lost passkey means a lost wallet, and Orbit has no master key. From Profile, members can add a **backup passkey**. It goes into its own rule on the smart wallet, so either passkey can sign alone. The app gives a recovery code that holds only public data. On a new device, "Use your backup passkey" plus the code brings the wallet back, after the kit verifies everything on-chain. `npm run recovery-e2e` tests this on testnet. Details and limits are in [SECURITY_AUDIT.md](SECURITY_AUDIT.md#f-10-passkey-loss-and-account-recovery-medium-mitigated).

## Proof: real testnet transactions

Script run (`npm run e2e`, G-accounts, 1 USDC rounds, orbit #1 on the current contract). Raj misses round 1 before his payout; his IOU to Ada is repaid from his own payout in round 3:

| Step | Transaction |
|---|---|
| `create_circle` (Ada is first of 3, locks 2 USDC) | [`afafb300…`](https://stellar.expert/explorer/testnet/tx/afafb3006be03c40edea614c4a9e331b8a9793883a6619557867e80b020d7dc6) |
| `join` (Raj, last in line, locks nothing) | [`35687880…`](https://stellar.expert/explorer/testnet/tx/356878803f55071b77cbbb423b8a48349d3d41615ed1cd5fe28c7bc87340c352) |
| `start` | [`c82a1884…`](https://stellar.expert/explorer/testnet/tx/c82a188478ed788195bfafab00162eb5100c19108a4d42eae7022b3ee0a7f6c5) |
| `contribute` (real USDC) | [`8ff18178…`](https://stellar.expert/explorer/testnet/tx/8ff18178eb831bcadc2dacaf7d46eb9894a8c0cb20bb765e65df69189ada3343) |
| `payout` after deadline: Raj's miss becomes a 1 USDC IOU to Ada, strike recorded | [`a71ab131…`](https://stellar.expert/explorer/testnet/tx/a71ab1317d67b7c0a91d55426e675cbe35de961e731c5d46deec63c3747f7308) |
| `payout` round 3: Raj receives 2, Ada gets her 1 back | [`635240fa…`](https://stellar.expert/explorer/testnet/tx/635240fa593d8ec07ffe2909ea88ab1a7f2e97b26d556792399f3b0e957213e2) |
| `close_circle`: unused deposits returned, everyone ends at net 0, contract holds 0 | [`80e81057…`](https://stellar.expert/explorer/testnet/tx/80e81057eb9294bc7282d6b5be0722d93f2cca0de3fe841e186c2bac07c73183) |

Browser run (`scripts/ui-e2e.cjs`: four **passkey** wallets, every tx **fee-sponsored**):

| Step | Transaction |
|---|---|
| Kofi joins, then leaves before start (deposit back, seat closed) | [`3a2e272c…`](https://stellar.expert/explorer/testnet/tx/3a2e272c09c3a79b1767d8565b6925ee7e752868435a28ff9aa665b9d5b7d948), [`b76651aa…`](https://stellar.expert/explorer/testnet/tx/b76651aac900c8cadc4e4a71a5a569f8a5eb520177ed1287d3f3e109b30dd30f) |
| start | [`f7e23b36…`](https://stellar.expert/explorer/testnet/tx/f7e23b367f7f4a9e35c0334c2ab7dffdd35c4f3d00ea7f036f592ff853d563e5) |
| passkey contribution | [`3f69f7ae…`](https://stellar.expert/explorer/testnet/tx/3f69f7aef54bbb1761d5b8e449593fb62a4cc3d8b5eef4ee8ecbaf9d3205f2f1) |
| payout after deadline; Raj's miss becomes an IOU | [`bb641e0a…`](https://stellar.expert/explorer/testnet/tx/bb641e0aa8a0d666d39a37d73e6ceb1f7cc350da031d98f3e46adacd5ae80902) |
| last payout; IOU repaid from Raj's payout | [`b73f07e7…`](https://stellar.expert/explorer/testnet/tx/b73f07e73129df5e0180e8ca3ef53550827888ed6c3f5feba1671dc65466fb62) |
| close and return deposits | [`2e82b75a…`](https://stellar.expert/explorer/testnet/tx/2e82b75abb2be117699c8b5580750f5994ef241e6f26838e46e7ad9cfa5aa90d) |

## How to run

Prereqs: Node 22+, Rust (with `rustup target add wasm32v1-none`), [stellar-cli 30.x](https://developers.stellar.org/docs/tools/cli/install-cli).

```bash
git clone https://github.com/lawrxxx/orbit && cd orbit
npm install            # installs workspaces and builds the generated contract client
```

**Contract tests**
```bash
npm run contract:test  # 33 tests (14 unit + 19 adversarial, incl. 200 randomized orbits): happy path, misses, IOUs, deposit trimming, double payout,
                       # duplicate/late/wrong-round contributions, auth, refunds, isolation, reputation
```

**Real testnet flow (no browser)**: creates and funds keys in `scripts/.keys/`, swaps XLM for Circle testnet USDC on the testnet DEX, and runs a full orbit with a missed payment:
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
# keep instance + code alive (rent is not paid in-call to keep user txs cheap).
# After that, the payout timer (/api/crank) extends them whenever under ~7 days remain.
stellar contract extend --id <ID> --ledgers-to-extend 1000000 --durability persistent --source me --network testnet
ORBIT_CONTRACT_ID=<ID> npm run bindings   # then set NEXT_PUBLIC_ORBIT_CONTRACT_ID
```

### Payout timer
`/api/crank` sends any payout the contract says is due (everyone paid, or the deadline passed), so rounds move on even if nobody presses the button. It simulates first and only submits what the contract accepts, and `payout` needs no one's signature, so the sponsor key only pays fees. It also extends the contract's TTL when it runs low. It runs every 10 minutes from GitHub Actions (`.github/workflows/payout-timer.yml`) and daily from Vercel cron. Set `CRON_SECRET` to require `Authorization: Bearer <secret>`. Check it on testnet with `CRANK_URL=http://localhost:3000/api/crank npx tsx scripts/crank-check.ts`.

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
| Soroban contract: orbits, position-priced deposits, IOUs, strikes, payouts, refunds, reputation | **Implemented & verified on testnet** |
| Real Circle testnet USDC transfers | **Implemented & verified** |
| Passkey smart wallets (smart-account-kit, OZ stellar-accounts v0.8) | **Implemented & verified** in Chromium with virtual authenticators. Also tested by hand on a real iPhone (Safari) and a real Android phone |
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
