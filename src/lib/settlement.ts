import {
  createPublicClient, http, isAddress, padHex, toEventSelector, zeroAddress,
  TransactionReceiptNotFoundError, type Address, type Hash, type Log,
} from "viem";
import { arcTestnet, ARC_USDC, SCORE_UNITS } from "./arc";

export type Expected = { hash: string; payer: string; recipient: string; nonce?: string };
type Receipt = {
  status: "success" | "reverted";
  to: Address | null;
  transactionHash: Hash;
  blockNumber: bigint;
  logs: readonly Pick<Log, "address" | "topics" | "data" | "removed">[];
};
export type Result = {
  state: "matched" | "mismatch" | "invalid" | "missing" | "unavailable" | "duplicate";
  detail: string;
  block?: string;
};
const transfer = toEventSelector("Transfer(address,address,uint256)");
const authorization = toEventSelector("AuthorizationUsed(address,bytes32)");
const word = (s: unknown): s is Hash => typeof s === "string" && /^0x[0-9a-fA-F]{64}$/.test(s);
const mismatch = (detail: string): Result => ({ state: "mismatch", detail });

function validate({ hash, payer, recipient }: Expected): Result | undefined {
  if (!word(hash)) return { state: "invalid", detail: "Enter a 32-byte transaction hash." };
  if (![payer, recipient].every(a => isAddress(a) && a !== zeroAddress))
    return { state: "invalid", detail: "Enter valid, nonzero payer and recipient addresses." };
  if (payer.toLowerCase() === recipient.toLowerCase())
    return { state: "invalid", detail: "Payer and recipient must differ." };
}

// Strictly for the current direct USDC facilitator. A match alone cannot identify a query.
export function inspectReceipt(e: Expected, chainId: number, r: Receipt): Result {
  const error = validate(e);
  if (error) return error;
  if (chainId !== arcTestnet.id) return mismatch("Wrong network.");
  if (r.transactionHash.toLowerCase() !== e.hash.toLowerCase()) return mismatch("Wrong transaction.");
  if (r.status !== "success") return mismatch("Transaction reverted.");
  if (r.to?.toLowerCase() !== ARC_USDC) return mismatch("Expected a direct call to Arc USDC.");
  const logs = r.logs.filter(l => !l.removed && l.address.toLowerCase() === ARC_USDC);
  const transfers = logs.filter(l => l.topics[0]?.toLowerCase() === transfer);
  const used = logs.filter(l => l.topics[0]?.toLowerCase() === authorization);
  const payer = padHex(e.payer.toLowerCase() as Address, { size: 32 });
  const recipient = padHex(e.recipient.toLowerCase() as Address, { size: 32 });
  if (used.length !== 1 || used[0].topics.length !== 3 || used[0].topics[1]?.toLowerCase() !== payer ||
      !word(used[0].topics[2]) || used[0].data !== "0x")
    return mismatch("Expected one USDC authorization from the payer.");
  if (e.nonce !== undefined && (!word(e.nonce) || e.nonce.toLowerCase() !== used[0].topics[2]?.toLowerCase()))
    return mismatch("This authorization belongs to another request.");
  if (transfers.length !== 1 || transfers[0].topics.length !== 3)
    return mismatch("Expected exactly one Arc USDC transfer.");
  const { topics, data } = transfers[0];
  if (topics[1]?.toLowerCase() !== payer) return mismatch("The transfer came from another payer.");
  if (topics[2]?.toLowerCase() !== recipient) return mismatch("The recipient differs from the quote.");
  if (!word(data) || BigInt(data) !== SCORE_UNITS) return mismatch("The amount differs from the score price.");
  return { state: "matched", detail: "USDC authorization and transfer match the supplied terms.", block: String(r.blockNumber) };
}

const rpc = createPublicClient({ chain: arcTestnet, transport: http(undefined, { retryCount: 1, timeout: 8000 }) });
type Reader = { getChainId(): Promise<number>; getTransactionReceipt(args: { hash: Hash }): Promise<Receipt> };

export async function checkSettlement(e: Expected, reader: Reader = rpc): Promise<Result> {
  const error = validate(e);
  if (error) return error;
  try {
    const chain = await reader.getChainId();
    if (chain !== arcTestnet.id) return mismatch("Wrong network.");
    const receipt = await reader.getTransactionReceipt({ hash: e.hash as Hash });
    return inspectReceipt(e, chain, receipt);
  } catch (err) {
    return err instanceof TransactionReceiptNotFoundError
      ? { state: "missing", detail: "No receipt yet. Check the hash or retry after confirmation." }
      : { state: "unavailable", detail: "Could not read Arc Testnet. Please retry." };
  }
}

// Run-scoped accounting only. Never count the same transfer twice.
export function countOnce(hash: string, result: Result, seen: Set<string>): Result {
  if (result.state !== "matched") return result;
  const key = hash.toLowerCase();
  if (seen.has(key)) return { state: "duplicate", detail: "Already counted in this run." };
  seen.add(key);
  return result;
}
