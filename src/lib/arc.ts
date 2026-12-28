import { defineChain, parseUnits } from "viem";

export const ARC_TESTNET_RPC = "https://rpc.testnet.arc.io";
export const ARC_TESTNET_CHAIN_ID = 5042002;
export const ARCSCAN_API_URL = "https://explorer.testnet.arc.io/api";

export const arcTestnet = defineChain({
  id: ARC_TESTNET_CHAIN_ID,
  name: "Arc Testnet",
  nativeCurrency: { name: "USDC", symbol: "USDC", decimals: 18 },
  rpcUrls: { default: { http: [ARC_TESTNET_RPC] } },
  blockExplorers: { default: { name: "Arc Explorer", url: "https://explorer.testnet.arc.io" } },
});

// ERC-20 view. Arc native gas uses 18 decimals.
export const ARC_USDC = "0x3600000000000000000000000000000000000000" as const;
export const ARC_USDC_DECIMALS = 6;
export const SCORE_PRICE = "0.01";
export const SCORE_UNITS = parseUnits(SCORE_PRICE, ARC_USDC_DECIMALS);
