# Demo video: voice-over script

## 2-minute cut

File: `orbit-demo-2min.mp4` (2:00), cut from `orbit-demo.mp4` below. Waiting
parts are sped up and labelled "sped up Nx" in the corner. The missed payment,
the IOU, the repayment, close and /proof play at normal speed. Nothing is
staged: it's one real orbit, start to finish.

`orbit-demo-2min-vo.mp4` has a voice-over written scene by scene to match the
cut, generated with Kokoro (an open-source text-to-speech model, voice
`af_heart`, 1.15x). Record it in your own voice if you can.

| Time | On screen | Say |
|---|---|---|
| 0:00 | Landing, onboarding | "People everywhere save in rotating groups. Everyone pays in, and one person takes it all. But someone has to hold the money." |
| 0:08 | Home, test USDC | "With Orbit, a contract holds it instead. Ada signs up with a passkey, no seed phrase, and grabs some test USDC." |
| 0:16 | Create, review | "She sets up an orbit for three cousins in three countries. She's first in line, so she locks a deposit for the rounds after her payout. Raj is last, so he locks nothing." |
| 0:30 | Joins, start, round 1 | "Lupe and Raj join from the invite link, and Ada starts it. Everything here is read live from the contract. Round one. Ada pays. Lupe pays. And Raj doesn't." |
| 0:48 | Deadline, payout | "The deadline passes, but nothing stops. Ada still gets her payout. Raj hasn't been paid yet, so what he missed becomes an IOU to Ada, plus a strike on his record." |
| 1:04 | Rounds 2 and 3 | "Round two goes to Lupe. Then round three, Raj's turn, and everyone pays. It's all in USDC, and Orbit covers the network fees, so nobody needs XLM." |
| 1:25 | Raj's payout | "Here's the key part. Raj gets his payout, minus what he owes, and that goes straight back to Ada. Nobody had to chase him." |
| 1:36 | Close | "When it's done, the deposits come back. Everyone who paid every round ends exactly even." |
| 1:46 | Receipts | "Every step is a real transaction on Stellar testnet." |
| 1:53 | Proof page | "And anyone can check the books. Orbit. Save together, without anyone holding the money." |

The table above this one is the earlier draft.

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
