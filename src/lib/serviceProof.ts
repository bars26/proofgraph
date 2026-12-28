import { isAddress, keccak256, recoverMessageAddress, stringToHex, zeroAddress, type Hex } from "viem";
import { z } from "zod";
import { ARC_TESTNET_CHAIN_ID, ARC_USDC, SCORE_UNITS } from "./arc";
import { FORMULA_VERSION } from "./score";

export const tasks = ["Solidity Audit", "Research", "Coding", "Data Analysis"] as const;
const word = z.string().regex(/^0x[0-9a-fA-F]{64}$/);
const address = z.string().refine((s) => isAddress(s) && s !== zeroAddress);
const terms = z
  .object({
    hash: word,
    nonce: word,
    payer: address,
    recipient: address,
  })
  .strict()
  .refine((t) => t.payer.toLowerCase() !== t.recipient.toLowerCase());
const score = z.object({
  agent: z.object({ agentId: z.string().regex(/^(0|[1-9][0-9]{0,77})$/) }),
  capability: z.enum(tasks),
  score: z.number().int().min(0).max(100),
  formulaVersion: z.literal(FORMULA_VERSION),
  computedAt: z.string().datetime(),
});
const record = z
  .object({
    version: z.literal("ProofGraph/1"),
    mode: z.enum(["example", "testnet"]),
    payment: terms,
    body: z.string().min(1).max(1_000_000),
  })
  .strict();
const proof = record.extend({ signature: z.string().regex(/^0x[0-9a-fA-F]{130}$/) });
export type ServiceRecord = z.infer<typeof record>;
export type Proof = z.infer<typeof proof>;
export type Pin = {
  agentId: string;
  capability: string;
  payer: string;
  recipient: string;
  nonce: string;
  hash: string;
};

// The authorization nonce is the buyer's unique request identifier. The exact
// response bytes, including evidence, are bound even when scores are identical.
export function statement(input: ServiceRecord) {
  const { version, mode, payment: p, body } = record.parse(input);
  const result = score.parse(JSON.parse(body));
  const digest = keccak256(stringToHex(body));
  const message = JSON.stringify([
    version,
    mode,
    "GET /v2/api/score",
    ARC_TESTNET_CHAIN_ID,
    ARC_USDC,
    SCORE_UNITS.toString(),
    p.payer,
    p.recipient,
    p.hash,
    p.nonce,
    result.agent.agentId,
    result.capability,
    result.formulaVersion,
    digest,
  ]);
  return { message, result, digest };
}

export async function verifyProof(input: unknown, trusted: string, mode: ServiceRecord["mode"], pin?: Pin) {
  const { signature, ...data } = proof.parse(input);
  if (data.mode !== mode || !isAddress(trusted)) throw Error("Wrong proof context");
  const { message, result, digest } = statement(data);
  const signer = await recoverMessageAddress({ message, signature: signature as Hex });
  if (signer.toLowerCase() !== trusted.toLowerCase()) throw Error("Signature mismatch");
  const p = data.payment;
  if (
    pin &&
    (pin.agentId !== result.agent.agentId ||
      pin.capability !== result.capability ||
      (["hash", "payer", "recipient", "nonce"] as const).some(
        (k) => pin[k].toLowerCase() !== p[k].toLowerCase(),
      ))
  )
    throw Error("This receipt belongs to another request");
  return { payment: p, result, digest, signer };
}
