import { test } from "node:test";
import assert from "node:assert/strict";
import { numberToHex, zeroAddress, type EIP1193Provider } from "viem";
import { ARC_USDC, arcTestnet } from "../src/lib/arc.ts";
import {
  details,
  authorization,
  assertSession,
  parties,
  parseFile,
  type Order,
} from "../src/lib/walletTest.ts";
import { exampleReceipt, exampleTerms } from "../src/lib/receiptExample.ts";
import { inspectReceipt } from "../src/lib/settlement.ts";
import { examples } from "../src/lib/compare.ts";
const { payer, recipient, hash } = exampleTerms;
const row = examples([], "Solidity Audit")[2];
const order: Order = {
  format: "ProofGraph/wallet-test/1",
  payer,
  recipient,
  body: JSON.stringify(row),
  salt: numberToHex(765, { size: 32 }),
};
test("blocks invalid test parties", () => {
  for (const address of [payer, zeroAddress, ARC_USDC, "0x123", hash])
    assert.throws(() => parties(payer, address));
  assert.throws(() => parties(zeroAddress, recipient));
});
test("restricts authorization to the intended Arc Testnet USDC transfer", () => {
  const a = authorization(order, 5000n);
  assert.equal(a.domain.chainId, 5042002);
  assert.equal(a.domain.verifyingContract, ARC_USDC);
  assert.equal(a.message.from, payer);
  assert.equal(a.message.to, recipient);
  assert.equal(a.message.value, 10000n);
  assert.equal(a.message.validBefore, 5180n);
  assert.equal(a.primaryType, "TransferWithAuthorization");
});
test("account switches and wrong networks stop the flow", async () => {
  const mock = (id: number, who: string) =>
    ({
      request: async ({ method }: { method: string }) => (method === "eth_chainId" ? numberToHex(id) : [who]),
    }) as unknown as EIP1193Provider;
  await assertSession(mock(arcTestnet.id, payer), details(order).payer);
  await assert.rejects(assertSession(mock(1, payer), details(order).payer));
  await assert.rejects(assertSession(mock(arcTestnet.id, recipient), details(order).payer));
});
test("changed scores and new request salts do not match a prior receipt", () => {
  const r = exampleReceipt();
  r.logs[0].topics[2] = details(order).nonce;
  assert.equal(
    inspectReceipt({ ...exampleTerms, nonce: details(order).nonce }, arcTestnet.id, r).state,
    "matched",
  );
  for (const diff of [{ body: JSON.stringify({ ...row, score: 10 }) }, { salt: hash }])
    assert.equal(
      inspectReceipt({ ...exampleTerms, nonce: details({ ...order, ...diff }).nonce }, arcTestnet.id, r)
        .state,
      "mismatch",
    );
  assert.throws(() => details({ ...order, body: JSON.stringify({ ...row, capability: "Research" }) }));
  assert.throws(() => parseFile({ ...order, hash, signature: "unused" }));
  assert.throws(() => parseFile({ ...order, hash: "invalid" }));
});
