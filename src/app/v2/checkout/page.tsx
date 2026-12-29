"use client";
import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { formatUnits, toHex, type EIP1193Provider } from "viem";
import { arcTestnet, ARC_USDC, SCORE_PRICE } from "@/lib/arc";
import { preflight, purchase, validatePins, type Pins } from "@/lib/checkout";
import { pilotTransfer } from "@/lib/pilotTransfer";
import { assertSession } from "@/lib/walletTest";
import { checkSettlement } from "@/lib/settlement";
import { verifyProof, type Proof } from "@/lib/serviceProof";
import { saveJson } from "../../ProofPanel";

type Wallet = { info: { name: string; uuid: string }; provider: EIP1193Provider };
type Offer = NonNullable<Awaited<ReturnType<typeof preflight>>>;
const expected = validatePins({
  buyer: pilotTransfer.payer,
  recipient: pilotTransfer.recipient,
  signer: "0x542c50b72eda8AF4fDB82C74302ddFB272d4C86B",
  facilitator: "0x3843E91E0891cc37d717021F807C49F864950a30",
});
const key = "proofgraph.x402.pilot.1";
const panel = "mt-5 space-y-4 rounded-2xl border border-slate-700 bg-slate-900 p-5 sm:p-6";
const primary =
  "rounded-lg bg-teal-300 px-4 py-3 font-semibold text-slate-950 enabled:cursor-pointer hover:bg-teal-200 disabled:opacity-45";
const link = "text-teal-200 underline underline-offset-4";
const explorer = arcTestnet.blockExplorers.default.url;
function Account({ label, address }: { label: string; address: string }) {
  return (
    <div>
      <dt className="text-slate-400">{label}</dt>
      <dd className="mt-1 break-all font-mono">
        <a href={explorer + "/address/" + address} rel="noreferrer" target="_blank">
          {address}
        </a>
      </dd>
    </div>
  );
}
async function confirmProof(file: Proof, pins: Pins) {
  const v = await verifyProof(file, pins.signer, "testnet", {
    agentId: "42",
    capability: "Solidity Audit",
    payer: pins.buyer,
    recipient: pins.recipient,
    hash: file.payment.hash,
    nonce: file.payment.nonce,
  });
  const result = await checkSettlement(v.payment);
  return result.state === "matched"
    ? "Verified · " +
        v.result.score +
        "/100 · Signed response and transfer match at block " +
        result.block +
        "."
    : "Signature verified. " + result.detail;
}
export default function Checkout() {
  const [offer, show] = useState<Offer>();
  const [wallets, list] = useState<Wallet[]>([]);
  const [id, select] = useState("");
  const [connected, connect] = useState(false);
  const [consent, check] = useState(false);
  const [message, say] = useState("");
  const [busy, wait] = useState(false);
  const [locked, lock] = useState(true);
  const [hash, record] = useState("");
  const [file, save] = useState<Proof>();
  const running = useRef(false);
  const wallet = wallets.find((w) => w.info.uuid === (id || wallets[0]?.info.uuid))?.provider;
  useEffect(() => {
    function receive(e: Event) {
      const w = (e as CustomEvent<Wallet>).detail;
      if (w?.info?.uuid && typeof w.provider?.request === "function")
        list((old) => (old.some((x) => x.info.uuid === w.info.uuid) ? old : [...old, w]));
    }
    window.addEventListener("eip6963:announceProvider", receive);
    window.dispatchEvent(new Event("eip6963:requestProvider"));
    const timer = setTimeout(() => {
      const fallback = (window as Window & { ethereum?: EIP1193Provider }).ethereum;
      if (fallback)
        list((old) =>
          old.length ? old : [{ provider: fallback, info: { name: "Browser wallet", uuid: "default" } }],
        );
      try {
        const saved = sessionStorage.getItem(key);
        if (!saved) {
          lock(false);
          return;
        }
        say("Previous attempt in this tab. Check Arc before considering a new purchase.");
        const data = JSON.parse(saved);
        if (/^0x[0-9a-f]{64}$/i.test(data?.hash)) record(data.hash);
        if (data?.file)
          void verifyProof(data.file, expected.signer, "testnet")
            .then(() => save(data.file))
            .catch(() => say("Cannot verify saved file. Inspect wallet history."));
      } catch {
        say("Cannot read tab history. Check Arc before continuing.");
      }
    }, 120);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("eip6963:announceProvider", receive);
    };
  }, []);
  async function run(fn: () => Promise<void>, failure: string) {
    if (running.current) return;
    running.current = true;
    wait(true);
    say("");
    try {
      await fn();
    } catch {
      say(failure);
    } finally {
      running.current = false;
      wait(false);
    }
  }
  function reset() {
    connect(false);
    check(false);
  }
  async function review() {
    reset();
    show(undefined);
    const o = await preflight();
    if (!o) {
      say("Paid pilot is disabled on this deployment. You can still verify the recorded transfer.");
      return;
    }
    if (JSON.stringify(o.pins) !== JSON.stringify(expected)) throw Error();
    show(o);
    say(
      o.ready
        ? "HTTP 402 · Price and accounts match. No signature requested."
        : "Insufficient test balance. Check buyer funds and facilitator gas.",
    );
  }
  async function join() {
    reset();
    if (!wallet) throw Error();
    const [a] = await wallet.request({ method: "eth_requestAccounts" });
    if (a?.toLowerCase() !== expected.buyer.toLowerCase()) {
      say("Select the displayed Buyer account in your wallet, then reconnect.");
      return;
    }
    await wallet.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: toHex(arcTestnet.id) }],
    });
    await assertSession(wallet, expected.buyer);
    connect(true);
    say("Buyer connected on Arc Testnet. Review the terms below.");
  }
  async function pay() {
    if (!wallet || !offer?.ready || !consent || !connected || locked || sessionStorage.getItem(key)) return;
    check(false);
    const f = await purchase(
      wallet,
      expected,
      (s) => {
        sessionStorage.setItem(key, JSON.stringify({ pending: true }));
        lock(true);
        say(s);
      },
      (h) => {
        record(h);
        sessionStorage.setItem(key, JSON.stringify({ hash: h }));
      },
    );
    save(f);
    try {
      sessionStorage.setItem(key, JSON.stringify({ hash: f.payment.hash, file: f }));
    } catch {
      say("Download your receipt before leaving.");
      return;
    }
    say(await confirmProof(f, expected));
  }
  return (
    <main className="min-h-screen bg-slate-950 text-sm leading-6 text-slate-100">
      <div className="mx-auto max-w-3xl px-5 py-8 sm:py-12">
        <nav className="flex justify-between text-teal-200">
          <Link href="/">← ProofGraph</Link>
          <Link href="/v2/receipts">Verify receipt →</Link>
        </nav>
        <header className="mt-9">
          <p className="font-mono text-xs tracking-widest text-teal-200">ARC TESTNET / x402 PILOT</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Buy a signed score</h1>
          <p className="mt-3 text-slate-300">
            Check the price without a wallet. Only the designated test buyer can pay. The server covers gas
            and returns a signed receipt for the exact score response.
          </p>
        </header>
        <section className={panel}>
          <div className="flex flex-wrap justify-between gap-3">
            <h2 className="text-lg font-semibold">Agent #42 · Solidity Audit</h2>
            <strong className="text-lg text-teal-200">{SCORE_PRICE} test USDC</strong>
          </div>
          {!locked && (
            <button
              disabled={busy}
              className={primary}
              onClick={() =>
                run(review, "Cannot verify this offer. Check the service, network and pinned addresses.")
              }
            >
              Check price · no signature
            </button>
          )}
          {offer && (
            <>
              <dl className="space-y-3 border-t border-slate-700 pt-4">
                <Account
                  label={"Buyer · " + formatUnits(offer.balance, 18) + " test USDC"}
                  address={expected.buyer}
                />
                <Account label="Seller" address={expected.recipient} />
                <Account
                  label={"Gas sponsor · " + formatUnits(offer.gas, 18) + " test USDC"}
                  address={expected.facilitator}
                />
                <Account label="Receipt signer" address={expected.signer} />
                <Account label="Arc Testnet USDC · chain 5042002" address={ARC_USDC} />
              </dl>
              {!locked && offer.ready && (
                <fieldset disabled={busy} className="flex flex-wrap gap-3">
                  <select
                    aria-label="Wallet"
                    className="min-w-0 max-w-full rounded-lg border border-slate-600 bg-slate-950 px-3 py-2"
                    value={id || wallets[0]?.info.uuid || ""}
                    onChange={(e) => {
                      select(e.target.value);
                      reset();
                      say("");
                    }}
                  >
                    {wallets.map((w) => (
                      <option key={w.info.uuid} value={w.info.uuid}>
                        {w.info.name}
                      </option>
                    ))}
                  </select>
                  <button
                    className={primary}
                    disabled={!wallet}
                    onClick={() =>
                      run(
                        join,
                        "Select Arc Testnet in your wallet and reconnect. RPC https://rpc.testnet.arc.io",
                      )
                    }
                  >
                    {connected ? "Reconnect" : "Connect buyer on Arc"}
                  </button>
                  {!wallet && <p>Open in a browser with a test wallet to continue.</p>}
                  {connected && (
                    <>
                      <label className="block w-full">
                        <input type="checkbox" checked={consent} onChange={(e) => check(e.target.checked)} />{" "}
                        I checked the accounts and network. One signature authorizes a single 0.01 test USDC
                        payment for up to two minutes. No second wallet prompt is required.
                      </label>
                      <button
                        disabled={!consent}
                        className={primary}
                        onClick={() =>
                          run(
                            pay,
                            "Stopped. Check the transaction history before retrying. A signed payment may have settled.",
                          )
                        }
                      >
                        Pay 0.01 test USDC once
                      </button>
                    </>
                  )}
                </fieldset>
              )}
            </>
          )}
        </section>
        <p role="status" className="mt-5 text-base text-teal-200">
          {message}
        </p>
        {locked && (
          <section className={panel}>
            <h2 className="font-semibold">Payment record</h2>
            {hash && (
              <a
                className={link + " block break-all"}
                href={explorer + "/tx/" + hash}
                target="_blank"
                rel="noreferrer"
              >
                {hash}
              </a>
            )}
            {file && (
              <div className="flex flex-wrap gap-3">
                <button
                  disabled={busy}
                  className={primary}
                  onClick={() => saveJson(file, "proofgraph-" + file.payment.hash)}
                >
                  Download receipt
                </button>
                <button
                  disabled={busy}
                  className={link}
                  onClick={() =>
                    run(async () => say(await confirmProof(file, expected)), "Cannot verify this receipt.")
                  }
                >
                  Recheck receipt
                </button>
              </div>
            )}
            <a
              className={link + " block"}
              href={explorer + "/address/" + expected.buyer + "?tab=token_transfers"}
              target="_blank"
              rel="noreferrer"
            >
              Inspect buyer transfers ↗
            </a>
            {!busy && (
              <details>
                <summary className="cursor-pointer">Manage this tab</summary>
                <p className="my-3">
                  Clearing the record cannot cancel an authorization. Check Arc and save any receipt first.
                </p>
                <button
                  className={link}
                  onClick={() => {
                    sessionStorage.removeItem(key);
                    window.location.reload();
                  }}
                >
                  Clear saved attempt
                </button>
              </details>
            )}
          </section>
        )}
        <p className="mt-6 text-slate-400">
          Want to inspect a previous wallet transfer?{" "}
          <Link className={link} href="/v2/receipts#arc-transfer">
            Verify the public test
          </Link>
        </p>
      </div>
    </main>
  );
}
