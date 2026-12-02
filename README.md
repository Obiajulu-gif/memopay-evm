# MemoPay EVM

Invoice links that settle and reconcile themselves on-chain, now on **Arbitrum, Base and Celo**, plus **pay-per-call for AI agents**.

MemoPay started on Circle's Arc chain ([memopay](https://github.com/Obiajulu-gif/memopay), live at [memopay.vercel.app](https://memopay.vercel.app)). This repo takes the same settlement contract to every EVM chain where Circle issues native USDC (and EURC on Base), and adds an HTTP 402 paywall so AI agents can pay for API calls one call at a time.

## How a payment works

1. **Merchant signs the invoice terms** (EIP-712, no gas): invoice id, merchant, token, exact amount, content hash.
2. **Payer signs one EIP-3009 `ReceiveWithAuthorization`** for exactly that amount. The authorization nonce *is* the invoice digest, so it can never be spent on another invoice.
3. **Payer sends one `pay` transaction** to `MemoPayInvoices`. The contract checks both signatures, refuses paid or cancelled invoices, pulls the USDC and forwards it to the merchant in the same transaction, then emits `InvoicePaid`.
4. **Anyone verifies** the payment from the receipt: the event names the invoice, merchant, payer, token, amount and content hash.

No token approvals, no admin keys, no funds held between transactions.

## Agent pay-per-call

`src/agent/paywall.ts` turns any HTTP endpoint into a paid one:

- A request without payment gets **402** and a merchant-signed MemoPay invoice for that call.
- The agent (`payingFetch`) checks the price against its own limit, checks the invoice names the known settlement contract and network, pays it, and retries with `X-MemoPay-Payment: <invoiceId>:<txHash>`.
- The server verifies the `InvoicePaid` event and serves the call. **One paid invoice buys exactly one call**; replays get 409.

The service is described for agent discovery in [`agent/memopay-paywall.agent.json`](agent/memopay-paywall.agent.json) and can be registered in the ERC-8004 Identity Registry on Celo (`scripts/register-agent.ts`).

## Networks

| Network | USDC | EURC | MemoPayInvoices |
|---|---|---|---|
| Arbitrum Sepolia | `0x75fa…AA4d` | – | see `deployments.json` |
| Base Sepolia | `0x036C…CF7e` | `0x8084…359F` | see `deployments.json` |
| Celo Sepolia | `0x01C5…C44E` | – | see `deployments.json` |
| Arbitrum / Base / Celo mainnet | configured | Base only | not deployed yet |

`npm run check-tokens` reads `name()`, `version()` and `decimals()` of every token on-chain and fails if the EIP-712 domains in `src/chains.ts` are wrong. All eight currently pass.

## Repo layout

```
contracts/contracts/MemoPayInvoices.sol   settlement contract (Solidity 0.8.28)
contracts/contracts/MemoPayInvoices.t.sol 21 Solidity tests (Hardhat 3 + forge-std)
src/chains.ts        networks and Circle token addresses
src/memopay.ts       createInvoice / payInvoice / confirmPayment
src/agent/paywall.ts HTTP 402 paywall (server) and payingFetch (agent)
scripts/             deploy, demos, ERC-8004 registration, local end-to-end test
```

## Run it

```bash
npm install && (cd contracts && npm install)
npm test                         # vitest + 21 Solidity tests
cd contracts && npx hardhat node --port 8547   # terminal 1
npx tsx scripts/e2e-local.ts     # terminal 2: invoice + agent purchase + replay/limit checks
```

Testnets (throwaway keys only, kept in the gitignored `.env.testnet`):

```bash
npm run wallets                          # prints DEPLOYER / MERCHANT / AGENT addresses to fund
npx tsx scripts/deploy.ts baseSepolia    # also arbitrumSepolia, celoSepolia
npx tsx scripts/demo-invoice.ts baseSepolia
npx tsx scripts/demo-agent.ts celoSepolia
npx tsx scripts/register-agent.ts celoSepolia
```

The deploy and registration scripts refuse mainnets on purpose: mainnet deployment happens from the owner's own wallet.

## Status (honest)

- Contract, SDK and agent paywall are built and tested locally (21 Solidity tests, 5 unit tests, local end-to-end pass).
- Testnet deployments and demo transactions are recorded in `deployments.json` as they happen.
- The Arc mainnet original has one 0.05 USDC self-test payment. There are no paying merchants or agent customers yet.

## License

MIT
