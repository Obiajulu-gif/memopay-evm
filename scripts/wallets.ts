// Creates throwaway TESTNET keys in .env.testnet (gitignored) and prints the addresses to fund.
import { existsSync, writeFileSync } from 'node:fs';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';

const file = new URL('../.env.testnet', import.meta.url);
if (existsSync(file)) {
  console.log('.env.testnet already exists; not overwriting.');
} else {
  const keys = { DEPLOYER_KEY: generatePrivateKey(), MERCHANT_KEY: generatePrivateKey(), AGENT_KEY: generatePrivateKey() };
  writeFileSync(file, Object.entries(keys).map(([k, v]) => `${k}=${v}`).join('\n') + '\n');
  for (const [k, v] of Object.entries(keys)) console.log(k.replace('_KEY', '').padEnd(9), privateKeyToAccount(v).address);
  console.log('Testnet only. Never send real funds to these addresses.');
}
