// End-to-end check on a local chain: deploy, merchant invoice, payer pays, and an AI agent buys an
// API call through the HTTP 402 paywall. Uses the same src/ code the testnet demos use.
//   Terminal 1:  cd contracts && npx hardhat node --port 8547
//   Terminal 2:  npx tsx scripts/e2e-local.ts
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createPublicClient, createWalletClient, http, keccak256, toBytes, type Abi, type Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import type { MemoPayNetwork } from '../src/chains.js';
import { confirmPayment, createInvoice, payInvoice } from '../src/memopay.js';
import { createPaywall, PAYMENT_HEADER, payingFetch } from '../src/agent/paywall.js';

const art = (p: string) => JSON.parse(readFileSync(new URL(`../contracts/artifacts/contracts/${p}`, import.meta.url), 'utf8'));
const token = art('test/MockFiatToken.sol/MockFiatToken.json');
const settlementArt = art('MemoPayInvoices.sol/MemoPayInvoices.json');

// Hardhat's well-known local test keys; never used on a real network.
const deployer = privateKeyToAccount('0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80');
const payer = privateKeyToAccount('0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d');
const agent = privateKeyToAccount('0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a');
const merchant = privateKeyToAccount(keccak256(toBytes('e2e-merchant')));

const chain = { id: 31337, name: 'local', nativeCurrency: { name: 'ETH', symbol: 'ETH', decimals: 18 }, rpcUrls: { default: { http: ['http://127.0.0.1:8547'] } } } as const;
const publicClient = createPublicClient({ chain, transport: http() });
const wallet = (account: typeof deployer) => createWalletClient({ chain, transport: http(), account });

async function deploy(a: { abi: Abi; bytecode: Hex }, args: unknown[]): Promise<Hex> {
  const hash = await wallet(deployer).deployContract({ abi: a.abi, bytecode: a.bytecode, args });
  return (await publicClient.waitForTransactionReceipt({ hash })).contractAddress!;
}
const mint = async (to: Hex, amount: bigint) =>
  publicClient.waitForTransactionReceipt({ hash: await wallet(deployer).writeContract({ address: usdcAddr, abi: token.abi, functionName: 'mint', args: [to, amount] }) });
const bal = (who: Hex) => publicClient.readContract({ address: usdcAddr, abi: token.abi, functionName: 'balanceOf', args: [who] }) as Promise<bigint>;

const usdcAddr = await deploy(token, ['USDC']);
const settlement = await deploy(settlementArt, [usdcAddr, '0x0000000000000000000000000000000000000000']); // USDC-only, like Arbitrum/Celo
const net: MemoPayNetwork = {
  key: 'arbitrumSepolia', chain, testnet: true, explorer: '', settlement,
  usdc: { symbol: 'USDC', address: usdcAddr, decimals: 6, name: 'USDC', version: '2' },
};
await mint(payer.address, 1_000_000n);
await mint(agent.address, 1_000_000n);

// 1) Merchant invoice paid by a person.
const signed = await createInvoice({ net, merchant: wallet(merchant), token: net.usdc, amount: 250_000n, uuid: 'e2e-1', content: { item: 'Logo design', client: 'Ada' } });
const tx = await payInvoice({ net, payer: wallet(payer), publicClient, signed });
const invoiceResult = await confirmPayment(publicClient, signed, tx);

// 2) Agent buys one API call for 0.01 USDC through the 402 paywall.
const paywall = createPaywall({ net, merchant: wallet(merchant), publicClient, token: net.usdc, price: 10_000n });
const server = createServer(async (req, res) => {
  const d = await paywall.check(req.url ?? '/', req.headers[PAYMENT_HEADER] as string | undefined);
  res.writeHead(d.status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(d.status === 200 ? { answer: 42, payer: d.payer } : d.body));
});
await new Promise<void>(r => server.listen(8788, r));
const url = 'http://127.0.0.1:8788/v1/forecast?city=Lagos';
const agentRes = await payingFetch(url, { net, payer: wallet(agent), publicClient, maxPrice: 20_000n });
const agentBody = await agentRes.json();
// Replaying the same payment must be refused.
const replay = await fetch(url, { headers: { [PAYMENT_HEADER]: `${[...paywall.issued.keys()][0]}:${agentRes.paidTx}` } });
// A price above the agent's limit must be refused before any signature.
let overLimitRefused = false;
try { await payingFetch(url, { net, payer: wallet(agent), publicClient, maxPrice: 5_000n }); } catch { overLimitRefused = true; }
server.close();

const merchantBal = await bal(merchant.address);
const ok = invoiceResult.ok && agentRes.status === 200 && agentBody.answer === 42 && replay.status === 409 && overLimitRefused && merchantBal === 260_000n;
console.log(JSON.stringify({ invoice: invoiceResult, agentStatus: agentRes.status, agentBody, replayStatus: replay.status, overLimitRefused, merchantBalance: merchantBal }, (_, v) => (typeof v === 'bigint' ? v.toString() : v)));
console.log(ok ? 'E2E PASS' : 'E2E FAIL');
process.exit(ok ? 0 : 1);
