// Testnet demo: merchant signs a 0.10 USDC invoice, payer (the AGENT key here) pays it, receipt verified.
//   npx tsx scripts/demo-invoice.ts baseSepolia
import { createPublicClient, createWalletClient, http } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { deployedNetwork } from '../src/deployments.js';
import { key } from '../src/env.js';
import { confirmPayment, createInvoice, payInvoice } from '../src/memopay.js';

const net = deployedNetwork(process.argv[2] ?? '');
const publicClient = createPublicClient({ chain: net.chain, transport: http() });
const w = (k: Parameters<typeof key>[0]) => createWalletClient({ chain: net.chain, transport: http(), account: privateKeyToAccount(key(k)) });

const signed = await createInvoice({
  net, merchant: w('MERCHANT_KEY'), token: net.usdc, amount: 100_000n, uuid: `demo-${Date.now()}`,
  content: { item: 'MemoPay testnet demo', network: net.key },
});
const tx = await payInvoice({ net, payer: w('AGENT_KEY'), publicClient, signed });
const result = await confirmPayment(publicClient, signed, tx);
console.log(JSON.stringify({ invoiceId: signed.invoice.id, tx: `${net.explorer}/tx/${tx}`, result }, (_, v) => (typeof v === 'bigint' ? v.toString() : v), 2));
