# Demo video: voice-over script

## 2-minute cut

File: `orbit-demo-2min.mp4` (2:00), cut from `orbit-demo.mp4` below. Waiting
parts are sped up and labelled "sped up Nx" in the corner. The missed payment,
the IOU, the repayment, close and /proof play at normal speed. Nothing is
staged: it's one real orbit, start to finish.

`orbit-demo-2min-vo.mp4` has this voice-over already mixed in. It was generated
with Kokoro (an open-source text-to-speech model, voice `af_heart`), with a few
lines shortened to fit: the opening, "Orbit runs that group on Stellar...", and
the close drops "There's no admin key". Re-record it in your own voice if you
can; a real voice is better.

| Time | On screen | Say |
|---|---|---|
| 0:00 | Landing page | "People everywhere save in rotating groups. An ajo, a tanda, a chit fund. Everyone pays in each round and one person takes it all. But someone has to hold the money, and it breaks when someone gets paid early and stops paying." |
| 0:12 | Sign-up, home, test USDC | "Orbit runs the same group on a Stellar contract. Ada signs up with a passkey. No seed phrase, no XLM. Fees are paid for her." |
| 0:17 | Create an orbit | "She starts an orbit for three cousins in three countries. Ada is first in line, so she locks a deposit for the rounds after her turn. Raj is last, so he locks nothing." |
| 0:28 | Members join, round 1 | "Lupe and Raj join from the invite link. Ada and Lupe pay round 1. Raj doesn't." |
| 0:47 | Deadline passed, payout | "The deadline passes, and the orbit doesn't stop. The payout goes out anyway. Raj hasn't been paid yet, so what he missed becomes an IOU to Ada, and a strike on his record." |
| 1:03 | Rounds 2 and 3 | "Everyone pays the next rounds." |
| 1:21 | Raj's payout | "When it's Raj's turn, the contract takes what he owes from his own payout and sends it to Ada. Nobody had to chase him." |
| 1:35 | Close | "Closing returns the deposits. Everyone who paid every round ends exactly even. Raj can't come out ahead by missing." |
| 1:47 | Receipts | "Every step is a real transaction you can open on Stellar Expert." |
| 1:53 | Proof page | "And anyone can check the books, live. No admin key. Orbit: the savings group you already trust, without anyone holding the money." |

## full version

Video: `npm run demo-video` (about 2:56). Everything on screen is a real
testnet transaction. Lupe and Raj act in other browsers off camera. The
2-minute deadline wait is cut, and the video plays at 1.6x.

Read at a calm pace. Times are approximate; pause where the screen needs it.

| Time | On screen | Say |
|---|---|---|
| 0:00 | Landing page | "This is Orbit. Around the world, people save in rotating groups: ajo, tanda, chit fund, susu. Everyone pays in each round, and one person takes the whole pot. They run on trust, and they break when someone takes their payout and stops paying." |
| 0:10 | Sign-up, passkey | "Ada signs up with a passkey. No seed phrase, no password, and she never needs XLM. Orbit pays the network fees." |
| 0:17 | Home, test USDC | "She adds test USDC. Amounts show in naira, but the money moves as USDC on Stellar." |
| 0:20 | Create an orbit | "She starts an orbit for three cousins in three countries. Five USDC each, every two minutes for this demo." |
| 0:35 | Review screen | "Ada is first in line, so she locks a deposit for the two rounds after her turn. The last person in line locks nothing. That's the key idea: your deposit matches what you could still owe after you've been paid." |
| 0:45 | Orbit page, members join | "Lupe in Mexico and Raj in India join from the invite link. Ada starts the orbit." |
| 0:55 | Paying round 1 | "Ada and Lupe pay round 1. Raj doesn't." |
| 1:22 | Deadline passed | "The deadline passes. In most savings apps, the group stops here. In Orbit, anyone can send the payout anyway." |
| 1:30 | Payout, history | "Raj hasn't been paid yet, so his missed payment becomes an IOU to Ada. It goes on his public record, and it will come out of his own payout." |
| 1:50 | Rounds 2 and 3 | "Everyone pays the next rounds. When it's Raj's turn, the contract takes what he owes from his payout and sends it to Ada automatically." |
| 2:25 | Close and return deposits | "When everyone has had a turn, closing returns the deposits. Everyone who paid every round ends exactly even. Raj can't come out ahead by missing." |
| 2:35 | Receipts | "Every step is a transaction you can check on Stellar Expert." |
| 2:45 | Proof page | "And anyone can check the books. This page reads the contract live: what every orbit holds adds up to the contract's real USDC balance. The contract has no admin and no upgrade key." |
| 2:53 | End | "Orbit. Save together with people you trust, anywhere." |

Notes:
- Don't say "audited" or "secure". Say "tested" and point to SECURITY_AUDIT.md.
- It's testnet with test USDC. Say so if you show the URL.
