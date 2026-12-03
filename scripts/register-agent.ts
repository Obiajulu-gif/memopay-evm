// Registers the MemoPay Paywall service in the ERC-8004 Identity Registry (Celo Sepolia by default).
//   npx tsx scripts/register-agent.ts celoSepolia
import { createPublicClient, createWalletClient, decodeEventLog, http, parseAbi, type Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { network } from '../src/chains.js';
import { saveDeployment } from '../src/deployments.js';
import { key } from '../src/env.js';

const REGISTRY: Record<string, Hex> = {
  celo: '0x8004A169FB4a3325136EB29fA0ceB6D2e539a432',
  celoSepolia: '0x8004A818BFB912233c491871b3d84c89A494BD9e',
};
const AGENT_URI = 'https://raw.githubusercontent.com/Obiajulu-gif/memopay-evm/main/agent/memopay-paywall.agent.json';
const abi = parseAbi([
  'function register(string agentURI) returns (uint256 agentId)',
  'event Registered(uint256 indexed agentId, string agentURI, address indexed owner)',
]);

const net = network(process.argv[2] ?? 'celoSepolia');
if (!net.testnet && !process.argv.includes('--mainnet')) throw new Error(`${net.key} is a mainnet: pass --mainnet to confirm.`);
const registry = REGISTRY[net.key];
if (!registry) throw new Error(`No ERC-8004 registry configured for ${net.key}`);

const account = privateKeyToAccount(key('DEPLOYER_KEY')); // the service owner (also deploys; the merchant key only signs, needs no gas)
const publicClient = createPublicClient({ chain: net.chain, transport: http() });
const wallet = createWalletClient({ chain: net.chain, transport: http(), account });
const hash = await wallet.writeContract({ address: registry, abi, functionName: 'register', args: [AGENT_URI] });
const receipt = await publicClient.waitForTransactionReceipt({ hash });
const ev = receipt.logs.map(l => { try { return decodeEventLog({ abi, data: l.data, topics: l.topics }); } catch { return null; } }).find(Boolean);
const agentId = ev && ev.eventName === 'Registered' ? ev.args.agentId.toString() : 'unknown';
saveDeployment(net.key, { agentId, agentTx: hash });
console.log(`Registered agent #${agentId} on ${net.key}\n${net.explorer}/tx/${hash}`);
