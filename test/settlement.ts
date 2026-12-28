import assert from "node:assert/strict";
import { test } from "node:test";
import { TransactionReceiptNotFoundError, zeroAddress } from "viem";
import { arcTestnet, SCORE_UNITS } from "../src/lib/arc.ts";
import { exampleReceipt, exampleTerms as terms } from "../src/lib/receiptExample.ts";
import { checkSettlement, countOnce, inspectReceipt } from "../src/lib/settlement.ts";

const chain = arcTestnet.id;
const hash = terms.hash;
const good = exampleReceipt();
const [auth, transfer] = good.logs;
const other = "0x3333333333333333333333333333333333333333";
const receipt = async () => good;

test("matches exact direct USDC settlement using the ERC-20 scale", async () => {
  assert.equal(SCORE_UNITS, 10000n);
  const r = await checkSettlement(terms, { getChainId: async () => chain, getTransactionReceipt: receipt });
  assert.equal(r.state, "matched");
  assert.equal(r.block, "123");
});
for (const [name, r] of Object.entries({
  "wrong hash": { ...good, transactionHash: `0x${"00".repeat(32)}` as const },
  "failed receipt": { ...good, status: "reverted" as const },
  "router call": { ...good, to: other as `0x${string}` },
  "different token": { ...good, logs: [auth, { ...transfer, address: other as `0x${string}` }] },
  "missing authorization": { ...good, logs: [transfer] },
  "multiple authorizations": { ...good, logs: [auth, auth, transfer] },
  "multiple transfers": { ...good, logs: [auth, transfer, transfer] },
  "removed log": { ...good, logs: [auth, { ...transfer, removed: true }] },
  "malformed amount": { ...good, logs: [auth, { ...transfer, data: "0x2710" as const }] },
  "underpayment": exampleReceipt(9999n),
  "overpayment": exampleReceipt(10001n),
  "native unit confusion": exampleReceipt(10n ** 16n),
})) {
  test("rejects " + name, () => assert.equal(inspectReceipt(terms, chain, r).state, "mismatch"));
}
test("matches both supplied parties", () => {
  for (const field of ["payer", "recipient"])
    assert.equal(inspectReceipt({ ...terms, [field]: other }, chain, good).state, "mismatch");
});
test("ignores malformed inputs before any RPC calls", async () => {
  let reads = 0;
  for (const invalid of [{ hash: "0x123" }, { payer: zeroAddress }, { recipient: terms.payer }, { payer: "bad" }]) {
    const r = await checkSettlement({ ...terms, ...invalid }, {
      getChainId: async () => { reads++; return chain; }, getTransactionReceipt: receipt,
    });
    assert.equal(r.state, "invalid");
  }
  assert.equal(reads, 0);
});
test("stops on another chain", async () => {
  const r = await checkSettlement(terms, { getChainId: async () => 1, getTransactionReceipt: receipt });
  assert.equal(r.state, "mismatch");
});
test("distinguishes missing receipt from RPC failure", async () => {
  for (const err of [new TransactionReceiptNotFoundError({ hash }), new Error("offline")]) {
    const r = await checkSettlement(terms, {
      getChainId: async () => chain, getTransactionReceipt: async () => { throw err; },
    });
    assert.equal(r.state, err instanceof TransactionReceiptNotFoundError ? "missing" : "unavailable");
  }
});
test("counts each matched hash once per run, regardless of casing", () => {
  const seen = new Set<string>();
  const match = inspectReceipt(terms, chain, good);
  countOnce(hash, inspectReceipt(terms, chain, exampleReceipt(0n)), seen);
  assert.equal(seen.size, 0);
  assert.equal(countOnce(hash, match, seen).state, "matched");
  assert.equal(countOnce(hash.toUpperCase(), match, seen).state, "duplicate");
  assert.equal(seen.size, 1);
});
