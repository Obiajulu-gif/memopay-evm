// Loads throwaway testnet keys from .env.testnet (gitignored). Create them with `npm run wallets`.
import { existsSync, readFileSync } from 'node:fs';
import type { Hex } from 'viem';

const FILE = new URL('../.env.testnet', import.meta.url);

export function key(name: 'DEPLOYER_KEY' | 'MERCHANT_KEY' | 'AGENT_KEY'): Hex {
  const fromEnv = process.env[name];
  if (fromEnv) return fromEnv as Hex;
  if (existsSync(FILE)) {
    const line = readFileSync(FILE, 'utf8').split(/\r?\n/).find(l => l.startsWith(`${name}=`));
    if (line) return line.slice(name.length + 1).trim() as Hex;
  }
  throw new Error(`${name} missing: run \`npm run wallets\` or set it in the environment`);
}
