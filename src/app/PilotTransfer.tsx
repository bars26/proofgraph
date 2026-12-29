"use client";
import { useState } from "react";
import { arcTestnet, SCORE_PRICE } from "@/lib/arc";
import { pilotBlock, pilotTransfer, verifyPilot } from "@/lib/pilotTransfer";
import type { Result } from "@/lib/settlement";

export function PilotTransfer() {
  const [result, set] = useState<Result>();
  const [busy, wait] = useState(false);
  async function read() {
    wait(true);
    set(undefined);
    try {
      set(await verifyPilot());
    } finally {
      wait(false);
    }
  }
  const short = (s: string) => s.slice(0, 8) + "…" + s.slice(-6);
  const base = arcTestnet.blockExplorers.default.url;
  return (
    <section
      id="arc-transfer"
      className="mt-6 rounded-2xl border border-teal-700 bg-gradient-to-br from-teal-950 to-slate-900 p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-teal-200">
        <span>ARC TESTNET / WALLET TEST</span>
        <span>29 DEC 2026 · #{pilotBlock}</span>
      </div>
      <h2 className="mt-4 text-2xl tracking-tight font-semibold">{SCORE_PRICE} test USDC</h2>
      <div className="mt-3 flex flex-wrap gap-2 font-mono text-sm">
        <a
          href={base + "/address/" + pilotTransfer.payer}
          target="_blank"
          rel="noreferrer"
          title={pilotTransfer.payer}
        >
          {short(pilotTransfer.payer)}
        </a>
        →
        <a
          href={base + "/address/" + pilotTransfer.recipient}
          target="_blank"
          rel="noreferrer"
          title={pilotTransfer.recipient}
        >
          {short(pilotTransfer.recipient)}
        </a>
      </div>
      <p className="my-4 text-sm leading-6 text-slate-300">
        One tester controlled both accounts. Check the original transfer and authorization against Arc. This
        check does not establish a score purchase or an x402 settlement.
      </p>
      <div className="flex items-center flex-wrap gap-4 text-sm">
        <button
          onClick={read}
          disabled={busy}
          className="rounded-lg bg-teal-300 px-4 py-3 text-slate-950 font-semibold cursor-pointer disabled:opacity-60"
        >
          {busy ? "Reading Arc…" : result ? "Check again" : "Verify on Arc"}
        </button>
        <a
          className="text-teal-200 underline underline-offset-4"
          href={base + "/tx/" + pilotTransfer.hash}
          target="_blank"
          rel="noreferrer"
        >
          View transaction ↗
        </a>
      </div>
      <div
        role="status"
        className={
          result
            ? "mt-4 border-t border-slate-600 pt-4 text-sm " +
              (result.state === "matched" ? "text-teal-200" : "text-amber-200")
            : ""
        }
      >
        {result?.detail}
      </div>
    </section>
  );
}
