import { z } from "zod";
import { FORMULA_VERSION, scoreEvidence, type Outcome } from "./score";
import { tasks } from "./serviceProof";
export type Task = (typeof tasks)[number];
const count = z.number().int().nonnegative();
const score = z.object({
  agent: z.object({ agentId: z.string() }),
  capability: z.enum(tasks),
  score: count.max(100),
  formulaVersion: z.literal(FORMULA_VERSION),
  computedAt: z.string().datetime(),
  confidence: z.enum(["none", "low", "medium", "high"]),
  counts: z.object({ evidence: count, successes: count, failures: count, disputed: count, verifiers: count }),
  terms: z.array(
    z.object({
      key: z.string(),
      value: z.number().min(0).max(1),
      applicable: z.boolean(),
      weight: z.number(),
    }),
  ),
  penalty: z.number().min(0).max(1),
  reasons: z.array(z.string()),
  evidence: z.array(
    z.object({
      id: count,
      outcome: z.enum(["Success", "Failure", "Disputed"]),
      at: z.string(),
      performedAt: z.string().nullable(),
      verified: z.boolean().nullable(),
      evidenceHash: z.string(),
      description: z.string().optional(),
      uri: z.string().optional(),
    }),
  ),
});
export type Row = z.infer<typeof score>;
export function parseIds(raw: string) {
  const ids = raw.trim().split(/[,\s]+/);
  if (
    ids.length < 2 ||
    ids.length > 4 ||
    new Set(ids).size !== ids.length ||
    ids.some((id) => !/^(0|[1-9]\d{0,77})$/.test(id) || BigInt(id) >= 1n << 256n)
  )
    throw Error("Enter 2–4 distinct numeric agent IDs, separated by commas.");
  return ids;
}
export function parseScore(data: unknown, id: string, task: Task) {
  const r = score.parse(data);
  if (r.agent.agentId !== id || r.capability !== task || r.counts.evidence !== r.evidence.length)
    throw Error("Unexpected score response");
  return r;
}
const confidence = { none: 0, low: 1, medium: 2, high: 3 };
export function rank(rows: Row[]) {
  return [...rows].sort((a, b) => confidence[b.confidence] - confidence[a.confidence] || b.score - a.score);
}
export function verdict(rows: Row[]) {
  const [a, b] = rank(rows);
  if (!a || a.confidence === "none") return "No evidence";
  if (b && a.confidence === b.confidence && a.score === b.score) return "Tied leaders";
  if (a.evidence.some((e) => e.verified === false)) return "Hash mismatch · review";
  if (a.confidence === "low") return "Limited evidence";
  return "Top candidate";
}
export type Seed = {
  agentId: string;
  capability: string;
  performedAt: string;
  outcome: Outcome;
  taskDescription: string;
};
export function examples(seeds: Seed[], task: Task) {
  const computedAt = "2026-09-01T00:00:00.000Z";
  return ["2", "6", "42"].map((agentId) => {
    // These labels model distinct reviewers in the walkthrough only.
    const records = seeds
      .map((s, i) => ({ ...s, id: i + 1, verifier: "sample-" + (i % 3), counterparty: "sample-" + (i % 2) }))
      .filter((s) => s.agentId === agentId && s.capability === task);
    const r = scoreEvidence(records, { now: computedAt });
    return parseScore(
      {
        ...r,
        computedAt,
        capability: task,
        agent: { agentId },
        counts: { ...r.counts, evidence: records.length, verifiers: r.counts.distinctVerifiers },
        evidence: records.map((s) => ({
          id: s.id,
          at: s.performedAt,
          performedAt: s.performedAt,
          description: s.taskDescription,
          outcome: s.outcome,
          verified: null,
          evidenceHash: "",
          uri: "/evidence/seed-" + String(s.id).padStart(2, "0") + ".json",
        })),
      },
      agentId,
      task,
    );
  });
}
