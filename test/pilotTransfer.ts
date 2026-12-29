import { test } from "node:test";
import assert from "node:assert/strict";
import { pilotBlock, pilotTransfer as p, verifyPilot } from "../src/lib/pilotTransfer";
import { exampleReceipt } from "../src/lib/receiptExample";
import { padHex } from "viem";
import { ARC_TESTNET_CHAIN_ID } from "../src/lib/arc";
function reader() {
  const receipt = { ...exampleReceipt(), transactionHash: p.hash, blockNumber: BigInt(pilotBlock) };
  const [auth, transfer] = receipt.logs;
  auth.topics[1] = transfer.topics[1] = padHex(p.payer, { size: 32 });
  auth.topics[2] = p.nonce;
  transfer.topics[2] = padHex(p.recipient, { size: 32 });
  return {
    receipt,
    getChainId: async () => ARC_TESTNET_CHAIN_ID,
    getTransactionReceipt: async ({ hash }: { hash: string }) => {
      assert.equal(hash, p.hash);
      return receipt;
    },
  };
}
test("pilot pins the block and both USDC events", async () => {
  const rpc = reader();
  assert.equal((await verifyPilot(rpc)).state, "matched");
  rpc.receipt.blockNumber++;
  assert.equal((await verifyPilot(rpc)).state, "mismatch");
  rpc.receipt.blockNumber--;
  rpc.receipt.logs[0].topics[2] = p.hash;
  assert.equal((await verifyPilot(rpc)).state, "mismatch");
});
test("no positive verdict when the RPC cannot answer", async () => {
  assert.equal(
    (
      await verifyPilot({
        ...reader(),
        getChainId: async () => {
          throw new Error();
        },
      })
    ).state,
    "unavailable",
  );
});
