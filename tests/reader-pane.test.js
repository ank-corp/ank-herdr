// The reader pane's routing and labels: which selection wins, which pane
// follows it, which tab it opens on, and what the header says.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ENTITY_KEY, readerSelection, isNewSelection, shownTab, readerPane, statusPill, kindLabel, firstTab, isProposal, readerView,
} from "../mods/ank/lib/reader.js";

const fixture = (path) => readFileSync(new URL(`./fixtures/${path}`, import.meta.url), "utf8");
const source = (path) => readFileSync(new URL(`../mods/ank/${path}`, import.meta.url), "utf8");

test("pane: the shared key is ank.entity", () => {
  assert.equal(ENTITY_KEY, "ank.entity");
});

test("pane: the newest of the shared selection and the pane's props wins", () => {
  const shared = { id: "ADR-1", root: "/r", ank: "ank", at: 10 };
  const props = { reader: true, id: "TASK-2", root: "/r", ank: "ank", at: 20 };
  assert.equal(readerSelection(shared, props).id, "TASK-2");
  assert.equal(readerSelection({ ...shared, at: 30 }, props).id, "ADR-1");
  assert.equal(readerSelection(shared, { reader: true }).id, "ADR-1");
  assert.deepEqual(readerSelection(null, props), { id: "TASK-2", root: "/r", ank: "ank", at: 20 });
  assert.equal(readerSelection(null, { reader: true }), null);
  assert.equal(readerSelection(undefined, undefined), null);
});

test("pane: a props id without at loses to any shared selection", () => {
  assert.equal(readerSelection({ id: "ADR-1", at: 1 }, { id: "TASK-2" }).id, "ADR-1");
});

test("pane: a new id or the same id asked again is a new selection, the same one is not", () => {
  const loaded = { id: "ADR-1", at: 10 };
  assert.equal(isNewSelection({ id: "ADR-1", at: 10 }, loaded), false);
  assert.equal(isNewSelection({ id: "ADR-1", at: 11 }, loaded), true);
  assert.equal(isNewSelection({ id: "ADR-2", at: 10 }, loaded), true);
  assert.equal(isNewSelection({ id: "ADR-1", at: 10 }, null), true);
  assert.equal(isNewSelection(null, loaded), false);
});

test("pane: the shown tab is the active space's active tab, else the focused pane's", () => {
  const spaces = [
    { id: "s1", active: false, tabs: [{ id: "t1", active: true }] },
    { id: "s2", active: true, tabs: [{ id: "t2", active: false }, { id: "t3", active: true }] },
  ];
  assert.equal(shownTab(spaces, [{ tab: "t1", focused: true }]), "t3");
  assert.equal(shownTab([], [{ tab: "t1", focused: false }, { tab: "t4", focused: true }]), "t4");
  assert.equal(shownTab(undefined, undefined), null);
});

test("pane: the open reader is an ank mod pane of the shown tab, never the graph", () => {
  const panes = [
    { pane: "p1", terminal: "x", tab: "t1", name: null },
    { pane: "p2", terminal: null, mod: "ank", tab: "t1", name: "Graph" },
    { pane: "p3", terminal: null, mod: "ank", tab: "t2", name: "Some title" },
    { pane: "p4", terminal: null, mod: "files", tab: "t1", name: null },
  ];
  assert.equal(readerPane(panes, "t1"), null);
  assert.equal(readerPane(panes, "t2").pane, "p3");
  assert.equal(readerPane(panes, null).pane, "p3");
  assert.equal(readerPane([...panes, { pane: "p5", terminal: null, mod: "ank", tab: "t1", name: null }], "t1").pane, "p5");
});

test("pane: status pills name the status and the theme color", () => {
  assert.deepEqual(statusPill("proposed"), { label: "Proposed", tone: "blocked" });
  assert.deepEqual(statusPill("accepted"), { label: "Accepted", tone: "done" });
  assert.deepEqual(statusPill("open"), { label: "Open", tone: "idle" });
  assert.deepEqual(statusPill("in_progress"), { label: "In progress", tone: "working" });
  assert.deepEqual(statusPill("done"), { label: "Done", tone: "done" });
  assert.deepEqual(statusPill("weird"), { label: "weird", tone: "dim" });
  assert.deepEqual(statusPill(null), { label: "?", tone: "dim" });
});

test("pane: kinds, the first tab and proposals, from real show output", () => {
  const adr = readerView(fixture("show/adr.json"));
  const proposed = readerView(fixture("show/proposed.json"));
  const task = readerView(fixture("show/task.json"));
  assert.equal(kindLabel(adr.kind), "ADR");
  assert.equal(kindLabel("spec"), "Spec");
  assert.equal(kindLabel(task.kind), "Task");
  assert.equal(firstTab(adr), "doc");
  assert.equal(firstTab({ ...task, body: "" }), "log");
  assert.equal(isProposal(proposed), true);
  assert.equal(isProposal(adr), false);
  assert.equal(isProposal({ kind: "task", status: "proposed" }), false);
});

test("pane: reader.js opens readers of the mod ank under the shared key, and main.js routes props.reader to it", () => {
  const reader = source("reader.js");
  assert.match(reader, /export const SHARED = ENTITY_KEY/);
  assert.match(reader, /export function openEntity\(id, root, ank\)/);
  assert.match(reader, /export class Reader/);
  assert.match(reader, /run\("pane\.split", \{ direction: "right", mod: MOD/);
  assert.match(reader, /const MOD = "ank"/);
  assert.match(reader, /run\("pane\.rename"/);
  assert.doesNotMatch(reader, /ank-preview/);
  // The reader's only writing command is accept, through lib/accept.js (ADR-c5e7).
  assert.doesNotMatch(reader, /\[\s*"(claim|done|release|log|close|amend|check|reject)"/);
  const main = source("main.js");
  assert.match(main, /import \{[^}]*\bReader\b[^}]*\} from "\.\/reader\.js"/);
  assert.match(main, /props\(\)\?\.reader\) return void \(this\.reader = new Reader\(this, cx\)\)/);
  assert.match(main, /if \(this\.reader\) return this\.reader\.render\(t\)/);
});
