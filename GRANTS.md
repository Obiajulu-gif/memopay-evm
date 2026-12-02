# Grant drafts for MemoPay EVM

Drafts only. Before you submit, check each programme's live form and update the testnet links from `deployments.json`.

Shared facts (true as of 2 Dec 2026):
- **Repo:** https://github.com/Obiajulu-gif/memopay-evm (MIT). It has 21 Solidity tests, 5 SDK tests and a local end-to-end test covering an invoice, an agent purchase, replay protection and the agent's price limit.
- **Original product:** on Circle's Arc mainnet, at https://memopay.vercel.app (repo https://github.com/Obiajulu-gif/memopay).
- **Traction:** one 0.05 USDC self-test payment on Arc mainnet. No paying merchants or agent customers yet.
- **Founder:** Emmanuel Okoye, Lagos, Nigeria. Full-stack and smart-contract developer; co-founded ChainMove, a vehicle-financing startup with paying fleet users.

---

## 1. Arbitrum DAO Grants (Questbook): "New Protocols and Ideas" or the closest open domain

**Title:** MemoPay on Arbitrum: self-reconciling USDC invoices and agent pay-per-call

**Problem:** Businesses paid in stablecoins get bare transfers with no invoice reference. Someone has to reconcile them by hand, and many checkouts ask for open-ended token approvals.

**Solution (built):** `MemoPayInvoices` on Arbitrum works with native Circle USDC. It flows in three steps:
1. The merchant signs the invoice terms with EIP-712, at no gas cost.
2. The payer signs one EIP-3009 authorization for exactly that amount. Its nonce is the invoice digest, so it can't be spent on any other invoice.
3. One `pay` transaction checks both signatures and forwards the funds to the merchant in the same transaction. It then emits `InvoicePaid`. There is no admin and no custody.

An HTTP 402 SDK also lets AI agents pay per API call.

**Why Arbitrum:** low fees make small invoices and one-call payments viable, and native USDC with EIP-3009 is already live there.

**Milestones:**
| # | Deliverable | KPI | Amount |
|---|---|---|---|
| 1 | Arbitrum One mainnet deployment plus a web app (invoice links, pay page, CSV export) | Contract verified on Arbiscan; 20 merchants onboarded | $10,000 |
| 2 | Usage | 200 paid invoices on Arbitrum One, verifiable as `InvoicePaid` events | $10,000 |
| 3 | Agent pay-per-call SDK published on npm, with docs and 3 integrations | 1,000 paid agent calls on Arbitrum | $8,000 |
| 4 | Independent security review and public report | All high/medium findings fixed | $7,000 |

**Total:** $35,000. Adjust it to the domain's grant ceiling.

---

## 2. Base Builder Grants (retroactive, 1–5 ETH)

These grants reward products already shipped on Base. **Deploy to Base mainnet and get real payments first**, then nominate the project.

**Pitch (short):** MemoPay is self-reconciling USDC and EURC invoices on Base. A merchant shares a link and the client pays the exact amount in one transaction. An `InvoicePaid` event proves which invoice was paid, by whom and for how much. EURC support means European clients can pay African freelancers in euros. AI agents can also use MemoPay to pay per API call through an HTTP 402 paywall.

**Proof to include once live:**
- the Base mainnet contract address;
- links to paid invoices;
- the number of unique payers and merchants.

---

## 3. Celo Prezenti Season 3: Frontier Pool (AI and agent-economy infrastructure). Closes 29 Dec 2026.

**Requirements and honest gaps:**
- **Working deployment on Celo mainnet** — still needed. The testnet deploy is done; the mainnet deploy must come from your own wallet.
- **Verifiable on-chain activity** — needed. This means real agents paying for calls; it can't be manufactured.
- **ERC-8004 registration** — script ready (`scripts/register-agent.ts`). It is registered on Celo Sepolia first; register on mainnet when deploying.
- **Self Agent ID** — not yet integrated. State it as a commitment in the application.
- **Activation path for the first 10–100 agents** — described below.

**Title:** MemoPay Paywall: exact-amount USDC settlement for agent-to-agent calls on Celo

**What it is:** a settlement rail and SDK for agent-to-agent payments, in four steps:
1. A service answers HTTP 402 with a merchant-signed invoice for that call.
2. The agent checks the price against its own limit, and checks that the invoice names the known settlement contract and network.
3. The agent pays exactly that amount in USDC with one EIP-3009 authorization through `MemoPayInvoices`.
4. The service verifies the `InvoicePaid` event before serving the call.

One payment buys exactly one call, and replays are rejected. There are no allowances and no custody.

**Who uses it and why:**
- **API providers** that want per-call revenue without accounts or API keys.
- **Agent developers** who want hard spending limits.
- **MiniPay apps**, because the payment is plain USDC on Celo.

**Activation path:**
1. **Paid endpoints:** wrap 3 of our own useful endpoints (a solar-sizing calculator, an FX quote and an invoice parser) as paid services.
2. **Agent frameworks:** publish integrations for two agent frameworks.
3. **Builder outreach:** onboard 10 Celo builders through the Celo Discord and the Prezenti community.

**Milestones (Frontier):**
| # | Deliverable | Verifiable by | Amount |
|---|---|---|---|
| 1 | Celo mainnet deployment, ERC-8004 registration and Self Agent ID check on agent payers | Contract plus registry entry on Celoscan | $5,000 |
| 2 | 3 paid endpoints live, with an SDK on npm | 500 paid agent calls on Celo mainnet | $7,000 |
| 3 | 10 external agents or services using it | 2,000 paid calls from 10 or more distinct payer addresses | $8,000 |

**Total:** $20,000.
