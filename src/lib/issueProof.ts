import { decodePaymentResponseHeader, decodePaymentSignatureHeader } from "@x402/core/http";
import { privateKeyToAccount } from "viem/accounts";
import { ARC_TESTNET_CHAIN_ID, ARC_USDC, SCORE_UNITS } from "./arc";
import { statement, type ServiceRecord } from "./serviceProof";
import { z } from "zod";

const authorization = z.object({
  from: z.string(),
  to: z.string(),
  value: z.literal(SCORE_UNITS.toString()),
  nonce: z.string(),
});

// Only call after the server's x402 middleware has returned successful settlement.
export async function issueProof(
  paymentHeader: string,
  settlementHeader: string,
  body: string,
  payTo: string,
  key: string,
) {
  const request = decodePaymentSignatureHeader(paymentHeader);
  const settled = decodePaymentResponseHeader(settlementHeader);
  const a = authorization.parse(request.payload.authorization);
  const network = "eip155:" + ARC_TESTNET_CHAIN_ID;
  if (
    !settled.success ||
    settled.network !== network ||
    request.accepted.network !== network ||
    request.accepted.asset.toLowerCase() !== ARC_USDC ||
    request.accepted.scheme !== "exact" ||
    request.accepted.amount !== SCORE_UNITS.toString() ||
    a.to.toLowerCase() !== payTo.toLowerCase() ||
    request.accepted.payTo.toLowerCase() !== payTo.toLowerCase() ||
    settled.payer?.toLowerCase() !== a.from.toLowerCase()
  )
    throw Error("Settlement terms disagree");
  const data: ServiceRecord = {
    version: "ProofGraph/1",
    mode: "testnet",
    body,
    payment: { hash: settled.transaction, nonce: a.nonce, payer: a.from, recipient: a.to },
  };
  const signer = privateKeyToAccount(`0x${key.replace(/^0x/, "")}`);
  const signature = await signer.signMessage({ message: statement(data).message });
  return { version: data.version, mode: data.mode, payment: data.payment, signature };
}
