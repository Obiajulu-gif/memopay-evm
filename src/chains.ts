import type { Address, Chain } from 'viem';
import { arbitrum, arbitrumSepolia, base, baseSepolia, celo, celoSepolia } from 'viem/chains';

/** A Circle FiatToken v2 stablecoin (EIP-3009) on one chain. `name`/`version` form its EIP-712 domain. */
export type StableToken = { symbol: 'USDC' | 'EURC'; address: Address; decimals: 6; name: string; version: string };

export type MemoPayNetwork = {
  key: NetworkKey;
  chain: Chain;
  testnet: boolean;
  usdc: StableToken;
  eurc?: StableToken;
  /** MemoPayInvoices deployment on this chain, once deployed (see deployments.json). */
  settlement?: Address;
  explorer: string;
};

export type NetworkKey =
  | 'arbitrum'
  | 'arbitrumSepolia'
  | 'base'
  | 'baseSepolia'
  | 'celo'
  | 'celoSepolia';

const usdc = (address: Address, name = 'USD Coin'): StableToken => ({ symbol: 'USDC', address, decimals: 6, name, version: '2' });
const eurc = (address: Address): StableToken => ({ symbol: 'EURC', address, decimals: 6, name: 'EURC', version: '2' });

// Token addresses are Circle's published native USDC/EURC contracts. `npm run check-tokens`
// reads name() and version() on-chain so the EIP-712 domains below never drift from reality.
export const NETWORKS: Record<NetworkKey, MemoPayNetwork> = {
  arbitrum: {
    key: 'arbitrum', chain: arbitrum, testnet: false, explorer: 'https://arbiscan.io',
    usdc: usdc('0xaf88d065e77c8cC2239327C5EDb3A432268e5831'),
  },
  arbitrumSepolia: {
    key: 'arbitrumSepolia', chain: arbitrumSepolia, testnet: true, explorer: 'https://sepolia.arbiscan.io',
    usdc: usdc('0x75faf114eafb1BDbe2F0316DF893fd58CE46AA4d'),
  },
  base: {
    key: 'base', chain: base, testnet: false, explorer: 'https://basescan.org',
    usdc: usdc('0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913'),
    eurc: eurc('0x60a3E35Cc302bFA44Cb288Bc5a4F316Fdb1adb42'),
  },
  baseSepolia: {
    key: 'baseSepolia', chain: baseSepolia, testnet: true, explorer: 'https://sepolia.basescan.org',
    usdc: usdc('0x036CbD53842c5426634e7929541eC2318f3dCF7e', 'USDC'),
    eurc: eurc('0x808456652fdb597867f38412077A9182bf77359F'),
  },
  celo: {
    key: 'celo', chain: celo, testnet: false, explorer: 'https://celoscan.io',
    usdc: usdc('0xcebA9300f2b948710d2653dD7B07f33A8B32118C', 'USDC'),
  },
  celoSepolia: {
    key: 'celoSepolia', chain: celoSepolia, testnet: true, explorer: 'https://celo-sepolia.blockscout.com',
    usdc: usdc('0x01C5C0122039549AD1493B8220cABEdD739BC44E', 'USDC'),
  },
};

export function network(key: string): MemoPayNetwork {
  const n = NETWORKS[key as NetworkKey];
  if (!n) throw new Error(`Unknown network "${key}". Use one of: ${Object.keys(NETWORKS).join(', ')}`);
  return n;
}
