// Prints gas and USDC balances of the testnet wallets on every testnet.
import { createPublicClient, formatUnits, http, parseAbi } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { NETWORKS } from '../src/chains.js';
import { key } from '../src/env.js';

const who = { DEPLOYER: privateKeyToAccount(key('DEPLOYER_KEY')).address, AGENT: privateKeyToAccount(key('AGENT_KEY')).address };
const abi = parseAbi(['function balanceOf(address) view returns (uint256)']);
for (const net of Object.values(NETWORKS).filter(n => n.testnet)) {
  const pc = createPublicClient({ chain: net.chain, transport: http() });
  for (const [name, addr] of Object.entries(who)) {
    const [gas, usdc] = await Promise.all([pc.getBalance({ address: addr }), pc.readContract({ address: net.usdc.address, abi, functionName: 'balanceOf', args: [addr] })]);
    console.log(net.key.padEnd(16), name.padEnd(9), `${formatUnits(gas, 18)} ${net.chain.nativeCurrency.symbol}`.padEnd(30), `${formatUnits(usdc, 6)} USDC`);
  }
}
