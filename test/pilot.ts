import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { numberToHex } from "viem";
import { encodePaymentSignatureHeader, encodePaymentResponseHeader } from "@x402/core/http";
import { ARC_USDC } from "../src/lib/arc.ts";
import { examples, rank, parseIds, parseScore, verdict, type Seed } from "../src/lib/compare.ts";
import { inspectReceipt } from "../src/lib/settlement.ts";
import { exampleTerms, exampleReceipt } from "../src/lib/receiptExample.ts";
import { verifyProof, type Proof } from "../src/lib/serviceProof.ts";
import { issueProof } from "../src/lib/issueProof.ts";
import { makePayingFetch } from "../src/lib/x402Client.ts";

const seeds: Seed[] = Array.from({ length: 19 }, (_, i) =>
  JSON.parse(readFileSync("public/evidence/seed-" + String(i + 1).padStart(2, "0") + ".json", "utf8")),
);
const rows = rank(examples(seeds, "Solidity Audit"));
test("compares task-specific evidence without mutating results", () => {
  assert.equal(rows[0].agent.agentId, "42");
  assert.equal(rows[0].counts.evidence, 4);
  assert.equal(rank(examples(seeds, "Research"))[0].agent.agentId, "2");
  assert.equal(rank(examples(seeds, "Coding"))[0].agent.agentId, "6");
  assert.equal(verdict(examples([], "Research")), "No evidence");
  assert.equal(verdict([rows[0], rows[0]]), "Tied leaders");
  assert.equal(verdict(examples(seeds, "Data Analysis")), "Limited evidence");
});
test("rejects mismatched responses and malformed lists", () => {
  for (const input of ["", "1", "1,1", "02,2", "-3,4", "1,2,3,4,5", "2," + String(1n << 256n)])
    assert.throws(() => parseIds(input));
  assert.deepEqual(parseIds("2, 6 42"), ["2", "6", "42"]);
  assert.throws(() => parseScore(rows[0], "2", "Solidity Audit"));
  assert.throws(() => parseScore(rows[0], "42", "Coding"));
  assert.throws(() => parseScore({ ...rows[0], evidence: [] }, "42", "Solidity Audit"));
});
test("refuses the wrong authorization even for a matching transfer", () => {
  const r = exampleReceipt();
  assert.equal(
    inspectReceipt({ ...exampleTerms, nonce: numberToHex(8, { size: 32 }) }, 5042002, r).state,
    "mismatch",
  );
  assert.equal(
    inspectReceipt({ ...exampleTerms, nonce: numberToHex(7, { size: 32 }) }, 5042002, r).state,
    "matched",
  );
});
test("SDK payload, simulated settlement, issuer and independent buyer agree", async () => {
  const key = generatePrivateKey(),
    signer = privateKeyToAccount(key).address;
  const { client, payerAddress } = makePayingFetch(generatePrivateKey());
  const network = "eip155:5042002" as const;
  const { recipient, hash } = exampleTerms;
  const payload = await client.createPaymentPayload({
    x402Version: 2,
    resource: {
      url: "https://example.invalid/v2/api/score",
      description: "Score",
      mimeType: "application/json",
    },
    accepts: [
      {
        network,
        scheme: "exact",
        asset: ARC_USDC,
        amount: "10000",
        payTo: recipient,
        maxTimeoutSeconds: 120,
        extra: { name: "USDC", version: "2" },
      },
    ],
  });
  const auth = encodePaymentSignatureHeader(payload);
  const paid = encodePaymentResponseHeader({
    network,
    transaction: hash,
    payer: payerAddress,
    success: true,
  });
  const body = JSON.stringify(rows[0]);
  const proof: Proof = { ...(await issueProof(auth, paid, body, recipient, key)), body };
  const pin = {
    agentId: "42",
    capability: "Solidity Audit",
    payer: payerAddress,
    recipient,
    hash,
    nonce: (payload.payload.authorization as { nonce: string }).nonce,
  };
  const checked = await verifyProof(proof, signer, "testnet", pin);
  assert.equal(checked.result.score, rows[0].score);
  assert.equal(checked.payment.nonce, pin.nonce);
  await assert.rejects(issueProof(auth, paid, body, payerAddress, key));
  await assert.rejects(
    issueProof(
      auth,
      encodePaymentResponseHeader({ network, transaction: hash, payer: payerAddress, success: false }),
      body,
      recipient,
      key,
    ),
  );
  await assert.rejects(verifyProof(proof, recipient, "testnet"));
  await assert.rejects(verifyProof(proof, signer, "example"));
  await assert.rejects(verifyProof({ ...proof, mode: "example" }, signer, "example"));
  await assert.rejects(verifyProof({ ...proof, body: body + " " }, signer, "testnet"));
  await assert.rejects(
    verifyProof({ ...proof, body: JSON.stringify({ ...rows[0], score: 100 }) }, signer, "testnet"),
  );
  for (const changed of [
    { agentId: "2" },
    { capability: "Coding" },
    { payer: recipient },
    { recipient: payerAddress },
    { nonce: hash },
    { hash: pin.nonce },
  ])
    await assert.rejects(verifyProof(proof, signer, "testnet", { ...pin, ...changed }));
});
