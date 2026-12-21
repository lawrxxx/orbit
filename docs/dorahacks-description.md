## Why I built this

Where I'm from, people save in an ajo. Mexico has tandas, India has chit funds. It works the same everywhere: a group of people you trust pays the same amount every round, and each round one of you takes the whole thing. No bank, no interest, just each other.

It breaks in two ways. Someone has to hold the money, and you have to hope they don't disappear with it. And once someone gets paid early, nothing stops them from quietly dropping out. It gets even harder when the group lives in different countries.

## How Orbit works

I put the group in a Soroban contract on Stellar, so nobody has to hold the money.

You pay each round in USDC, and the contract sends the payout to whoever's turn it is, in the order people joined. The people who get paid early lock a deposit that matches what they could still owe. The first person locks the most, and the last person locks nothing.

If someone stops paying after they've been paid, their deposit covers it. If they miss before their turn, it becomes an IOU, and the contract takes it out of their payout and sends it to whoever they owe. Nobody has to chase anyone. The group never gets stuck, and everyone who paid every round ends exactly even.

There's no admin key and no upgrade function, not even for me. Anyone can open /proof and check that the books add up.

## What you can do

Sign up with Face ID or a fingerprint. There's no seed phrase and no password, and you never need XLM because Orbit pays the network fees. You see amounts in your own currency at today's rate, but the money always moves as USDC.

Start an orbit, send the invite link, pay each round and get paid on your turn. Every step has a receipt you can open on Stellar Expert. If nobody presses the payout button, a timer sends it anyway. You can add a backup passkey on a second phone, and your record of paying on time follows you into the next orbit.

## How it's built

- Soroban contract in Rust, with 33 tests that check the money it says it holds always matches its real USDC balance
- Next.js app with passkey smart wallets (smart-account-kit) and @stellar/stellar-sdk
- A small fee-sponsor relay that only signs for Orbit actions, and a payout timer on GitHub Actions
- Circle's testnet USDC on Stellar testnet

## Try it

- Live app: https://orbit-blue-psi.vercel.app
- Check the books: https://orbit-blue-psi.vercel.app/proof
- Code: https://github.com/lawrxxx/orbit
- Contract: CCZSBF3BZLNF4WGSIGN2TVLOTWLTE3R44DAV3A5SDQBGJ7HR5KOSREOU
- Run it yourself: `npm install && npm run demo`. Setup, env vars and tx hashes are in the README.

To be clear: this is testnet only, with test USDC, not real money. The contract hasn't been audited, and I've listed what's still missing in the README.
