// Testnet demo of agent pay-per-call: starts a paid API (0.01 USDC per call) and an agent that buys 3 calls.
//   npx tsx scripts/demo-agent.ts celoSepolia
import { createServer } from 'node:http';
import { createPublicClient, createWalletClient, http } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { createPaywall, PAYMENT_HEADER, payingFetch } from '../src/agent/paywall.js';
import { deployedNetwork } from '../src/deployments.js';
import { key } from '../src/env.js';

const net = deployedNetwork(process.argv[2] ?? '');
const publicClient = createPublicClient({ chain: net.chain, transport: http() });
const w = (k: Parameters<typeof key>[0]) => createWalletClient({ chain: net.chain, transport: http(), account: privateKeyToAccount(key(k)) });

const paywall = createPaywall({ net, merchant: w('MERCHANT_KEY'), publicClient, token: net.usdc, price: 10_000n });
const server = createServer(async (req, res) => {
  const d = await paywall.check(req.url ?? '/', req.headers[PAYMENT_HEADER] as string | undefined);
  res.writeHead(d.status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(d.status === 200 ? { data: `solar hours for ${req.url}`, paidBy: d.payer } : d.body));
});
await new Promise<void>(r => server.listen(8789, r));
for (const city of ['Lagos', 'Kano', 'Enugu']) {
  const res = await payingFetch(`http://127.0.0.1:8789/v1/sun?city=${city}`, { net, payer: w('AGENT_KEY'), publicClient, maxPrice: 20_000n });
  console.log(city, res.status, `${net.explorer}/tx/${res.paidTx}`, JSON.stringify(await res.json()));
}
server.close();
