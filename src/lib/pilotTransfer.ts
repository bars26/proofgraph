// Public Arc testnet receipt. The private review file stays with the tester.
import { checkSettlement, type Result } from "./settlement";

export const pilotTransfer = {
  hash: "0x7a9b8c4096a2d0a65c4e0916314408cdc2ac0a50a76ef624fcee4fd151ddb284",
  payer: "0xf082AB6E4CA8e83eB2499Ffc5a2523Fbd33b0b08",
  recipient: "0x86238A1b3a3c68ffcBC3e7fEA71c2a6212A1BA39",
  nonce: "0x0dc7380ff3487e015a45d4df28892ecd379806d2651cf6e785edc72611f3cb39",
} as const;
export const pilotBlock = "79842498";

export async function verifyPilot(reader?: Parameters<typeof checkSettlement>[1]): Promise<Result> {
  const result = await checkSettlement(pilotTransfer, reader);
  if (result.state !== "matched") return result;
  if (result.block !== pilotBlock)
    return { state: "mismatch", detail: "The block differs from the recorded test." };
  return {
    ...result,
    detail: "Transfer verified · Block " + pilotBlock + " · Authorization, accounts and amount match.",
  };
}
