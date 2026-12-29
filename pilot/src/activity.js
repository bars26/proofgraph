const memory = new Map();
export const read = (k) => {
  try {
    return localStorage.getItem("pg:" + k) || memory.get(k);
  } catch {
    return memory.get(k);
  }
};
export const save = (k, v) => {
  memory.set(k, v);
  try {
    localStorage.setItem("pg:" + k, v);
  } catch {}
};
const day = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Istanbul" }).format(
    new Date(),
  );
export const sent = (kind) => read(kind) === day();
let queue = Promise.resolve();
// The server never receives a browser identifier. Daily suppression is best effort.
export function record(action, update) {
  const run = async () => {
    const key = ["clear", "unclear", "problem"].includes(action)
      ? "feedback"
      : action;
    const post = async () => {
      const writing = action !== "stats" && !sent(key);
      const res = await fetch(
        "/api/activity",
        writing
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action }),
              signal: AbortSignal.timeout(9000),
            }
          : { cache: "no-store", signal: AbortSignal.timeout(9000) },
      );
      if (!res.ok) throw Error("Unavailable");
      const totals = await res.json();
      if (
        !["visit", "complete", "clear", "unclear", "problem"].every(
          (k) => Number.isSafeInteger(totals[k]) && totals[k] >= 0,
        )
      )
        throw Error("Unexpected totals");
      if (writing) save(key, day());
      update(totals);
    };
    return navigator.locks
      ? navigator.locks.request("pg-aggregate", post)
      : post();
  };
  queue = queue.catch(() => {}).then(run);
  return queue;
}
