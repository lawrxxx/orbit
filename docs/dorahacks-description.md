## The problem

Hundreds of millions of people save in rotating groups: an ajo, esusu, adashe, tanda or chit fund. Everyone pays the same amount each round, and each round one member takes the whole payout. It works on trust, and it breaks in two ways. Someone has to hold the money, and a member who gets paid early can stop paying. It's even harder when the group lives in different countries.

## How it works

Orbit puts the group in a Soroban contract on Stellar, so nobody holds the money.

- Everyone pays each round in USDC. The contract sends the payout, in the order people joined.
- Members lock a deposit that matches what they could still owe after their payout. The first person locks the most, the last locks nothing.
- If someone misses after their payout, their deposit covers it.
- If someone misses before their payout, it becomes an IOU that the contract takes out of their payout and sends to who they owe.
- The orbit never pauses, and members who pay every round end exactly even.
- There is no admin key and no upgrade function. Anyone can check the books at /proof.

## Key features

- Sign up with a passkey (Face ID or fingerprint). No seed phrase, no password.
- Fees are paid for you, so members never need XLM.
- Amounts show in your own currency (USD, NGN, MXN, INR, PHP, GBP, EUR) at daily exchange rates, while money always moves as USDC.
- Invite by link, join, pay, and get paid. Every step links to its receipt on Stellar Expert.
- A payout timer checks every orbit and sends due payouts, so rounds move on even if nobody presses the button.
- Backup passkeys on a second device, and a record of on-time payments that follows you between orbits.

## Tech stack

- Soroban smart contract in Rust (soroban-sdk), with 33 tests checking that what the orbits say they hold always matches the contract's real USDC balance.
- Next.js app with passkey smart wallets (smart-account-kit) and @stellar/stellar-sdk.
- A narrowly scoped fee-sponsor relay, and a payout timer run by GitHub Actions.
- Circle's testnet USDC on Stellar testnet.

## Hackathon requirements

- Live app: https://orbit-blue-psi.vercel.app
- Live check of the books: https://orbit-blue-psi.vercel.app/proof
- Repo: https://github.com/lawrxxx/orbit
- Contract (testnet): CCZSBF3BZLNF4WGSIGN2TVLOTWLTE3R44DAV3A5SDQBGJ7HR5KOSREOU
- Run it: `npm install && npm run demo`. Full steps, env vars and tx hashes are in the README.
- Testnet only, with test USDC, not real money. The contract hasn't been audited. Its limits are listed in the README.
