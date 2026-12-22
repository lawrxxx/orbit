# Orbit: demo video and pitch kit

Everything below is based on what the repo and the live app actually do. Every
transaction shown is real, on Stellar testnet, with Circle's test USDC.

What's real and can be shown:
passkey sign-up, sponsored fees, the test USDC faucet, create, invite, join,
start, pay, payout after a deadline, a missed payment turning into an IOU, the
IOU repaid from the debtor's payout, close with deposits returned, receipts
linking to Stellar Expert, the /proof page, the payout timer.

What isn't real and must not be implied:
real money (it's test USDC), real-time exchange rates (they're daily rates, display only),
cash in or out through a bank or anchor (not built), users (none yet), an audit
(there isn't one).

---

## 1. demo video script (2:00)

Ada starts the orbit. Lupe and Raj join from other browsers off camera. The
round length is "2 min (demo)", so the real recording runs longer than 2
minutes. The waits are cut, and the video says so on screen.

| Time | Say |
|---|---|
| 0:00 | "My family saves the way millions of families do. Everyone puts in the same amount each month, and each month one person takes it all. We call it an ajo. In Mexico it's a tanda. In India, a chit fund." |
| 0:08 | "But someone has to hold the money and keep the list. And the two ways it breaks are always the same: someone gets paid early and stops paying, or the person holding the money disappears." |
| 0:15 | "Orbit runs the same group on Stellar. The money sits in a contract, not with a person, and the rules are the same for everyone." |
| 0:22 | "Ada signs up with a passkey. Face ID, no seed phrase, and she never needs XLM. Orbit pays the fees." |
| 0:30 | "She adds test USDC. It shows in her own currency, but it moves as USDC." |
| 0:35 | "She starts an orbit for three cousins in three countries. Five USDC a round." |
| 0:42 | "Ada's first in line, so she locks a deposit for the rounds after her turn. Raj is last, so he locks nothing. Your deposit matches what you could still owe after you've been paid." |
| 0:55 | "Lupe and Raj join from the invite link. Ada starts it. Ada and Lupe pay round 1. Raj doesn't." |
| 1:05 | "The deadline passes. Orbit doesn't stop. The payout goes out anyway." |
| 1:10 | "Raj hasn't been paid yet, so what he missed becomes an IOU to Ada, and a strike on his public record." |
| 1:18 | "When it's Raj's turn, the contract takes what he owes out of his own payout and sends it to Ada. Nobody had to chase him." |
| 1:28 | "At the end, deposits come back. Everyone who paid every round ends exactly even. Raj can't come out ahead by missing." |
| 1:35 | "Every step is a real transaction you can open on Stellar Expert." |
| 1:40 | "Why Stellar? USDC is native, fees are small enough that we pay them for everyone, and passkey wallets mean my aunt can use it without knowing what a blockchain is." |
| 1:48 | "And anyone can check the books. This page reads the contract live and checks that every orbit's money adds up to what the contract really holds. There's no admin key." |
| 1:55 | "Orbit. The savings group you already trust, without anyone holding the money." |

The opening lines say "my family" and "my aunt". Only keep them if they're true
for you. If not, say "families" and "someone's aunt".

---

## 2. storyboard

| Time | On screen | Action | Transition | What it proves |
|---|---|---|---|---|
| 0:00–0:15 | Landing page, then the swipe cards under "How an orbit works" | Slow scroll, swipe through 2 cards | Cut | The problem, shown in the real product. No stock footage |
| 0:15–0:22 | Landing page hero, tap "Get started" | Tap | Cut | What Orbit is |
| 0:22–0:30 | Sign-up screen, passkey prompt | Create passkey | Cut | Passkey wallets work. No seed phrase |
| 0:30–0:35 | Home, tap "Add test USDC", balance updates | Tap, wait for balance | Cut | Faucet, real testnet USDC, local currency display |
| 0:35–0:42 | Create: name, amount, members, "2 min (demo)" | Fill in quickly | Cut | Creating an orbit |
| 0:42–0:55 | Review screen showing the deposit, confirm | Point at the deposit line, confirm | Cut | Deposits based on place in line |
| 0:55–1:05 | Orbit page: members appear, Start, Ada pays, Lupe's payment shows | Tap Start, tap Pay | On-screen text: "2-minute wait cut" | Joining, starting, paying, live state from the contract |
| 1:05–1:18 | Orbit page after the deadline: "Send the payout", then the IOU note on Raj | Tap Send the payout | Cut | Payout after a deadline, IOU, strike |
| 1:18–1:28 | Later rounds, Raj's payout, IOU repaid | Tap Send the payout | On-screen text: "Rounds 2 and 3 cut" | IOU repaid from the debtor's payout |
| 1:28–1:35 | Close, deposits returned | Tap Close | Cut | Close and refunds |
| 1:35–1:40 | Receipts, open one on Stellar Expert | Tap a receipt link | Cut | Real transactions |
| 1:40–1:55 | /proof page | Slow scroll | Cut | Public, live check of the books |
| 1:55–2:00 | Landing page logo | Hold | Fade | Closing line |

Keep text on screen to the two "wait cut" notes and the testnet label. The
interface should fill the frame.

---

## 3. screens to record

1. `/` landing page and the swipe cards
2. `/onboard` sign-up with passkey
3. `/home` with "Add test USDC" and the balance
4. `/create` all 3 steps, with the deposit on the review screen
5. `/c/[id]` before start, with members joining
6. `/c/[id]` paying round 1
7. `/c/[id]` after the deadline, "Send the payout", the IOU note
8. `/c/[id]` final round, IOU repaid
9. `/c/[id]` close, deposits returned
10. `/activity` receipts, and one opened on stellar.expert
11. `/proof`

`npm run demo-video` already records this whole flow with real transactions.
It produces `orbit-demo.mp4` (about 2:56 at 1.6x). To get to 2:00, either speed
up the middle rounds or cut rounds 2 and 3 down to just Raj's payout.

---

## 4. recording checklist

- [ ] Use the live site (orbit-blue-psi.vercel.app) and check the latest deploy is READY
- [ ] Check the faucet works: one "Add test USDC" tap before you record
- [ ] Use three separate browser profiles for Ada, Lupe and Raj
- [ ] Pick "2 min (demo)" rounds
- [ ] Phone-sized window (about 390 px wide) so it looks like the mobile app
- [ ] Hide bookmarks, extensions and notifications
- [ ] Display currency set to what you want shown (naira or USD)
- [ ] Open /proof once beforehand so it loads quickly
- [ ] Record the voice separately and lay it over the video
- [ ] Add the two "wait cut" notes where time is skipped

### things that could fail on camera

| Risk | Why | Backup |
|---|---|---|
| Passkey prompt fails or is slow | Browser or OS quirks | Use the `npm run demo-video` recording of sign-up. Label it "earlier recording" |
| Faucet refuses | Rate limit (1 per minute per address) or a low treasury | Fund the wallets before you record |
| Testnet slow or down | Public testnet | Re-record later, or use the earlier recording labelled as such |
| Payout timer sends the payout before you press the button | It's scheduled every 10 minutes, but GitHub often runs it hours late | Fine: say "the payout timer sent it". Or press it soon after the deadline |
| Stellar Expert slow to show a new tx | Indexer delay | Open a transaction from an earlier round |

Never stitch in footage from a different orbit as if it were the same one. If a
clip is from an earlier run, say so on screen.

---

## 5. 90-second pitch

"Most of my family saves in an ajo. Everyone puts in the same amount each month,
and each month one person takes it all. People all over the world do this,
under names like tanda, chit fund and susu.

It works, but it runs on trust. One person holds the money and keeps the list.
When members live in different countries, every payment is a remittance with
its own fees. And when it breaks, it breaks the same two ways: someone gets
paid early and stops paying, or the person holding the money disappears.

Apps and spreadsheets help you keep track, but someone still holds the cash.

Orbit puts the group on Stellar. The money sits in a contract. Everyone pays in
USDC from wherever they are, and the payout goes straight to whoever's turn it
is.

Two things make it different. First, your deposit depends on your place in
line. If you're paid first, you lock the payments you still owe after that. If
you're last, you lock nothing. Second, if you miss before your turn, the group
doesn't stop. What you owe comes out of your own payout. We ran 200 random
orbits in our tests, and someone who missed never came out ahead.

Stellar makes it usable. USDC is native, fees are small enough that we pay them
for everyone, and passkey wallets mean you sign in with Face ID. No seed phrase,
no XLM.

It's live on testnet today, with a public page that checks the contract's books.
Next is connecting a Stellar anchor so people can pay in naira or pesos and cash
out the same way. The groups already exist. Orbit just takes away the part where
you have to trust one person with everyone's money."

Only say "my family" if it's true.
If you want a number, use the cited one: 1.4 billion adults are unbanked (World
Bank Findex 2021).

---

## 6. judge-focused messaging

| Category | Strongest argument |
|---|---|
| Working product | The full flow works on the live site with real testnet USDC, including a missed payment and its repayment. Every step links to a real transaction, and /proof checks the books live |
| Innovation | Deposits based on place in line, and IOUs repaid from the debtor's own payout, so a miss never stops the group |
| Market fit | It's for groups that already exist. People don't need to learn a new habit, just a safer way to run one they already have |
| Code quality | A small, non-upgradeable contract with no admin. Checked arithmetic, an event for every change, 33 tests including 200 randomized orbits, and CI |

### the three hardest objections

**"Why would the first person lock that much?"**
They get paid first. Their deposit equals the payments they still owe after
that, so it's what stops them taking the money and leaving. In a 10-person
orbit at $200, that's $1,800. That's a real barrier, and a smaller-deposit
option is on the list.

**"How does someone in Lagos get USDC?"**
Today, only from the testnet faucet. For real money it needs a Stellar anchor
for cash in and out. That isn't built yet, and it's the next step.

**"Is it safe with real money?"**
Not yet. It's testnet only. There's a self-review and adversarial tests, but no
independent audit, and the wallet library is unaudited too. I wouldn't put real
money in it before an audit.

---

## 7. check before recording

- [ ] "Fees are paid for you": check the passkey wallet holds 0 XLM after a transaction
- [ ] The deposit amount on the review screen matches (n − 1 − position) × amount
- [ ] The IOU note appears on Raj after the deadline payout
- [ ] Raj's payout is reduced and Ada receives what she's owed
- [ ] Close returns deposits, and everyone who paid ends at net 0 (check balances)
- [ ] /proof shows the totals matching
- [ ] "No admin key": true for the current contract (no admin or upgrade function in `lib.rs`)
- [ ] "200 random orbits": `npm run contract:test` passes
- [ ] Any number you say out loud is one you can point to

---

## 8. closing statement

"The savings group you already trust, without anyone holding the money."
