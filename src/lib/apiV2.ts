/** Shared helpers for the /v2/api route handlers. */
import { NextResponse } from "next/server";

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, OPTIONS",
  "access-control-allow-headers": "content-type, x-payment, payment-signature",
  "access-control-expose-headers": "payment-response, x-payment-response, payment-required, proofgraph-receipt",
} as const;

/** BigInt-safe JSON: stringify bigints as decimal strings. */
function replacer(_key: string, value: unknown): unknown {
  return typeof value === "bigint" ? value.toString() : value;
}

export function jsonResponse(data: unknown, status = 200): NextResponse {
  return new NextResponse(JSON.stringify(data, replacer, 2), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...CORS },
  });
}

export function errorResponse(status: number, error: string, hint?: string): NextResponse {
  return jsonResponse({ error, ...(hint ? { hint } : {}) }, status);
}

export function corsPreflight(): NextResponse {
  return new NextResponse(null, { status: 204, headers: CORS });
}
