import { privateKeyToAccount } from "viem/accounts";
import { getAddress } from "viem";
import { facilitatorAddress, payToAddress } from "@/lib/x402";
import { validatePins } from "@/lib/checkout";
export const dynamic = "force-dynamic";
// Only public identities go to the client. Require an explicit pilot buyer.
export function GET() {
  const headers = { "Cache-Control": "private, no-store" };
  try {
    const key = process.env.PROOFGRAPH_RECEIPT_PRIVATE_KEY;
    const buyer = process.env.PROOFGRAPH_PILOT_BUYER;
    if (!key || !buyer || !process.env.PROOFGRAPH_X402_PAY_TO) throw Error();
    const signer = privateKeyToAccount(`0x${key.replace(/^0x/, "")}`).address;
    return Response.json(
      validatePins({
        signer,
        buyer: getAddress(buyer),
        recipient: payToAddress(),
        facilitator: facilitatorAddress(),
      }),
      { headers },
    );
  } catch {
    return Response.json({ ready: false }, { status: 503, headers });
  }
}
