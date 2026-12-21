# orbit

Orbit is a savings circle on Stellar. A group agrees on an amount, everyone pays it each round, and each round one member gets the payout. It keeps going until everyone has had a turn.

People run these circles all over the world under different names: *ajo* and *esusu* in Nigeria, *tanda* in Mexico, *chit fund* in India, *hui* in China, *paluwagan* in the Philippines, *susu* in the Caribbean, *tontine* in West and Central Africa. Orbit is one app for all of them.

A Soroban contract holds the money, enforces the payout order and records who paid. Members sign in with a passkey (Face ID or fingerprint). They never need XLM, and they see amounts in their own currency.

> Stellar testnet only. The money is Circle's test USDC, not real money.

## who it's for

Anyone who already saves in a rotating group (ajo, esusu, tanda, chit fund, susu, paluwagan) and has people in it who live in different countries.

That's common. Families spread out, but the ajo keeps going. Usually one person collects everyone's money by bank transfer or remittance, pays fees each time, and hands it on. Everyone has to trust that person, and everyone has to trust that whoever gets paid early keeps paying after.

Orbit takes that person out. The money sits in a contract, everyone pays in USDC from wherever they are, and the payout goes straight to whoever's turn it is. If you get paid early, part of your deposit stays locked until the orbit ends, so taking the money and leaving doesn't work.

You don't need to know anything about crypto to use it. You sign in with your phone's Face ID or fingerprint, you never need XLM, and amounts show in your own currency.

It's not a lending or investment app. It's the same savings group, run so nobody has to hold the money.

## for judges: 5 minutes

1. Use it live at https://orbit-blue-psi.vercel.app. Sign up with a passkey, tap "Add test USDC" and start an orbit. Open the invite link in a second browser profile to join as someone else. Pick the "2 min (demo)" round length if you want to watch a deadline pass.
2. Check the books at https://orbit-blue-psi.vercel.app/proof. It reads the contract live and checks that what every orbit says it holds adds up to the contract's real USDC balance.
3. Run it yourself with `npm install && npm run demo`. That one command creates a testnet treasury key, funds it, writes `app/.env.local`, then builds and starts the app on http://localhost:3000.
4. You don't have to press anything to move rounds along. A payout timer (`/api/crank`) runs every 10 minutes and sends any payout the contract says is due. See [payout timer](#payout-timer).
5. Run the tests: `npm run contract:test` (33 tests, including 200 randomized orbits) and `npm run e2e` (a full orbit on testnet with a missed payment, about 2 minutes).

### what's real and what isn't

| | |
|---|---|
| Money | Circle's testnet USDC, moved by a Soroban contract on testnet. No mocks and no fake balances. |
| Fees | Paid by Orbit's own relay (`/api/relay`), which only signs Orbit calls and wallet setup. Users never hold XLM. |
| Passkeys | Real WebAuthn smart wallets (smart-account-kit). Tested in Chromium with virtual authenticators, and by hand on a real iPhone (Safari) and a real Android phone. |
| Local currency | Fixed display rates, labelled as estimates. Money always moves in USDC. |
| Names | Orbit and member names stay on your device and in invite links. Nothing personal goes on-chain. |
| "Collect" | If a payout can't reach a frozen account, the contract holds the money for that member to collect later. Contract tests cover this. You can't trigger it on testnet, because passkey wallets can't be frozen there. |
| Security | A self-review, not an audit. See [SECURITY_AUDIT.md](SECURITY_AUDIT.md). |

| | |
|---|---|
| Live app | https://orbit-blue-psi.vercel.app. On Dec 21 I ran the full browser flow against the live site with four passkey wallets: join, leave, a miss turned into an IOU ([`aef04e99…`](https://stellar.expert/explorer/testnet/tx/aef04e990c6a5fb09ba0a6206c75667b6dad2aff2553d4c28a33bb50a403c32b)) and close ([`ee366288…`](https://stellar.expert/explorer/testnet/tx/ee366288037e4a1115e25321e06ac1ff1104a07d4e7b13b126d83b07fef80774)). Live check of the books: [/proof](https://orbit-blue-psi.vercel.app/proof) |
| Orbit contract (testnet) | [`CCZSBF3BZLNF4WGSIGN2TVLOTWLTE3R44DAV3A5SDQBGJ7HR5KOSREOU`](https://stellar.expert/explorer/testnet/contract/CCZSBF3BZLNF4WGSIGN2TVLOTWLTE3R44DAV3A5SDQBGJ7HR5KOSREOU) |
| USDC (Circle testnet, SAC) | [`CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`](https://stellar.expert/explorer/testnet/contract/CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA) (issuer `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`) |

## how it works

1. **Create.** Pick a name, the word your family uses for it, the amount in USDC, 3 to 10 members and the round length. The creator is member #1.
2. **Join.** Open the invite link, read the rules and join. You get paid in the order you joined. Joining locks a deposit based on your place in line: the member at position r of n locks (n − 1 − r) payments. So the first in line locks the most and the last locks nothing. Deposits are sized for the number of seats when you join, then trimmed when the orbit starts. You can leave and get your deposit back until the orbit starts. Leaving removes that seat.
3. **Pay.** Each round every member pays the same amount before the deadline. The app shows who has paid, who hasn't and what's still missing.
4. **Payout.** Once everyone has paid, anyone can send the payout to that round's recipient. After the deadline, anyone can send it anyway, and every member who didn't pay gets a strike on their on-chain record. What happens to their missing payment depends on where they are in line:
   - if they've already had their payout, their deposit covers it. The deposit always has enough, one payment for each round left.
   - if they're still waiting, the missing payment becomes an IOU to this round's recipient. It comes out of the debtor's own payout later and is sent automatically.
   - if they're the recipient, they just get one payment less.
5. **It never pauses.** Every orbit runs to the end. There's no "defaulted" state.
6. **Finish.** Once everyone has had a turn, `close_circle` returns unused deposits and adds one to "circles completed" on every member's record.

What this guarantees, checked over 200 randomized orbits with random misses, frozen accounts and seat counts in `contracts/orbit/src/audit.rs`:

- a member who pays every round ends exactly even
- a member who misses never ends ahead
- every orbit completes
- the contract ends holding nothing

Someone who stops paying can't come out ahead. The most they can do is stop and get their own money back late. The trade-off is that people early in line lock more up front. See [SECURITY_AUDIT.md](SECURITY_AUDIT.md).

### reputation that follows you

Every address has one public record (`get_reputation`) shared by all orbits: circles joined, circles completed, rounds paid on time and strikes. Only the contract writes it, as part of its own state changes. Each update is tied to something that can only happen once (a payment flag, a deposit being used, a close), so nothing gets counted twice. The app shows the raw counts, not a score.

Right now nothing uses the record to decide who can join. It's there for members to look at before they join an orbit with someone.

## architecture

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
    Crank["/api/crank<br/>payout timer + TTL"]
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
  Crank -- "payout (no auth)" --> Orbit
  Orbit -- "require_auth(member)" --> Wallet
  Wallet -- "__check_auth" --> Verifier
  Orbit -- transfer --> USDC
  Faucet -- transfer --> USDC
  UI -- "simulate reads, getEvents" --> Orbit
```

The flow for a write: the app builds the contract call, the member approves it with their passkey, and the signed call goes to `/api/relay`. The relay wraps it in a transaction, pays the fee and submits it. The contract checks the member's signature through their smart wallet. Reads are simulations, so they're free.

**Why one contract with many circle ids.** Reputation has to be shared across orbits, and only trusted code should write it. With every orbit in one contract, a reputation update is just an internal storage write. There are no cross-contract auth calls and no list of "approved orbit contracts" to keep up to date. Orbits are kept apart by storage key (`Circle(id)`, `Member(id, addr)`, `Round(id, n)`), and each one tracks the tokens it holds in `held`. Tests assert `held == token balance`, and no code path moves more than an orbit's own `held`. The downside is that a bug would affect every orbit at once. I accepted that for a hackathon, and kept the contract small and non-upgradeable to limit it.

**Why the token is fixed at deploy.** If orbits could use any token, someone could pad their "circles completed" count with a worthless token. Fixing it to USDC keeps the record meaningful.

### contract interface

| Function | Who | What |
|---|---|---|
| `create_circle(creator, name, term, amount, max_members, round_secs) → id` | creator | at least 1 USDC; the creator joins at #1 and locks (max_members − 1) payments |
| `join(circle_id, member)` | member | only before start; no duplicates; not full; locks (max_members − 1 − position) payments |
| `start(circle_id, caller)` | creator | at least 3 members; opens round 0 with deadline = now + round length |
| `contribute(circle_id, member, round)` | member | current round only, before the deadline, once |
| `payout(circle_id) → Status` | anyone | if everyone paid, pays out. After the deadline: strikes, deposits cover misses by people already paid, IOUs for misses by people still waiting. Also repays the recipient's own IOUs from their payout |
| `close_circle(circle_id, caller) → Status` | anyone (only the creator before start) | after the last round: refunds deposits and adds a completed circle to everyone's record. Before start: cancels the orbit |
| `leave(circle_id, member)` | member | only before start, not the creator; deposit returned, later members move up, seat removed |
| `claim(circle_id, member) → amount` | member | collects money a payout or refund couldn't deliver (for example to a frozen account) |
| `get_circle`, `get_member`, `get_round`, `get_reputation`, `circle_count`, `token` | read | |

Events: `circle_created`, `member_joined`, `circle_started`, `contributed`, `collateral_used`, `deferred`, `repaid`, `payout`, `refund`, `owed`, `claimed`, `member_left`, `circle_closed`.

Errors are typed (`Error` enum, codes 1 to 20; 19 is no longer used but kept so the numbers don't shift). The app turns each one into a plain sentence that also says whether any money moved.

### backup passkey

If you lose your passkey, you lose your wallet, and Orbit has no master key to get it back. So members can add a backup passkey from Profile. It goes into its own rule on the smart wallet, which means either passkey can sign on its own. The app gives you a recovery code. It only holds public data. On a new device, "Use your backup passkey" plus the code brings the wallet back, after the kit checks everything on-chain. `npm run recovery-e2e` tests this on testnet. Details and limits are in [SECURITY_AUDIT.md](SECURITY_AUDIT.md#f-10-passkey-loss-and-account-recovery-medium-mitigated).

## proof: real testnet transactions

Script run (`npm run e2e`, G-accounts, 1 USDC rounds, orbit #1 on the current contract). Raj misses round 1 before his payout, and his IOU to Ada is repaid from his own payout in round 3:

| Step | Transaction |
|---|---|
| `create_circle` (Ada is first of 3, locks 2 USDC) | [`afafb300…`](https://stellar.expert/explorer/testnet/tx/afafb3006be03c40edea614c4a9e331b8a9793883a6619557867e80b020d7dc6) |
| `join` (Raj, last in line, locks nothing) | [`35687880…`](https://stellar.expert/explorer/testnet/tx/356878803f55071b77cbbb423b8a48349d3d41615ed1cd5fe28c7bc87340c352) |
| `start` | [`c82a1884…`](https://stellar.expert/explorer/testnet/tx/c82a188478ed788195bfafab00162eb5100c19108a4d42eae7022b3ee0a7f6c5) |
| `contribute` (real USDC) | [`8ff18178…`](https://stellar.expert/explorer/testnet/tx/8ff18178eb831bcadc2dacaf7d46eb9894a8c0cb20bb765e65df69189ada3343) |
| `payout` after the deadline: Raj's miss becomes a 1 USDC IOU to Ada, strike recorded | [`a71ab131…`](https://stellar.expert/explorer/testnet/tx/a71ab1317d67b7c0a91d55426e675cbe35de961e731c5d46deec63c3747f7308) |
| `payout` round 3: Raj receives 2, Ada gets her 1 back | [`635240fa…`](https://stellar.expert/explorer/testnet/tx/635240fa593d8ec07ffe2909ea88ab1a7f2e97b26d556792399f3b0e957213e2) |
| `close_circle`: unused deposits returned, everyone ends at net 0, contract holds 0 | [`80e81057…`](https://stellar.expert/explorer/testnet/tx/80e81057eb9294bc7282d6b5be0722d93f2cca0de3fe841e186c2bac07c73183) |

Browser run (`scripts/ui-e2e.cjs`: four passkey wallets, every transaction fee-sponsored):

| Step | Transaction |
|---|---|
| Kofi joins, then leaves before start (deposit back, seat removed) | [`3a2e272c…`](https://stellar.expert/explorer/testnet/tx/3a2e272c09c3a79b1767d8565b6925ee7e752868435a28ff9aa665b9d5b7d948), [`b76651aa…`](https://stellar.expert/explorer/testnet/tx/b76651aac900c8cadc4e4a71a5a569f8a5eb520177ed1287d3f3e109b30dd30f) |
| start | [`f7e23b36…`](https://stellar.expert/explorer/testnet/tx/f7e23b367f7f4a9e35c0334c2ab7dffdd35c4f3d00ea7f036f592ff853d563e5) |
| passkey payment | [`3f69f7ae…`](https://stellar.expert/explorer/testnet/tx/3f69f7aef54bbb1761d5b8e449593fb62a4cc3d8b5eef4ee8ecbaf9d3205f2f1) |
| payout after the deadline; Raj's miss becomes an IOU | [`bb641e0a…`](https://stellar.expert/explorer/testnet/tx/bb641e0aa8a0d666d39a37d73e6ceb1f7cc350da031d98f3e46adacd5ae80902) |
| last payout; IOU repaid from Raj's payout | [`b73f07e7…`](https://stellar.expert/explorer/testnet/tx/b73f07e73129df5e0180e8ca3ef53550827888ed6c3f5feba1671dc65466fb62) |
| close and return deposits | [`2e82b75a…`](https://stellar.expert/explorer/testnet/tx/2e82b75abb2be117699c8b5580750f5994ef241e6f26838e46e7ad9cfa5aa90d) |

## how to run

You need Node 22+, Rust (with `rustup target add wasm32v1-none`) and [stellar-cli 30.x](https://developers.stellar.org/docs/tools/cli/install-cli).

```bash
git clone https://github.com/lawrxxx/orbit && cd orbit
npm install            # installs the workspaces and builds the generated contract client
```

The quickest way to a running app is `npm run demo` (see [for judges](#for-judges-5-minutes)). The steps below do the same thing by hand.

### run the app

```bash
npm run fund                              # creates & funds the treasury (faucet + fee sponsor)
cp .env.example app/.env.local            # then paste scripts/.keys/treasury.secret into TREASURY_SECRET
npm run build && npm start -w app         # http://localhost:3000
```

Passkeys work on `localhost` and over HTTPS. To act as several members, use separate browser profiles or devices, or *Onboarding → Advanced → test key*.

### run the tests

Contract tests:

```bash
npm run contract:test  # 33 tests (14 unit + 19 adversarial, incl. 200 randomized orbits): happy path, misses, IOUs, deposit trimming, double payout,
                       # duplicate/late/wrong-round contributions, auth, refunds, isolation, reputation
```

App checks (the same ones CI runs, plus the contract tests above):

```bash
npm run typecheck -w app
npm run lint -w app
npm run test -w app       # vitest
```

A real testnet flow with no browser. It creates and funds keys in `scripts/.keys/`, swaps XLM for Circle testnet USDC on the testnet DEX, and runs a full orbit with a missed payment:

```bash
npm run e2e
```

Browser end-to-end test with virtual passkeys:

```bash
npm i -D playwright && npx playwright install chromium
BASE=http://localhost:3000 npm run ui-e2e   # ~5 min (waits out a 2-minute round)
```

`npm run recovery-e2e` tests the backup passkey flow the same way.

### environment variables

See [`.env.example`](.env.example). Only `TREASURY_SECRET` (server-only) is required. It funds the faucet and pays relay fees. `SPONSOR_SECRET` is optional and lets the relay use a separate fee key. Every public value has a testnet default in `app/src/lib/config.ts`.

### deploy the contract yourself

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

### payout timer

`/api/crank` sends any payout the contract says is due (everyone paid, or the deadline passed), so rounds move on even if nobody presses the button. It simulates each payout first and only submits the ones the contract accepts. `payout` needs no one's signature, so the sponsor key only pays fees. The timer also extends the contract's TTL when it runs low, so the contract doesn't get archived.

It runs every 10 minutes from GitHub Actions (`.github/workflows/payout-timer.yml`) and once a day from Vercel cron. Set `CRON_SECRET` to require `Authorization: Bearer <secret>`. To check it on testnet:

```bash
CRANK_URL=http://localhost:3000/api/crank npx tsx scripts/crank-check.ts
```

### deployment

The app is deployed at https://orbit-blue-psi.vercel.app, with `TREASURY_SECRET` set for production and preview. To deploy your own:

```bash
npx vercel link              # root directory: app, framework: Next.js
npx vercel env add TREASURY_SECRET production   # and preview
npx vercel --prod
```

Set the Vercel project's root directory to `app`. `app/vercel.json` already runs the install at the repo root, so the `orbit-client` workspace gets built.

The faucet and relay rate limits live in memory on each server instance. That's fine for a testnet demo. Before relying on them, move them to a shared store like KV or Redis.

## status: what's done, mocked or missing

| Area | Status |
|---|---|
| Soroban contract: orbits, position-based deposits, IOUs, strikes, payouts, refunds, reputation | Done and verified on testnet |
| Real Circle testnet USDC transfers | Done and verified |
| Passkey smart wallets (smart-account-kit, OZ stellar-accounts v0.8) | Done. Verified in Chromium with virtual authenticators, and tested by hand on a real iPhone (Safari) and a real Android phone |
| Fee sponsorship (users hold 0 XLM) | Done and verified, through Orbit's own `/api/relay`. SDF's public relayer can't be used here: it only allows its own origin and `execute` calls |
| Payout timer and TTL keep-alive (`/api/crank`) | Done and verified on testnet with `scripts/crank-check.ts` |
| Test USDC faucet | Done (server treasury, 25 USDC per request, in-memory rate limit). Testnet only |
| Local currency | Fixed rates, labelled "static reference rates (not live)" with a date. I couldn't find a testnet FX oracle with NGN/MXN/INR/PHP pairs |
| Transaction history | Real, from Soroban RPC contract events, each linking to Stellar Expert. Only goes back as far as the RPC keeps events (about 7 days) |
| Member names | Stored only on your device (an address book per device). Names never go on-chain, so other members show as short addresses until you label them |
| Finding orbits | Scans the newest 40 orbits with `get_circle`. At scale this needs an indexer |
| "Advanced → test key" | An ed25519 key stored in the browser that pays its own testnet fees (not sponsored). Only there to make testing with several accounts easier |
| Vercel deployment | Live and verified at https://orbit-blue-psi.vercel.app |
| Audits | None. smart-account-kit is unaudited integration software (per its README) |
| Stretch: W-address slots, Blend yield, CCTP | Not started |

## why this matters

- Savings circles are one of the most common informal ways people save. Economists call them ROSCAs, and they've been documented across Africa, Asia and the Americas for decades ([Ardener 1964, *The Comparative Study of Rotating Credit Associations*, JRAI](https://doi.org/10.2307/2844382); [Besley, Coate & Loury 1994, *Rotating Savings and Credit Associations, Credit Markets and Efficiency*, Review of Economic Studies](https://doi.org/10.2307/2297915)).
- 1.4 billion adults are still unbanked, and many of them save informally ([World Bank Global Findex 2021](https://www.worldbank.org/en/publication/globalfindex)).
- Sending money home is expensive. The global average cost of sending $200 is still around 6%, above the 3% UN target ([World Bank Remittance Prices Worldwide](https://remittanceprices.worldbank.org/)). Members of a family *tanda* or *ajo* who live abroad pay that every round.
- Circles fail because of trust. They collapse when someone paid early stops paying, or when the organiser holding the cash disappears. Orbit swaps the organiser for a contract, sets the deposits and payout order up front, and keeps each member's record across orbits.

## why stellar

- USDC is issued natively on the network, so there's no bridged token in the middle.
- Transactions settle in about 5 seconds, and fees are small enough that a sponsor can pay them for users.
- Passkey smart accounts mean people sign in with Face ID instead of a seed phrase.
- Stellar anchors already handle local cash in and out in many of the countries these circles come from. Orbit doesn't connect to an anchor yet; that's the obvious next step for real money.

## repository

```
orbit/
├── contracts/orbit       Soroban contract (lib.rs), tests (test.rs), adversarial tests (audit.rs)
├── packages/orbit-client generated TS bindings
├── app/                  Next.js app (+ /api/relay, /api/faucet, /api/crank)
├── scripts/              e2e.ts, ui-e2e.cjs, recovery-e2e.cjs, crank-check.ts, demo.ts, fund-treasury.ts
├── docs/                 demo voice-over script
├── .github/workflows     ci.yml, payout-timer.yml
├── PLAN.md  AGENTS.md  DESIGN.md  COPY_GUIDE.md  SECURITY_AUDIT.md  README.md  .env.example  package.json
```
