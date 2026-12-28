import { encodeEventTopics, numberToHex, parseAbi, type Hash } from "viem";
import { ARC_USDC, SCORE_UNITS } from "./arc";

const abi = parseAbi([
  "event AuthorizationUsed(address indexed authorizer, bytes32 indexed nonce)",
  "event Transfer(address indexed from, address indexed to, uint256 value)",
]);
const payer = "0x1111111111111111111111111111111111111111";
const recipient = "0x2222222222222222222222222222222222222222";
const hash = `0x${"ab".repeat(32)}` as Hash;
export const exampleTerms = { payer, recipient, hash };
// Synthetic only. Never send these fixtures to an RPC or an explorer.
export function exampleReceipt(units: bigint = SCORE_UNITS) {
  return {
    transactionHash: hash, to: ARC_USDC, status: "success" as const, blockNumber: 123n,
    logs: [
      { address: ARC_USDC, removed: false, data: "0x" as const,
        topics: encodeEventTopics({ abi, eventName: "AuthorizationUsed", args: { authorizer: payer, nonce: numberToHex(7, { size: 32 }) } }) as [Hash, Hash, Hash] },
      { address: ARC_USDC, removed: false, data: numberToHex(units, { size: 32 }),
        topics: encodeEventTopics({ abi, eventName: "Transfer", args: { from: payer, to: recipient } }) as [Hash, Hash, Hash] },
    ],
  };
}
