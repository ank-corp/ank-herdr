// The views feed and read the shared show store (TASK-d09b): they import
// herdr, so they are read, not run.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = (f) => readFileSync(new URL(`../mods/ank/${f}`, import.meta.url), "utf8").replace(/\/\/.*$/gm, "");

test("show store: the graph, Recent, the panel and the reader keep each show they read", () => {
  for (const f of ["graph.js", "main.js", "reader.js"]) assert.match(src(f), /keepShow\(localStorage, /, f);
  const main = src("main.js");
  const recent = main.slice(main.indexOf("  loadRecent(cx) {"), main.indexOf("  find(cx) {"));
  assert.match(recent, /keepShow\(localStorage, /, "Recent");
  const reload = main.slice(main.indexOf("  async reload(cx) {"), main.indexOf("  loadRecent(cx) {"));
  assert.match(reload, /keepShow\(localStorage, /, "the claims' shows");
});

test("show store: the reader draws a kept show before its own ank show returns", () => {
  const reader = src("reader.js");
  const load = reader.slice(reader.indexOf("  load(sel) {"), reader.indexOf("  rename(name) {"));
  const cached = load.indexOf("cachedShow(localStorage, sel.root, sel.id)"), spawned = load.indexOf("this.cx.spawn(");
  assert.ok(cached > 0 && cached < spawned, "the store is read before the show starts");
});
