// High-level MemoPay flow on any supported EVM chain: merchant signs invoice terms (no gas),
// payer signs an exact-amount EIP-3009 authorization and submits one `pay` transaction,
// anyone verifies the InvoicePaid event from the receipt.
import { keccak256, stringToHex, type Account, type Hex, type PublicClient, type WalletClient } from 'viem';
import type { MemoPayNetwork, StableToken } from './chains.js';
import { invoiceTypedData, payCallData, receiveAuthTypedData, settlementAbi, type SettlementInvoice } from './settlement.js';
import { verifySettlement, type VerifyResult } from './verify.js';

export type SignedInvoice = { network: string; settlement: Hex; invoice: SettlementInvoice; merchantSig: Hex };

/** Canonical content hash: keccak256 of the invoice JSON with sorted keys. */
export function contentHash(content: Record<string, unknown>): Hex {
  const sorted = JSON.stringify(content, Object.keys(content).sort());
  return keccak256(stringToHex(sorted));
}

export function invoiceId(uuid: string): Hex {
  return keccak256(stringToHex(`memopay:v1:${uuid}`));
}

function settlementOf(net: MemoPayNetwork): Hex {
  if (!net.settlement) throw new Error(`MemoPayInvoices is not deployed on ${net.key} yet (see deployments.json)`);
  return net.settlement;
}

export async function createInvoice(p: {
  net: MemoPayNetwork;
  merchant: WalletClient & { account: Account };
  token: StableToken;
  amount: bigint; // token units, 6 decimals
  uuid: string;
  content: Record<string, unknown>;
}): Promise<SignedInvoice> {
  const settlement = settlementOf(p.net);
  const invoice: SettlementInvoice = {
    id: invoiceId(p.uuid),
    merchant: p.merchant.account.address,
    token: p.token.address,
    amount: p.amount,
    contentHash: contentHash(p.content),
  };
  const merchantSig = await p.merchant.signTypedData({
    account: p.merchant.account,
    ...invoiceTypedData(settlement, p.net.chain.id, invoice),
  });
  return { network: p.net.key, settlement, invoice, merchantSig };
}

export async function payInvoice(p: {
  net: MemoPayNetwork;
  payer: WalletClient & { account: Account };
  publicClient: PublicClient;
  signed: SignedInvoice;
  validForSeconds?: number;
}): Promise<Hex> {
  const { invoice, merchantSig, settlement } = p.signed;
  const token = [p.net.usdc, p.net.eurc].find(t => t && t.address.toLowerCase() === invoice.token.toLowerCase());
  if (!token) throw new Error(`Token ${invoice.token} is not a MemoPay token on ${p.net.key}`);

  // The authorization nonce is the invoice digest, so it can only ever pay this invoice.
  const digest = await p.publicClient.readContract({
    address: settlement, abi: settlementAbi, functionName: 'hashInvoice', args: [invoice],
  });
  const validBefore = BigInt(Math.floor(Date.now() / 1000) + (p.validForSeconds ?? 3600));
  const signature = await p.payer.signTypedData({
    account: p.payer.account,
    ...receiveAuthTypedData({
      token: token.address, tokenName: token.name, tokenVersion: token.version, chainId: p.net.chain.id,
      from: p.payer.account.address, to: settlement, value: invoice.amount, validBefore, nonce: digest,
    }),
  });

  const data = payCallData(invoice, merchantSig, {
    from: p.payer.account.address, value: invoice.amount, validAfter: 0n, validBefore, nonce: digest, signature,
  });
  // Simulate first so a bad payment fails before it costs gas.
  await p.publicClient.call({ account: p.payer.account.address, to: settlement, data });
  return p.payer.sendTransaction({ account: p.payer.account, chain: p.net.chain, to: settlement, data });
}

export async function confirmPayment(publicClient: PublicClient, signed: SignedInvoice, hash: Hex): Promise<VerifyResult> {
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  return verifySettlement(receipt, { settlement: signed.settlement, ...signed.invoice });
}
