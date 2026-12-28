/** Optional single-purchase pilot. No signing until every configured term matches. */
import {
  decodePaymentRequiredHeader,
  decodePaymentResponseHeader,
  encodePaymentSignatureHeader,
} from "@x402/core/http";
import { isAddress, zeroAddress } from "viem";
import { writeFile } from "node:fs/promises";
import { arcTestnet, ARC_USDC, SCORE_PRICE, SCORE_UNITS } from "../src/lib/arc";
import { makePayingFetch } from "../src/lib/x402Client";
import { verifyProof } from "../src/lib/serviceProof";
import { checkSettlement } from "../src/lib/settlement";

const {
  PROOFGRAPH_X402_PAY_TO: recipient,
  PROOFGRAPH_RECEIPT_SIGNER: signer,
  X402_BUYER_PRIVATE_KEY: key,
  PROOFGRAPH_BASE_URL: base,
} = process.env;
if (
  !recipient ||
  !isAddress(recipient) ||
  recipient === zeroAddress ||
  !signer ||
  !isAddress(signer) ||
  signer === zeroAddress ||
  !key ||
  !base ||
  process.argv[2] !== "--pay-test-usdc"
)
  throw Error("Read docs/PILOT.md and configure independent pins before buying.");
const url = new URL("/v2/api/score?agent=42&capability=Solidity%20Audit&x402=require", base);
if (
  url.protocol !== "https:" &&
  !(url.protocol === "http:" && ["127.0.0.1", "localhost"].includes(url.hostname))
)
  throw Error("Use HTTPS or localhost");
const get = (headers?: HeadersInit) =>
  fetch(url, { redirect: "error", headers, signal: AbortSignal.timeout(65000) });
const challenge = await get();
if (challenge.status !== 402) throw Error("No payment challenge. Nothing signed.");
const quote = decodePaymentRequiredHeader(challenge.headers.get("payment-required") ?? "");
const q = quote.accepts[0];
if (
  quote.x402Version !== 2 ||
  quote.accepts.length !== 1 ||
  q.scheme !== "exact" ||
  q.network !== "eip155:" + arcTestnet.id ||
  q.asset.toLowerCase() !== ARC_USDC ||
  q.amount !== SCORE_UNITS.toString() ||
  q.payTo.toLowerCase() !== recipient.toLowerCase() ||
  q.extra?.name !== "USDC" ||
  q.extra?.version !== "2" ||
  q.maxTimeoutSeconds > 120 ||
  (q.extra?.assetTransferMethod && q.extra.assetTransferMethod !== "eip3009")
)
  throw Error("Unexpected quote. Nothing signed.");
const { client, payerAddress } = makePayingFetch(key);
if (payerAddress.toLowerCase() === recipient.toLowerCase()) throw Error("Use distinct accounts");
const payload = await client.createPaymentPayload(quote);
const auth = payload.payload.authorization as { nonce: string; to: string; value: string };
if (auth.to.toLowerCase() !== recipient.toLowerCase() || auth.value !== q.amount)
  throw Error("Payment aborted");
console.log("Sending one authorization for", SCORE_PRICE, "test USDC. Do not retry on an ambiguous result.");
const response = await get({ "payment-signature": encodePaymentSignatureHeader(payload) });
const body = await response.text();
const settlement = decodePaymentResponseHeader(response.headers.get("payment-response") ?? "");
console.log("Reported settlement", settlement.transaction);
if (!response.ok || !settlement.success || !response.headers.has("proofgraph-receipt"))
  throw Error("No signed proof. Check the reported transaction before doing anything else.");
const file = {
  ...JSON.parse(Buffer.from(response.headers.get("proofgraph-receipt")!, "base64").toString()),
  body,
};
const verified = await verifyProof(file, signer, "testnet", {
  agentId: "42",
  capability: "Solidity Audit",
  recipient,
  payer: payerAddress,
  nonce: auth.nonce,
  hash: settlement.transaction,
});
const name = "proofgraph-" + verified.payment.hash + ".json";
await writeFile(name, JSON.stringify(file, null, 2), { flag: "wx", mode: 0o600 });
const result = await checkSettlement(verified.payment);
console.log(name, result.state, result.detail);
if (result.state !== "matched") process.exitCode = 1;
