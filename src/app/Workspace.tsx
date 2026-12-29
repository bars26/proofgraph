"use client";
import Link from "next/link";
import { useState } from "react";
import { examples, parseIds, parseScore, rank, verdict, type Row, type Seed, type Task } from "@/lib/compare";
import { tasks } from "@/lib/serviceProof";
import { arcTestnet } from "@/lib/arc";
import { Trial, saveJson } from "./ProofPanel";
import "./workspace.css";

function Avatar({ id }: { id: string }) {
  const n = Number(BigInt(id) % 997n);
  const hues = ["#77dbff", "#af9bff", "#ffc083", "#59ebbb"];
  return (
    <svg
      className="avatar"
      viewBox="0 0 40 40"
      aria-hidden="true"
      style={{ color: hues[(Math.floor(n / 3) + n) % 4] }}
    >
      <rect width="40" height="40" rx="11" fill="currentColor" opacity=".11" />
      {Array.from({ length: 25 }, (_, i) => {
        const col = i % 5,
          y = Math.floor(i / 5),
          x = Math.min(col, 4 - col);
        return ((x + 1) * 73 + (y + 2) * 41 + n * (y + 3) * (x + 4)) % 17 < 10 ? (
          <rect key={i} x={8 + col * 5} y={8 + y * 5} width="4.5" height="4.5" rx=".7" fill="currentColor" />
        ) : null;
      })}
    </svg>
  );
}
function Mark() {
  return (
    <svg width="34" height="34" viewBox="0 0 36 36" aria-hidden="true">
      <path
        d="m18 3 13 8v14l-13 8-13-8V11ZM5 11l13 8 13-8M18 19v14"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      {[
        [18, 3],
        [5, 11],
        [31, 11],
        [18, 19],
        [18, 32],
      ].map(([x, y]) => (
        <circle key={x + "-" + y} cx={x} cy={y} r="3" fill="currentColor" />
      ))}
    </svg>
  );
}
function Graph({ points }: { points: Row[] }) {
  return (
    <svg className="graph" viewBox="0 0 390 154" aria-hidden="true">
      <defs>
        <pattern id="dots" width="13" height="13" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r=".8" fill="#79cec1" opacity=".35" />
        </pattern>
        <radialGradient id="halo">
          <stop stopColor="#29ffc5" stopOpacity=".19" />
          <stop offset="1" stopColor="#29ffc5" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="390" height="154" fill="url(#dots)" />
      <circle cx="269" cy="78" r="82" fill="url(#halo)" />
      {points.map((r, i) => {
        const y = 20 + (i * 114) / (points.length - 1);
        return (
          <g key={r.agent.agentId}>
            <path
              d={`M20 ${y}H92 C168 ${y} 158 78 238 78`}
              fill="none"
              stroke={i ? "#376566" : "#66f2c6"}
              strokeWidth="1.6"
              strokeDasharray={i ? "4 4" : ""}
            />
            <rect x="52" y={y - 13} width="55" height="26" rx="7" fill="#102829" stroke="#376566" />
            <text x="79" y={y + 4} fontSize="12" textAnchor="middle" fill={i ? "#abc5c8" : "#61f7c4"}>
              #{r.agent.agentId.slice(-5)}
            </text>
          </g>
        );
      })}
      <path d="M297 78H374" stroke="#55d5b1" />
      <circle cx="368" cy="78" r="4" fill="#5debbf" />
      <circle cx="269" cy="78" r="36" stroke="#215f56" fill="#0b2325" />
      <circle cx="269" cy="78" r="29" stroke="#54e9bc" fill="#113833" />
      <path
        d="M269 61l13 6v10q0 10-13 17-13-7-13-17V67Z M262 77l5 5 9-10"
        fill="none"
        stroke="#61f7c4"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}
const names: Record<string, string> = {
  success: "Adjusted success",
  verifier: "Verifier diversity",
  volume: "Evidence volume",
  recency: "Freshness",
  counterparty: "Counterparties",
  erc8004: "ERC-8004",
};
function Detail({ row, live }: { row: Row; live: boolean }) {
  const [tab, set] = useState("Breakdown");
  const c = row.counts;
  return (
    <section className="panel detail">
      <div className="line">
        <div className="identity">
          <Avatar id={row.agent.agentId} />
          <div>
            <h2>Agent #{row.agent.agentId}</h2>
            <p>{row.capability}</p>
          </div>
        </div>
        <div className="ring" style={{ background: `conic-gradient(var(--mint) ${row.score}%,#28363f 0)` }}>
          <b>{c.evidence ? row.score : "–"}</b>
        </div>
      </div>
      <div className="metrics">
        {[
          ["Success", c.successes],
          ["Failure", c.failures],
          ["Disputed", c.disputed],
          ["Verifiers", c.verifiers],
        ].map(([k, v]) => (
          <div key={k}>
            <small>{k}</small>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      <div className="tabs">
        {["Breakdown", "Evidence", "Reasons"].map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => set(t)}>
            {t}
          </button>
        ))}
      </div>
      {!c.evidence ? (
        <p>No records for this task. An empty history cannot establish performance.</p>
      ) : tab === "Breakdown" ? (
        <>
          {row.terms
            .filter((t) => t.applicable)
            .map((t) => (
              <div className="bar" key={t.key}>
                <span>{names[t.key] ?? t.key}</span>
                <div>
                  <i style={{ width: t.value * 100 + "%" }} />
                </div>
                <code>{Math.round(t.value * 100)}%</code>
              </div>
            ))}
          <p className="hint">
            Normalized factors · {row.formulaVersion} · {Math.round(row.penalty * 100)}% dispute penalty
          </p>
        </>
      ) : tab === "Evidence" ? (
        <div className="records">
          {row.evidence.map((e) => (
            <article key={e.id}>
              <div className="line">
                <strong>
                  #{e.id} · {e.outcome}
                </strong>
                <small>{(e.performedAt ?? e.at).slice(0, 10)}</small>
              </div>
              {live ? (
                <>
                  <p>
                    {e.verified === true
                      ? "Document hash matches"
                      : e.verified === false
                        ? "Hash mismatch"
                        : "Document unavailable"}
                  </p>
                  <code>{e.evidenceHash}</code>
                </>
              ) : (
                <p>
                  {e.description}{" "}
                  <a href={e.uri} target="_blank" rel="noreferrer">
                    JSON
                  </a>
                </p>
              )}
            </article>
          ))}
        </div>
      ) : (
        <ul>
          {row.reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function Workspace({ seeds }: { seeds: Seed[] }) {
  const [live, mode] = useState(false);
  const [task, choose] = useState<Task>("Solidity Audit");
  const [raw, edit] = useState("2, 6, 42");
  const [run, setRun] = useState<Row[]>([]);
  const [selection, select] = useState("");
  const [loading, busy] = useState(false);
  const [error, warn] = useState("");
  const rows = rank(live ? run : examples(seeds, task));
  const top = rows[0];
  const active = rows.find((r) => r.agent.agentId === selection) ?? top;
  function clear() {
    select("");
    warn("");
    setRun([]);
  }
  async function compare() {
    clear();
    busy(true);
    try {
      const ids = parseIds(raw);
      const data = await Promise.allSettled(
        ids.map(async (id) => {
          const query = new URLSearchParams({ agent: id, capability: task });
          const response = await fetch("/v2/api/score?" + query, {
            cache: "no-store",
            signal: AbortSignal.timeout(32000),
          });
          if (response.status === 402) throw Error("Payment required. No funds sent.");
          if (!response.ok) throw Error("Score unavailable (HTTP " + response.status + ").");
          return parseScore(await response.json(), id, task);
        }),
      );
      const failures = data.flatMap((r, i) =>
        r.status === "rejected"
          ? [
              "#" +
                ids[i] +
                " · " +
                (r.reason?.message?.startsWith("Payment")
                  ? r.reason.message
                  : "Could not read score. Check ID and retry."),
            ]
          : [],
      );
      if (failures.length) throw Error(failures.join(" "));
      setRun(data.flatMap((r) => (r.status === "fulfilled" ? [r.value] : [])));
    } catch (e) {
      warn((e as Error).message);
    } finally {
      busy(false);
    }
  }
  return (
    <main className="pg">
      <header>
        <div className="frame line">
          <Link href="/" className="brand">
            <Mark />
            ProofGraph
          </Link>
          <nav>
            <Link href="/" aria-current="page">
              Compare
            </Link>
            <Link href="/v2">Agent explorer</Link>
            <Link href="/v2/receipts">Verify receipt</Link>
            <Link href="/v2/checkout">x402 checkout</Link>
          </nav>
          <a className="chain" href={arcTestnet.blockExplorers.default.url} target="_blank" rel="noreferrer">
            Arc Testnet
          </a>
        </div>
      </header>
      <div className="frame">
        <section className="hero">
          <div>
            <div className="eyebrow">ERC-8004 / Agent intelligence</div>
            <h1>Compare agents by task</h1>
            <p>Inspect the track record behind each score before choosing an agent.</p>
          </div>
          <Graph points={rows} />
        </section>
        <div className="line toolbar">
          <div className="switch">
            {["Demo", "Arc Testnet"].map((t, i) => (
              <button
                key={t}
                disabled={loading}
                aria-pressed={live === !!i}
                onClick={() => {
                  mode(!!i);
                  clear();
                }}
              >
                {t}
              </button>
            ))}
          </div>
          <label>
            Capability{" "}
            <select
              disabled={loading}
              value={task}
              onChange={(e) => {
                choose(e.target.value as Task);
                clear();
              }}
            >
              {tasks.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          {top && (
            <button
              className="ghost export"
              onClick={() =>
                saveJson(
                  {
                    source: live ? "Arc Testnet (may contain seed records)" : "Simulated sample",
                    capability: task,
                    verdict: verdict(rows),
                    rows,
                  },
                  "proofgraph-comparison",
                )
              }
            >
              Export JSON ↓
            </button>
          )}
        </div>
        {live ? (
          <form
            className="panel query"
            onSubmit={(e) => {
              e.preventDefault();
              void compare();
            }}
          >
            <label>
              ERC-8004 agent IDs
              <input
                disabled={loading}
                value={raw}
                onChange={(e) => {
                  edit(e.target.value);
                  clear();
                }}
              />
            </label>
            <button disabled={loading} className="primary">
              {loading ? "Reading Arc…" : "Compare agents →"}
            </button>
            <p>
              Read only · 2–4 IDs · Uses one API request per agent. The testnet registry includes seeded
              records. No automatic payments.
            </p>
          </form>
        ) : (
          <p className="notice">
            Demo data · Sample tasks with simulated verifiers and counterparties, scored as of 1 Sep 2026.{" "}
            <a href="#walkthrough">Try a purchase ↓</a>
          </p>
        )}
        <p role="alert" className="err">
          {error}
        </p>
        {top && (
          <>
            <div className="gridpg">
              <section className="panel candidates">
                <div className="line">
                  <h2>Ranking</h2>
                  <small>{rows.length} candidates</small>
                </div>
                <p>Higher confidence ranks first. Scores break ties.</p>
                <div className="list">
                  {rows.map((r, i) => (
                    <button
                      aria-pressed={active === r}
                      key={r.agent.agentId}
                      onClick={() => select(r.agent.agentId)}
                    >
                      <code>{String(i + 1).padStart(2, "0")}</code>
                      <Avatar id={r.agent.agentId} />
                      <span className="agent">
                        <b>Agent #{r.agent.agentId}</b>
                        <small>
                          {r.counts.evidence} {r.counts.evidence === 1 ? "record" : "records"} ·{" "}
                          {r.confidence === "none" ? "Unrated" : r.confidence + " confidence"}
                        </small>
                      </span>
                      <strong>{r.counts.evidence ? r.score : "–"}</strong>
                      <span>›</span>
                    </button>
                  ))}
                </div>
                <div className="summary">
                  <div className="eyebrow">{verdict(rows)}</div>
                  <p>
                    {top.confidence !== "none" && verdict(rows) !== "Tied leaders" ? (
                      <>
                        Agent #{top.agent.agentId} has {top.counts.successes} successful outcomes from{" "}
                        {top.counts.evidence} records across {top.counts.verifiers} verifier addresses.
                      </>
                    ) : (
                      "There is no unique leader for this task."
                    )}
                  </p>
                  {live && (
                    <p>
                      {top.evidence.filter((e) => e.verified).length} of {top.counts.evidence} leading records
                      have a matching document hash. Check the evidence before relying on a score.
                    </p>
                  )}
                </div>
              </section>
              <Detail key={active.agent.agentId + task + live} row={active} live={live} />
            </div>
            {!live && <Trial key={active.agent.agentId + task} row={active} />}
          </>
        )}
        {live && (
          <section className="panel trial">
            <h2>Review a paid query</h2>
            <Link href="/v2/wallet-test">Try a two-account test on Arc →</Link>
            <p>
              Check a previously settled transaction or a signed score from the x402 buyer. No new
              authorization required.
            </p>
            <Link href="/v2/receipts">Open receipt verifier →</Link>
          </section>
        )}
        <footer className="line">
          <span>ProofGraph · Scoring v2.0</span>
          <div className="actions">
            <Link href="/v1">Legacy V1</Link>
            <a href="https://github.com/bars26/proofgraph/blob/main/SPEC.md" target="_blank" rel="noreferrer">
              Scoring spec
            </a>
            <a href="https://github.com/bars26/proofgraph" target="_blank" rel="noreferrer">
              GitHub
            </a>
          </div>
        </footer>
      </div>
    </main>
  );
}
