"use client";
import { useState } from "react";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { numberToHex } from "viem";
import { exampleReceipt, exampleTerms } from "@/lib/receiptExample";
import { checkSettlement, inspectReceipt } from "@/lib/settlement";
import { arcTestnet, SCORE_PRICE } from "@/lib/arc";
import { statement, verifyProof, type ServiceRecord, type Proof } from "@/lib/serviceProof";
import type { Row } from "@/lib/compare";

export function saveJson(data: unknown, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  a.download = name + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

type Verified = Awaited<ReturnType<typeof verifyProof>>;
export function ImportProof() {
  const [busy, start] = useState(false);
  const [result, set] = useState<{ verified?: Verified; message: string; ok?: boolean }>();
  async function verify(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields = new FormData(e.currentTarget);
    start(true);
    set(undefined);
    try {
      const file = fields.get("receipt");
      if (!(file instanceof File) || file.size > 2_000_000) throw Error();
      const v = await verifyProof(
        JSON.parse(await file.text()),
        String(fields.get("signer")).trim(),
        "testnet",
      );
      const outcome = await checkSettlement(v.payment);
      set({ verified: v, ok: outcome.state === "matched", message: outcome.detail });
    } catch {
      set({
        message: "Cannot authenticate this file. Check the trusted signer, file size and testnet signature.",
      });
    } finally {
      start(false);
    }
  }
  return (
    <details className="my-6 rounded-xl border border-slate-700 bg-slate-900 p-5 text-sm">
      <summary className="cursor-pointer font-semibold text-cyan-300">Verify a signed score file</summary>
      <p className="my-3 text-slate-300">
        Use an x402:proof JSON file and the service signer address obtained independently. Only the
        transaction hash goes to Arc. Rechecking a file does not establish a new purchase.
      </p>
      <form onSubmit={verify} onChange={() => set(undefined)}>
        <fieldset disabled={busy} className="grid min-w-0 gap-3">
          <label>
            Signed file · 2 MB max
            <input
              className="block w-full py-2 file:mr-2 file:cursor-pointer file:text-cyan-300"
              type="file"
              name="receipt"
              required
              accept=".json"
            />
          </label>
          <label>
            Trusted service signer
            <input
              className="mt-2 block w-full rounded border border-slate-600 bg-slate-950 p-3"
              required
              name="signer"
              placeholder="Public 0x address"
            />
          </label>
          <button className="rounded-lg bg-cyan-300 p-3 font-semibold text-slate-950">
            {busy ? "Checking…" : "Check signature and transfer"}
          </button>
        </fieldset>
      </form>
      <div role="status" className="mt-3">
        {result?.verified && (
          <>
            <p>
              Signed response · Agent #{result.verified.result.agent.agentId} ·{" "}
              {result.verified.result.capability} · {result.verified.result.score}/100
            </p>
            <a
              className="text-cyan-300 underline"
              href={arcTestnet.blockExplorers.default.url + "/tx/" + result.verified.payment.hash}
              target="_blank"
              rel="noreferrer"
            >
              Inspect transaction ↗
            </a>
          </>
        )}
        <p className={result?.ok ? "text-emerald-300" : "text-amber-300"}>{result?.message}</p>
      </div>
    </details>
  );
}

export function Trial({ row }: { row: Row }) {
  const [demo, setDemo] = useState<{ proof: Proof; signer: string; digest: string }>();
  const [note, say] = useState("");
  const [busy, setBusy] = useState(false);
  const [stage, mark] = useState(0);
  async function advance(step: number) {
    mark(step);
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      await new Promise((done) => setTimeout(done, 480));
  }
  async function run() {
    setBusy(true);
    say("");
    setDemo(undefined);
    try {
      await advance(1);
      const signer = privateKeyToAccount(generatePrivateKey());
      const payment = { ...exampleTerms, nonce: numberToHex(7, { size: 32 }) };
      await advance(2);
      const receipt = inspectReceipt(payment, arcTestnet.id, exampleReceipt());
      if (receipt.state !== "matched") throw Error();
      await advance(3);
      const data: ServiceRecord = {
        mode: "example",
        version: "ProofGraph/1",
        payment,
        body: JSON.stringify(row),
      };
      const proof = { ...data, signature: await signer.signMessage({ message: statement(data).message }) };
      const verified = await verifyProof(proof, signer.address, "example");
      mark(4);
      setDemo({ proof, signer: signer.address, digest: verified.digest });
    } catch {
      mark(0);
      say("Could not complete the local example. Please retry.");
    } finally {
      setBusy(false);
    }
  }
  async function tamper() {
    if (!demo) return;
    const modified = JSON.stringify({ ...row, score: row.score === 100 ? 99 : 100 });
    try {
      await verifyProof({ ...demo.proof, body: modified }, demo.signer, "example");
      say("Unexpected verification result.");
    } catch {
      say("Edited score rejected. The original signed response is unchanged.");
    }
  }
  return (
    <section className="panel trial" id="walkthrough">
      <div className="line">
        <div>
          <div className="eyebrow">x402 · Interactive example</div>
          <h2>Follow one score purchase</h2>
        </div>
        <button className="primary" onClick={run} disabled={busy}>
          {busy ? "Checking…" : demo ? "Run again ↻" : "Run demo  →"}
        </button>
      </div>
      <p>
        Uses simulated USDC events and a temporary local signing key. No wallet, network request or payment.
      </p>
      <div className="steps" aria-live="polite">
        {[
          ["Score request", "#" + row.agent.agentId + " · " + row.capability],
          ["Price quote", SCORE_PRICE + " test USDC"],
          ["Transfer check", stage >= 3 ? "Amount + nonce match" : "Check sample logs"],
          ["Signed response", demo ? "Signature verified" : "Check response digest"],
        ].map(([k, v], i) => (
          <div key={k} className={stage > i ? "done" : "waiting"}>
            <small>
              {stage > i ? "OK" : "0" + (i + 1)} {k}
            </small>
            <b>{v}</b>
          </div>
        ))}
      </div>
      {demo && (
        <>
          <div className="hash">
            Response digest <code>{demo.digest}</code>
          </div>
          <div className="actions">
            <button className="ghost" onClick={tamper}>
              Test an edited score
            </button>
            <button
              className="ghost"
              onClick={() => saveJson({ ...demo.proof, exampleSigner: demo.signer }, "example-score")}
            >
              Download example ↓
            </button>
          </div>
        </>
      )}
      <p role="status">{note}</p>
    </section>
  );
}
