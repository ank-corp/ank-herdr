// The graph tab's model (lib/graph.js): reading the corpus, filters, the light
// set, the Flow and Board layouts, the camera and the Map's force layout.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  VIEW_KEY, storedView, graphEntities, graphEdges, graphNode, overlaps, visible, matches, filtering, scopesOf, countBy,
  relations, lightSet, flowLayout, boardColumns, boardSize, zoomAt, fitCamera, wheelZoom, isDrag, mapKey, forceSeed,
  forceStep, forceDone, forceLayout, MAP_ITERATIONS, ZMIN, ZMAX, W, COL, PAD, statusChip, kindTone, cardLine, logCount,
  selectionLine, filterCount, graphTabName, DEFAULT_STATES,
  SHOW_LIMIT, rowSig, logIds, baseNode, refreshPlan, keptNode,
} from "../mods/ank/lib/graph.js";
import { IncompatibleContract } from "../mods/ank/lib/adapters.js";

const node = (id, extra = {}) => ({
  id, kind: "task", status: "open", title: id, scope: [], blockedBy: [], rule: null, criterion: null,
  holder: null, logs: 0, last: null, text: id.toLowerCase(), ...extra,
});

// A two-step chain A -> B -> C, a side task D, an accepted ADR on api/** and a proposed spec on web/**.
const A = node("TASK-a", { scope: ["api/**"], status: "in_progress", holder: "claude:web" });
const B = node("TASK-b", { scope: ["api/pay/**"], blockedBy: ["TASK-a"] });
const C = node("TASK-c", { scope: ["web/**"], blockedBy: ["TASK-b"] });
const D = node("TASK-d", { scope: ["docs/**"], status: "done" });
const ADR = node("ADR-x", { kind: "adr", status: "accepted", scope: ["api/**"], rule: "Money is never a float" });
const SPEC = node("SPEC-y", { kind: "spec", status: "proposed", scope: ["web/**"] });
const ALL = [A, B, C, D, ADR, SPEC];

test("graph: the view is stored under ank.graph.view and read back only when it names one", () => {
  assert.equal(VIEW_KEY, "ank.graph.view");
  assert.equal(storedView("map"), "map");
  assert.equal(storedView("board"), "board");
  assert.equal(storedView("timeline"), null);
  assert.equal(storedView(null), null);
});

test("graph: the tab is named 'ank graph · <repo>'", () => {
  assert.equal(graphTabName("C:/x/shop"), "ank graph · shop");
  assert.equal(graphTabName("C:\\x\\shop\\"), "ank graph · shop");
});

test("graph: find keeps tasks, ADRs and specs, live ones only", () => {
  const out = JSON.stringify({ contract: 1, results: [
    { id: "TASK-1", kind: "task", status: "open", archived: false },
    { id: "ADR-1", kind: "adr", status: "accepted", archived: false },
    { id: "ADR-2", kind: "adr", status: "superseded", archived: false },
    { id: "ADR-3", kind: "adr", status: "rejected", archived: false },
    { id: "SPEC-1", kind: "spec", status: "proposed", archived: false },
    { id: "TASK-2", kind: "task", status: "done", archived: true },
    { id: "LOG-1", kind: "log", status: "", archived: false },
  ] });
  assert.deepEqual(graphEntities(out).map((e) => e.id), ["TASK-1", "ADR-1", "SPEC-1"]);
  assert.throws(() => graphEntities(JSON.stringify({ contract: 2, results: [] })), IncompatibleContract);
});

test("graph: edges come from ank graph --json", () => {
  const edges = graphEdges(JSON.stringify({ contract: 1, tasks: [], edges: [
    { task: "TASK-c", blocked_by: "TASK-b" }, { task: "TASK-c", blocked_by: "TASK-a" }, { task: "TASK-b", blocked_by: "TASK-a" },
  ] }));
  assert.deepEqual(edges.get("TASK-c"), ["TASK-b", "TASK-a"]);
  assert.deepEqual(edges.get("TASK-b"), ["TASK-a"]);
  assert.equal(edges.get("TASK-a"), undefined);
});

test("graph: a node from find, show and the edges, its search text naming everything", () => {
  const show = JSON.stringify({
    contract: 1, id: "TASK-2ef5", coordination: "claimed by claude:web", blocked_by: [], unblocks: [],
    log: [{ id: "LOG-1", timestamp: "2026-12-03T10:00:00Z", who: "a", message: "three handlers bypass it" },
      { id: "LOG-2", timestamp: "2026-12-03T11:00:00Z", who: "a", message: "migrating them now" }],
    machinery: [{ id: "LOG-3", message: "created", timestamp: "2026-12-03T09:00:00Z" }],
    content: "---\nid: TASK-2ef5\ntype: task\ntitle: Rate-limit the public API\nstatus: in_progress\nscope:\n  - api/**\nblocked_by: []\ndone_criteria: |\n  429 on burst\n---\n\nBody.\n",
  });
  const entry = { id: "TASK-2ef5", kind: "task", status: "in_progress", title: "Rate-limit the public API" };
  const n = graphNode(entry, show, new Map([["TASK-2ef5", ["TASK-0001"]]]));
  assert.deepEqual(n.scope, ["api/**"]);
  assert.deepEqual(n.blockedBy, ["TASK-0001"]);
  assert.equal(n.holder, "claude:web");
  assert.equal(n.criterion, "429 on burst");
  assert.equal(n.logs, 2, "machinery is not a log");
  assert.equal(n.last.message, "migrating them now");
  for (const w of ["task-2ef5", "rate-limit", "429", "api/**", "claude:web", "handlers"]) assert.ok(n.text.includes(w), w);
  const bare = graphNode(entry, null, new Map());
  assert.deepEqual([bare.scope, bare.blockedBy, bare.logs, bare.holder], [[], [], 0, null]);
});

test("graph: scopes overlap by their fixed prefix", () => {
  assert.ok(overlaps(["api/**"], ["api/pay/**"]));
  assert.ok(overlaps(["api/pay/**"], ["api/**"]));
  assert.ok(!overlaps(["api/**"], ["web/**"]));
  assert.ok(!overlaps([], ["web/**"]));
});

test("graph: kind and state toggles, done counting closed, done off by default", () => {
  assert.deepEqual(DEFAULT_STATES, ["proposed", "accepted", "open", "in_progress"]);
  const closed = node("TASK-z", { status: "closed" });
  const shown = visible([...ALL, closed], new Set(["task"]), new Set(DEFAULT_STATES));
  assert.deepEqual(shown.map((n) => n.id), ["TASK-a", "TASK-b", "TASK-c"]);
  const withDone = visible([...ALL, closed], new Set(["task"]), new Set(["done"]));
  assert.deepEqual(withDone.map((n) => n.id), ["TASK-d", "TASK-z"]);
  assert.equal(countBy([...ALL, closed], "state")("done"), 2);
  assert.equal(countBy(ALL, "kind")("task"), 4);
  assert.equal(countBy(ALL, "kind")("spec"), 1);
});

test("graph: a search matches every word, a scope chip by overlap", () => {
  const n = node("TASK-q", { text: "task-q refunds api/** migrating" });
  assert.ok(matches(n, "refunds api", null));
  assert.ok(!matches(n, "refunds web", null));
  assert.ok(matches(n, "  ", null));
  assert.ok(matches({ ...n, scope: ["api/pay/**"] }, "", "api/**"));
  assert.ok(!matches({ ...n, scope: ["web/**"] }, "", "api/**"));
  assert.ok(filtering("x", null) && filtering("", "api/**") && !filtering(" ", null));
  assert.deepEqual(scopesOf(ALL), ["api/**", "api/pay/**", "docs/**", "web/**"]);
  assert.equal(filterCount([A, B, C], "", "api/**"), "2 of 3 · Clear");
});

test("graph: blocks between shown tasks, binds from decisions to the tasks their scope overlaps", () => {
  const rel = relations(ALL);
  assert.deepEqual(rel.blocks, [{ from: "TASK-a", to: "TASK-b" }, { from: "TASK-b", to: "TASK-c" }]);
  assert.deepEqual(rel.binds, [
    { from: "ADR-x", to: "TASK-a" }, { from: "ADR-x", to: "TASK-b" }, { from: "SPEC-y", to: "TASK-c" },
  ]);
  assert.deepEqual(relations([B, C]).blocks, [{ from: "TASK-b", to: "TASK-c" }], "an edge to a hidden task is dropped");
});

test("graph: the light set is the whole chain, its binding decisions and its scopes", () => {
  const rel = relations(ALL);
  const lit = lightSet(ALL, rel, { focus: "TASK-b" });
  assert.deepEqual([...lit].sort(), ["ADR-x", "TASK-a", "TASK-b", "TASK-c", "scope:api/pay/**"].sort());
  const fromDecision = lightSet(ALL, rel, { focus: "ADR-x" });
  assert.deepEqual([...fromDecision].sort(), ["ADR-x", "TASK-a", "TASK-b", "scope:api/**"].sort());
  assert.equal(lightSet(ALL, rel, {}), null, "nothing dims without focus or filter");
  assert.deepEqual([...lightSet(ALL, rel, { scope: "web/**" })].sort(), ["SPEC-y", "TASK-c"]);
  assert.equal(lightSet(ALL, rel, { focus: "TASK-gone" }), null, "a focus not shown lights nothing");
});

test("graph: Flow puts decisions first, tasks by their longest chain, ordered by their blockers' rows", () => {
  const E = node("TASK-e", { title: "a first", blockedBy: [] });
  const F = node("TASK-f", { blockedBy: ["TASK-e"] });
  const G = node("TASK-g", { blockedBy: ["TASK-a", "TASK-c"] }); // longest chain a -> b -> c -> g: depth 3
  const g = flowLayout([A, B, C, E, F, G, SPEC, ADR]);
  const col = (id) => (g.pos.get(id).x - PAD) / (W + COL);
  assert.deepEqual([col("SPEC-y"), col("ADR-x")], [0, 0]);
  assert.equal(g.pos.get("SPEC-y").row, 0, "proposed decisions first");
  assert.deepEqual([col("TASK-a"), col("TASK-e"), col("TASK-b"), col("TASK-f"), col("TASK-c"), col("TASK-g")], [1, 1, 2, 2, 3, 4]);
  assert.equal(g.pos.get("TASK-a").row, 0, "in progress first in the first column");
  assert.deepEqual([g.pos.get("TASK-b").row, g.pos.get("TASK-f").row], [0, 1], "by the mean row of their blockers");
  assert.deepEqual(g.heads.map(([h]) => h), ["Decisions", "Can start", "After 1 step", "After 2 steps", "After 3 steps"]);
  assert.ok(g.width > 0 && g.height > 0);
  const noDecisions = flowLayout([A, B]);
  assert.equal(noDecisions.pos.get("TASK-a").x, PAD);
});

test("graph: Board columns by state, the empty optional ones hidden, unmatched hidden", () => {
  const rel = relations(ALL);
  const cols = boardColumns(ALL, rel);
  assert.deepEqual(cols.map(([l, , items]) => [l, items.map((n) => n.id)]), [
    ["Proposed", ["SPEC-y"]], ["Blocked", ["TASK-b", "TASK-c"]], ["Ready", []], ["In progress", ["TASK-a"]],
    ["Done", ["TASK-d"]], ["Accepted", ["ADR-x"]],
  ]);
  const tasksOnly = boardColumns([A, B], relations([A, B]));
  assert.deepEqual(tasksOnly.map(([l]) => l), ["Blocked", "Ready", "In progress"]);
  const filtered = boardColumns(ALL, rel, { scope: "web/**" });
  assert.deepEqual(filtered.map(([l, , items]) => [l, items.length]), [["Proposed", 1], ["Blocked", 1], ["Ready", 0], ["In progress", 0]]);
  assert.ok(boardSize(cols).w > boardSize(tasksOnly).w);
});

test("graph: zoom keeps the point under the pointer and stays within 25% and 250%", () => {
  const c = zoomAt({ x: 10, y: 20, z: 1 }, 110, 120, 2);
  assert.equal(c.z, 2);
  // The content point under (110, 120) was (100, 100); it still is.
  assert.deepEqual([(110 - c.x) / c.z, (120 - c.y) / c.z], [100, 100]);
  assert.equal(zoomAt({ x: 0, y: 0, z: 2 }, 0, 0, 10).z, ZMAX);
  assert.equal(zoomAt({ x: 0, y: 0, z: 0.3 }, 0, 0, 0.1).z, ZMIN);
  assert.deepEqual([ZMIN, ZMAX], [0.25, 2.5]);
});

test("graph: Fit centers the whole content, never above 100%", () => {
  assert.deepEqual(fitCamera({ w: 2000, h: 500 }, { width: 1000, height: 500 }), { z: 0.5, x: 0, y: 125 });
  assert.deepEqual(fitCamera({ w: 200, h: 100 }, { width: 1000, height: 500 }), { z: 1, x: 400, y: 200 });
  assert.equal(fitCamera({ w: 100000, h: 10 }, { width: 100, height: 100 }).z, ZMIN);
  assert.deepEqual(fitCamera(null, null), { x: 0, y: 0, z: 1 });
});

test("graph: the wheel pans, Ctrl or Shift + wheel zooms; a drag starts past 4px", () => {
  assert.equal(wheelZoom({ x: 0, y: 40 }, {}), null);
  assert.ok(wheelZoom({ x: 0, y: -40 }, { control: true }) < 1);
  assert.ok(wheelZoom({ x: 40, y: 0 }, { shift: true }) > 1, "Shift + wheel arrives horizontal on Windows");
  assert.ok(!isDrag(2, 1) && isDrag(3, 1) && isDrag(-10, 0));
});

test("graph: the Map's force layout, stepwise, is cached by the shown ids and separates every bubble", () => {
  const shown = [A, B, C, ADR];
  assert.equal(mapKey(shown), "TASK-a|TASK-b|TASK-c|ADR-x");
  const sim = forceSeed(shown);
  assert.equal(sim.key, mapKey(shown));
  assert.deepEqual(sim.pts.filter((p) => p.hub).map((p) => p.hub), ["api/**", "api/pay/**", "web/**"]);
  for (let it = 0; it < MAP_ITERATIONS; it++) forceStep(sim, it);
  const m = forceDone(sim);
  const whole = forceLayout(shown);
  for (const p of m.pts) {
    const q = whole.at.get(p.id);
    assert.ok(Math.abs(p.x - q.x) < 1e-9 && Math.abs(p.y - q.y) < 1e-9, "chunked and whole runs agree");
    assert.ok(p.x - p.r >= 0 && p.y - p.r >= 0 && p.x + p.r <= m.width && p.y + p.r <= m.height, `${p.id} inside`);
  }
  for (let i = 0; i < m.pts.length; i++) for (let j = i + 1; j < m.pts.length; j++) {
    const a = m.pts[i], b = m.pts[j];
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > a.r + b.r, `${a.id} and ${b.id} do not overlap`);
  }
  assert.ok(m.at.get("TASK-a").r < forceSeed([{ ...A, logs: 5 }]).at.get("TASK-a").r, "a bubble grows with its logs");
  assert.deepEqual([forceLayout([]).width, forceLayout([]).height], [0, 0]);
});

test("graph: chips, lines and the selection bar", () => {
  assert.deepEqual(statusChip("in_progress"), { label: "In progress", tone: "working" });
  assert.equal(kindTone(ADR), "done", "an accepted decision is green");
  assert.equal(kindTone(SPEC), "blocked", "a proposed one red");
  assert.equal(kindTone(A), null);
  assert.equal(cardLine(ADR), "Money is never a float");
  assert.equal(cardLine(SPEC), "web/**");
  assert.equal(cardLine(A), "claimed by claude:web");
  assert.equal(cardLine({ ...A, last: { message: "halfway" } }), "claude:web · halfway");
  assert.equal(cardLine({ ...B, criterion: "it works" }), "it works");
  assert.equal(logCount(A), null);
  assert.equal(logCount({ ...A, logs: 1 }), "1 log");
  assert.equal(logCount({ ...A, logs: 3 }), "3 logs");
  const rel = relations(ALL);
  assert.equal(selectionLine(B, rel, null), "waits on 1 · bound by 1 decision");
  assert.equal(selectionLine({ ...A, last: { message: "x" } }, rel, "5m"), "starts now · bound by 1 decision · last log 5m ago");
  assert.equal(selectionLine(ADR, rel, null), "binds 2 tasks");
});

// ---- progressive and incremental reads (ADR-ff77) ----

const findOut = (results) => JSON.stringify({ contract: 1, corpus: "c", total: results.length, results });
const row = (id, kind, status, title = id, state = status) => ({ id, kind, status, state, title, created: "2026-12-01T00:00:00Z", archived: false });

test("graph reads: shows go 8 at a time", () => {
  assert.equal(SHOW_LIMIT, 8);
});

test("graph reads: the LOG ids find listed, sorted; entities alone list none", () => {
  const out = findOut([row("LOG-2", "log", ""), row("TASK-a", "task", "open"), row("LOG-1", "log", "")]);
  assert.deepEqual(logIds(out), ["LOG-1", "LOG-2"]);
  assert.deepEqual(logIds(findOut([row("TASK-a", "task", "open")])), []);
  assert.throws(() => logIds('{"contract":2}'), IncompatibleContract);
});

test("graph reads: a find row's signature is its status, state and title", () => {
  const a = row("TASK-a", "task", "in_progress", "A", "claimed:x");
  assert.equal(rowSig(a), rowSig({ ...a }));
  assert.notEqual(rowSig(a), rowSig({ ...a, state: "claimed:y" }));
  assert.notEqual(rowSig(a), rowSig({ ...a, title: "B" }));
  assert.notEqual(rowSig(a), rowSig({ ...a, status: "done" }));
});

test("graph reads: a node drawn before its show, from find and the graph's edges", () => {
  const n = baseNode(row("TASK-b", "task", "open", "Pay"), new Map([["TASK-b", ["TASK-a"]]]));
  assert.deepEqual(n, {
    id: "TASK-b", kind: "task", status: "open", title: "Pay", created: "2026-12-01T00:00:00Z",
    scope: [], blockedBy: ["TASK-a"], rule: null, criterion: null, holder: null, logs: 0, last: null,
    text: "task-b pay", pending: true,
  });
  assert.deepEqual(baseNode(row("ADR-x", "adr", "accepted"), new Map()).blockedBy, []);
});

test("graph reads: a kept node takes find's status and title and the graph's edges, and keeps its details", () => {
  const before = { ...node("TASK-b", { scope: ["api/**"], blockedBy: ["TASK-a"], logs: 2, rule: null }), created: null };
  const n = keptNode(before, row("TASK-b", "task", "in_progress", "TASK-b"), new Map([["TASK-b", ["TASK-z"]]]));
  assert.equal(n.status, "in_progress");
  assert.deepEqual(n.scope, ["api/**"]);
  assert.equal(n.logs, 2);
  assert.deepEqual(n.blockedBy, ["TASK-z"]);
  assert.deepEqual(keptNode(before, row("TASK-b", "task", "open"), new Map()).blockedBy, ["TASK-a"], "no edge read: the last ones");
});

const prev = (entries, { failed = [] } = {}) => new Map(entries.map((e) => [e.id, { sig: rowSig(e), node: node(e.id), shown: !failed.includes(e.id) }]));

test("graph reads: the first load shows every entity", () => {
  const entries = [row("TASK-a", "task", "open"), row("ADR-x", "adr", "accepted")];
  const plan = refreshPlan({ entries, previous: new Map(), logsChanged: false });
  assert.deepEqual(plan.show, ["TASK-a", "ADR-x"]);
  assert.deepEqual([...plan.reuse.keys()], []);
});

test("graph reads: a reload shows the changed rows and the tasks in progress, and keeps the rest", () => {
  const before = [row("TASK-a", "task", "open"), row("TASK-b", "task", "in_progress", "B", "claimed:x"), row("TASK-d", "task", "done"), row("ADR-x", "adr", "proposed")];
  const now = [row("TASK-a", "task", "open"), row("TASK-b", "task", "in_progress", "B", "claimed:x"), row("TASK-d", "task", "done"), row("ADR-x", "adr", "accepted"), row("TASK-n", "task", "open")];
  const plan = refreshPlan({ entries: now, previous: prev(before), logsChanged: false });
  assert.deepEqual(plan.show, ["TASK-b", "ADR-x", "TASK-n"]);
  assert.deepEqual([...plan.reuse.keys()], ["TASK-a", "TASK-d"]);
});

test("graph reads: a new LOG id shows the open and in progress tasks again, never the done ones or the decisions", () => {
  const rows = [row("TASK-a", "task", "open"), row("TASK-b", "task", "in_progress"), row("TASK-d", "task", "done"), row("ADR-x", "adr", "accepted")];
  const plan = refreshPlan({ entries: rows, previous: prev(rows), logsChanged: true });
  assert.deepEqual(plan.show, ["TASK-a", "TASK-b"]);
  assert.deepEqual([...plan.reuse.keys()], ["TASK-d", "ADR-x"]);
});

test("graph reads: a show that failed is tried again", () => {
  const rows = [row("TASK-d", "task", "done"), row("ADR-x", "adr", "accepted")];
  const plan = refreshPlan({ entries: rows, previous: prev(rows, { failed: ["ADR-x"] }), logsChanged: false });
  assert.deepEqual(plan.show, ["ADR-x"]);
});
