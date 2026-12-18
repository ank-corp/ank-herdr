// The graph tab's model: its entities from ank find, show and graph --json
// (ADR-98bd), the filters, the light set, the Flow and Board layouts, the
// camera math and the Map's force layout, one step at a time so the tab can
// run it in a task in chunks. Pure: no herdr, gpui-kit or gpui-base import
// (ADR-5872).
import { parseContract as accept } from "./adapters.js";
import { readerView } from "./reader.js";
import { repoName, resolveRepo } from "./repo.js";

const list = (v) => (Array.isArray(v) ? v : []);

export const VIEW_KEY = "ank.graph.view";
export const VIEWS = [["flow", "Flow"], ["board", "Board"], ["map", "Map"]];
export const KINDS = [["task", "Tasks"], ["adr", "ADRs"], ["spec", "Specs"]];
export const STATES = [["proposed", "Proposed"], ["accepted", "Accepted"], ["open", "Open"], ["in_progress", "In progress"], ["done", "Done"]];
// Done is off by default: the graph opens on what is still to do.
export const DEFAULT_STATES = ["proposed", "accepted", "open", "in_progress"];

// Card and column geometry, unscaled: Flow and Board place with it, Fit measures it.
export const W = 228, H = 80, COL = 60, ROW = 14, PAD = 28, HEAD = 30;
export const ZMIN = 0.25, ZMAX = 2.5;

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// The folders the tab watches (ADR-5468): the panel's set for this repo, .ank
// and refs/ank under the common git dir, from what `ank status --json` (ank)
// and git (GIT_ARGS) printed in the tab's root; .ank alone when they cannot say.
export function graphWatch({ root, ank, git }) {
  const { repo, state } = resolveRepo({ cwd: root, last: null, ank, git });
  return state === "repo" ? repo.watch : [`${root}/.ank`];
}

// The view stored by the last visit, or null when it names none.
export const storedView = (value) => (VIEWS.some(([k]) => k === value) ? value : null);

// A state filter key: a closed task counts as done.
export const stateOf = (n) => (n.status === "closed" ? "done" : n.status);

// The graph tab's name: 'ank graph · <repo>'.
export const graphTabName = (root) => `ank graph · ${repoName(String(root ?? ""))}`;

// ---- reading the corpus ----

// The entities the graph draws, from `ank find "" --json`: tasks, ADRs and
// specs, neither archived nor superseded nor rejected.
export function graphEntities(stdout) {
  return list(accept(stdout, "find").results).filter(
    (e) => ["task", "adr", "spec"].includes(e.kind) && !e.archived && !["superseded", "rejected"].includes(e.status),
  );
}

// blocked_by edges from `ank graph --json`: task id -> the ids it waits on.
export function graphEdges(stdout) {
  const edges = new Map();
  for (const e of list(accept(stdout, "graph").edges)) {
    if (!e?.task || !e?.blocked_by) continue;
    if (!edges.has(e.task)) edges.set(e.task, []);
    edges.get(e.task).push(e.blocked_by);
  }
  return edges;
}

// One node: what find listed, completed by its `ank show --json` (null when
// the show failed) and the edges. `text` is what a search matches: id, title,
// rule, criterion, scope, holder and log messages.
export function graphNode(entry, showStdout, edges) {
  let view = null, j = {};
  try {
    view = readerView(showStdout ?? "");
    j = JSON.parse(showStdout);
  } catch {
    view = null;
  }
  const log = list(j.log);
  const scope = view?.scope ?? [];
  const holder = /claimed by (.*)/.exec(j.coordination ?? "")?.[1]?.trim() ?? null;
  const rule = view?.rule ?? null, criterion = view?.criterion ?? null;
  return {
    id: entry.id, kind: entry.kind, status: entry.status, title: entry.title ?? entry.id, created: entry.created ?? null,
    scope, blockedBy: edges?.get(entry.id) ?? view?.blockedBy?.map((b) => b.id) ?? [], rule, criterion, holder,
    logs: log.length, last: log.at(-1) ?? null,
    text: [entry.id, entry.title, rule, criterion, ...scope, holder, ...log.map((l) => l.message)].filter(Boolean).join(" ").toLowerCase(),
  };
}

// ---- progressive and incremental reads (ADR-ff77) ----

// At most this many ank show at a time. Measured on a 12-core Windows
// workstation, 48 shows: 4 at a time 62 s, 8 at a time 39 s, 16 37 s, all at
// once 37-45 s; 8 keeps the unbounded total and leaves room for the panel.
export const SHOW_LIMIT = 8;

// What a find row says that a show would follow: when it moved, the show is owed again.
export const rowSig = (e) => [e?.status ?? "", e?.state ?? "", e?.title ?? ""].join("\n");

// The LOG ids `ank find "" --json` listed, sorted: a new one means a log
// entry landed somewhere, and find does not say on what.
export const logIds = (stdout) => list(accept(stdout, "find").results).filter((e) => e.kind === "log").map((e) => e.id).sort();

// A node drawn before its show returns: what find and the graph's edges say.
export function baseNode(entry, edges) {
  return {
    id: entry.id, kind: entry.kind, status: entry.status, title: entry.title ?? entry.id, created: entry.created ?? null,
    scope: [], blockedBy: edges?.get(entry.id) ?? [], rule: null, criterion: null, holder: null, logs: 0, last: null,
    text: [entry.id, entry.title].filter(Boolean).join(" ").toLowerCase(), pending: true,
  };
}

// A node whose details are kept from an earlier show: find's status and
// title, the graph's edges when it read them, the rest as it was.
export function keptNode(before, entry, edges) {
  return { ...before, kind: entry.kind, status: entry.status, title: entry.title ?? entry.id, blockedBy: edges?.get(entry.id) ?? before.blockedBy };
}

// Which entities a reload shows again: the new ones, those whose earlier show
// failed, those whose find row moved, the tasks in progress, and, when a new
// LOG id appeared (logsChanged), the open and in progress tasks. `previous` is
// id -> { sig, node, shown }. Returns { show: [id], reuse: Map id -> entry }.
export function refreshPlan({ entries, previous, logsChanged }) {
  const show = [];
  const reuse = new Map();
  for (const e of list(entries)) {
    const p = previous?.get(e.id);
    const task = e.kind === "task";
    const owed = !p || !p.shown || p.sig !== rowSig(e)
      || (task && e.status === "in_progress")
      || (logsChanged && task && ["open", "in_progress"].includes(e.status));
    if (owed) show.push(e.id);
    else reuse.set(e.id, p);
  }
  return { show, reuse };
}

// The first four hex digits of an id, as the panel shows them.
export const short = (id) => String(id).replace(/^([A-Z]+-[0-9a-f]{4})[0-9a-f]*$/, "$1");

// ---- filters ----

// Two scope lists overlap when a glob's fixed prefix contains another's.
const base = (p) => String(p).split("*")[0].replace(/\/$/, "");
export const overlaps = (a, b) => list(a).some((x) => list(b).some((y) => base(x).startsWith(base(y)) || base(y).startsWith(base(x))));

// The nodes the kind and state toggles keep.
export const visible = (nodes, kinds, states) => list(nodes).filter((n) => kinds.has(n.kind) && states.has(stateOf(n)));

// Whether a node matches the search (every word) and the scope chip.
export function matches(n, query, scope) {
  const words = String(query ?? "").trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length && !words.every((w) => n.text.includes(w))) return false;
  if (scope && !overlaps([scope], n.scope)) return false;
  return true;
}

export const filtering = (query, scope) => Boolean(String(query ?? "").trim() || scope);

// Every scope the shown nodes name, sorted.
export const scopesOf = (shown) => [...new Set(list(shown).flatMap((n) => n.scope))].sort();

// The count each toggle shows.
export const countBy = (nodes, key) => (k) => list(nodes).filter((n) => (key === "kind" ? n.kind : stateOf(n)) === k).length;

// blocks: blocked_by edges between shown nodes; binds: a decision to every
// shown task whose scope overlaps its own.
export function relations(shown) {
  const ids = new Set(shown.map((n) => n.id));
  const tasks = shown.filter((n) => n.kind === "task"), decisions = shown.filter((n) => n.kind !== "task");
  const blocks = tasks.flatMap((n) => n.blockedBy.filter((b) => ids.has(b)).map((b) => ({ from: b, to: n.id })));
  const binds = decisions.flatMap((d) => tasks.filter((t) => overlaps(d.scope, t.scope)).map((t) => ({ from: d.id, to: t.id })));
  return { blocks, binds };
}

// What is lit: around the focus (selected, else hovered) its whole blocked_by
// chain up and down, the decisions that bind it (or the tasks a decision
// binds) and its scopes as `scope:<glob>`; with no focus, what the search and
// scope match while they filter; null when nothing dims.
export function lightSet(shown, rel, { focus, query, scope } = {}) {
  if (focus && shown.some((n) => n.id === focus)) {
    const set = new Set([focus]);
    const walk = (id, up) => {
      for (const e of rel.blocks) {
        const next = up ? (e.to === id ? e.from : null) : (e.from === id ? e.to : null);
        if (next && !set.has(next)) {
          set.add(next);
          walk(next, up);
        }
      }
    };
    walk(focus, true);
    walk(focus, false);
    for (const e of rel.binds) {
      if (e.to === focus) set.add(e.from);
      if (e.from === focus) set.add(e.to);
    }
    for (const s of shown.find((x) => x.id === focus)?.scope ?? []) set.add(`scope:${s}`);
    return set;
  }
  if (filtering(query, scope)) return new Set(shown.filter((n) => matches(n, query, scope)).map((n) => n.id));
  return null;
}

// ---- Flow ----

// Decisions in a first column (proposed first), then tasks in columns by
// their longest blocked_by chain; the first task column sorted by state then
// title, each next one by the mean row of its blockers. pos: id -> {row, x, y}.
export function flowLayout(shown) {
  const tasks = shown.filter((n) => n.kind === "task"), decisions = shown.filter((n) => n.kind !== "task");
  const byId = new Map(tasks.map((n) => [n.id, n]));
  const depth = new Map();
  const d = (n, seen = new Set()) => {
    if (depth.has(n.id)) return depth.get(n.id);
    if (seen.has(n.id)) return 0; // a cycle: ank refuses one, the layout survives it
    seen.add(n.id);
    const v = Math.max(-1, ...n.blockedBy.filter((b) => byId.has(b)).map((b) => d(byId.get(b), seen))) + 1;
    depth.set(n.id, v);
    return v;
  };
  tasks.forEach((n) => d(n));
  const layers = [];
  for (const n of tasks) (layers[depth.get(n.id)] ??= []).push(n);
  for (let L = 0; L < layers.length; L++) layers[L] ??= [];
  const rank = { in_progress: 0, open: 1, done: 2, closed: 3 };
  const pos = new Map();
  const off = decisions.length ? 1 : 0;
  layers.forEach((layer, L) => {
    if (L === 0) layer.sort((a, b) => (rank[a.status] ?? 9) - (rank[b.status] ?? 9) || a.title.localeCompare(b.title));
    else {
      const mean = (n) => {
        const r = n.blockedBy.map((b) => pos.get(b)?.row).filter((x) => x !== undefined);
        return r.length ? r.reduce((a, b) => a + b, 0) / r.length : 0;
      };
      layer.sort((a, b) => mean(a) - mean(b));
    }
    layer.forEach((n, row) => pos.set(n.id, { row, x: PAD + (L + off) * (W + COL), y: PAD + HEAD + row * (H + ROW) }));
  });
  const decs = [...decisions].sort((a, b) => (a.status === "proposed" ? 0 : 1) - (b.status === "proposed" ? 0 : 1) || a.kind.localeCompare(b.kind));
  decs.forEach((n, row) => pos.set(n.id, { row, x: PAD, y: PAD + HEAD + row * (H + ROW) }));
  const cols = off + layers.length;
  const rows = Math.max(0, decs.length, ...layers.map((l) => l.length));
  const heads = [];
  if (decs.length) heads.push(["Decisions", PAD]);
  for (let L = 0; L < layers.length; L++) heads.push([L === 0 ? "Can start" : `After ${L} step${L > 1 ? "s" : ""}`, PAD + (L + off) * (W + COL)]);
  return { pos, heads, width: PAD * 2 + cols * W + Math.max(0, cols - 1) * COL, height: PAD * 2 + HEAD + rows * (H + ROW) };
}

// ---- Board ----

// Columns Proposed, Blocked, Ready, In progress, Done, Accepted, each
// [label, tone, nodes]; Proposed, Done and Accepted only when not empty.
// Unmatched nodes are hidden while the search or a scope filters.
export function boardColumns(shown, rel, { query, scope } = {}) {
  const items = filtering(query, scope) ? shown.filter((n) => matches(n, query, scope)) : shown;
  const waits = new Set(rel.blocks.map((e) => e.to));
  return [
    ["Proposed", "blocked", items.filter((n) => n.kind !== "task" && n.status === "proposed")],
    ["Blocked", "dim", items.filter((n) => n.kind === "task" && n.status === "open" && waits.has(n.id))],
    ["Ready", "idle", items.filter((n) => n.kind === "task" && n.status === "open" && !waits.has(n.id))],
    ["In progress", "working", items.filter((n) => n.kind === "task" && n.status === "in_progress")],
    ["Done", "done", items.filter((n) => n.kind === "task" && ["done", "closed"].includes(n.status))],
    ["Accepted", "done", items.filter((n) => n.kind !== "task" && n.status === "accepted")],
  ].filter(([, , col], i) => col.length || [1, 2, 3].includes(i));
}

// The Board's unscaled size for Fit.
export function boardSize(cols) {
  const CW = W + 20, tallest = Math.max(1, ...cols.map(([, , items]) => items.length));
  return { w: PAD * 2 + cols.length * CW + Math.max(0, cols.length - 1) * 12, h: PAD * 2 + 48 + tallest * (H + 8) };
}

// ---- camera ----

// A camera is { x, y, z }: content at (x, y), scaled z. Zooming keeps the
// point under (px, py) in place, z clamped between ZMIN and ZMAX.
export function zoomAt(cam, px, py, factor) {
  const z = clamp(cam.z * factor, ZMIN, ZMAX);
  return { x: px - (px - cam.x) * (z / cam.z), y: py - (py - cam.y) * (z / cam.z), z };
}

// Fit: the whole content inside the port, centered, never above 100%.
export function fitCamera(size, port) {
  if (!size || !port || !size.w || !size.h) return { x: 0, y: 0, z: 1 };
  const z = clamp(Math.min(1, port.width / size.w, port.height / size.h), ZMIN, 1);
  return { z, x: Math.max(0, (port.width - size.w * z) / 2), y: Math.max(0, (port.height - size.h * z) / 2) };
}

// The zoom a wheel event asks for: Ctrl or Shift + wheel (Shift arrives as a
// horizontal scroll on Windows); null when the wheel pans.
export function wheelZoom(delta, modifiers) {
  if (!modifiers?.control && !modifiers?.shift) return null;
  const d = delta.y || delta.x;
  return Math.exp(d * 0.0025);
}

// A drag starts past 4px: a click that moved less still selects.
export const isDrag = (dx, dy) => Math.abs(dx) + Math.abs(dy) >= 4;

// ---- Map ----

export const MAP_ITERATIONS = 280;

// The key a Map layout is cached under: the shown ids.
export const mapKey = (shown) => shown.map((n) => n.id).join("|");

// A bubble's radius: a task grows with its log count.
export const bubble = (n) => (n.kind === "task" ? 22 + Math.min(n.logs, 6) * 2 : 20);

// The force layout's starting state: entities and scope hubs on an ellipse,
// springs for blocked_by edges and scope links.
export function forceSeed(shown) {
  const scopes = scopesOf(shown);
  const pts = [...shown.map((n) => ({ id: n.id, r: bubble(n) })), ...scopes.map((s) => ({ id: `scope:${s}`, r: 14, hub: s }))];
  pts.forEach((p, i) => {
    const a = (i / pts.length) * Math.PI * 2;
    Object.assign(p, { x: Math.cos(a) * 260, y: Math.sin(a) * 200, vx: 0, vy: 0 });
  });
  const at = new Map(pts.map((p) => [p.id, p]));
  const springs = [];
  for (const n of shown) {
    for (const b of n.blockedBy) if (at.has(b)) springs.push([b, n.id, 210, 0.05]);
    for (const s of n.scope) springs.push([n.id, `scope:${s}`, 190, 0.02]);
  }
  return { key: mapKey(shown), pts, at, springs };
}

// One iteration `it` of MAP_ITERATIONS: everything repels, springs pull, a
// weak gravity holds the whole, and the moves cool down.
export function forceStep(sim, it) {
  const { pts, at, springs } = sim;
  const cool = 1 - it / MAP_ITERATIONS;
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
    const a = pts[i], b = pts[j];
    let dx = a.x - b.x, dy = a.y - b.y;
    const d2 = dx * dx + dy * dy || 0.01, f = 26000 / d2, d = Math.sqrt(d2);
    dx /= d;
    dy /= d;
    a.vx += dx * f; a.vy += dy * f; b.vx -= dx * f; b.vy -= dy * f;
  }
  for (const [x, y, len, k] of springs) {
    const a = at.get(x), b = at.get(y);
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy) || 0.01, f = (d - len) * k;
    a.vx += (dx / d) * f; a.vy += (dy / d) * f; b.vx -= (dx / d) * f; b.vy -= (dy / d) * f;
  }
  for (const p of pts) {
    p.vx -= p.x * 0.0015;
    p.vy -= p.y * 0.0015;
    p.x += clamp(p.vx, -20, 20) * cool;
    p.y += clamp(p.vy, -20, 20) * cool;
    p.vx *= 0.6;
    p.vy *= 0.6;
  }
}

// The finished layout: moved into positive space with room for labels.
export function forceDone(sim) {
  const { pts } = sim;
  if (!pts.length) return { ...sim, width: 0, height: 0 };
  const minX = Math.min(...pts.map((p) => p.x - p.r)) - 90, minY = Math.min(...pts.map((p) => p.y - p.r)) - 30;
  for (const p of pts) {
    p.x -= minX;
    p.y -= minY;
  }
  const width = Math.max(...pts.map((p) => p.x + p.r)) + 90, height = Math.max(...pts.map((p) => p.y + p.r)) + 50;
  return { ...sim, width, height };
}

// The whole layout at once, for tests; the tab runs forceStep in chunks.
export function forceLayout(shown) {
  const sim = forceSeed(shown);
  for (let it = 0; it < MAP_ITERATIONS; it++) forceStep(sim, it);
  return forceDone(sim);
}

// ---- drawing helpers that hold no drawing ----

// The status chip: label and theme tone.
const STATUS = {
  proposed: ["Proposed", "blocked"], accepted: ["Accepted", "done"],
  open: ["Open", "idle"], in_progress: ["In progress", "working"], done: ["Done", "done"], closed: ["Closed", "dim"],
};
export const statusChip = (status) => {
  const [label, tone] = STATUS[status] ?? [status ?? "?", "dim"];
  return { label, tone };
};

// A decision's kind chip takes its state's tone (proposed red, accepted
// green); a task's stays neutral (null).
export const kindTone = (n) => (n.kind === "task" ? null : statusChip(n.status).tone);
export const kindLetter = (kind) => (kind === "adr" ? "A" : kind === "spec" ? "S" : "T");

// A card's second line: a decision's rule (or its scope), a task's holder and
// last log, its holder alone, or its criterion.
export function cardLine(n) {
  if (n.kind !== "task") return n.rule ?? n.scope.join(", ");
  if (n.last) return `${n.holder ? `${n.holder} · ` : ""}${n.last.message}`;
  return n.holder ? `claimed by ${n.holder}` : (n.criterion ?? "");
}

export const logCount = (n) => (n.logs > 0 ? `${n.logs} log${n.logs > 1 ? "s" : ""}` : null);

// The selection bar's summary of a node.
export function selectionLine(s, rel, lastAgo) {
  const binds = rel.binds.filter((e) => e.to === s.id || e.from === s.id).length;
  if (s.kind !== "task") return `binds ${binds} task${binds === 1 ? "" : "s"}`;
  const blockers = s.blockedBy.length;
  return `${blockers ? `waits on ${blockers}` : "starts now"} · bound by ${binds} decision${binds === 1 ? "" : "s"}${s.last && lastAgo ? ` · last log ${lastAgo} ago` : ""}`;
}

// 'N of M · Clear' while the search or a scope filters.
export const filterCount = (shown, query, scope) => `${shown.filter((n) => matches(n, query, scope)).length} of ${shown.length} · Clear`;
