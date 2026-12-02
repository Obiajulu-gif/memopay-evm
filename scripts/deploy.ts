// Deploys MemoPayInvoices to a TESTNET:  npx tsx scripts/deploy.ts baseSepolia
// Mainnet deployment is intentionally refused here; do it from your own wallet.
import { createPublicClient, createWalletClient, http, zeroAddress, type Abi, type Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import artifact from '../src/artifact.json' with { type: 'json' };
import { network } from '../src/chains.js';
import { saveDeployment } from '../src/deployments.js';
import { key } from '../src/env.js';

const net = network(process.argv[2] ?? '');
if (!net.testnet) throw new Error(`${net.key} is a mainnet; this script only deploys to testnets.`);

const account = privateKeyToAccount(key('DEPLOYER_KEY'));
const publicClient = createPublicClient({ chain: net.chain, transport: http() });
const wallet = createWalletClient({ chain: net.chain, transport: http(), account });

const hash = await wallet.deployContract({
  abi: artifact.abi as Abi, bytecode: artifact.bytecode as Hex, args: [net.usdc.address, net.eurc?.address ?? zeroAddress],
});
const receipt = await publicClient.waitForTransactionReceipt({ hash });
if (receipt.status !== 'success' || !receipt.contractAddress) throw new Error(`Deploy failed: ${hash}`);
saveDeployment(net.key, { settlement: receipt.contractAddress, tx: hash, deployedAt: new Date().toISOString() });
console.log(`MemoPayInvoices on ${net.key}: ${receipt.contractAddress}\n${net.explorer}/tx/${hash}`);
