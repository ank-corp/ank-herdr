// The store of ank show --json stdout the views share (TASK-d09b, ADR-ff77):
// the reader draws from it at once.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SHOW_INDEX, SHOW_ENTRIES, showKey, keepShow, cachedShow } from "../mods/ank/lib/showcache.js";

const fixture = (path) => readFileSync(new URL(`./fixtures/${path}`, import.meta.url), "utf8");
const memory = () => {
  const m = new Map();
  return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};
const show = (id) => JSON.stringify({ contract: 1, id, log: [], machinery: [], content: `---\nid: ${id}\ntype: task\ntitle: t\n---\n` });

test("show cache: keyed by repo root, whatever its spelling, and entity id", () => {
  assert.equal(showKey("C:\\x\\Shop\\", "TASK-1"), "ank.show.c:/x/shop|TASK-1");
  assert.equal(showKey("c:/x/shop", "TASK-1"), showKey("C:\\x\\Shop", "TASK-1"));
  assert.equal(SHOW_INDEX, "ank.show.index");
});

test("show cache: what was kept is read back, for that repo only", () => {
  const s = memory();
  const out = fixture("show/task.json");
  const id = JSON.parse(out).id;
  keepShow(s, "/r", id, out);
  assert.equal(cachedShow(s, "/r", id), out);
  assert.equal(cachedShow(s, "/other", id), null);
  assert.equal(cachedShow(s, "/r", "TASK-none"), null);
});

test("show cache: only a show of contract 1 naming that id is kept", () => {
  const s = memory();
  for (const bad of ['{"contract":2,"id":"TASK-1"}', "not json", "", null, show("TASK-2")]) keepShow(s, "/r", "TASK-1", bad);
  assert.equal(cachedShow(s, "/r", "TASK-1"), null);
  assert.equal(s.m.size, 0);
});

test("show cache: a stored value it cannot read is not served", () => {
  const s = memory();
  s.setItem(showKey("/r", "TASK-1"), '{"contract":2,"id":"TASK-1"}');
  assert.equal(cachedShow(s, "/r", "TASK-1"), null);
});

test("show cache: bounded; the least recently kept go first, a kept one moves to the end", () => {
  const s = memory();
  for (let i = 0; i < SHOW_ENTRIES; i++) keepShow(s, "/r", `TASK-${i}`, show(`TASK-${i}`));
  keepShow(s, "/r", "TASK-0", show("TASK-0"));
  keepShow(s, "/r", "TASK-new", show("TASK-new"));
  assert.ok(cachedShow(s, "/r", "TASK-0"), "kept again, so newest");
  assert.equal(cachedShow(s, "/r", "TASK-1"), null, "the oldest is evicted");
  assert.equal(s.getItem(showKey("/r", "TASK-1")), null, "and removed from storage");
  assert.equal(JSON.parse(s.getItem(SHOW_INDEX)).length, SHOW_ENTRIES);
});

test("show cache: a storage that throws costs nothing but the cache", () => {
  const broken = { getItem: () => { throw new Error("x"); }, setItem: () => { throw new Error("quota"); }, removeItem: () => {} };
  assert.doesNotThrow(() => keepShow(broken, "/r", "TASK-2", show("TASK-2")));
  assert.equal(cachedShow(broken, "/r", "TASK-2"), null);
  assert.equal(cachedShow(null, "/r", "TASK-2"), null);
});
