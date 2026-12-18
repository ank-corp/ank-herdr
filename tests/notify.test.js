// The notification diff between two reads of one repo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { statusView, openTasksView, proposedView } from "../mods/ank/lib/adapters.js";
import { panelSnapshot, announcements } from "../mods/ank/lib/notify.js";

const fixture = (path) => readFileSync(new URL(`./fixtures/${path}`, import.meta.url), "utf8");

const views = ({ proposed = [], claims = [], open = [] } = {}) => ({
  status: { identity: "me", claim: null, elsewhere: claims.map(([id, title, holder]) => ({ id, title, holder })) },
  open: { items: open.map(([id, title]) => ({ id, kind: "task", title, state: "open" })) },
  review: { proposed: proposed.map(([id, title]) => ({ id, title })) },
});

test("notify: nothing on the first read of a repo", () => {
  const now = panelSnapshot(views({ proposed: [["ADR-aaaa00000001", "A rule"]], claims: [["TASK-bbbb00000002", "Work", "w1"]] }));
  assert.deepEqual(announcements(null, now), []);
});

test("notify: nothing when nothing changed", () => {
  const v = views({ proposed: [["ADR-aaaa00000001", "A rule"]], open: [["TASK-cccc00000003", "Later"]] });
  assert.deepEqual(announcements(panelSnapshot(v), panelSnapshot(v)), []);
});

test("notify: a proposal arrived, ADR or spec", () => {
  const before = panelSnapshot(views());
  const now = panelSnapshot(views({ proposed: [["ADR-aaaa00000001", "A rule"], ["SPEC-dddd00000004", "Wire format"]] }));
  assert.deepEqual(announcements(before, now), [
    { kind: "proposed", id: "ADR-aaaa00000001", title: "Waiting for you", body: "ADR proposed: A rule", level: "info", holder: null },
    { kind: "proposed", id: "SPEC-dddd00000004", title: "Waiting for you", body: "Spec proposed: Wire format", level: "info", holder: null },
  ]);
});

test("notify: a task taken, with its holder", () => {
  const before = panelSnapshot(views({ open: [["TASK-bbbb00000002", "Work"]] }));
  const now = panelSnapshot(views({ claims: [["TASK-bbbb00000002", "Work", "worker-lib"]] }));
  assert.deepEqual(announcements(before, now), [
    { kind: "taken", id: "TASK-bbbb00000002", title: "worker-lib took a task", body: "Work", level: "info", holder: "worker-lib" },
  ]);
});

test("notify: a task done: claimed before, neither claimed nor open now", () => {
  const before = panelSnapshot(views({ claims: [["TASK-bbbb00000002", "Work", "worker-lib"]] }));
  const now = panelSnapshot(views());
  assert.deepEqual(announcements(before, now), [
    { kind: "done", id: "TASK-bbbb00000002", title: "Task done", body: "Work", level: "success", holder: "worker-lib" },
  ]);
});

test("notify: a task handed back: claimed before, open again now", () => {
  const before = panelSnapshot(views({ claims: [["TASK-bbbb00000002", "Work", "worker-lib"]] }));
  const now = panelSnapshot(views({ open: [["TASK-bbbb00000002", "Work"]] }));
  assert.deepEqual(announcements(before, now), [
    { kind: "handed back", id: "TASK-bbbb00000002", title: "Task handed back", body: "Work", level: "warning", holder: "worker-lib" },
  ]);
});

test("notify: a proposal that left the queue (accepted or rejected) says nothing", () => {
  const before = panelSnapshot(views({ proposed: [["ADR-aaaa00000001", "A rule"]] }));
  assert.deepEqual(announcements(before, panelSnapshot(views())), []);
});

test("notify: from the fixtures, the empty corpus then the full one: the proposal and the claim", () => {
  const read = (dir, status) => ({
    status: statusView(fixture(`${dir}/${status}`)),
    open: openTasksView(fixture(`${dir}/find-open.json`)),
    review: proposedView(fixture(`${dir}/find-proposed.json`)),
  });
  const out = announcements(panelSnapshot(read("empty", "status.json")), panelSnapshot(read("full", "status.json")));
  assert.deepEqual(
    out.map((a) => [a.kind, a.id, a.title, a.body]),
    [
      ["proposed", "ADR-4356697d1e82", "Waiting for you", "ADR proposed: Sources stay in src"],
      ["taken", "TASK-96815ca5ecd3", "fixture:b took a task", "Claimed task"],
    ],
  );
});

test("notify: a snapshot survives JSON, so it can be kept between reads", () => {
  const v = views({ proposed: [["ADR-aaaa00000001", "A rule"]], claims: [["TASK-bbbb00000002", "Work", "w"]], open: [["TASK-cccc00000003", "Later"]] });
  const kept = JSON.parse(JSON.stringify(panelSnapshot(v)));
  assert.deepEqual(announcements(kept, panelSnapshot(v)), []);
});

test("notify: an untitled task or holder falls back to its id and 'An agent'", () => {
  const before = panelSnapshot(views());
  const now = panelSnapshot({ status: { elsewhere: [{ id: "TASK-eeee00000005", title: null, holder: null }] } });
  assert.deepEqual(announcements(before, now), [
    { kind: "taken", id: "TASK-eeee00000005", title: "An agent took a task", body: "TASK-eeee00000005", level: "info", holder: null },
  ]);
});
