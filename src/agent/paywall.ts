// HTTP 402 pay-per-call for AI agents, settled by MemoPayInvoices.
//
// Server: a request without payment gets `402` plus a merchant-signed MemoPay invoice for that call.
// Client (agent): signs an exact-amount EIP-3009 authorization, submits `pay`, then retries with
// `X-MemoPay-Payment: <invoiceId>:<txHash>`. The server checks the InvoicePaid event in the receipt
// (right settlement contract, invoice id, merchant, token, amount, content hash) and serves the call once.
import { randomUUID } from 'node:crypto';
import type { Account, Hex, PublicClient, WalletClient } from 'viem';
import type { MemoPayNetwork, StableToken } from '../chains.js';
import { createInvoice, payInvoice, type SignedInvoice } from '../memopay.js';
import { verifySettlement } from '../verify.js';

export const PAYMENT_HEADER = 'x-memopay-payment';

type WireInvoice = Omit<SignedInvoice, 'invoice'> & { invoice: Omit<SignedInvoice['invoice'], 'amount'> & { amount: string } };

const toWire = (s: SignedInvoice): WireInvoice => ({ ...s, invoice: { ...s.invoice, amount: s.invoice.amount.toString() } });
const fromWire = (w: WireInvoice): SignedInvoice => ({ ...w, invoice: { ...w.invoice, amount: BigInt(w.invoice.amount) } });

export type PaywallOptions = {
  net: MemoPayNetwork;
  merchant: WalletClient & { account: Account };
  publicClient: PublicClient;
  token: StableToken;
  /** Price per call in token units (6 decimals). */
  price: bigint;
  /** How long an issued invoice may be paid, in ms. */
  ttlMs?: number;
};

export type PaywallDecision =
  | { status: 200; payer: Hex }
  | { status: 402; body: { error: string; memopay: WireInvoice } }
  | { status: 400 | 409; body: { error: string } };

/** Framework-agnostic paywall: call `check(resource, paymentHeader)` per request. */
export function createPaywall(o: PaywallOptions) {
  const ttl = o.ttlMs ?? 10 * 60_000;
  // ponytail: in-memory invoice book; use a database when running more than one server process.
  const issued = new Map<string, { signed: SignedInvoice; resource: string; expires: number; usedTx?: Hex }>();

  async function quote(resource: string): Promise<PaywallDecision> {
    const signed = await createInvoice({
      net: o.net, merchant: o.merchant, token: o.token, amount: o.price, uuid: randomUUID(),
      content: { kind: 'agent-call', resource, price: o.price.toString(), token: o.token.symbol },
    });
    issued.set(signed.invoice.id.toLowerCase(), { signed, resource, expires: Date.now() + ttl });
    return { status: 402, body: { error: 'payment_required', memopay: toWire(signed) } };
  }

  async function check(resource: string, paymentHeader?: string | null): Promise<PaywallDecision> {
    if (!paymentHeader) return quote(resource);
    const [id, tx] = paymentHeader.split(':') as [Hex, Hex];
    const entry = id && issued.get(id.toLowerCase());
    if (!entry || !/^0x[0-9a-fA-F]{64}$/.test(tx ?? '')) return { status: 400, body: { error: 'unknown_invoice' } };
    if (entry.resource !== resource) return { status: 400, body: { error: 'invoice_for_other_resource' } };
    if (entry.usedTx) return { status: 409, body: { error: 'invoice_already_used' } };
    const receipt = await o.publicClient.waitForTransactionReceipt({ hash: tx, timeout: 30_000 });
    const res = verifySettlement(receipt, { settlement: entry.signed.settlement, ...entry.signed.invoice });
    if (!res.ok) return { status: 400, body: { error: res.reason } };
    entry.usedTx = tx; // one paid invoice buys exactly one call
    return { status: 200, payer: res.payer };
  }

  return { check, issued };
}

/** Agent-side fetch: pays MemoPay 402 quotes up to `maxPrice` per call, then retries once. */
export async function payingFetch(
  url: string,
  o: { net: MemoPayNetwork; payer: WalletClient & { account: Account }; publicClient: PublicClient; maxPrice: bigint },
  init: RequestInit = {},
): Promise<Response & { paidTx?: Hex }> {
  const first = await fetch(url, init);
  if (first.status !== 402) return first;
  const body = (await first.json()) as { memopay?: WireInvoice };
  if (!body.memopay) throw new Error('402 without a MemoPay invoice');
  const signed = fromWire(body.memopay);
  if (signed.network !== o.net.key) throw new Error(`Invoice is for ${signed.network}, agent is on ${o.net.key}`);
  if (signed.invoice.amount > o.maxPrice) throw new Error(`Price ${signed.invoice.amount} exceeds limit ${o.maxPrice}`);
  // The agent only ever authorizes payments into the known MemoPayInvoices deployment.
  if (!o.net.settlement || signed.settlement.toLowerCase() !== o.net.settlement.toLowerCase()) {
    throw new Error('Invoice names an unknown settlement contract');
  }
  const tx = await payInvoice({ net: o.net, payer: o.payer, publicClient: o.publicClient, signed });
  await o.publicClient.waitForTransactionReceipt({ hash: tx });
  const headers = new Headers(init.headers);
  headers.set(PAYMENT_HEADER, `${signed.invoice.id}:${tx}`);
  const paid = (await fetch(url, { ...init, headers })) as Response & { paidTx?: Hex };
  paid.paidTx = tx;
  return paid;
}
