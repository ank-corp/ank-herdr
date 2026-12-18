// The graph tab's drawing code and its wiring in main.js, read as text: they
// import herdr, so they are read, not run.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const strip = (s) => s.replace(/\/\/.*$/gm, "");
const graph = strip(read("mods/ank/graph.js"));
const main = strip(read("mods/ank/main.js"));
const lib = read("mods/ank/lib/graph.js");

test("graph tab: the lib is pure (ADR-5872)", () => {
  assert.doesNotMatch(lib, /from "(herdr|gpui-kit|gpui-base)"/);
});

test("graph tab: colors from theme() only, no font but the scope chips' mono, as the reader's", () => {
  assert.doesNotMatch(graph, /["'`]#[0-9a-f]{3,8}["'`]/i);
  assert.doesNotMatch(graph, /\brgba?\(|\bhsla?\(/);
  for (const m of graph.matchAll(/font_family\(([^)]*)\)/g)) assert.equal(m[1], '"JetBrains Mono"');
});

test("graph tab: the force layout runs in a task, in chunks, never in render", () => {
  const render = graph.slice(graph.indexOf("  render(t) {"));
  assert.doesNotMatch(render, /forceStep|forceLayout|simulate\(/);
  const mapView = graph.slice(graph.indexOf("  mapView("), graph.indexOf("  // ---- shared pieces"));
  assert.doesNotMatch(mapView, /forceStep|forceLayout|simulate\(/);
  const simulate = graph.slice(graph.indexOf("  async simulate("), graph.indexOf("  relayout("));
  assert.match(simulate, /await cx\.sleep\(0\)/);
  assert.match(simulate, /forceStep\(/);
  assert.match(graph, /cx\.spawn\(\(cx\) => this\.simulate\(/);
});

test("graph tab: reloads on folder events beyond .ank/index.db*, never on a timer (ADR-5468)", () => {
  // The panel's set (graphWatch, tests/graph-watch.test.js), not .ank alone.
  assert.match(graph, /for \(const dir of graphWatch\(\{ root, ank: status, git \}\)\)/);
  assert.match(graph, /watchFolder\(d\)/);
  assert.match(graph, /if \(!this\.closed && corpusChanges\(paths\)\.length\) this\.load\(cx\)/);
  assert.doesNotMatch(graph, /cx\.timer|setInterval|setTimeout/);
});

test("graph tab: its watches are cancelled when the tab closes", () => {
  const close = graph.slice(graph.indexOf("  close() {"), graph.indexOf("  load(cx) {"));
  assert.match(close, /this\.closed = true/);
  assert.match(close, /for \(const w of this\.watches\) w\.cancel\(\)/);
  assert.match(main, /async close\(_cx\) \{\s*this\.graph\?\.close\(\);/);
});

test("graph tab: reads only through ank --json, writes nothing (ADR-98bd, ADR-c5e7)", () => {
  const execs = [...graph.matchAll(/run\(\[([^\]]*)\]\)/g)].map((m) => m[1]);
  assert.deepEqual(execs, ['"find", "", "--json"', '"graph", "--json"', '"show", id, "--json"']);
  assert.doesNotMatch(graph, /"(accept|reject|claim|done|release|log|close|amend|check)"/);
});

test("graph tab: the last view in localStorage, the pane renamed Graph, the reader opened by openEntity", () => {
  assert.match(graph, /localStorage\.setItem\(VIEW_KEY, k\)/);
  assert.match(graph, /command\("pane\.rename", \{ pane: me, name: "Graph" \}\)/);
  assert.match(graph, /openEntity\(id, root, ank\)/);
  assert.match(graph, /window\.paint_path\(/);
  assert.match(graph, /PathBuilder\.stroke\(/);
  assert.match(graph, /cubic_bezier_to\(/);
});

test("graph tab: main.js routes props().graph and opens the tab from a button left of Search", () => {
  assert.match(main, /import \{ Graph \} from "\.\/graph\.js"/);
  assert.match(main, /if \(props\(\)\?\.graph\) return void \(this\.graph = new Graph\(this, cx\)\)/);
  assert.match(main, /if \(this\.graph\) return this\.graph\.render\(t\)/);
  const button = main.indexOf('"ank-graph-open"'), search = main.indexOf('"ank-search"');
  assert.ok(button > 0 && button < search, "the graph button sits left of Search");
  assert.match(main, /command\("tab\.new", \{ name: graphTabName\(this\.repo\.root\), mod: MOD, props: \{ graph: true, root: this\.repo\.root, ank: this\.ank \} \}\)/);
  assert.match(main, /svg\("mods\/ank\/graph\.svg"\)/);
  for (const icon of ["graph", "fit", "anchor"]) assert.ok(existsSync(new URL(`../mods/ank/${icon}.svg`, import.meta.url)), icon);
});

test("graph tab: draws from find and graph first, then shows through the pool, 8 at a time (ADR-ff77)", () => {
  const load = graph.slice(graph.indexOf("  load(cx) {"), graph.indexOf("  rename() {"));
  assert.doesNotMatch(load, /Promise\.all\(wanted\.map/, "never one show per entity at once");
  assert.match(load, /Promise\.all\(\[run\(\["find", "", "--json"\]\), run\(\["graph", "--json"\]\)\]\)/);
  assert.match(load, /refreshPlan\(/);
  assert.match(load, /mapLimit\(plan\.show, SHOW_LIMIT,/);
  const drawn = load.indexOf("this.nodes = "), pooled = load.indexOf("mapLimit(");
  assert.ok(drawn > 0 && drawn < pooled, "the nodes are drawn before any show is started");
  assert.ok(load.slice(drawn, pooled).includes("cx.notify()"), "and a frame is asked for before the shows");
});
