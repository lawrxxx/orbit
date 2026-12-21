## Why I built this

All over the world, people save in rotating groups. It's an ajo or esusu in Nigeria, a tanda in Mexico, a chit fund in India, a paluwagan in the Philippines, a susu in the Caribbean. The idea is the same everywhere: a group of people you trust pays the same amount every round, and each round one of you takes the whole thing. No bank, no interest, just each other.

But these groups don't live in one place anymore. Families and friends are spread across Lagos, London, Houston and Manila, and they still want to save together. That's where it breaks. Someone has to collect and hold the money, and you have to hope they don't disappear with it. Bank transfers between countries are slow and expensive, and nobody can keep three currencies straight. And once someone gets paid early, nothing stops them from quietly dropping out.

## How Orbit works

I put the group in a Soroban contract on Stellar, so nobody has to hold the money, wherever they live.

Everyone pays each round in USDC, so the whole group shares one currency underneath. The contract sends the payout to whoever's turn it is, in the order people joined. Payments settle in seconds for a fraction of a cent, and Orbit pays that fee for you.

The people who get paid early lock a deposit that matches what they could still owe. The first person locks the most, and the last person locks nothing. If someone stops paying after they've been paid, their deposit covers it. If they miss before their turn, it becomes an IOU, and the contract takes it out of their payout and sends it to whoever they owe. Nobody has to chase anyone across borders. The group never gets stuck, and everyone who paid every round ends exactly even.

There's no admin key and no upgrade function, not even for me. Anyone, anywhere, can open /proof and check that the books add up.

## Made to work in any country

Nothing in Orbit is tied to one place. You sign up with Face ID or a fingerprint on any modern phone. There's no seed phrase, no password, no bank account and no local ID. The invite is just a link you can send on WhatsApp.

Each person sees amounts in their own currency at today's rate: USD, NGN, MXN, INR, PHP, GBP or EUR. A payment reads as naira in Lagos and pounds in London, but it's the same USDC on-chain, so nobody loses out on conversion inside the group.

When you get paid, you can send your USDC to any Stellar address, like a family member's wallet or an exchange, and Orbit pays that fee too. You never need XLM, because Orbit pays the network fees. Every payment and payout has a public receipt on Stellar Expert that anyone in the group can open, wherever they are. If nobody presses the payout button, a timer sends it anyway, so a group spread across time zones doesn't wait on one person to be awake. You can add a backup passkey on a second phone, and your record of paying on time follows you into the next group.

## How it's built

- Soroban contract in Rust, with 33 tests that check the money it says it holds always matches its real USDC balance
- Next.js app with passkey smart wallets (smart-account-kit) and @stellar/stellar-sdk
- A small fee-sponsor relay that only signs for Orbit actions, and a payout timer on GitHub Actions
- Daily exchange rates for display, with fixed fallback rates if the feed is down
- Circle's testnet USDC on Stellar testnet

## What's next

The part that isn't built yet is turning local money into USDC and back. That needs Stellar anchors in each country, so someone in Lagos can pay in with naira and someone in Manila can cash out in pesos. That's the next step, after an independent audit.

## Try it

- Live app: https://orbit-blue-psi.vercel.app
- Check the books: https://orbit-blue-psi.vercel.app/proof
- Code: https://github.com/lawrxxx/orbit
- Contract: CCZSBF3BZLNF4WGSIGN2TVLOTWLTE3R44DAV3A5SDQBGJ7HR5KOSREOU
- Run it yourself: `npm install && npm run demo`. Setup, env vars and tx hashes are in the README.

To be clear: this is testnet only, with test USDC, not real money. The contract hasn't been audited, and I've listed what's still missing in the README.
