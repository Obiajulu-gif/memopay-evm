import { createServer } from 'node:http';
import { createPublicClient, createWalletClient, http } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { describe, expect, it } from 'vitest';
import { NETWORKS } from '../src/chains.js';
import { contentHash, invoiceId } from '../src/memopay.js';
import { payingFetch } from '../src/agent/paywall.js';

describe('invoice hashing', () => {
  it('content hash ignores key order', () => {
    expect(contentHash({ a: 1, b: 'x' })).toBe(contentHash({ b: 'x', a: 1 }));
  });
  it('invoice id is namespaced and deterministic', () => {
    expect(invoiceId('abc')).toBe(invoiceId('abc'));
    expect(invoiceId('abc')).not.toBe(invoiceId('abd'));
  });
});

describe('payingFetch safety', () => {
  const net = { ...NETWORKS.baseSepolia, settlement: '0x1111111111111111111111111111111111111111' as const };
  const payer = createWalletClient({ chain: net.chain, transport: http('http://127.0.0.1:1'), account: privateKeyToAccount('0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d') });
  const publicClient = createPublicClient({ chain: net.chain, transport: http('http://127.0.0.1:1') });

  async function quoteServer(body: unknown) {
    const s = createServer((_, res) => { res.writeHead(402, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); });
    await new Promise<void>(r => s.listen(0, r));
    return { s, url: `http://127.0.0.1:${(s.address() as { port: number }).port}/x` };
  }
  const invoice = (over: Record<string, unknown>) => ({
    memopay: {
      network: 'baseSepolia', settlement: net.settlement, merchantSig: '0x',
      invoice: { id: invoiceId('q'), merchant: payer.account.address, token: net.usdc.address, amount: '10000', contentHash: contentHash({}) },
      ...over,
    },
  });

  it('refuses a price above the limit before signing anything', async () => {
    const { s, url } = await quoteServer(invoice({}));
    await expect(payingFetch(url, { net, payer, publicClient, maxPrice: 5_000n })).rejects.toThrow(/exceeds limit/);
    s.close();
  });
  it('refuses an invoice that names another settlement contract', async () => {
    const { s, url } = await quoteServer(invoice({ settlement: '0x2222222222222222222222222222222222222222' }));
    await expect(payingFetch(url, { net, payer, publicClient, maxPrice: 50_000n })).rejects.toThrow(/unknown settlement/);
    s.close();
  });
  it('refuses an invoice for another network', async () => {
    const { s, url } = await quoteServer(invoice({ network: 'celo' }));
    await expect(payingFetch(url, { net, payer, publicClient, maxPrice: 50_000n })).rejects.toThrow(/agent is on/);
    s.close();
  });
});
