# orbit

Orbit lets a savings group (an ajo, esusu, adashe, tanda or chit fund) run on a Soroban contract instead of trusting one person to hold the money. Everyone pays the same amount each round, and each round one member gets the whole payout, in the order they joined. It's built for groups whose members live in different countries. It uses Stellar because USDC is native there, fees are small enough for the app to pay them, and passkey smart wallets let people sign in with Face ID instead of a seed phrase.

> Stellar testnet only. All money is Circle's testnet USDC, not real money.

- Live app: https://orbit-blue-psi.vercel.app
- Live check of the contract's books: https://orbit-blue-psi.vercel.app/proof
- Contract: [`CCZSBF3BZLNF4WGSIGN2TVLOTWLTE3R44DAV3A5SDQBGJ7HR5KOSREOU`](https://stellar.expert/explorer/testnet/contract/CCZSBF3BZLNF4WGSIGN2TVLOTWLTE3R44DAV3A5SDQBGJ7HR5KOSREOU)

The README has three parts: [what it does](#what-it-does), [who it is for](#who-it-is-for) and [how to run it](#how-to-run-it). Where to find evidence for each judging category:

| Category | Where to look |
|---|---|
| Working product | [key features](#key-features) (each with a way to verify it), [testing and verification](#testing-and-verification), the live app |
| Innovation | [innovation](#innovation), [how it works](#how-it-works) |
| Market fit | [the problem](#the-problem), [the users](#the-users), [market opportunity](#market-opportunity) |
| Code quality | [technical architecture](#technical-architecture), [smart contract design](#smart-contract-design), [setup](#setup-and-local-development), [security and limitations](#security-and-limitations) |

## what it does

### the solution

Orbit puts the money and the rules in a contract. No member or organiser holds the money at any point.

What a member does in the app:

1. **Sign up.** Create a passkey wallet with Face ID or a fingerprint. No seed phrase, no XLM. On testnet, tap "Add test USDC" to get 25 test USDC from the faucet.
2. **Create an orbit**, or open an invite link from someone who did. The creator picks the name, the amount, 3 to 10 members and the round length.
3. **Join.** The app shows the rules and how much deposit you'll lock based on your place in line. Joining locks that deposit in the contract.
4. **Pay each round** with one tap and a passkey prompt. The app shows who has paid and who hasn't, read live from the contract.
5. **Get paid** when it's your turn. The payout goes straight to your wallet.
6. **Track activity.** Every payment, payout and deposit return is listed with a link to the transaction on Stellar Expert.
7. **Finish.** After the last round, the orbit closes and unused deposits come back.

Amounts show in your own currency (US dollar, naira, peso, euro and others) using fixed display rates. The money itself always moves in USDC.

### how it works

#### lifecycle

```
Forming ──start──▶ Active ──last payout──▶ Completed ──close──▶ Closed
   │
   └──creator closes before start──▶ Cancelled
```

1. **Creation.** `create_circle` sets the amount (at least 1 USDC), seat count (3 to 10) and round length. The creator is member #1.
2. **Joining.** Members join in order, and payout order is join order. Each member locks a deposit based on their position: the member at position r of n locks (n − 1 − r) payments. The first in line locks the most, and the last locks nothing. Deposits are sized for the seat count when you join and trimmed down when the orbit starts. Before the start, any member except the creator can `leave` and get their deposit back, and that seat is removed.
3. **Start.** The creator calls `start` once there are at least 3 members. Round 0 opens with a deadline of now plus one round length.
4. **Paying.** Each member calls `contribute` once per round, before the deadline. Late payments and payments for the wrong round are rejected.
5. **Payout.** Anyone can call `payout`. If everyone has paid, it pays out right away. If the deadline has passed and someone hasn't paid, it pays out anyway and each person who missed gets a strike. What happens to the missing payment depends on where that person is in line:
   - **They already had their payout.** Their deposit covers it. The deposit always holds one payment for each round they have left.
   - **They're still waiting for their payout.** The missing payment becomes an IOU to this round's recipient. When the debtor's own payout comes, the IOU is taken out of it and sent to the person they owe.
   - **They're this round's recipient.** They just get one payment less.
6. **No pause.** An orbit always runs to the end. The `Defaulted` status still exists in the enum, but no code path reaches it.
7. **Completion.** After the last payout, anyone can call `close_circle`. It returns unused deposits and adds a completed circle to every member's record.

#### what the contract enforces

- Money only moves by contract rules. No one, including the creator, can take funds out.
- Payout order is fixed by join order.
- Each member pays once per round, only before the deadline.
- Deposits are locked and can only be used to cover that member's missed payments.
- IOUs are repaid from the debtor's payout, automatically.
- Strikes and payment history are recorded on-chain.

The adversarial tests in `contracts/orbit/src/audit.rs` run 200 randomized orbits with random misses, frozen accounts and seat counts. In all of them, a member who paid every round ended exactly even, a member who missed never ended ahead, every orbit completed, and the contract ended holding nothing.

#### what it doesn't enforce, and what depends on people or other systems

- **Someone has to call `payout`.** The app does it when a member presses the button, and a payout timer (`/api/crank`) calls it from GitHub Actions. It's scheduled every 10 minutes, but GitHub delays or skips scheduled runs, and the first two came about 5 hours apart. If both stopped, a round would wait until someone called it.
- **It doesn't stop people missing payments.** If someone misses before their payout, the recipient that round gets less now and is paid back later from the debtor's payout. That's a delay for the recipient, not a guarantee they're paid on time.
- **It can't make a group fair to begin with.** Who joins, and in what order, is up to the people involved.
- **It depends on USDC.** If Circle froze a member's account, a transfer to them would fail. The contract keeps that money for them to `claim` later.
- **Names, invite links and currency display are off-chain.** See [smart contract design](#smart-contract-design).

### why stellar

| What Orbit uses | How it's used | What the user gets |
|---|---|---|
| Soroban contract | One contract holds every orbit's money and rules (`contracts/orbit/src/lib.rs`) | No organiser holds the money. Anyone can check the rules and balances |
| On-chain state | Orbits, members, rounds, deposits, IOUs and reputation are contract storage | Members see the same live picture, read straight from the contract |
| USDC (Circle, via its Stellar Asset Contract) | All payments, deposits and payouts | A dollar stablecoin that works the same in every country |
| Passkey smart wallets | smart-account-kit 0.11.1 with OpenZeppelin stellar-accounts v0.8. Each user gets a contract wallet signed by WebAuthn | Sign in with Face ID or a fingerprint. No seed phrase |
| Fee sponsorship | Orbit's own `/api/relay` pays transaction fees for Orbit calls, wallet setup and sending USDC out | Users never need XLM |
| Contract events | The app reads them with RPC `getEvents` for the activity list | Every entry links to a real transaction |

The fees matter here. A savings group might make dozens of small transactions a month, and Stellar's fees are small enough that the app can pay them for everyone.

### key features

| Feature | What it does | Status | How to verify |
|---|---|---|---|
| Savings orbit contract | Create, join, leave, start, pay, payout, close, claim | Implemented and verified | `npm run contract:test`; the [proof](#testnet-transactions) transactions |
| Deposits based on place in line | First in line locks the most, last locks nothing | Implemented and verified | `join` row in the proof table: Raj, last in line, locks nothing |
| IOUs for missed payments | A miss before your payout is repaid from your payout | Implemented and verified | Proof table, rows 5 and 6 |
| Passkey wallets | Sign up and sign with Face ID or a fingerprint | Implemented and verified | Sign up on the live app. Tested in Chromium with virtual authenticators, and by hand on a real iPhone (Safari) and a real Android phone |
| Backup passkey and recovery | Add a second passkey and recover on a new device | Implemented and verified | `npm run recovery-e2e` |
| Fee sponsorship | Users never hold XLM | Implemented and verified | Every browser-run transaction in the proof table was paid by the relay |
| Live books check | Checks that every orbit's `held` adds up to the contract's USDC balance | Implemented and verified | https://orbit-blue-psi.vercel.app/proof |
| Payout timer | Sends due payouts on a schedule (best effort, can be hours late) and keeps the contract's storage alive | Implemented and verified | `scripts/crank-check.ts` (see [testing](#testing-and-verification)) |
| Test USDC faucet | 25 test USDC per request | Implemented and verified | "Add test USDC" on the live app |
| On-chain reputation | Circles joined and completed, rounds on time, strikes | Implemented and verified | `get_reputation`; shown on Profile. Nothing uses it to gate joining yet |
| Activity history | Payments and payouts with explorer links | Implemented, not independently verified | Activity screen. Limited to about 7 days of RPC events |
| Collect money that couldn't be delivered | Holds a payout for a frozen account to `claim` later | Implemented, not independently verified on testnet | Covered by contract tests. Can't be triggered on testnet because passkey wallets can't be frozen there |
| Local currency display | Shows amounts in your currency | Implemented | Daily rates from open.er-api.com via `/api/fx`, with fixed fallback rates in `app/src/lib/fx.ts`. Display only |
| Send USDC | Send your USDC to any Stellar address, fee paid | Implemented and verified | `/send`. Tested on testnet to an Orbit wallet ([74025c…](https://stellar.expert/explorer/testnet/tx/74025ca7b26f97178ee7da837c8a8facc450e98a93651c9ede19b5dfb3423eeb)) and to an outside G wallet ([49beea…](https://stellar.expert/explorer/testnet/tx/49beea70ea6d67a40cfbfbcbee107bd23727dd5aae5abfce20ecd51e762db6b5)). A G wallet without a USDC trustline is refused with no money moved. The relay refuses other tokens, other methods, G-account senders and transfers not signed by the sender |
| Install as an app | Add to home screen on iPhone and Android | Implemented, not independently verified | Prompt on the home screen on mobile |
| Local cash in and out (anchors) | Turn local money into USDC and back | Planned | Not started |

### innovation

Putting a savings circle on a blockchain isn't new. What's different in Orbit is how it handles the two ways circles actually fail.

**1. Deposits sized by place in line.** The simple options are to trust members, or to ask everyone for the same deposit. A flat deposit is either too small to cover the people paid first, or more than the people near the end need to lock. In Orbit the deposit equals what you could still walk away owing. The member at position r of n locks (n − 1 − r) payments. The first person, who gets paid first and could run off with the most, locks the most. The last person, who can't run off with anyone's money, locks nothing. That keeps the total locked as small as it can be while still covering everyone who has already been paid.

**2. IOUs instead of pausing.** If someone misses before their own payout, the orbit doesn't stop. The missing payment becomes an IOU that comes out of the debtor's payout later. So the orbit always finishes, and over 200 randomized test orbits, someone who missed never ended ahead.

**3. No organiser.** No one, including the creator, can take money out or change the order once it starts. There's no admin key.

**4. Usable without knowing crypto.** Passkey wallets, sponsored fees and amounts in your own currency mean a member never sees a seed phrase or needs XLM.

**5. Anyone can check the books.** The `/proof` page reads the contract live and checks every orbit's balance against the contract's real USDC balance.

Compared with how groups run today:

| | Traditional (organiser + bank transfers) | Orbit |
|---|---|---|
| Who holds the money | The organiser | The contract |
| Proof of payment | Screenshots, the organiser's list | On-chain, visible to every member |
| Member stops after their payout | The group absorbs the loss or chases them | Their deposit covers it |
| Member misses before their payout | Organiser decides | IOU, repaid from their payout |
| Cross-border payments | Remittance fees each round | USDC, fees paid by the app |
| Organiser disappears | Money can be lost | Not possible, no one holds it |

### technical architecture

```mermaid
flowchart LR
  subgraph Browser["Next.js app (mobile-first)"]
    UI[Screens: home / create / circle / activity / profile]
    Kit[smart-account-kit 0.11.1<br/>WebAuthn passkey]
    Bind[orbit-client<br/>generated bindings]
  end
  subgraph Server["Next.js server routes"]
    Relay["/api/relay<br/>fee sponsor (Orbit calls, wallet deploys, USDC sends from passkey wallets)"]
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

| Part | What it is | Where |
|---|---|---|
| Frontend | Next.js 16 App Router, React 19, Tailwind 4. Client components | `app/src/app`, `app/src/components` |
| Contract client | TypeScript bindings generated by `stellar contract bindings typescript` | `packages/orbit-client` |
| Wallet layer | smart-account-kit: passkey wallet creation, signing, backup passkeys | `app/src/lib/wallet.tsx` |
| Fee relay | Server route that pays fees. It only accepts Orbit method calls, wallet deploys from the kit's shared deployer, signer changes a wallet authorises on itself, and USDC transfers out of a passkey wallet that the wallet itself signs. It rejects source-account auth, so it can never be made to sign for money | `app/src/app/api/relay/route.ts` |
| Faucet | Server route that sends 25 test USDC from a treasury account | `app/src/app/api/faucet/route.ts` |
| Payout timer | Server route that calls due payouts and extends contract TTL | `app/src/app/api/crank/route.ts` |
| Contract | Soroban, soroban-sdk 30.1 | `contracts/orbit/src/lib.rs` |
| External services | Soroban RPC and Horizon (testnet), Circle testnet USDC, Vercel hosting, GitHub Actions | |

How a payment moves through the system:

1. The app builds a `contribute` call with the generated client and simulates it.
2. The member approves it with their passkey. The kit signs the auth entry for their smart wallet.
3. The app sends the signed call and auth to `/api/relay`.
4. The relay checks the call is allowed, wraps it in a transaction, pays the fee and submits it.
5. The contract calls `require_auth` on the member. Their wallet checks the passkey signature through the WebAuthn verifier contract.
6. The contract moves the USDC and records the payment.
7. The app waits for confirmation, then re-reads the orbit from the contract before it shows success.

Reads are simulations, so they're free and need no signature.

### smart contract design

All logic is in `contracts/orbit/src/lib.rs`. Unit tests are in `test.rs`, adversarial tests in `audit.rs`.

#### responsibilities

One contract holds every orbit. It holds the USDC, enforces the rules, and keeps a reputation record per address that every orbit shares. I put every orbit in one contract so that reputation updates are internal storage writes, with no cross-contract auth calls and no list of "approved orbit contracts" to manage. The downside is that a bug would affect every orbit at once. I kept the contract small and non-upgradeable to limit that.

The token is fixed at deploy (`__constructor(token)`). If orbits could use any token, someone could pad their "circles completed" count with a worthless one.

#### functions

| Function | Who can call | What it does |
|---|---|---|
| `create_circle(creator, name, term, amount, max_members, round_secs) → id` | creator | at least 1 USDC; the creator joins at #1 and locks (max_members − 1) payments |
| `join(circle_id, member)` | member | only before start; no duplicates; not full; locks (max_members − 1 − position) payments |
| `leave(circle_id, member)` | member | only before start, not the creator; deposit returned, later members move up, seat removed |
| `start(circle_id, caller)` | creator | at least 3 members; opens round 0 with deadline = now + round length |
| `contribute(circle_id, member, round)` | member | current round only, before the deadline, once |
| `payout(circle_id) → Status` | anyone | if everyone paid, pays out. After the deadline: strikes, deposits cover misses by people already paid, IOUs for misses by people still waiting. Also repays the recipient's own IOUs from their payout |
| `close_circle(circle_id, caller) → Status` | anyone (only the creator before start) | after the last round: refunds deposits and adds a completed circle to everyone's record. Before start: cancels the orbit |
| `claim(circle_id, member) → amount` | member | collects money a payout or refund couldn't deliver |
| `get_circle`, `get_member`, `get_round`, `get_reputation`, `circle_count`, `token` | anyone (read) | |

#### storage

Persistent storage, keyed per orbit so orbits can't touch each other's data:

- `Circle(id)`: amount, seats, members in payout order, current round, deadline, status, and `held` (the USDC this orbit holds)
- `Member(id, address)`: position, locked deposit, strikes, rounds on time, whether paid out, IOU debt, money owed to them
- `Round(id, n)`: who paid, who was covered by a deposit, the payout amount
- `Reputation(address)`: circles joined, circles completed, rounds on time, strikes (shared by all orbits)

Every write extends the entry's TTL. The contract instance and code are extended by the payout timer when they get under about 7 days, so user transactions don't pay that rent.

#### authorization

- Member actions (`join`, `leave`, `contribute`, `claim`) call `require_auth` on the member.
- `create_circle` requires the creator. `start`, and cancelling before start, require the creator.
- `payout`, and `close_circle` after the last round, need no auth. They only do what the rules allow, so anyone (including the payout timer) can call them.
- There's no admin key, no upgrade function and no way for anyone to withdraw another member's money.

#### state transitions

`Forming → Active → Completed → Closed`, or `Forming → Cancelled`. Each change emits an event: `circle_created`, `member_joined`, `circle_started`, `contributed`, `collateral_used`, `deferred`, `repaid`, `payout`, `refund`, `owed`, `claimed`, `member_left`, `circle_closed`.

#### error handling and arithmetic

- Errors are a typed enum, codes 1 to 20. Code 19 is no longer used but kept so the numbers don't shift.
- The app turns each error into a plain sentence that says whether money moved (`app/src/lib/orbit.ts`, `explainError`).
- All arithmetic goes through checked `add`, `sub` and `inc` helpers that fail on overflow.
- Every orbit tracks `held`. Tests assert `held == token balance`, and no code path moves more than an orbit's own `held`.

#### on-chain and off-chain

| On-chain | Off-chain |
|---|---|
| USDC balances and transfers | Orbit and member names (on your device and in the invite link) |
| Orbits, members, payout order, rounds | Currency conversion for display (daily rates from open.er-api.com) |
| Deposits, IOUs, strikes, reputation | Finding orbits (the app scans the newest 40) |
| Events for every change | Fee payment and the payout timer (server routes) |

No names, phone numbers or emails are written on-chain.

#### security assumptions

- Circle's USDC contract behaves like a standard Stellar asset.
- Ledger timestamps are accurate enough for deadlines.
- smart-account-kit and the WebAuthn verifier correctly check passkey signatures. The kit is unaudited (its README says so).
- Someone calls `payout` after each deadline.

### security and limitations

#### confirmed

- **No audit.** I did a self-review, written up in [SECURITY_AUDIT.md](SECURITY_AUDIT.md). It isn't an independent audit.
- **smart-account-kit is unaudited** integration software, according to its own README.
- **Testnet only.** It hasn't been deployed or tested on mainnet, and shouldn't hold real money yet.
- **Rate limits are in memory.** The faucet and relay limits reset per server instance. That's fine for testnet, but they need a shared store (like KV or Redis) before relying on them.
- **Activity history** only goes back as far as the RPC keeps events, about 7 days.
- **Names are per device.** Other members show as short addresses until you name them.
- **Finding orbits** scans the newest 40. At scale this needs an indexer.
- **Currency rates come from an outside API.** I couldn't find a testnet FX oracle with NGN, MXN, INR and PHP pairs, so `/api/fx` reads daily rates from open.er-api.com (cached for an hour). If it fails, or a rate is far off, the app uses fixed fallback rates and says so on Profile. Rates are for display only. Money always moves as USDC.

#### how specific risks are handled

- **Wallet recovery.** If you lose your only passkey, you lose the wallet and the money in it. Orbit has no master key. You can add a backup passkey from Profile and recover on a new device with it and a recovery code. See [SECURITY_AUDIT.md](SECURITY_AUDIT.md#f-10-passkey-loss-and-account-recovery-medium-mitigated).
- **Missed payments.** Handled by deposits and IOUs as described in [how it works](#how-it-works). The recipient of a round with a miss gets less at first and is repaid later, not on time.
- **Payout disputes.** There's no dispute process. The contract's rules are final.
- **Fund access.** Money can only leave through payouts, refunds, deposit returns and `claim`. If a transfer to a member fails (for example a frozen account), the contract holds it for them to claim.
- **Payout liveness.** Payouts need someone to call `payout`. The payout timer is scheduled every 10 minutes, but GitHub runs it late: the first two scheduled runs were about 5 hours apart. Any member can press the button in the meantime. Production needs a dependable scheduler.

#### still needs investigation

- An independent audit of the contract and the relay.
- How the payout timer behaves with many active orbits. It checks every orbit, 25 at a time, so a very large number would need an indexer to stay within the 60 second limit.
- Behaviour on mainnet with real USDC, fees and anchors.

### project status and future work

#### done

- The contract with every function listed above, deployed on testnet
- Passkey wallets, backup passkeys and recovery
- Sponsored fees, the test USDC faucet, the payout timer
- The full app: sign up, create, join, leave, pay, payout, close, activity, profile, the `/proof` page
- Local currency display with daily rates
- Install-as-app support on mobile
- CI with contract tests, typecheck, lint, unit tests and a build

#### not started

These are ideas, not features:

- Local cash in and out through a Stellar anchor
- A smaller-deposit option for people early in line
- Letting groups use reputation to decide who can join
- An indexer for history and finding orbits
- Earning yield on locked deposits (for example through Blend)
- Cross-chain USDC (CCTP)
- An independent audit before any mainnet use

### links and resources

| | |
|---|---|
| Live app | https://orbit-blue-psi.vercel.app |
| Live books check | https://orbit-blue-psi.vercel.app/proof |
| Source code | https://github.com/lawrxxx/orbit |
| Orbit contract (testnet) | [`CCZSBF3BZLNF4WGSIGN2TVLOTWLTE3R44DAV3A5SDQBGJ7HR5KOSREOU`](https://stellar.expert/explorer/testnet/contract/CCZSBF3BZLNF4WGSIGN2TVLOTWLTE3R44DAV3A5SDQBGJ7HR5KOSREOU) |
| USDC (Circle testnet, SAC) | [`CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`](https://stellar.expert/explorer/testnet/contract/CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA) (issuer `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`) |
| Testnet transactions | [testing and verification](#testnet-transactions) |
| Security self-review | [SECURITY_AUDIT.md](SECURITY_AUDIT.md) |
| Notes for contributors and AI agents | [AGENTS.md](AGENTS.md), [DESIGN.md](DESIGN.md), [COPY_GUIDE.md](COPY_GUIDE.md) |
| smart-account-kit | https://www.npmjs.com/package/smart-account-kit (its package.json points to github.com/stellar/smart-account-kit) |

### repository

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

## who it is for

### the problem

Rotating savings groups are simple. A group agrees on an amount, everyone pays it each round, and one member takes the total. People run them under many names: *ajo*, *esusu* and *adashe* in Nigeria, *tanda* in Mexico, *chit fund* in India, *hui* in China, *paluwagan* in the Philippines, *susu* in the Caribbean, *tontine* in West and Central Africa.

The hard part is running them:

- **Tracking payments.** Usually one organiser keeps a list, or a WhatsApp thread, of who has paid this round. Members have to take the organiser's word for it.
- **Coordinating payouts.** The organiser collects everything and sends it on. If they're late, sick or away, the payout waits.
- **Verifying payments.** A screenshot of a bank transfer is the usual proof. Nobody but the organiser can see the full picture.
- **Members in different places.** When some members live abroad, every payment is a remittance, with its own fees and delays, often into one person's account.
- **Trust.** Groups break down in two common ways: someone who got paid early stops paying, or the organiser holding the money disappears. Both depend on trusting people, and the group has little recourse when that fails.

### the users

The main user is someone who already saves in one of these groups, especially a group with members in more than one country. A family ajo with people in Lagos, Houston and London is the kind of group I had in mind.

There are two roles:

- **Members** want to pay their share easily from wherever they are, see who has paid, and be sure the payout reaches whoever's turn it is.
- **Organisers** (in Orbit, the person who creates the orbit) want to stop being the person who holds everyone's money and chases late payers.

Orbit is not a lending or investment product. It doesn't find strangers to save with. It's for groups that already exist and already trust each other enough to start, but would rather not depend on one person.

I don't have user research or real users to point to yet. This is a testnet build.

### market opportunity

The first users are people already in a savings group, especially family or friend groups split across countries. They already know how circles work, so Orbit doesn't have to teach the idea, only a safer way to run it.

Why the problem exists:

- Savings circles are one of the most common informal ways people save. Economists call them ROSCAs, and they've been documented across Africa, Asia and the Americas for decades ([Ardener 1964, *The Comparative Study of Rotating Credit Associations*, JRAI](https://doi.org/10.2307/2844382); [Besley, Coate & Loury 1994, *Rotating Savings and Credit Associations, Credit Markets and Efficiency*, Review of Economic Studies](https://doi.org/10.2307/2297915)).
- 1.4 billion adults are still unbanked, and many of them save informally ([World Bank Global Findex 2021](https://www.worldbank.org/en/publication/globalfindex)).
- Sending money abroad is expensive. The global average cost of sending $200 is still around 6%, above the 3% UN target ([World Bank Remittance Prices Worldwide](https://remittanceprices.worldbank.org/)). Members of a group who live abroad pay that every round.

Why current options fall short: the usual setup (one organiser, bank transfers, a group chat) works on trust alone. Keeping better records helps with tracking, but someone still holds the money.

What's still in the way, honestly:

- **Getting money in and out.** Members need USDC. Orbit doesn't connect to a local on-ramp or off-ramp (a Stellar anchor) yet.
- **The first person's deposit.** In a 10-person orbit at $200, the first in line locks $1,800. That's fair given they're paid first, but it's a lot of money up front.
- **Trusting code.** People who trust each other may still not trust a contract, especially without an audit.
- **No dispute process.** The contract follows its rules. There's no human to appeal to.
- **No users yet.** I haven't tested this with a real savings group.

## how to run it

### for judges: 5 minutes

1. Open https://orbit-blue-psi.vercel.app. Sign up with a passkey, tap "Add test USDC" and start an orbit with the "2 min (demo)" round length. Open the invite link in a second browser profile to join as someone else.
2. Open https://orbit-blue-psi.vercel.app/proof. It reads the contract live and checks that the USDC every orbit says it holds adds up to the contract's real balance.
3. Run it locally: `npm install && npm run demo`. That creates and funds a testnet treasury key, writes `app/.env.local`, then builds and starts the app on http://localhost:3000.
4. Run the tests: `npm run contract:test` (33 tests) and `npm run e2e` (a full orbit on testnet with a missed payment, about 2 minutes).

### setup and local development

#### prerequisites

- Node 22+
- Rust with `rustup target add wasm32v1-none`
- [stellar-cli 30.x](https://developers.stellar.org/docs/tools/cli/install-cli) (only for building or deploying the contract)

#### install

```bash
git clone https://github.com/lawrxxx/orbit && cd orbit
npm install            # installs the workspaces and builds the generated contract client
```

#### run the app

Quickest: `npm run demo`. It does the steps below in one go.

By hand:

```bash
npm run fund                              # creates & funds the treasury (faucet + fee sponsor)
cp .env.example app/.env.local            # then paste scripts/.keys/treasury.secret into TREASURY_SECRET
npm run build && npm start -w app         # http://localhost:3000
```

Passkeys work on `localhost` and over HTTPS. To act as several members, use separate browser profiles or devices, or *Onboarding → Advanced → test key*.

#### environment variables

From [`.env.example`](.env.example):

| Variable | Required | What it's for |
|---|---|---|
| `TREASURY_SECRET` | yes | Server-only testnet key. Funds the faucet and pays relay fees |
| `SPONSOR_SECRET` | no | Separate fee key for the relay. Defaults to `TREASURY_SECRET` |
| `CRON_SECRET` | no | If set, `/api/crank` requires `Authorization: Bearer <secret>` |
| `NEXT_PUBLIC_ORBIT_CONTRACT_ID`, `NEXT_PUBLIC_RPC_URL`, `NEXT_PUBLIC_HORIZON_URL`, `NEXT_PUBLIC_USDC_SAC`, `NEXT_PUBLIC_ACCOUNT_WASM_HASH`, `NEXT_PUBLIC_WEBAUTHN_VERIFIER`, `NEXT_PUBLIC_RELAYER_URL` | no | Public settings. All have testnet defaults in `app/src/lib/config.ts` |

Secret keys are never prefixed `NEXT_PUBLIC_`, so they never reach the browser. Keys made by the scripts live in `scripts/.keys/`, which is gitignored.

#### build the contract

```bash
npm run contract:build   # stellar contract build
```

#### deploy the contract yourself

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

#### payout timer

`/api/crank` sends any payout the contract says is due, so rounds move on even if nobody presses the button. It simulates each payout first and only submits the ones the contract accepts. `payout` needs no signature, so the sponsor key only pays fees. It also extends the contract's TTL when it runs low. It's scheduled every 10 minutes on GitHub Actions, which in practice can run hours late, (`.github/workflows/payout-timer.yml`) and once a day from Vercel cron.

#### deploy the app

The app is deployed at https://orbit-blue-psi.vercel.app, with `TREASURY_SECRET` set for production and preview. To deploy your own:

```bash
npx vercel link              # root directory: app, framework: Next.js
npx vercel env add TREASURY_SECRET production   # and preview
npx vercel --prod
```

Set the Vercel project's root directory to `app`. `app/vercel.json` already runs the install at the repo root, so the `orbit-client` workspace gets built.

### testing and verification

#### automated tests

| Command | What it runs | Last result |
|---|---|---|
| `npm run contract:test` | 33 contract tests: 14 unit tests (`test.rs`) and 19 adversarial tests (`audit.rs`), including 200 randomized orbits. Covers the happy path, misses, IOUs, deposit trimming, double payout, duplicate, late and wrong-round payments, auth, refunds, isolation between orbits, and reputation | 33 passed, 0 failed |
| `npm run typecheck -w app` | TypeScript, no emit | clean |
| `npm run lint -w app` | ESLint (eslint-config-next) | 0 errors, 19 warnings (mostly `any` where the code reads Stellar XDR) |
| `npm run test -w app` | vitest | 2 passed (currency formatting only) |

CI (`.github/workflows/ci.yml`) runs the contract tests, typecheck, lint, vitest and a production build on every push.

#### tests against the real testnet

These send real transactions on Stellar testnet. They need network access and testnet funds, so CI doesn't run them.

| Command | What it does | Last result |
|---|---|---|
| `npm run e2e` | Three G-accounts run a full orbit with real USDC. One misses before his payout, his IOU is repaid from his payout, everyone ends at net 0 | passed |
| `BASE=http://localhost:3000 npm run ui-e2e` | Playwright drives the app with four virtual passkey wallets: join, leave, pay, a missed payment, payouts, close. About 5 minutes | passed, locally and against the live site |
| `npm run recovery-e2e` | Adds a backup passkey and recovers the wallet on a fresh browser | passed |
| `CRANK_URL=http://localhost:3000/api/crank npx tsx scripts/crank-check.ts` | Makes an orbit where someone misses, waits for the deadline, calls the payout timer, and checks the contract moved to the next round | passed |

For the browser tests, install Playwright first:

```bash
npm i -D playwright && npx playwright install chromium
```

#### testnet transactions

I checked every transaction below on Horizon, and all of them are marked successful.

Script run (`npm run e2e`, G-accounts, 1 USDC rounds). Raj misses round 1 before his payout, and his IOU to Ada is repaid from his own payout in round 3:

| Step | Transaction |
|---|---|
| `create_circle` (Ada is first of 3, locks 2 USDC) | [`afafb300…`](https://stellar.expert/explorer/testnet/tx/afafb3006be03c40edea614c4a9e331b8a9793883a6619557867e80b020d7dc6) |
| `join` (Raj, last in line, locks nothing) | [`35687880…`](https://stellar.expert/explorer/testnet/tx/356878803f55071b77cbbb423b8a48349d3d41615ed1cd5fe28c7bc87340c352) |
| `start` | [`c82a1884…`](https://stellar.expert/explorer/testnet/tx/c82a188478ed788195bfafab00162eb5100c19108a4d42eae7022b3ee0a7f6c5) |
| `contribute` (real USDC) | [`8ff18178…`](https://stellar.expert/explorer/testnet/tx/8ff18178eb831bcadc2dacaf7d46eb9894a8c0cb20bb765e65df69189ada3343) |
| `payout` after the deadline: Raj's miss becomes a 1 USDC IOU to Ada, strike recorded | [`a71ab131…`](https://stellar.expert/explorer/testnet/tx/a71ab1317d67b7c0a91d55426e675cbe35de961e731c5d46deec63c3747f7308) |
| `payout` round 3: Raj receives 2, Ada gets her 1 back | [`635240fa…`](https://stellar.expert/explorer/testnet/tx/635240fa593d8ec07ffe2909ea88ab1a7f2e97b26d556792399f3b0e957213e2) |
| `close_circle`: unused deposits returned, everyone ends at net 0, contract holds 0 | [`80e81057…`](https://stellar.expert/explorer/testnet/tx/80e81057eb9294bc7282d6b5be0722d93f2cca0de3fe841e186c2bac07c73183) |

Browser run (`scripts/ui-e2e.cjs`, four passkey wallets, every transaction fee-sponsored):

| Step | Transaction |
|---|---|
| Kofi joins, then leaves before start (deposit back, seat removed) | [`3a2e272c…`](https://stellar.expert/explorer/testnet/tx/3a2e272c09c3a79b1767d8565b6925ee7e752868435a28ff9aa665b9d5b7d948), [`b76651aa…`](https://stellar.expert/explorer/testnet/tx/b76651aac900c8cadc4e4a71a5a569f8a5eb520177ed1287d3f3e109b30dd30f) |
| start | [`f7e23b36…`](https://stellar.expert/explorer/testnet/tx/f7e23b367f7f4a9e35c0334c2ab7dffdd35c4f3d00ea7f036f592ff853d563e5) |
| passkey payment | [`3f69f7ae…`](https://stellar.expert/explorer/testnet/tx/3f69f7aef54bbb1761d5b8e449593fb62a4cc3d8b5eef4ee8ecbaf9d3205f2f1) |
| payout after the deadline; Raj's miss becomes an IOU | [`bb641e0a…`](https://stellar.expert/explorer/testnet/tx/bb641e0aa8a0d666d39a37d73e6ceb1f7cc350da031d98f3e46adacd5ae80902) |
| last payout; IOU repaid from Raj's payout | [`b73f07e7…`](https://stellar.expert/explorer/testnet/tx/b73f07e73129df5e0180e8ca3ef53550827888ed6c3f5feba1671dc65466fb62) |
| close and return deposits | [`2e82b75a…`](https://stellar.expert/explorer/testnet/tx/2e82b75abb2be117699c8b5580750f5994ef241e6f26838e46e7ad9cfa5aa90d) |

Run against the live site on Dec 21 with four passkey wallets: a miss turned into an IOU ([`aef04e99…`](https://stellar.expert/explorer/testnet/tx/aef04e990c6a5fb09ba0a6206c75667b6dad2aff2553d4c28a33bb50a403c32b)) and close ([`ee366288…`](https://stellar.expert/explorer/testnet/tx/ee366288037e4a1115e25321e06ac1ff1104a07d4e7b13b126d83b07fef80774)).

#### testing limitations

- Frontend unit tests are thin: 2 vitest tests. The app is mainly tested end to end through the browser tests above.
- Real-device passkey testing was done by hand, not automated.
- The "collect" path for frozen accounts is only covered by contract tests.
- The testnet tests depend on testnet services being up.
- Tests passing doesn't make the contract secure. There's been no independent audit.
