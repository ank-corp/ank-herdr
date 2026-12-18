// The panel's last known state per repo (ADR-ff77): stored after each reload
// that read, drawn at once when the repo is shown again.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SNAPSHOT_KEY, SNAPSHOT_REPOS, storeSnapshot, restoreSnapshot } from "../mods/ank/lib/snapshot.js";
import { statusView, openTasksView, contextView, proposedView } from "../mods/ank/lib/adapters.js";
import { NO_PROPOSALS } from "../mods/ank/lib/sections.js";

const fixture = (path) => readFileSync(new URL(`./fixtures/${path}`, import.meta.url), "utf8");
const repo = (root) => ({ root, watch: [`${root}/.ank`, `${root}/.git/refs/ank`] });
const reads = (dir, extra = {}) => ({
  status: fixture(`${dir}/status.json`),
  open: fixture(`${dir}/find-open.json`),
  ready: fixture(`${dir}/context.json`),
  review: fixture(`${dir}/find-proposed.json`),
  latest: { "TASK-96815ca5ecd3": { id: "LOG-1", timestamp: "2026-11-24T15:00:00Z", who: "fixture:b", message: "half way" } },
  ...extra,
});

test("snapshot: stored under its own key", () => {
  assert.equal(SNAPSHOT_KEY, "ank.panel.last");
});

test("snapshot: what was stored is restored as the panel's views, the repo and its watches with it", () => {
  const text = storeSnapshot(null, repo("C:/x/shop"), reads("full"), 1000);
  const back = restoreSnapshot(text, "C:/x/shop");
  assert.deepEqual(back.repo, repo("C:/x/shop"));
  assert.deepEqual(back.status, statusView(fixture("full/status.json")));
  assert.deepEqual(back.views, {
    open: openTasksView(fixture("full/find-open.json")),
    ready: contextView(fixture("full/context.json")),
    review: proposedView(fixture("full/find-proposed.json")),
  });
  assert.equal(back.latest["TASK-96815ca5ecd3"].message, "half way");
});

test("snapshot: a root is found whatever its separators, case or trailing slash", () => {
  const text = storeSnapshot(null, repo("C:\\x\\Shop"), reads("full"), 1);
  assert.ok(restoreSnapshot(text, "c:/x/shop/"));
  assert.equal(restoreSnapshot(text, "C:/x/other"), null);
});

test("snapshot: with no queue counted, no proposals read is needed and the queue is empty", () => {
  const back = restoreSnapshot(storeSnapshot(null, repo("/r"), reads("empty", { review: null }), 1), "/r");
  assert.deepEqual(back.views.review, NO_PROPOSALS);
});

test("snapshot: a read it cannot accept stores nothing, and leaves what was stored", () => {
  const before = storeSnapshot(null, repo("/r"), reads("full"), 1);
  for (const bad of [{ status: '{"contract":2}' }, { open: null }, { ready: "not json" }, { review: null }]) {
    assert.equal(storeSnapshot(before, repo("/r"), reads("full", bad), 2), before, JSON.stringify(bad));
  }
  assert.equal(storeSnapshot(null, repo("/r"), reads("full", { open: null }), 2), null);
});

test("snapshot: anything unreadable restores nothing", () => {
  for (const text of [null, "", "not json", "[]", '{"schema":2,"repos":{}}', JSON.stringify({ schema: 1, repos: { "/r": { repo: { root: "/r", watch: [] }, status: '{"contract":2}' } } })]) {
    assert.equal(restoreSnapshot(text, "/r"), null, String(text));
  }
});

test("snapshot: the newest repos are kept, the oldest dropped past the bound", () => {
  let text = null;
  for (let i = 0; i < SNAPSHOT_REPOS + 2; i++) text = storeSnapshot(text, repo(`/r${i}`), reads("full"), i);
  assert.equal(restoreSnapshot(text, "/r0"), null);
  assert.equal(restoreSnapshot(text, "/r1"), null);
  assert.ok(restoreSnapshot(text, `/r${SNAPSHOT_REPOS + 1}`));
  assert.ok(restoreSnapshot(text, "/r2"));
});
