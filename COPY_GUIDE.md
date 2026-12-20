# Orbit copy guide

Write like a thoughtful person explaining Orbit to a friend. Plain words, short sentences, one idea at a time.

## Voice

- Use everyday English. If a 12-year-old wouldn't understand a word, find another.
- Keep sentences short. Split any sentence that has more than one "and" or "but".
- Write in the active voice: "Your deposit pays it", not "It is covered by your deposit".
- Be honest about money. State the obligation first, then the reassurance.
- Don't sell. No slogans, no hype, no adjectives that add nothing.
- Don't explain the obvious, and don't open with "Simply", "Just" or "Easily".
- Use "Orbit" only where it adds meaning. "Join" works on its own; it doesn't need to be "Join this Orbit experience".

## Punctuation

- **No em dashes (—)** in anything a person reads. Use a full stop, a comma or parentheses.
- Avoid en dashes in text. Write ranges in words: "between 3 and 10".
- Headings and buttons take no full stop. Full sentences in body copy do.
- Use sentence case everywhere. No ALL CAPS labels.
- Use "and" in buttons, not "&".

## Vocabulary

| Use | Not |
|---|---|
| orbit, your orbits, start an orbit, join an orbit | circle, ajo, tanda, susu (outside the one landing paragraph about where the idea comes from) |
| member, people | participant, user |
| payment, pay | contribution, put in (in UI); capital commitment |
| payout, gets paid out, receives | the pot, distribution, disbursement |
| deposit, lock a deposit | collateral, set aside, set-aside, stake |
| round | cycle, period |
| close the orbit | settle, finalise |
| money available | balance, liquidity |
| add test USDC | fund, top up your position |
| payment history, receipts | ledger, transactions, events |
| your savings history | reputation, score, credit |
| send the payout | release the pot, trigger distribution |

Explain the deposit the same way every time: "You'll lock [amount] when you join. If you miss a payment, your deposit pays it. If you never miss, you get it back at the end. It covers one missed payment."

## Words we don't use

seamless, effortless, frictionless, empower, leverage, unlock, reimagine, revolutionise, innovative, next-generation, cutting-edge, ecosystem, journey, trustless, transparent and trustless, built for everyone, take control of your financial future, experience the future.

## Money messages

- Name the amount in every money button: "Pay ₦31,000", "Join and lock $20.00", "Send $80.00 to Sam".
- Only say something worked after the network confirms it and we've re-read the contract. Success toasts are past tense: "Paid. Your $20.00 payment went through."
- While waiting, say "Waiting for the network…". Never say "done" early.
- Show amounts in the person's currency, and label converted amounts as estimates ("About ₦31,000, estimate, not a live rate"). USDC is what actually moves.

## Errors

Every error says what happened, whether money moved, and what to do next.

- Rejected by the contract: "[What's wrong]. No money moved."
- Rejected by the network: "The network rejected this transaction. No money moved. Try again in a moment."
- Unknown outcome (timeout, lost connection): "We couldn't reach the Stellar network, so we can't confirm whether this went through. Check Receipts before trying again." Never claim no money moved when we can't know.
- Never write "Something went wrong" on its own.

## Before you ship copy

1. Search the code for `—` in user-facing strings.
2. Search for the banned words above.
3. Read each screen aloud. Rewrite anything you wouldn't say to a friend.
4. Check that the words match what the button actually does and what the contract allows.
