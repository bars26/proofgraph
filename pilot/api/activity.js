import * as blob from "@vercel/blob";
import { count, eventFor, readCounts } from "../lib/counts.js";
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const path =
    process.env.VERCEL_ENV === "production"
      ? "pilot/aggregate.json"
      : "preview/aggregate.json";
  try {
    if (req.method === "GET")
      return res.status(200).json((await readCounts(blob, path)).counts);
    if (req.method !== "POST") return res.status(405).end();
    const action = eventFor(req);
    if (!action) return res.status(400).end();
    return res.status(200).json(await count(blob, path, action));
  } catch (e) {
    console.error("Aggregate unavailable", e?.name);
    return res.status(503).json({ error: "unavailable" });
  }
}
