"use client";

import { PilotTransfer } from "../../PilotTransfer";
import { ImportProof } from "../../ProofPanel";
import Link from "next/link";
import { useState } from "react";
import { arcTestnet, SCORE_PRICE, SCORE_UNITS } from "@/lib/arc";
import { exampleReceipt, exampleTerms } from "@/lib/receiptExample";
import { checkSettlement, inspectReceipt, type Result } from "@/lib/settlement";

const fields = [
  ["hash", "Transaction hash", 66],
  ["payer", "Expected payer", 42],
  ["recipient", "Expected recipient", 42],
] as const;
const labels = {
  matched: "Transfer matches", mismatch: "Transfer mismatch", invalid: "Check the fields",
  missing: "Receipt unavailable", unavailable: "Network unavailable", duplicate: "Already counted",
};
type Report = { result: Result; sample?: string; hash?: string };

export default function ReceiptPage() {
  const [report, setReport] = useState<Report>();
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const field = (key: string) => String(data.get(key) ?? "").trim();
    const hash = field("hash");
    setReport(undefined);
    setBusy(true);
    try {
      const result = await checkSettlement({ hash, payer: field("payer"), recipient: field("recipient") });
      setReport({ result, hash });
    } finally {
      setBusy(false);
    }
  }

  function sample(short: boolean) {
    const receipt = exampleReceipt(short ? SCORE_UNITS / 2n : SCORE_UNITS);
    setReport({
      result: inspectReceipt(exampleTerms, arcTestnet.id, receipt),
      sample: short ? "Half payment" : "Exact payment",
    });
  }

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto max-w-3xl px-5 py-8 sm:py-14">
        <nav className="flex items-center justify-between text-sm">
          <Link className="text-cyan-300 hover:underline" href="/">← ProofGraph</Link>
          <span className="rounded-full border border-slate-700 px-3 py-1 text-slate-300">Arc Testnet</span>
        </nav>
        <h1 className="mt-8 text-3xl font-semibold tracking-tight sm:text-4xl">Check a USDC receipt</h1>
        <p className="mt-3 text-sm leading-6 text-slate-300">
          Check a recorded test transfer, import a signed score or enter your own payment terms.
          No wallet connection or signature required.
        </p>
        <PilotTransfer />
        <ImportProof />
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-t-xl border border-slate-700 bg-slate-900 px-5 py-4">
          <span className="font-mono text-sm text-slate-300">GET /v2/api/score</span>
          <strong className="text-cyan-300">{SCORE_PRICE} USDC <span className="text-sm font-normal text-slate-400">per query</span></strong>
        </div>
        <form onSubmit={submit} onChange={() => setReport(undefined)} autoComplete="off" className="rounded-b-xl border border-t-0 border-slate-700 p-5">
          <fieldset disabled={busy} className="grid min-w-0 gap-4 sm:grid-cols-2">
            {fields.map(([key, label, length]) => (
              <label key={key} className={key === "hash" ? "min-w-0 sm:col-span-2" : "min-w-0"}>
                <span className="text-sm font-medium">{label}</span>
                <input required name={key} spellCheck={false} autoCapitalize="none" placeholder={`0x + ${length - 2} hex digits`}
                  className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 font-mono text-sm focus:outline-cyan-300" />
              </label>
            ))}
            <button className="cursor-pointer rounded-lg bg-cyan-300 p-3 text-sm font-semibold text-slate-950 hover:bg-cyan-200 disabled:opacity-60 sm:col-span-2">
              {busy ? "Reading Arc Testnet…" : "Check transfer"}
            </button>
          </fieldset>
          <p className="mt-3 text-xs leading-5 text-slate-400">Only the transaction hash goes to the public Arc RPC. Address checks run in your browser.</p>
        </form>
        <div className="my-5 flex flex-wrap items-center gap-3 text-sm">
          <span className="text-slate-400">Offline examples</span>
          {[false, true].map(short => (
            <button key={String(short)} type="button" disabled={busy} onClick={() => sample(short)}
              className="cursor-pointer rounded-lg border border-slate-700 px-3 py-2 hover:border-cyan-300">
              {short ? "Half payment" : "Exact payment"}
            </button>
          ))}
        </div>
        <section aria-live="polite">
          {report && (
            <div className="rounded-xl border border-slate-700 bg-slate-900 p-5">
              <p className="text-xs font-semibold uppercase tracking-widest text-slate-300">
                {report.sample ? `Synthetic example · ${report.sample}` : "Receipt check"}
              </p>
              <h2 className={`mt-2 text-xl font-semibold ${report.result.state === "matched" ? "text-emerald-300" : "text-amber-300"}`}>
                {labels[report.result.state]}
              </h2>
              <p className="mt-1 text-sm text-slate-300">{report.result.detail}</p>
              {report.hash && report.result.block && (
                <a href={`${arcTestnet.blockExplorers.default.url}/tx/${report.hash}`} target="_blank" rel="noopener noreferrer"
                  className="mt-3 inline-block text-sm text-cyan-300 underline">View on Arc Explorer · Block {report.result.block} ↗</a>
              )}
            </div>
          )}
        </section>
        <p className="mt-5 border-t border-slate-800 pt-4 text-sm leading-6 text-slate-400">
          A match confirms the supplied payment terms only. It cannot identify a particular API request, prove delivery of a score or establish its quality.
        </p>
      </div>
    </main>
  );
}
