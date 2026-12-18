// The panel's four groups (ADR-d162): Needs you, In progress, Ready, Blocked.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { statusView, openTasksView, proposedView, contextView } from "../mods/ank/lib/adapters.js";
import { panelGroups } from "../mods/ank/lib/groups.js";

const fixture = (path) => readFileSync(new URL(`./fixtures/${path}`, import.meta.url), "utf8");

const full = () => ({
  status: statusView(fixture("full/status.json")),
  open: openTasksView(fixture("full/find-open.json")),
  review: proposedView(fixture("full/find-proposed.json")),
  ready: contextView(fixture("full/context.json")),
});

test("groups: four, in order, Blocked folded by default", () => {
  const groups = panelGroups(full());
  assert.deepEqual(
    groups.map((g) => [g.key, g.title, g.folded]),
    [
      ["needs", "Needs you", false],
      ["working", "In progress", false],
      ["ready", "Ready", false],
      ["blocked", "Blocked", true],
    ],
  );
});

test("groups: the full fixture puts each entity in its group", () => {
  const [needs, working, ready, blocked] = panelGroups(full());
  assert.deepEqual(needs.rows, [{ id: "ADR-4356697d1e82", short: "ADR-4356", kind: "adr", title: "Sources stay in src" }]);
  assert.deepEqual(working.rows, [
    { id: "TASK-96815ca5ecd3", short: "TASK-9681", title: "Claimed task", status: "claimed", holder: "fixture:b" },
  ]);
  assert.deepEqual(ready.rows, [
    { id: "TASK-0cba7e9a10f6", short: "TASK-0cba", title: "Open task", status: "open", holder: null },
  ]);
  assert.deepEqual(blocked.rows, [
    { id: "TASK-231f68753d8c", short: "TASK-231f", title: "Blocked task", status: "open", holder: null },
  ]);
});

test("groups: Needs you holds proposed specs as well as ADRs", () => {
  const review = { proposed: [{ id: "SPEC-0a1b2c3d4e5f", title: "Wire format" }, { id: "ADR-1111aaaa2222", title: "A rule" }] };
  const [needs] = panelGroups({ review });
  assert.deepEqual(
    needs.rows.map((r) => [r.id, r.kind]),
    [
      ["SPEC-0a1b2c3d4e5f", "spec"],
      ["ADR-1111aaaa2222", "adr"],
    ],
  );
});

test("groups: the reader's own claim is In progress, held by its identity", () => {
  const status = statusView(fixture("full/status-claimed.json"));
  const [, working, ready] = panelGroups({ status, open: openTasksView(fixture("full/find-open.json")), ready: null });
  assert.deepEqual(working.rows, [{ id: "TASK-96815ca5ecd3", short: "TASK-9681", title: null, status: "claimed", holder: "fixture:b" }]);
  assert.deepEqual(ready.rows, []);
});

test("groups: an open task ank does not judge claimable is Blocked, never Ready", () => {
  const open = { items: [{ id: "TASK-aaaa00000001", kind: "task", title: "A", state: "open" }] };
  const [, , ready, blocked] = panelGroups({ open, ready: { tasks: [] } });
  assert.deepEqual(ready.rows, []);
  assert.deepEqual(blocked.rows.map((r) => r.id), ["TASK-aaaa00000001"]);
});

test("groups: nothing read yet gives four empty groups", () => {
  assert.deepEqual(
    panelGroups({}).map((g) => g.rows),
    [[], [], [], []],
  );
});

// Recorded from a repo where TASK-f5cc's claim by claude:hooks has expired:
// context lists it "in_progress expired:claude:hooks"; status and find do not.
const lapsed = () => ({
  status: statusView(fixture("lapsed/status.json")),
  open: openTasksView(fixture("lapsed/find-open.json")),
  review: proposedView(fixture("lapsed/find-proposed.json")),
  ready: contextView(fixture("lapsed/context.json")),
});

test("groups: a task whose claim lapsed is In progress with its last holder, marked lapsed", () => {
  const [, working] = panelGroups(lapsed());
  assert.deepEqual(working.rows, [
    { id: "TASK-2ef54a98aa3d", short: "TASK-2ef5", title: "Rate-limit the public API", status: "claimed", holder: "claude:web", lapsed: true },
    { id: "TASK-f4d0c758f9a6", short: "TASK-f4d0", title: "problem+json error middleware", status: "claimed", holder: "codex:api", lapsed: true },
    { id: "TASK-f5ccea0f4108", short: "TASK-f5cc", title: "Payment provider webhooks", status: "claimed", holder: "claude:hooks", lapsed: true },
  ]);
});

test("groups: a task whose claim lapsed is neither Ready nor Blocked", () => {
  const [, , ready, blocked] = panelGroups(lapsed());
  assert.deepEqual(ready.rows.map((r) => r.id), ["TASK-b9aacd409b36"]);
  assert.deepEqual(blocked.rows.map((r) => r.id), ["TASK-0b6e952212a0", "TASK-577bef3f2468", "TASK-dd71fc853ce9", "TASK-fb2893c8d15a"]);
});

test("groups: a live claim carries no lapsed mark", () => {
  const [, working] = panelGroups(full());
  assert.equal(working.rows.some((r) => "lapsed" in r), false);
});

test("groups: the reader's own lapsed claim stays In progress, marked lapsed", () => {
  const status = { identity: "fixture:b", claim: { id: "TASK-96815ca5ecd3", expires: "2026-11-24T14:59:09Z", lapsed: true }, elsewhere: [] };
  const [, working, ready, blocked] = panelGroups({ status, open: { items: [] }, ready: null });
  assert.deepEqual(working.rows, [{ id: "TASK-96815ca5ecd3", short: "TASK-9681", title: null, status: "claimed", holder: "fixture:b", lapsed: true }]);
  assert.deepEqual([ready.rows, blocked.rows], [[], []]);
});

test("groups: a lapsed claim also held live elsewhere is drawn once, live", () => {
  const status = { elsewhere: [{ id: "TASK-f5ccea0f4108", title: "Payment provider webhooks", holder: "claude:new" }] };
  const [, working] = panelGroups({ ...lapsed(), status });
  const rows = working.rows.filter((r) => r.id === "TASK-f5ccea0f4108");
  assert.deepEqual(rows, [{ id: "TASK-f5ccea0f4108", short: "TASK-f5cc", title: "Payment provider webhooks", status: "claimed", holder: "claude:new" }]);
});
