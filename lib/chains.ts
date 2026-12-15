// The mainnets an entry can run on. Each entry names one; entries without a
// chain run on Ethereum. A live check asks every endpoint of the entry's chain
// and needs at least two that agree, so each list names several operators.
export const CHAINS = {
  ethereum: {
    name: "Ethereum",
    chainId: 1,
    // Some public endpoints allow only 50M gas for one eth_call. One host can
    // also send one request to a capped backend and the next to an uncapped
    // backend. The list is long enough that two endpoints still finish the
    // entries that need more than 50M gas.
    rpcUrls: [
      "https://ethereum-rpc.publicnode.com",
      "https://rpc.mevblocker.io",
      "https://mainnet.gateway.tenderly.co",
      "https://eth.drpc.org",
      "https://1rpc.io/eth",
    ],
    // About three minutes of 12-second blocks.
    maxBlockLag: 16n,
    explorer: "https://evm.now",
  },
  "bnb-smart-chain": {
    name: "BNB Smart Chain",
    chainId: 56,
    // Every endpoint here gives one eth_call 550M gas, with or without a gas
    // field. Endpoints with a lower cap are left out on purpose: a model that
    // stops when its gas runs low would return a shorter, different result.
    rpcUrls: [
      "https://bsc-dataseed1.binance.org",
      "https://bsc-dataseed.bnbchain.org",
      "https://bsc-dataseed1.defibit.io",
      "https://bsc-dataseed1.ninicoin.io",
      "https://bsc-mainnet.public.blastapi.io",
    ],
    // About 30 seconds of 0.45-second blocks, well inside the 128 recent
    // blocks whose state a full node keeps.
    maxBlockLag: 64n,
    explorer: "https://bscscan.com",
  },
} as const;

export type ChainKey = keyof typeof CHAINS;
export type Chain = (typeof CHAINS)[ChainKey];

export const DEFAULT_CHAIN: ChainKey = "ethereum";

export function chainOf(entry: { chain?: ChainKey }): Chain {
  return CHAINS[entry.chain ?? DEFAULT_CHAIN];
}

export function addressUrl(chain: Chain, address: string): string {
  return `${chain.explorer}/address/${address}`;
}

export function transactionUrl(chain: Chain, hash: string): string {
  return `${chain.explorer}/tx/${hash}`;
}
