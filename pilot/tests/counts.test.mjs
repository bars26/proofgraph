import test from "node:test";
import assert from "node:assert/strict";
import { count, eventFor, readCounts } from "../lib/counts.js";
const headers = {
  origin: "https://site.test",
  host: "site.test",
  "content-type": "application/json",
};
test("Accept only same-origin, fixed choices with no identifiers", () => {
  const submit = (body, h = {}) =>
    eventFor({ method: "POST", headers: { ...headers, ...h }, body });
  for (const a of ["complete", "visit", "clear", "unclear", "problem"])
    assert.equal(submit({ action: a }), a);
  for (const b of [
    { action: "visit", name: "x" },
    { action: "toString" },
    "visit",
    {},
    null,
  ])
    assert.equal(submit(b), null);
  for (const h of [
    { origin: "https://wrong.test" },
    { "content-type": "text/plain" },
    { "content-length": "999" },
  ])
    assert.equal(submit({ action: "visit" }, h), null);
});
test("Concurrent updates do not lose increments or store request history", async () => {
  let state,
    version = 0;
  const db = {
    BlobPreconditionFailedError: class extends Error {},
    get: async () =>
      state
        ? { statusCode: 200, blob: { etag: String(version) }, stream: state }
        : null,
    put: async (_, s, opt) => {
      if (version && opt.ifMatch !== String(version))
        throw new db.BlobPreconditionFailedError();
      state = s;
      version++;
    },
  };
  await Promise.all(
    ["complete", "visit", "clear", "visit", "problem"].map((a) =>
      count(db, "scope", a),
    ),
  );
  assert.deepEqual(JSON.parse(state), {
    visit: 2,
    complete: 1,
    clear: 1,
    unclear: 0,
    problem: 1,
  });
  await assert.rejects(() => count(db, "scope", "other"));
  state = "{}";
  await assert.rejects(() => readCounts(db, "scope"));
});
