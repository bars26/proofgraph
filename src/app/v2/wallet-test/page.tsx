"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { formatUnits, toHex, type EIP1193Provider, type Address } from "viem";
import { arcTestnet, ARC_USDC, ARC_USDC_DECIMALS, SCORE_PRICE, SCORE_UNITS } from "@/lib/arc";
import {
  details,
  parties,
  prepare,
  sendOnce,
  verifyFile,
  parseFile,
  type ReceiptFile,
} from "@/lib/walletTest";
import { saveJson } from "../../ProofPanel";
type Wallet = { info: { uuid: string; name: string }; provider: EIP1193Provider };
const button =
  "rounded-lg px-4 py-3 bg-emerald-300 text-slate-950 font-semibold disabled:opacity-45 enabled:cursor-pointer";
const box = "rounded-2xl border border-slate-700 bg-slate-900 p-5 space-y-4";
const input = "w-full rounded-lg border border-slate-600 bg-slate-950 px-3 py-3 text-sm font-mono";
const storageKey = "proofgraph.wallet-test.pending.v1";
type Preview = Awaited<ReturnType<typeof prepare>>;
export default function WalletTest() {
  const [wallets, list] = useState<Wallet[]>([]);
  const [id, pick] = useState("");
  const [payer, connect] = useState<Address>();
  const [to, edit] = useState("");
  const [preview, show] = useState<Preview>();
  const [consent, check] = useState(false);
  const [message, say] = useState("");
  const [busy, wait] = useState(false);
  const [locked, lock] = useState(false);
  const [file, save] = useState<ReceiptFile>();
  const running = useRef(false);
  const sent = useRef(false);
  const wallet = wallets.find((w) => w.info.uuid === (id || wallets[0]?.info.uuid))?.provider;
  const view = preview && details(preview.order);
  useEffect(() => {
    const onWallet = (e: Event) => {
      const w = (e as CustomEvent<Wallet>).detail;
      if (!w?.info?.uuid || !w.provider?.request) return;
      list((old) => (old.some((x) => x.info.uuid === w.info.uuid) ? old : [...old, w]));
    };
    window.addEventListener("eip6963:announceProvider", onWallet);
    window.dispatchEvent(new Event("eip6963:requestProvider"));
    const fallback = (window as Window & { ethereum?: EIP1193Provider }).ethereum;
    const timer = window.setTimeout(() => {
      if (fallback)
        list((old) =>
          old.length ? old : [{ info: { uuid: "default", name: "Browser wallet" }, provider: fallback }],
        );
      try {
        const last = sessionStorage.getItem(storageKey);
        if (last) {
          sent.current = true;
          lock(true);
          if (last !== "pending") save(parseFile(JSON.parse(last)));
          say("A previous attempt is saved in this tab. Check its status before starting another test.");
        }
      } catch {
        say("Session storage unavailable. Check your wallet history before continuing.");
      }
    }, 100);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("eip6963:announceProvider", onWallet);
    };
  }, []);
  function reset() {
    show(undefined);
    check(false);
    say("");
  }
  async function run(task: () => Promise<void>, failure: string) {
    if (running.current) return;
    running.current = true;
    wait(true);
    say("");
    try {
      await task();
    } catch {
      say(failure);
    } finally {
      wait(false);
      running.current = false;
    }
  }
  async function verify(f: ReceiptFile) {
    say("Checking the public transaction on Arc…");
    const { result, row } = await verifyFile(f);
    say(
      result.state === "matched"
        ? "Matched · Agent #42 · " +
            row.score +
            "/100 · score digest, authorization and USDC transfer match at block " +
            result.block +
            "."
        : result.detail + " Use Check again. Do not pay again.",
    );
  }
  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto max-w-2xl px-4 py-9 space-y-5 text-sm leading-6">
        <nav className="flex justify-between gap-2">
          <Link className="text-emerald-300" href="/">
            ← ProofGraph
          </Link>
          <span>Arc Testnet · {arcTestnet.id}</span>
        </nav>
        <h1 className="text-3xl font-semibold tracking-tight">Two-account USDC test</h1>
        <p className="text-slate-300">
          Move {SCORE_PRICE} test USDC between two accounts you control. The sender pays gas and commits to a
          public score in the transfer authorization. This test is separate from the server’s x402 payment
          flow.
        </p>
        <p className="border-l-2 border-amber-300 pl-3 text-amber-100">
          Test accounts only. Never paste private keys or recovery words. Transfers are public. Use the{" "}
          <a className="underline" href="https://faucet.circle.com/" target="_blank" rel="noreferrer">
            Circle faucet
          </a>{" "}
          to fund the sender only.
        </p>
        {!locked && (
          <>
            <fieldset disabled={busy} className={box}>
              <h2 className="font-semibold text-lg">1 · Connect your sending account</h2>
              {wallets.length ? (
                <select
                  aria-label="Wallet"
                  className={input}
                  value={id || wallets[0].info.uuid}
                  onChange={(e) => {
                    reset();
                    connect(undefined);
                    pick(e.target.value);
                  }}
                >
                  {wallets.map((w) => (
                    <option key={w.info.uuid} value={w.info.uuid}>
                      {w.info.name}
                    </option>
                  ))}
                </select>
              ) : (
                <p>Open this page in a browser with Rabby or MetaMask enabled.</p>
              )}
              <button
                className={button}
                disabled={!wallet}
                onClick={() =>
                  run(async () => {
                    reset();
                    connect(undefined);
                    if (!wallet) return;
                    const [a] = await wallet.request({ method: "eth_requestAccounts" });
                    if (!a) throw Error();
                    connect(a);
                    say("Connected. Make sure Arc Testnet is selected.");
                  }, "Connection cancelled or unavailable.")
                }
              >
                {payer ? "Reconnect" : "Connect wallet"}
              </button>
              {payer && (
                <>
                  <p className="break-all font-mono">{payer}</p>
                  <button
                    className="cursor-pointer text-emerald-300 underline"
                    onClick={() =>
                      run(async () => {
                        reset();
                        if (!wallet) return;
                        const chainId = toHex(arcTestnet.id);
                        try {
                          await wallet.request({
                            method: "wallet_switchEthereumChain",
                            params: [{ chainId }],
                          });
                        } catch (e) {
                          if ((e as { code?: number }).code !== 4902) throw e;
                          await wallet.request({
                            method: "wallet_addEthereumChain",
                            params: [
                              {
                                chainId,
                                chainName: arcTestnet.name,
                                nativeCurrency: arcTestnet.nativeCurrency,
                                rpcUrls: [...arcTestnet.rpcUrls.default.http],
                                blockExplorerUrls: [arcTestnet.blockExplorers.default.url],
                              },
                            ],
                          });
                        }
                        say("Check the selected network in your wallet.");
                      }, "Select Arc Testnet in the wallet, then review again.")
                    }
                  >
                    Switch to Arc Testnet
                  </button>
                </>
              )}
            </fieldset>
            <fieldset className={box} disabled={!payer || busy}>
              <h2 className="font-semibold text-lg">2 · Review the recipient</h2>
              <label className="block">
                Your other account’s public address
                <input
                  className={input + " mt-2"}
                  value={to}
                  autoComplete="off"
                  placeholder="0x…"
                  onChange={(e) => {
                    edit(e.target.value);
                    reset();
                  }}
                />
              </label>
              <button
                className={button}
                onClick={() =>
                  run(async () => {
                    reset();
                    if (!payer || !wallet) return;
                    try {
                      parties(payer, to.trim());
                    } catch {
                      say("Use a different valid public address for the recipient.");
                      return;
                    }
                    say("Reading Arc balance and score…");
                    const p = await prepare(wallet, payer, to.trim());
                    show(p);
                    say(
                      p.balance <= SCORE_UNITS
                        ? "Fund the sender with test USDC and review again."
                        : "Review both addresses. No signature requested yet.",
                    );
                  }, "Could not prepare. Check the network, selected account, recipient and API availability.")
                }
              >
                Review · no signature
              </button>
            </fieldset>
            {preview && view && (
              <fieldset disabled={busy} className={box}>
                <h2 className="font-semibold text-lg">3 · Confirm the test</h2>
                <p>
                  Agent #42 · Solidity Audit · {view.row.score}/100 · {view.row.computedAt}
                </p>
                <p>Balance · {formatUnits(preview.balance, ARC_USDC_DECIMALS)} test USDC</p>
                <p className="break-all">
                  From · {view.payer}
                  <br />
                  To · {view.recipient}
                  <br />
                  USDC · {ARC_USDC}
                </p>
                <p>
                  One transfer of {SCORE_PRICE} test USDC plus gas. The first signature authorizes the
                  transfer for three minutes. Rejecting the second prompt does not revoke that authorization.
                  Never approve a token allowance here.
                </p>
                <label className="flex gap-3">
                  <input type="checkbox" checked={consent} onChange={(e) => check(e.target.checked)} />I
                  control both accounts and checked the addresses and test network.
                </label>
                <button
                  className={button}
                  disabled={!consent || preview.balance <= SCORE_UNITS}
                  onClick={() =>
                    run(async () => {
                      if (!wallet || !consent || sent.current) return;
                      const hash = await sendOnce(wallet, preview.order, (text) => {
                        sent.current = true;
                        sessionStorage.setItem(storageKey, "pending");
                        lock(true);
                        say(text);
                      });
                      const f = { ...preview.order, hash };
                      save(f);
                      try {
                        sessionStorage.setItem(storageKey, JSON.stringify(f));
                      } catch {
                        /* Download remains available. */
                      }
                      await verify(f);
                    }, "Stopped. Check your wallet activity and any existing authorization before retrying. Nothing will be retried automatically.")
                  }
                >
                  Authorize {SCORE_PRICE} test USDC
                </button>
              </fieldset>
            )}
          </>
        )}
        {message && (
          <div role="status" className="rounded-xl border border-teal-800 bg-teal-950 p-4 text-teal-100">
            {message}
          </div>
        )}
        {file && (
          <section className={box}>
            <h2 className="text-lg">Transaction record</h2>
            <a
              className="block break-all text-emerald-300 underline"
              target="_blank"
              rel="noreferrer"
              href={arcTestnet.blockExplorers.default.url + "/tx/" + file.hash}
            >
              {file.hash}
            </a>
            <div className="flex gap-3 flex-wrap">
              <button
                className={button}
                disabled={busy}
                onClick={() => run(() => verify(file), "Check the public transaction on Arc Explorer.")}
              >
                Check again
              </button>
              <button
                className="cursor-pointer underline"
                onClick={() => saveJson(file, "proofgraph-wallet-test")}
              >
                Download JSON
              </button>
            </div>
          </section>
        )}
        {locked && !busy && (
          <button
            className="cursor-pointer underline"
            onClick={() => {
              sessionStorage.removeItem(storageKey);
              window.location.reload();
            }}
          >
            Clear this tab after checking wallet activity
          </button>
        )}
        <details className={box}>
          <summary className="cursor-pointer">Recheck a downloaded wallet test</summary>
          <p>
            Checks the payer’s commitment and transfer only. The file cannot establish service identity or
            delivery. Only the public transaction hash is sent to the Arc RPC.
          </p>
          <input
            className="w-full"
            type="file"
            accept=".json"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f)
                void run(async () => {
                  if (f.size > 1000000) throw Error();
                  await verify(parseFile(JSON.parse(await f.text())));
                }, "Invalid wallet test file.");
            }}
          />
        </details>
      </div>
    </main>
  );
}
