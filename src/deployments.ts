import { readFileSync, writeFileSync } from 'node:fs';
import type { Hex } from 'viem';
import { network, type MemoPayNetwork } from './chains.js';

const FILE = new URL('../deployments.json', import.meta.url);
type Deployment = { settlement: Hex; tx: Hex; deployedAt: string; agentId?: string; agentTx?: Hex };

export const readDeployments = (): Record<string, Deployment> => JSON.parse(readFileSync(FILE, 'utf8'));

export function saveDeployment(key: string, d: Partial<Deployment>) {
  const all = readDeployments();
  all[key] = { ...all[key], ...d } as Deployment;
  writeFileSync(FILE, JSON.stringify(all, null, 2) + '\n');
}

/** The network config with its recorded MemoPayInvoices address filled in. */
export function deployedNetwork(key: string): MemoPayNetwork {
  const net = network(key);
  const d = readDeployments()[net.key];
  return d ? { ...net, settlement: d.settlement } : net;
}
