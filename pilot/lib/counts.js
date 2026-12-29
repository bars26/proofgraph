// One aggregate object per environment, no individual responses or client identifiers.
const actions = ["visit", "complete", "clear", "unclear", "problem"];
const initial = () => Object.fromEntries(actions.map((a) => [a, 0]));
export function validateCounts(data) {
  if (
    !data ||
    !actions.every((a) => Number.isSafeInteger(data[a]) && data[a] >= 0)
  )
    throw Error("Invalid totals");
  return Object.fromEntries(actions.map((a) => [a, data[a]]));
}
export async function readCounts(db, path) {
  const current = await db.get(path, { access: "private", useCache: false });
  if (!current) return { counts: initial() };
  if (current.statusCode !== 200 || !current.blob.etag)
    throw Error("Missing metadata");
  return {
    counts: validateCounts(await new Response(current.stream).json()),
    etag: current.blob.etag,
  };
}
export async function count(db, path, action) {
  if (!actions.includes(action)) throw Error("Unknown action");
  for (let n = 0; n < 6; n++) {
    const { counts, etag } = await readCounts(db, path);
    counts[action]++;
    try {
      await db.put(path, JSON.stringify(counts), {
        access: "private",
        contentType: "application/json",
        addRandomSuffix: false,
        ...(etag
          ? { allowOverwrite: true, ifMatch: etag }
          : { allowOverwrite: false }),
      });
      return counts;
    } catch (e) {
      if (
        n === 5 ||
        !(
          e instanceof db.BlobPreconditionFailedError ||
          (!etag && /already exists|precondition/i.test(e.message))
        )
      )
        throw e;
      await new Promise((r) =>
        setTimeout(r, (n + 1) * 35 + Math.random() * 60),
      );
    }
  }
}
export function eventFor(req) {
  if (
    req.method !== "POST" ||
    req.headers.origin !== "https://" + req.headers.host ||
    !/^application\/json(?:;|$)/i.test(req.headers["content-type"] || "") ||
    Number(req.headers["content-length"]) > 80
  )
    return null;
  const b = req.body;
  return b && Object.keys(b).length === 1 && actions.includes(b.action)
    ? b.action
    : null;
}
