// The bounded pool every per-entity ank show goes through (ADR-ff77).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mapLimit } from "../mods/ank/lib/pool.js";

const tick = () => new Promise((r) => setImmediate(r));

test("pool: never more than the limit in flight, results in the items' order", async () => {
  let live = 0, peak = 0;
  const seen = [];
  const out = await mapLimit([1, 2, 3, 4, 5, 6, 7, 8, 9], 4, async (n) => {
    live++;
    peak = Math.max(peak, live);
    for (let i = 0; i < (n % 3) + 1; i++) await tick();
    live--;
    return n * 10;
  }, (n, r, i) => seen.push([n, r, i]));
  assert.equal(peak, 4);
  assert.deepEqual(out, [10, 20, 30, 40, 50, 60, 70, 80, 90]);
  assert.equal(seen.length, 9);
  for (const [n, r, i] of seen) assert.deepEqual([r, i], [n * 10, n - 1]);
});

test("pool: a rejection becomes null and the others still run", async () => {
  const out = await mapLimit(["a", "b", "c"], 2, async (x) => {
    if (x === "b") throw new Error("no");
    return x;
  });
  assert.deepEqual(out, ["a", null, "c"]);
});

test("pool: nothing to do, or a limit under 1, still terminates", async () => {
  assert.deepEqual(await mapLimit([], 4, async () => 1), []);
  assert.deepEqual(await mapLimit([1, 2], 0, async (x) => x), [1, 2]);
});

test("pool: stop() answering true leaves the rest unstarted", async () => {
  const started = [];
  let stop = false;
  await mapLimit([1, 2, 3, 4, 5], 1, async (x) => {
    started.push(x);
    if (x === 2) stop = true;
    return x;
  }, null, () => stop);
  assert.deepEqual(started, [1, 2]);
});
