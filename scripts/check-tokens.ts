// Reads name(), version(), decimals() of every configured stablecoin and compares them with src/chains.ts.
import { createPublicClient, http, parseAbi } from 'viem';
import { NETWORKS } from '../src/chains.js';

const abi = parseAbi([
  'function name() view returns (string)',
  'function version() view returns (string)',
  'function decimals() view returns (uint8)',
  'function RECEIVE_WITH_AUTHORIZATION_TYPEHASH() view returns (bytes32)',
]);

let bad = 0;
for (const net of Object.values(NETWORKS)) {
  const client = createPublicClient({ chain: net.chain, transport: http() });
  for (const t of [net.usdc, net.eurc].filter(Boolean)) {
    try {
      const [name, version, decimals] = await Promise.all([
        client.readContract({ address: t!.address, abi, functionName: 'name' }),
        client.readContract({ address: t!.address, abi, functionName: 'version' }),
        client.readContract({ address: t!.address, abi, functionName: 'decimals' }),
      ]);
      await client.readContract({ address: t!.address, abi, functionName: 'RECEIVE_WITH_AUTHORIZATION_TYPEHASH' });
      const ok = name === t!.name && version === t!.version && decimals === t!.decimals;
      if (!ok) bad++;
      console.log(`${ok ? 'OK ' : 'BAD'} ${net.key} ${t!.symbol} name="${name}" version="${version}" decimals=${decimals}`);
    } catch (e) {
      bad++;
      console.log(`ERR ${net.key} ${t!.symbol} ${(e as Error).message.split('\n')[0]}`);
    }
  }
}
process.exit(bad ? 1 : 0);
