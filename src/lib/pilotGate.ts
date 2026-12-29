import { decodePaymentSignatureHeader } from "@x402/core/http";
import { isAddress, zeroAddress } from "viem";
import { ARC_USDC, SCORE_UNITS } from "./arc";
// Test gas sponsorship is restricted to an explicit buyer and a single score.
// The facilitator must still verify the signature and settle before delivery.
export function pilotGate(url: URL, h: Headers, buyer: string, recipient: string) {
  const sig = h.get("payment-signature");
  if (h.has("x-payment")) return "reject";
  const q = url.searchParams;
  if (q.get("x402") !== "require") return h.has("payment-signature") ? "reject" : "free";
  if (
    url.pathname !== "/v2/api/score" ||
    q.get("agent") !== "42" ||
    q.get("capability") !== "Solidity Audit" ||
    [...q.keys()].length !== 3 ||
    ![buyer, recipient].every((x) => isAddress(x) && x !== zeroAddress && x.toLowerCase() !== ARC_USDC) ||
    buyer.toLowerCase() === recipient.toLowerCase()
  )
    return "reject";
  if (!sig) return "challenge";
  try {
    const payload = decodePaymentSignatureHeader(sig);
    const auth = payload.payload.authorization as { from: string; to: string; value: string };
    if (
      payload.x402Version === 2 &&
      payload.accepted.scheme === "exact" &&
      payload.accepted.asset.toLowerCase() === ARC_USDC &&
      auth.from.toLowerCase() === buyer.toLowerCase() &&
      auth.to.toLowerCase() === recipient.toLowerCase() &&
      auth.value === String(SCORE_UNITS) &&
      typeof payload.payload.signature === "string" &&
      /^0x[0-9a-f]{130}$/i.test(payload.payload.signature) &&
      !payload.payload.permit2Authorization
    )
      return "signed";
  } catch {}
  return "reject";
}
