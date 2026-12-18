// The notifier's pure parts: which repos it watches (the one shown and every
// ank repo under an open terminal), how that set moves, and what a
// notification carries.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { watchSet, watchPlan, repoKey, repoGroup, fresh, notice, NOTIFY_READS, readSnapshot, owesProposals, fedByPanel } from "../mods/ank/lib/notifier.js";
import { ANCHOR_LIGHT, ANCHOR_DARK } from "../mods/ank/lib/anchor.js";
import { CONTRACT } from "../mods/ank/lib/version.js";

const fixture = (path) => readFileSync(new URL(`./fixtures/${path}`, import.meta.url), "utf8");

const repo = (root, common = `${root}/.git`) => ({ root, watch: [`${root}/.ank`, `${common}/refs/ank`] });
const ok = (stdout) => ({ code: 0, stdout, stderr: "" });
const inRepo = (cwd, root, common = `${root}/.git`) => ({
  cwd,
  ank: ok(JSON.stringify({ contract: CONTRACT, branch: "main" })),
  git: ok(`${root}\n${common}\n`),
});
const outside = (cwd) => ({ cwd, ank: { code: 2, stdout: "", stderr: JSON.stringify({ contract: CONTRACT, error: "no .ank" }) }, git: null });

test("notifier: the set is the repo shown, then the repos under the terminals, each once", () => {
  const set = watchSet(repo("C:/a"), [inRepo("C:/b/src", "C:/b"), inRepo("C:/a/x", "C:/a"), outside("C:/tmp"), inRepo("c:\\b\\", "C:/b")]);
  assert.deepEqual(set.map((r) => r.root), ["C:/a", "C:/b"]);
  assert.deepEqual(set[1].watch, ["C:/b/.ank", "C:/b/.git/refs/ank"]);
});

test("notifier: no repo shown and no terminal in a repo: nothing to watch", () => {
  assert.deepEqual(watchSet(null, [outside("C:/tmp")]), []);
  assert.deepEqual(watchSet(null, []), []);
});

test("notifier: a repo whose ank speaks another contract is not watched", () => {
  const bad = { cwd: "C:/c", ank: ok(JSON.stringify({ contract: 99 })), git: ok("C:/c\nC:/c/.git\n") };
  assert.deepEqual(watchSet(null, [bad]).map((r) => r.root), []);
});

test("notifier: the plan adds what joined the set and drops what left it", () => {
  const plan = watchPlan(["c:/a", "c:/old"], [repo("C:/a"), repo("C:/b")]);
  assert.deepEqual(plan.add.map((r) => r.root), ["C:/b"]);
  assert.deepEqual(plan.drop, ["c:/old"]);
  assert.deepEqual(watchPlan([], []), { add: [], drop: [] });
});

test("notifier: one key per folder, whatever its spelling", () => {
  assert.equal(repoKey("C:\\Users\\x\\repo\\"), repoKey("c:/users/x/repo"));
});

test("notifier: worktrees of one repo share a group, their common git dir", () => {
  const a = repo("C:/wt/a", "C:/main/.git");
  const b = repo("C:/wt/b", "C:/main/.git");
  assert.equal(repoGroup(a), repoGroup(b));
  assert.notEqual(repoGroup(a), repoGroup(repo("C:/other")));
});

const said = (kind, id, holder = null) => ({ kind, id, title: "t", body: "b", level: "info", holder });

test("notifier: a change two worktrees of one repo both see is said once", () => {
  let r = fresh({}, "g", [said("taken", "TASK-1", "w")]);
  assert.equal(r.out.length, 1);
  r = fresh(r.last, "g", [said("taken", "TASK-1", "w")]);
  assert.equal(r.out.length, 0, "the second worktree sees the same claim");
  r = fresh(r.last, "g", [said("done", "TASK-1", "w")]);
  assert.equal(r.out.length, 1);
  r = fresh(r.last, "g", [said("handed back", "TASK-1", "w")]);
  assert.equal(r.out.length, 0, "the task left its holder: done in one worktree, open on another branch");
  r = fresh(r.last, "g", [said("taken", "TASK-1", "w2")]);
  assert.equal(r.out.length, 1, "taken again later is news again");
});

test("notifier: the same change in two different repos is said in each", () => {
  let r = fresh({}, "g1", [said("proposed", "ADR-1")]);
  r = fresh(r.last, "g2", [said("proposed", "ADR-1")]);
  assert.equal(r.out.length, 1);
});

test("notifier: the last-said map survives JSON and is not mutated", () => {
  const last = {};
  const r = fresh(last, "g", [said("taken", "TASK-1", "w")]);
  assert.deepEqual(last, {});
  assert.deepEqual(JSON.parse(JSON.stringify(r.last)), r.last);
});

test("notifier: a notification carries the repo, the anchor of the theme and the reader action", () => {
  const a = { kind: "taken", id: "TASK-bbbb00000002", title: "worker-lib took a task", body: "Work", level: "info", holder: "worker-lib" };
  const n = notice(a, { root: "C:/x/shop", ank: "ank.cmd", background: "#101010", at: 42 });
  assert.deepEqual(n, {
    title: "worker-lib took a task",
    body: "shop · Work",
    level: "info",
    icon: ANCHOR_LIGHT,
    action: { name: "pane.split", args: { direction: "right", mod: "ank", props: { reader: true, id: "TASK-bbbb00000002", root: "C:/x/shop", ank: "ank.cmd", at: 42 } } },
  });
  assert.equal(notice(a, { root: "C:/x/shop", ank: "ank", background: "#fafafa", at: 1 }).icon, ANCHOR_DARK);
});

test("notifier: the reads are status and open tasks, all --json, never review (ADR-ff77)", () => {
  assert.deepEqual(NOTIFY_READS.map((r) => r.key), ["status", "open"]);
  for (const r of NOTIFY_READS) assert.ok(r.args.includes("--json"));
  for (const r of NOTIFY_READS) assert.notEqual(r.args[0], "review");
});

test("notifier: the proposals are owed only when status counts a queue", () => {
  assert.equal(owesProposals(ok(fixture("empty/status.json"))), false);
  assert.equal(owesProposals(ok(fixture("full/status.json"))), true);
  assert.equal(owesProposals(null), false);
  assert.equal(owesProposals(ok("not json")), false);
});

test("notifier: a snapshot from the reads' outputs; a missing or foreign read gives none", () => {
  const out = (dir) => ({ status: ok(fixture(`${dir}/status.json`)), open: ok(fixture(`${dir}/find-open.json`)), review: ok(fixture(`${dir}/find-proposed.json`)) });
  const snap = readSnapshot(out("full"));
  assert.ok(snap && typeof snap === "object" && "queue" in snap && "working" in snap);
  assert.deepEqual(Object.keys(snap.queue), ["ADR-4356697d1e82"]);
  assert.equal(readSnapshot({ ...out("full"), status: null }), null);
  assert.equal(readSnapshot({ ...out("full"), review: ok(JSON.stringify({ contract: 99 })) }), null);
  // status counts a queue the proposals read did not answer: no snapshot, so no false news.
  assert.equal(readSnapshot({ ...out("full"), review: null }), null);
  // an empty queue needs no proposals read.
  const empty = readSnapshot({ status: ok(fixture("empty/status.json")), open: ok(fixture("empty/find-open.json")) });
  assert.deepEqual(empty.queue, {});
});

// The herdr side, read as text: notifier.js and main.js import herdr, so they
// are read, not run.
const source = (path) => readFileSync(new URL(`../mods/ank/${path}`, import.meta.url), "utf8").replace(/\/\/.*$/gm, "");

test("notifier: watches folders and never runs on a timer (ADR-5468)", () => {
  const code = source("notifier.js");
  assert.match(code, /watchFolder\(/);
  assert.match(code, /corpusChanges\(paths\)/, "a batch of only .ank/index.db* is ignored");
  assert.match(code, /\.cancel\(\)/, "the watches of a repo that leaves the set are cancelled");
  assert.doesNotMatch(code, /setTimeout|setInterval|\.timer\(|sleep/);
  assert.doesNotMatch(code, /from "gpui-(kit|base)"/, "it draws nothing");
});

test("notifier: the panel starts it in init and syncs it from render", () => {
  const code = source("main.js");
  assert.match(code, /import \{ Notifier \} from "\.\/notifier\.js";/);
  const init = code.slice(code.indexOf("init(_props, cx)"), code.indexOf("target() {"));
  assert.match(init, /new Notifier\(\{ cx, ank: this\.ank, shown: \(\) => this\.repo \}\)/);
  const render = code.slice(code.indexOf("render(_cx)"), code.indexOf("initPicker(cx) {"));
  assert.ok(render.indexOf("this.notifier.sync()") > render.indexOf("p?.dialog"), "only the panel syncs it");
});

test("panel and notifier run no ank review (ADR-ff77)", () => {
  for (const file of ["main.js", "notifier.js"]) {
    const code = source(file);
    assert.doesNotMatch(code, /"review",\s*"--json"|\["review"|reviewView/, file);
    assert.match(code, /queueOwed\(|owesProposals\(/, `${file} reads the queue only when status counts one`);
    assert.match(code, /PROPOSED_READ\.args/, `${file} reads the queue with PROPOSED_READ`);
  }
});

test("notifier: the repo the panel shows is fed by the panel's reads, the others read their own (ADR-ff77)", () => {
  assert.equal(fedByPanel("C:\\x\\shop", { root: "c:/x/shop/" }), true);
  assert.equal(fedByPanel("C:/x/shop", { root: "C:/x/api" }), false);
  assert.equal(fedByPanel("C:/x/shop", null), false);
});

test("notifier: the panel feeds it each round's reads; it reads only the repos the panel does not show", () => {
  const main = source("main.js");
  const reload = main.slice(main.indexOf("  async reload(cx) {"), main.indexOf("  loadRecent(cx) {"));
  assert.match(reload, /this\.notifier\??\.feed\(repo, \{ status: out, open: rest\[/);
  const notifier = source("notifier.js");
  assert.match(notifier, /  feed\(repo, results\) \{/);
  const loop = notifier.slice(notifier.indexOf("  async loop(entry, dir) {"), notifier.indexOf("  async read(entry) {"));
  assert.match(loop, /if \(fedByPanel\(entry\.repo\.root, this\.shown\(\)\)\) continue;/);
  const start = notifier.slice(notifier.indexOf("  start(repo) {"), notifier.indexOf("  async loop(entry, dir) {"));
  assert.match(start, /this\.fed/, "a repo the panel already read starts from that read");
});
