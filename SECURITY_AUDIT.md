# Orbit security, financial and product risk review

Date: 2026-12-20. Scope: `contracts/orbit` (Soroban), `app` (Next.js, passkey wallets, `/api/relay`, `/api/faucet`), and `scripts`. Network: Stellar **testnet only**. Nothing here was deployed to mainnet and no real customer funds were used.

**This is not a professional audit and not a guarantee of security.** It is an adversarial self-review: I tried to break the contract and app, fixed what I could, and wrote tests for each fix. Passing tests show that the listed scenarios behave as described. They do not show that no other bugs exist. Before mainnet, Orbit needs an independent audit by a firm that specialises in Soroban, and legal advice in each country where it operates.

Contract reviewed and deployed: [`CCZSBF3BZLNF4WGSIGN2TVLOTWLTE3R44DAV3A5SDQBGJ7HR5KOSREOU`](https://stellar.expert/explorer/testnet/contract/CCZSBF3BZLNF4WGSIGN2TVLOTWLTE3R44DAV3A5SDQBGJ7HR5KOSREOU). The previous contract (`CCJGM7YE…`) has the vulnerabilities marked "fixed" below and is no longer used by the app.

## How to reproduce

```bash
npm run contract:test   # 33 tests: 14 unit + 19 adversarial (contracts/orbit/src/audit.rs)
npm run e2e             # real testnet flow with G-accounts
npm run ui-e2e          # real testnet flow with passkey wallets in Chromium
```

All three passed on 2026-12-20 against the contract above. Every adversarial test checks two invariants after each step: the contract's `held` counter equals its real USDC balance, and the total USDC across members and contract never changes (nothing is created or destroyed).

## Summary

| ID | Severity | Finding | Status | Test |
|---|---|---|---|---|
| F-01 | **Critical** | Early recipient takes the payout and stops paying; a 1-payment deposit left later members to absorb the loss | **Fixed by redesign**: deposits priced by payout position plus IOUs; nobody who pays can lose | `f01_early_recipient_who_stops_paying_takes_nothing`, `randomized_accounting_invariants` |
| F-02 | **High** | A payout or refund to a frozen or unusable account reverted, locking every member's money in the orbit forever | **Fixed** | `f02_frozen_recipient_cannot_lock_the_orbit`, `f02_frozen_member_cannot_block_refunds` |
| F-03 | **High** | Late payout call shrank the next round's payment window to seconds, forcing defaults | **Fixed** | `f03_late_payout_still_gives_a_full_round` |
| F-04 | **Medium** | Members of an orbit that never starts had no way to get their deposit back; only the creator could cancel | **Fixed** | `f04_member_can_leave_before_start` |
| F-05 | **Low** | 1-stroop orbits accepted: near-free reputation farming | **Fixed** (1 USDC minimum) | `f05_parameter_bounds` |
| F-06 | **Medium** | Recipient who missed their own round spent a deposit payment on themselves, so "full protection" could still pause | **Fixed** (found by the randomized test) | `recipient_missing_own_round_gets_one_less`, `randomized_accounting_invariants` |
| F-07 | **Medium** | Orbit name was stored on-chain in plain text | **Fixed in app** | `ui-e2e` checks the name arrives through the invite link |
| F-08 | Medium | A paused (`Defaulted`) orbit stops for everyone; there is no way to skip the defaulter and continue | **Fixed by redesign**: there is no paused state any more | `nobody_pays_still_completes_with_no_loss`, `randomized_accounting_invariants` |
| F-09 | Medium | Persistent storage TTL is 14 days; a round can last up to 90 days | Open, operational | none (see below) |
| F-10 | Medium | Lost passkey means a lost wallet | **Mitigated**: backup passkey recovery built; guardian recovery not built | `npm run recovery-e2e` (testnet) |
| F-11 | Low | Test-key mode keeps a testnet secret key in `localStorage` | Open, testnet only | none |
| F-12 | Low | Relay rate limit is per server instance and in memory | Open | none |

Confirmed means I reproduced it with a test against the old contract code before fixing it (F-01 to F-05), or a test failed on the new code before the fix (F-06). Those exploit scripts were scratch work and aren't in the repo. The same scenarios now run as tests of the fixed behaviour. Theoretical means it follows from the design or environment but I did not exploit it.

## Confirmed vulnerabilities

### F-01 Early recipient default (Critical, fixed by redesign)

- **Component:** contract deposit model (`join_inner`, `start`, `payout`).
- **Scenario:** In a 10-person orbit with a deposit of one payment (the original rule), the member in position 1 receives 10 payments in round 1, then stops paying. Their deposit covers round 2. In round 3 there is no deposit left, so payouts pause and members still waiting lose what they paid in.
- **First fix (replaced):** the creator chose a deposit of 1 to n − 1 payments. Only the largest removed the loss; smaller ones left the last member able to lose (n − 1) payments.
- **Current fix:** with n members and payment A:
  - The member at position r locks (n − 1 − r)·A, exactly the number of rounds left after their payout. Sized at join from the seat count and trimmed at `start` to the real size.
  - A miss **after** your payout is paid from your deposit. It always has enough, because it holds one payment per remaining round.
  - A miss **before** your payout becomes an IOU (`debt`, `creditors`) to that round's recipient. It's paid from your own payout, which is always large enough: every earlier member paid or was covered, so the pot holds at least r·A, and you can't owe more than r payments.
  - A recipient who misses their own round receives one payment less.
  - Result: the orbit never pauses, a member who pays every round ends exactly even, and a member who misses ends at 0 or below. `randomized_accounting_invariants` checks this over 200 random orbits with random misses, frozen accounts and seat counts, plus `held == balance` and token conservation after every step.
- **Trade-offs:**
  - The first members lock more up front: for 10 members, the first locks 9 payments. Total locked across everyone is n(n−1)/2 payments, half of what "full protection for all" needed.
  - Members still waiting get IOU'd money later, not on their own payout day. They don't lose it, but they wait.
  - `leave` closes the seat (`max_members` drops by one) so every deposit stays correctly priced. Someone could join and leave repeatedly to shrink an orbit. Nobody loses money, but the creator may need to make a new orbit.
  - A member whose payout account is frozen still has their payout held as `owed` and can `claim` it later (F-02).

### F-02 Frozen recipient locks the orbit (High, fixed)

- **Component:** contract `pay_out`, `payout`, `close_circle`.
- **Scenario:** The USDC issuer can freeze an account (`AUTH_REVOCABLE`), and a member can remove their trustline or close a wallet. A transfer to that account then fails.
- **Reproduction (old contract):** freezing the round's recipient made `payout` revert every time, and `close_circle` also reverted on the frozen member's refund. All members' money stayed in the contract with no exit.
- **Fix:** payouts and refunds use `try_transfer`. On failure the amount stays in the contract, is recorded as `owed` on that member, and an `owed` event is emitted. The orbit carries on. The member calls `claim` later, which pays exactly once (`NothingOwed` after). `held` still equals the real balance throughout.
- **Residual risk:** money owed to a permanently frozen account stays in the contract. Nobody else can take it, which is the intended outcome.

### F-03 Deadline squeeze (High, fixed)

- **Component:** contract `payout` (next-deadline calculation).
- **Scenario:** The next deadline was `old deadline + round length`. If nobody triggered the payout until just before that time, the next round had a few seconds to pay, so every member defaulted and lost deposit.
- **Reproduction (old contract):** a payout sent `2 × round − 1s` late left a **1-second** window.
- **Fix:** next deadline = max(old deadline + round, now + round). On-time payouts keep the schedule (`on_time_payout_keeps_schedule`).

### F-04 Stuck in a forming orbit (Medium, fixed)

- **Scenario:** Members deposit when they join. If the creator never starts or cancels, the deposit was stuck.
- **Fix:** `leave(circle_id, member)` while the orbit is forming. The deposit is returned, later members move up a place, and `circles_joined` is reduced. The creator can't leave (they cancel instead). Leaving after start fails.
- **Residual risk:** a forming orbit has no expiry. If the creator disappears, members must leave one by one.

### F-05 Dust orbits (Low, fixed)

- **Scenario:** an orbit with a 1-stroop payment cost almost nothing and still wrote "completed" to every member's public reputation.
- **Fix:** minimum payment of 1 USDC (`MIN_AMOUNT`). Reputation can still be farmed by people willing to lock real money with each other. Reputation counts are facts about past orbits, not proof of trustworthiness, and the UI shows raw counts only.

### F-06 Recipient missing their own round (Medium, fixed)

- **Found by:** `randomized_accounting_invariants`, after the other fixes.
- **Scenario:** a member who had already used their deposit then missed the round in which they were the recipient. Their missing payment would only have gone back to them, but the contract still demanded deposit for it, found none and paused the orbit for everyone.
- **Fix:** the recipient's own missed payment is taken off their payout instead. It is still recorded as a missed payment on their record.

### F-07 Orbit name on-chain (Medium, fixed in app)

- **Scenario:** the create form sent the group name ("Family savings", "Rent for Mum") to the contract, where anyone can read it forever.
- **Fix:** the app now always sends the generic name `Orbit`. The real name stays in the creator's browser and travels to invitees in the invite link's `#fragment`, which browsers never send to a server. The contract still accepts a name field, because removing it would break the published interface. A third-party client could still write a real name.

## Attack matrix

Each row was tested against the deployed contract's code. "Blocked" means the call fails and nothing moves.

| Attack | Result | Test |
|---|---|---|
| Contribute without the member's signature | Blocked (`require_auth`) | `contribute_without_auth_fails`, `every_money_action_requires_the_members_signature` |
| Outsider contributes, claims or leaves | Blocked (`NotMember`) | `outsider_cannot_contribute`, `outsider_cannot_claim` |
| Pay the same round twice | Blocked | `no_double_contribution_or_wrong_round`, `payout_rules` |
| Pay a future round | Blocked | `payout_rules` |
| Pay after the deadline | Blocked; deposit covers instead | `payout_rules` |
| Payout before everyone paid and before the deadline | Blocked (`NotFunded`) | `payout_rules` |
| Payout twice for one round | Blocked | `no_double_payout`, `payout_rules` |
| Payout to the wrong person | Not possible; recipient is fixed by join order | `payout_order_is_join_order`, `payout_rules` |
| Payout after the orbit completed or closed | Blocked | `completed_orbit_cannot_pay_out_again` |
| Close twice, or refund twice | Blocked | `cannot_close_active_or_twice` |
| Non-creator starts or cancels | Blocked (`NotCreator`) | `start_and_cancel_are_creator_only` |
| Deposit counted twice | Not possible; each miss subtracts once and `held == balance` holds after every step | `miss_after_payout_consumes_deposit_and_records_strike`, `randomized_accounting_invariants` |
| Several members miss the same round | Paid-out members' deposits used once; waiting members get IOUs | `several_members_miss_in_same_round` |
| Overflow on amount × members or deposit | Blocked (`Overflow`, checked maths) | `f05_parameter_bounds` |
| Frozen recipient or member | Orbit continues; money held as `owed` | `f02_*` |
| Deadline manipulation by delaying payout | Next round always gets a full window | `f03_late_payout_still_gives_a_full_round` |
| Reentrancy | Not reachable. The only external call is to the USDC Stellar Asset Contract fixed at deploy, which doesn't call back. State is written before transfers. | none needed |
| Repeated or replayed transactions | Soroban auth entries carry a nonce and expiry; a replayed contribution hits `AlreadyContributed` | `no_double_contribution_or_wrong_round` |

## Other risks (theoretical or operational)

### F-08 A pause stops everyone (Medium, fixed by redesign)

The old contract moved to `Defaulted` when a miss couldn't be covered, which stopped the orbit for everyone. With position-priced deposits and IOUs (F-01) every miss is covered or deferred, so that state can't be reached. The `Defaulted` status value is kept only so old numbering stays stable.

### F-09 Storage expiry (Medium, open)

Orbit data is in Soroban persistent storage, extended by 14 days when touched. A 90-day round with no activity could let entries expire. Expired persistent entries are archived, not deleted, and can be restored with a `RestoreFootprint` transaction, so money isn't lost, but calls fail until someone restores them. **Mitigation for production:** a keeper job that extends TTL for active orbits, or capping round length at the TTL.

### F-10 Passkey loss and account recovery (Medium, mitigated)

Each passkey wallet starts as a smart account with **one** passkey signer. If that passkey is lost, the wallet and anything in it are lost. Orbit has no admin key and can't recover it, which is deliberate.

**Built: backup passkey** (Profile → Backup passkey, and Sign in → "Use your backup passkey").

- **How it works:** the user creates a second passkey, ideally on another device or a security key. The wallet gets a new `Default` context rule whose only signer is that passkey. The main passkey approves the change.
- **Why a separate rule:** in this account contract, a rule with no policies needs *all* its signers. Adding the backup to the main rule would have made both passkeys required for every payment. In separate rules, either passkey signs alone.
- **Recovery code:** the app shows a recovery code to copy or download. It holds only public data: the wallet address, the backup's rule id, credential id and public key, and the wallet's creation record (all readable on-chain).
- **What a new device needs:** the code and the backup passkey. The smart-account kit then:
  - asks for a fresh signature from the backup passkey;
  - re-verifies the wallet's creation on-chain;
  - checks that the backup is a live signer on that rule.
- **What a stolen code can do:** nothing without the passkey.
- **Removing it:** either passkey can remove the backup (`remove_context_rule`). After removal, recovery with it fails.
- **Sponsored fees:** the relay pays fees for `add_context_rule` and `remove_context_rule` only:
  - on contracts running the approved wallet WASM;
  - only when every auth entry belongs to that same wallet.
  
  It refuses `execute`, `upgrade` and any other wallet call.
- **Tested on testnet:** `scripts/recovery-e2e.cjs` runs this with virtual authenticators:
  - device A adds a backup;
  - device B has *only* the backup and empty storage. It recovers the same wallet and signs a real `create_circle` that locks USDC;
  - device A's main passkey still signs alone;
  - device A removes the backup, and recovery with it then fails.
  
  Transactions: add [`97b75eea…`](https://stellar.expert/explorer/testnet/tx/97b75eea160dd3769af9005ec831c8cf5959f2ad2f056b4d3cc0a528c7a931d4), backup signs [`ea037fea…`](https://stellar.expert/explorer/testnet/tx/ea037fea65118707fdd21472d442ecb6638ef452a0e42cd460ffeb0819ba39da), main signs [`153fa109…`](https://stellar.expert/explorer/testnet/tx/153fa10969dbf1adde5d502b3ed2dd3e003b4f550a6e9eaa3a7ae4bab57466eb), remove [`d4f5e430…`](https://stellar.expert/explorer/testnet/tx/d4f5e4307e0b8beb595a1591f006da4a6f4277f942af4fb46960be1d62367072).

**Limits:**
- **The code is required.** If the user loses both the device and the recovery code, the backup passkey alone can't find the wallet in this version.
- **A backup is a full key.** It can do anything the main passkey can, including removing the main passkey. Users must guard it the same way.
- **Only the signup device can add a backup.** It needs the wallet's creation record, which lives in that browser's storage. A device that signed in later shows an error instead.
- **Dropped backups are allowed.** Browser passkey managers may let a user cancel creation or save the backup on the same device. Nothing stops that, and it gives no protection. The UI asks for a different device.
- **Not built: guardian recovery.** In this design, trusted people approve a new signer after a delay, and the existing passkey can cancel during the delay. It needs a custom policy contract and its own audit.

### F-11 Test-key mode (Low, testnet only)

The "test key" sign-in creates an ordinary Stellar key and keeps its secret in `localStorage`. Any script running on the page (for example through an XSS bug or a malicious browser extension) could read it. This mode exists for testnet demos and must be removed or replaced with passkeys before mainnet.

### F-12 Sponsor and relay abuse (Low, open)

`/api/relay` pays network fees. It only accepts calls to the Orbit contract's own methods, smart-wallet deploys for the approved wallet code, signer changes a wallet authorises on itself, and USDC `transfer` where the sender is an approved passkey wallet that alone signs it. Never source-account auth. Sending USDC widens what the sponsor pays for: anyone with a passkey wallet can now make the sponsor pay for transfers of their own USDC. It can't move anyone else's money, because the wallet's own signature is checked on-chain. It simulates every transaction and refuses fees over 5 XLM. The rate limit (30 per minute per IP) is kept in memory, so it resets per serverless instance and IPs can be rotated. Someone could drain the sponsor account's testnet XLM by sending many valid, cheap transactions. **Production mitigation:** a shared rate-limit store, per-wallet quotas and a sponsor balance alert.

### Settlement asset risks

- **Depeg:** orbits settle in USDC. If USDC loses its peg, every balance in the contract loses value with it. Orbit can't protect against this.
- **Issuer controls:** the issuer can freeze accounts and, for assets with clawback enabled, take funds back. F-02 makes a freeze affect only the frozen member. A clawback from the contract's own balance would break `held == balance`; that would need an issuer action against the contract address. Testnet USDC here is a test asset with a test issuer, not Circle's.
- **Display rates:** local currency figures use daily rates from open.er-api.com, with fixed fallback rates if that fails. A rate far from the fallback is ignored. They are estimates and can be a day out of date. All money moves in USDC. The create screen shows the USDC deposit next to the estimate; other screens show the estimate only, which should be reviewed before mainnet.

### Network and RPC failures

- The app only says a payment worked after the transaction is confirmed and the orbit's state is read again from the contract.
- If the RPC times out, the message says the result can't be confirmed and asks the user to check Receipts before trying again. A retried contribution can't be charged twice because the contract rejects a second payment for the same round.
- Payment history comes from RPC events, which are only kept for about 7 days. Older history needs an indexer.

### Upgrade risk

The contract has **no admin and no upgrade function**. That removes the risk of an operator changing the rules or taking funds, but also means bugs can't be patched in place. Fixes ship as a new contract; existing orbits stay on the old one until they close. Older testnet contracts still hold the F-01 to F-05 and F-08 behaviour.

## Privacy: what is public

Everything a Soroban contract stores or emits is public and permanent. Anyone can read it on explorers such as stellar.expert.

| Data | Where | Public? |
|---|---|---|
| Wallet addresses of every member, creator, and payout order | contract storage and events | **Yes** |
| Payment amount, deposit size, round length, deadlines | contract storage | **Yes** |
| Who paid, who missed, who was covered, when | events and round storage | **Yes** |
| Reputation counts per address (joined, completed, on time, missed) | contract storage | **Yes** |
| USDC balances of each wallet | Stellar ledger | **Yes** |
| Orbit name | creator's browser and the invite link fragment | No (on-chain name is always `Orbit` from this app) |
| Display names you give other members | your browser only | No |
| Your country and display currency | your browser only | No |
| Name, phone number, email | not collected | Not stored anywhere |

Because addresses are public, anyone who learns which address is yours can see every orbit you joined and every payment you missed. Users should know this before joining.

## Regulatory and product questions

These are open questions, not legal conclusions. They need advice from a lawyer in each country where Orbit would operate.

- **Custody:** the contract holds members' USDC between payments. Does running the app that drives this contract count as custody or safekeeping of customer funds?
- **Money transmission and payments licensing:** the app moves value between people, sometimes across borders. Whether non-custodial software is in scope differs by jurisdiction.
- **KYC and AML:** there is no identity check. Rotating groups could be used to move money between people who never meet. What screening would be required, and by whom?
- **Consumer protection:** members can lose value through a USDC depeg, frozen accounts, or waiting on IOUs. Disclosures, cooling-off periods and complaint handling may be required.
- **Savings and credit rules:** a rotating group is effectively interest-free lending from late members to early ones. Some countries regulate this as credit or as a savings scheme. Many recognise traditional groups (tontines, susus, chit funds); India's Chit Funds Act is one example of a specific law.
- **Stablecoin rules:** the status of USDC differs by country, including restrictions on using it for payments.
- **Data protection:** public on-chain records can't be deleted. This conflicts with deletion rights in laws like GDPR if an address is linked to a person.
- **Tax:** payouts and missed payments may have tax effects for members.

## What the tests don't cover

- Real issuer freezes on testnet (the issuer isn't ours). F-02 is proven in the Soroban test environment only.
- `leave` and `claim` through the passkey UI on testnet. The contract functions are tested, the relay allows them and the app type-checks, but the full UI path wasn't run on testnet in this review.
- Browser security (XSS, supply chain of npm dependencies), the Vercel hosting setup and the faucet route beyond reading their code.
- Formal verification, fuzzing at scale, or economic attacks involving many colluding members beyond the randomized test.
