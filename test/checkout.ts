import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import {
  encodePaymentRequiredHeader,
  encodePaymentResponseHeader,
  encodePaymentSignatureHeader,
} from "@x402/core/http";
import { ARC_USDC } from "../src/lib/arc";
import { examples } from "../src/lib/compare";
import { validatePins, parseQuote, makeAuthorization, readPaidResult, paidPath } from "../src/lib/checkout";
import { pilotGate } from "../src/lib/pilotGate";
import { issueProof } from "../src/lib/issueProof";
import { exampleTerms } from "../src/lib/receiptExample";

const serviceKey = generatePrivateKey();
const buyer = privateKeyToAccount(generatePrivateKey());
const pins = validatePins({
  buyer: buyer.address,
  recipient: exampleTerms.recipient,
  signer: privateKeyToAccount(serviceKey).address,
  facilitator: privateKeyToAccount(generatePrivateKey()).address,
});
const network = "eip155:5042002" as const;
const terms = {
  network,
  scheme: "exact",
  amount: "10000",
  payTo: pins.recipient,
  asset: ARC_USDC,
  extra: { name: "USDC", version: "2" },
  maxTimeoutSeconds: 120,
};
const resource = {
  url: "https://example.invalid" + paidPath,
  description: "Score",
  mimeType: "application/json",
};
function challenge(changes: object = {}) {
  return new Response(null, {
    status: 402,
    headers: {
      "payment-required": encodePaymentRequiredHeader({
        x402Version: 2,
        resource,
        accepts: [{ ...terms, ...changes }],
      }),
    },
  });
}
test("checkout rejects any changed payment term before signing", () => {
  assert.equal(parseQuote(challenge(), pins).accepts[0].amount, "10000");
  for (const changes of [
    { network: "eip155:1" },
    { scheme: "upto" },
    { asset: buyer.address },
    { amount: "10001" },
    { payTo: pins.facilitator },
    { extra: { name: "USDC", version: "1" } },
    { extra: { ...terms.extra, assetTransferMethod: "permit2" } },
    { maxTimeoutSeconds: 600 },
  ]) {
    assert.throws(() => parseQuote(challenge(changes), pins));
  }
  assert.throws(() => parseQuote(new Response(), pins));
  assert.throws(() => validatePins({ ...pins, signer: pins.buyer }));
});
test("only an explicit pilot request can enter the payment path", () => {
  function gate(path: string, headers: Record<string, string> = {}) {
    return pilotGate(new URL(path, "http://localhost"), new Headers(headers), pins.buyer, pins.recipient);
  }
  assert.equal(gate("/v2/api/score"), "free");
  assert.equal(gate(paidPath), "challenge");
  assert.equal(gate(paidPath + "&agent=3"), "reject");
  assert.equal(gate(paidPath.replace("42&", "43&")), "reject");
  assert.equal(gate(paidPath, { "x-payment": "legacy" }), "reject");
  assert.equal(gate(paidPath, { "payment-signature": "malformed" }), "reject");
  assert.equal(gate("/v2/api/score", { "payment-signature": "malformed" }), "reject");
});
test("test wallet signature, simulated payment response and service receipt round trip", async () => {
  const typed = makeAuthorization(pins, 100000n);
  const { nonce, value, validBefore, validAfter } = typed.message;
  assert.equal(value, 10000n);
  assert.equal(validBefore, 100120n);
  assert.notEqual(nonce, makeAuthorization(pins, 100000n).message.nonce);
  const signature = await buyer.signTypedData(typed);
  const authorization = {
    ...typed.message,
    value: String(value),
    validBefore: String(validBefore),
    validAfter: String(validAfter),
  };
  const signed = encodePaymentSignatureHeader({
    x402Version: 2,
    resource,
    accepted: terms,
    payload: { authorization, signature },
  });
  const headers = new Headers({ "payment-signature": signed });
  assert.equal(pilotGate(new URL(resource.url), headers, pins.buyer, pins.recipient), "signed");
  assert.equal(pilotGate(new URL(resource.url), headers, pins.signer, pins.recipient), "reject");
  const paid = encodePaymentResponseHeader({
    network,
    transaction: exampleTerms.hash,
    payer: pins.buyer,
    success: true,
  });
  const seeds = Array.from({ length: 19 }, (_, i) =>
    JSON.parse(readFileSync("public/evidence/seed-" + String(i + 1).padStart(2, "0") + ".json", "utf8")),
  );
  const body = JSON.stringify(examples(seeds, "Solidity Audit").find((r) => r.agent.agentId === "42"));
  const proof = await issueProof(signed, paid, body, pins.recipient, serviceKey);
  const response = (text = body) =>
    new Response(text, {
      headers: {
        "payment-response": paid,
        "proofgraph-receipt": Buffer.from(JSON.stringify(proof)).toString("base64"),
      },
    });
  let hash = "";
  const capture = (h: string) => {
    hash = h;
  };
  assert.equal((await readPaidResult(response(), pins, nonce, capture)).body, body);
  assert.equal(hash, exampleTerms.hash);
  await assert.rejects(readPaidResult(response(body + " "), pins, nonce, capture));
  await assert.rejects(readPaidResult(response(), pins, exampleTerms.hash, capture));
  await assert.rejects(readPaidResult(response(), { ...pins, signer: pins.facilitator }, nonce, capture));
});
