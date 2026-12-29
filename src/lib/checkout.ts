import {
  decodePaymentRequiredHeader,
  decodePaymentResponseHeader,
  encodePaymentSignatureHeader,
} from "@x402/core/http";
import type { PaymentRequired } from "@x402/core/types";
import {
  createWalletClient,
  custom,
  getAddress,
  recoverTypedDataAddress,
  toHex,
  type Address,
  type EIP1193Provider,
} from "viem";
import { arcTestnet, ARC_USDC, SCORE_UNITS } from "./arc";
import { assertSession, chain, domain, parties, scorePath, types } from "./walletTest";
import { verifyProof, type Proof } from "./serviceProof";
import { parseScore } from "./compare";
export const paidPath = scorePath + "&x402=require";
export const pilotGasFloor = 10n ** 16n;
export type Pins = { buyer: Address; recipient: Address; signer: Address; facilitator: Address };
export function validatePins(input: Pins): Pins {
  const { payer: buyer, recipient } = parties(input.buyer, input.recipient);
  const { payer: signer, recipient: facilitator } = parties(input.signer, input.facilitator);
  if (new Set([buyer, recipient, signer, facilitator]).size !== 4)
    throw Error("Use separate test identities.");
  return { buyer, recipient, signer, facilitator };
}
export function parseQuote(response: Response, pins: Pins): PaymentRequired {
  if (response.status !== 402) throw Error("No challenge");
  const quote = decodePaymentRequiredHeader(response.headers.get("payment-required") ?? "");
  const [q] = quote.accepts;
  if (
    quote.x402Version !== 2 ||
    quote.accepts.length !== 1 ||
    q.network !== "eip155:" + arcTestnet.id ||
    q.scheme !== "exact" ||
    q.asset.toLowerCase() !== ARC_USDC ||
    q.amount !== String(SCORE_UNITS) ||
    getAddress(q.payTo) !== pins.recipient ||
    q.extra?.name !== "USDC" ||
    q.extra?.version !== "2" ||
    (q.extra?.assetTransferMethod !== undefined && q.extra.assetTransferMethod !== "eip3009") ||
    q.maxTimeoutSeconds !== 120
  )
    throw Error("Unexpected terms");
  return quote;
}
const request = (signature?: string) =>
  fetch(paidPath, {
    method: "GET",
    cache: "no-store",
    redirect: "error",
    headers: signature ? { "payment-signature": signature } : {},
    signal: AbortSignal.timeout(signature ? 65000 : 15000),
  });

export async function preflight() {
  const res = await fetch("/v2/api/checkout", {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) return;
  const pins = validatePins(await res.json());
  const [quote, net, gas, balance] = await Promise.all([
    request(),
    chain.getChainId(),
    chain.getBalance({ address: pins.facilitator }),
    chain.getBalance({ address: pins.buyer }),
  ]);
  if (net !== arcTestnet.id) throw Error("Network");
  return {
    pins,
    gas,
    balance,
    quote: parseQuote(quote, pins),
    ready: gas >= pilotGasFloor && balance >= pilotGasFloor,
  };
}
export function makeAuthorization(pins: Pins, now: bigint) {
  return {
    domain,
    types,
    primaryType: "TransferWithAuthorization" as const,
    message: {
      from: pins.buyer,
      to: pins.recipient,
      value: SCORE_UNITS,
      validAfter: now - 30n,
      validBefore: now + 120n,
      nonce: toHex(crypto.getRandomValues(new Uint8Array(32))),
    },
  };
}
export async function readPaidResult(r: Response, pins: Pins, nonce: string, onHash: (hash: string) => void) {
  const settlement = decodePaymentResponseHeader(r.headers.get("payment-response") ?? "");
  if (!/^0x[0-9a-f]{64}$/i.test(settlement.transaction)) throw Error("Missing transaction");
  onHash(settlement.transaction);
  if (
    !r.ok ||
    !settlement.success ||
    settlement.network !== "eip155:" + arcTestnet.id ||
    settlement.payer?.toLowerCase() !== pins.buyer.toLowerCase()
  )
    throw Error("Uncertain settlement");
  const body = await r.text();
  const file: Proof = { ...JSON.parse(atob(r.headers.get("proofgraph-receipt") ?? "")), body };
  await verifyProof(file, pins.signer, "testnet", {
    payer: pins.buyer,
    recipient: pins.recipient,
    agentId: "42",
    capability: "Solidity Audit",
    nonce,
    hash: settlement.transaction,
  });
  parseScore(JSON.parse(body), "42", "Solidity Audit");
  return file;
}
// A signature can move funds. Never retry a signed request, even on timeout.
export async function purchase(
  provider: EIP1193Provider,
  pins: Pins,
  stage: (s: string) => void,
  onHash: (hash: string) => void,
) {
  await assertSession(provider, pins.buyer);
  const [fresh, block] = await Promise.all([preflight(), chain.getBlock({ blockTag: "latest" })]);
  if (!fresh?.ready || JSON.stringify(fresh.pins) !== JSON.stringify(pins)) throw Error("Changed checkout");
  const quote = fresh.quote;
  const typed = makeAuthorization(pins, block.timestamp);
  const client = createWalletClient({
    chain: arcTestnet,
    account: pins.buyer,
    transport: custom(provider, { retryCount: 0 }),
  });
  await assertSession(provider, pins.buyer);
  stage("Review one USDC authorization in your wallet. It expires in two minutes.");
  const signature = await client.signTypedData(typed);
  if ((await recoverTypedDataAddress({ ...typed, signature })) !== pins.buyer) throw Error("Wrong account");
  await assertSession(provider, pins.buyer);
  const m = typed.message;
  const authorization = {
    ...m,
    value: String(m.value),
    validBefore: String(m.validBefore),
    validAfter: String(m.validAfter),
  };
  const header = encodePaymentSignatureHeader({
    x402Version: 2,
    resource: quote.resource,
    accepted: quote.accepts[0],
    payload: { authorization, signature },
  });
  stage("Waiting for the service to settle on Arc. Keep this tab open.");
  return readPaidResult(await request(header), pins, m.nonce, onHash);
}
