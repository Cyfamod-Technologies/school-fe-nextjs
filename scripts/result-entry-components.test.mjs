import assert from "node:assert/strict";
import test from "node:test";
import { createResultComponentLoader } from "../lib/resultEntryComponents.ts";

const context = (subjectId) => ({ sessionId: "1", termId: "1", subjectId });

test("Load Students waits for and shares the pending component request", async () => {
  let resolve;
  let calls = 0;
  const loader = createResultComponentLoader(() => {
    calls++;
    return new Promise((done) => {
      resolve = done;
    });
  });
  const prefetch = loader.load(context("math"));
  const click = loader.load(context("math"));
  assert.equal(prefetch, click);
  assert.equal(calls, 1);
  resolve([{ id: 12 }]);
  assert.deepEqual(await click, [{ id: 12 }]);
});

test("late old subject response does not replace the current subject request", async () => {
  const pending = new Map();
  const loader = createResultComponentLoader(
    ({ subjectId }) =>
      new Promise((resolve) => pending.set(subjectId, resolve)),
  );
  const old = loader.load(context("old"));
  const current = loader.load(context("new"));
  pending.get("new")([{ id: 2 }]);
  pending.get("old")([{ id: 1 }]);
  await old;
  assert.equal(loader.load(context("new")), current);
  assert.deepEqual(await current, [{ id: 2 }]);
});

test("failed requests can be retried and genuine empty responses are preserved", async () => {
  let calls = 0;
  const loader = createResultComponentLoader(async () => {
    if (++calls === 1) throw new Error("network");
    return [];
  });
  await assert.rejects(loader.load(context("math")), /network/);
  assert.deepEqual(await loader.load(context("math")), []);
  assert.equal(calls, 2);
  loader.reset();
  await loader.load(context("math"));
  assert.equal(calls, 3);
});
