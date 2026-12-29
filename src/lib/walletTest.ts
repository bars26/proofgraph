import {
  createPublicClient,
  createWalletClient,
  custom,
  http,
  getAddress,
  parseAbi,
  parseSignature,
  isAddress,
  zeroAddress,
  keccak256,
  stringToHex,
  toHex,
  recoverTypedDataAddress,
  type Address,
  type Hash,
  type EIP1193Provider,
} from "viem";
import { z } from "zod";
import { ARC_USDC, arcTestnet, SCORE_UNITS } from "./arc";
import { parseScore } from "./compare";
import { checkSettlement } from "./settlement";

export const scorePath = "/v2/api/score?agent=42&capability=Solidity%20Audit";
export const domain = { name: "USDC", version: "2", chainId: arcTestnet.id, verifyingContract: ARC_USDC } as const;
export const types = {
  TransferWithAuthorization: [
    { name: "from", type: "address" },
    { name: "to", type: "address" },
    { name: "value", type: "uint256" },
    { name: "validAfter", type: "uint256" },
    { name: "validBefore", type: "uint256" },
    { name: "nonce", type: "bytes32" },
  ],
} as const;
const abi = parseAbi([
  "function balanceOf(address owner) view returns (uint256)",
  "function transferWithAuthorization(address from,address to,uint256 value,uint256 validAfter,uint256 validBefore,bytes32 nonce,uint8 v,bytes32 r,bytes32 s)",
]);
export const chain = createPublicClient({
  chain: arcTestnet,
  transport: http(undefined, { retryCount: 1, timeout: 8000 }),
});
const word = z.string().regex(/^0x[0-9a-fA-F]{64}$/);
const addr = z.string().refine((v) => isAddress(v) && v !== zeroAddress && v.toLowerCase() !== ARC_USDC);
const schema = z
  .object({
    format: z.literal("ProofGraph/wallet-test/1"),
    payer: addr,
    recipient: addr,
    salt: word,
    body: z.string().min(1).max(500000),
  })
  .strict();
export type Order = z.infer<typeof schema>;
export type ReceiptFile = Order & { hash: Hash };
export function parties(from: string, to: string) {
  const payer = getAddress(addr.parse(from)),
    recipient = getAddress(addr.parse(to));
  if (payer === recipient) throw Error("Use two different accounts.");
  return { payer, recipient };
}
// The payer commits to a specific public score response. This is a separate
// domain from the server-issued x402 proof, and never grants API access.
export function details(input: Order) {
  const order = schema.parse(input);
  const { payer, recipient } = parties(order.payer, order.recipient);
  const row = parseScore(JSON.parse(order.body), "42", "Solidity Audit");
  const digest = keccak256(stringToHex(order.body));
  const nonce = keccak256(
    stringToHex(
      JSON.stringify([
        order.format,
        arcTestnet.id,
        ARC_USDC,
        SCORE_UNITS.toString(),
        payer,
        recipient,
        order.salt,
        digest,
      ]),
    ),
  );
  return { row, digest, nonce, payer, recipient };
}
export function parseFile(raw: unknown): ReceiptFile {
  const file = schema.extend({ hash: word }).parse(raw);
  return { ...file, hash: file.hash as Hash };
}
export async function verifyFile(raw: unknown) {
  const { hash, ...order } = parseFile(raw);
  const { payer, recipient, nonce, row } = details(order);
  const result = await checkSettlement({ hash, payer, recipient, nonce });
  return { result, row };
}
export async function assertSession(provider: EIP1193Provider, payer: Address) {
  const [network, addresses] = await Promise.all([
    provider.request({ method: "eth_chainId" }),
    provider.request({ method: "eth_accounts" }),
  ]);
  if (Number(network) !== arcTestnet.id || addresses[0]?.toLowerCase() !== payer.toLowerCase())
    throw Error("Wallet account or network changed.");
}
export async function prepare(provider: EIP1193Provider, from: string, to: string) {
  const { payer, recipient } = parties(from, to);
  await assertSession(provider, payer);
  if ((await chain.getChainId()) !== arcTestnet.id) throw Error("Wrong RPC");
  const [balance, response, code] = await Promise.all([
    chain.readContract({ address: ARC_USDC, abi, functionName: "balanceOf", args: [payer] }),
    fetch(scorePath, { redirect: "error", cache: "no-store", signal: AbortSignal.timeout(30000) }),
    chain.getCode({ address: recipient }),
  ]);
  if (!response.ok || (code && code !== "0x")) throw Error("Invalid test setup.");
  const order: Order = {
    format: "ProofGraph/wallet-test/1",
    payer,
    recipient,
    body: await response.text(),
    salt: toHex(crypto.getRandomValues(new Uint8Array(32))),
  };
  details(order);
  return { order, balance };
}
export function authorization(order: Order, now: bigint) {
  const { payer, recipient, nonce } = details(order);
  return {
    domain,
    types,
    primaryType: "TransferWithAuthorization" as const,
    message: {
      from: payer,
      to: recipient,
      value: SCORE_UNITS,
      validAfter: now - 30n,
      validBefore: now + 180n,
      nonce,
    },
  };
}
export async function sendOnce(provider: EIP1193Provider, order: Order, stage: (s: string) => void) {
  const { payer } = details(order);
  const client = createWalletClient({
    chain: arcTestnet,
    account: payer,
    transport: custom(provider, { retryCount: 0 }),
  });
  if ((await chain.getChainId()) !== arcTestnet.id) throw Error("Wrong RPC");
  const { timestamp } = await chain.getBlock({ blockTag: "latest" });
  const typed = authorization(order, timestamp);
  await assertSession(provider, payer);
  stage("1/2 · Review the USDC authorization in your wallet. It expires in three minutes.");
  const signature = await client.signTypedData(typed);
  if ((await recoverTypedDataAddress({ ...typed, signature })) !== payer) throw Error("Signer mismatch");
  const { r, s, yParity } = parseSignature(signature);
  const m = typed.message;
  const call = {
    address: ARC_USDC,
    abi,
    functionName: "transferWithAuthorization",
    args: [payer, m.to, SCORE_UNITS, m.validAfter, m.validBefore, m.nonce, 27 + yParity, r, s],
  } as const;
  // The signature authorizes a transfer. Never send it to an RPC for preflight.
  await assertSession(provider, payer);
  stage(
    "2/2 · Review the Arc Testnet transaction and gas in your wallet. The native transfer value must be zero.",
  );
  const hash = await client.writeContract(call);
  return word.parse(hash) as Hash;
}
