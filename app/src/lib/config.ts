// Public, non-secret configuration. All values are testnet.
export const config = {
  rpcUrl: process.env.NEXT_PUBLIC_RPC_URL ?? "https://soroban-testnet.stellar.org",
  horizonUrl: process.env.NEXT_PUBLIC_HORIZON_URL ?? "https://horizon-testnet.stellar.org",
  networkPassphrase: "Test SDF Network ; September 2015",
  orbitContractId:
    process.env.NEXT_PUBLIC_ORBIT_CONTRACT_ID ?? "CCZSBF3BZLNF4WGSIGN2TVLOTWLTE3R44DAV3A5SDQBGJ7HR5KOSREOU",
  // Circle's testnet USDC (issuer GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5) via its SAC
  usdcSac: process.env.NEXT_PUBLIC_USDC_SAC ?? "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
  usdcIssuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
  nativeSac: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
  // smart-account-kit v0.11.1 testnet defaults (stellar-accounts v0.8.0), from the kit's demo/.env.example
  accountWasmHash:
    process.env.NEXT_PUBLIC_ACCOUNT_WASM_HASH ?? "c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1",
  webauthnVerifier:
    process.env.NEXT_PUBLIC_WEBAUTHN_VERIFIER ?? "CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F",
  // Orbit's own fee-sponsor route (see src/app/api/relay). Override to use another kit-compatible relayer.
  relayerUrl: process.env.NEXT_PUBLIC_RELAYER_URL ?? "/api/relay",
  explorerTx: (h: string) => `https://stellar.expert/explorer/testnet/tx/${h}`,
  explorerAccount: (a: string) =>
    a.startsWith("C")
      ? `https://stellar.expert/explorer/testnet/contract/${a}`
      : `https://stellar.expert/explorer/testnet/account/${a}`,
};

export const USDC_DECIMALS = 7;
export const toUnits = (usdc: number) => BigInt(Math.round(usdc * 10 ** USDC_DECIMALS));
export const fromUnits = (u: bigint | number) => Number(u) / 10 ** USDC_DECIMALS;
