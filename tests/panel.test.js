// The panel's pure helpers: the health pill, the last log line, the row
// tooltip, the selection read from shared state, and the go-to-agent command.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { statusView } from "../mods/ank/lib/adapters.js";
import { SHARED, healthPill, lastLog, rowTip, isSelected, goCommand, heldIds, newlyHeld } from "../mods/ank/lib/panel.js";

const fixture = (path) => readFileSync(new URL(`./fixtures/${path}`, import.meta.url), "utf8");

test("SHARED: the reader's shared key is ank.entity", () => {
  assert.equal(SHARED, "ank.entity");
});

test("healthPill: hidden when nothing is owed", () => {
  assert.equal(healthPill(null), null);
  assert.equal(healthPill({ faults: 0, owed: 0, signals: 3, unowed: 3 }), null);
});

test("healthPill: owed signals, unowed ones left out", () => {
  // full/status.json: 4 signals, 3 unowed
  assert.deepEqual(healthPill(statusView(fixture("full/status.json"))), { faults: 0, signals: 1, label: "1 signal" });
  assert.deepEqual(healthPill({ faults: 0, owed: 2 }), { faults: 0, signals: 2, label: "2 signals" });
});

test("healthPill: faults speak first", () => {
  assert.deepEqual(healthPill({ faults: 1, owed: 2 }), { faults: 1, signals: 2, label: "1 fault" });
  assert.deepEqual(healthPill({ faults: 3, owed: 0 }), { faults: 3, signals: 0, label: "3 faults" });
});

test("lastLog: the newest log entry of an ank show, machinery left out", () => {
  const last = lastLog(fixture("show/task.json"));
  assert.equal(last.id, "LOG-ea040460ee5f");
  assert.equal(last.timestamp, "2026-11-24T15:26:37Z");
  assert.match(last.message, /^done, proof/);
});

test("lastLog: null when the show has no log or cannot be read", () => {
  assert.equal(lastLog(null), null);
  assert.equal(lastLog("not json"), null);
  assert.equal(lastLog(JSON.stringify({ contract: 1, id: "TASK-1", log: [], machinery: [], content: "" })), null);
  assert.equal(lastLog(JSON.stringify({ contract: 2, log: [{ message: "x" }] })), null);
});

test("rowTip: the id, then the title", () => {
  assert.equal(rowTip({ id: "TASK-1", title: "Do it" }), "TASK-1 · Do it");
  assert.equal(rowTip({ id: "TASK-1", title: null }), "TASK-1");
});

test("isSelected: the shared entity in the shown repo", () => {
  assert.equal(isSelected({ id: "TASK-1", root: "/r" }, "TASK-1", "/r"), true);
  assert.equal(isSelected({ id: "TASK-1", root: "/other" }, "TASK-1", "/r"), false);
  assert.equal(isSelected({ id: "TASK-2", root: "/r" }, "TASK-1", "/r"), false);
  assert.equal(isSelected(null, "TASK-1", "/r"), false);
  assert.equal(isSelected({ id: "TASK-1", root: "/r" }, "TASK-1", undefined), false);
});

test("goCommand: a pane is focused, a core terminal peeked", () => {
  assert.deepEqual(goCommand({ pane: "p1", name: "claude" }), { name: "pane.focus", args: { pane: "p1" } });
  assert.deepEqual(goCommand({ terminal: "t8s", name: "codex" }), { name: "terminal.peek", args: { terminal: "t8s" } });
  assert.equal(goCommand(null), null);
  assert.equal(goCommand({ name: "x" }), null);
});

test("heldIds: the claims elsewhere, then the reader's own", () => {
  const s = statusView(fixture("full/status.json"));
  assert.deepEqual(heldIds(s), ["TASK-96815ca5ecd3"]);
  assert.deepEqual(heldIds({ elsewhere: [{ id: "A" }], claim: { id: "B" } }), ["A", "B"]);
  assert.deepEqual(heldIds(null), []);
});

test("newlyHeld: the claims status reports that the round before did not know, in status order", () => {
  const now = { elsewhere: [{ id: "A" }, { id: "C" }], claim: { id: "B" } };
  assert.deepEqual(newlyHeld(["A", "Z"], now), ["C", "B"]);
  assert.deepEqual(newlyHeld(["A", "B", "C"], now), []);
  assert.deepEqual(newlyHeld([], null), []);
});

const mainSrc = readFileSync(new URL("../mods/ank/main.js", import.meta.url), "utf8").replace(/\r\n/g, "\n").replace(/\/\/.*$/gm, "");

test("reload: the shows of the claims known before start with status, the new ones after it (ADR-ff77)", () => {
  const reload = mainSrc.slice(mainSrc.indexOf("  async reload(cx) {"), mainSrc.indexOf("  loadRecent(cx) {"));
  assert.match(reload, /const known = heldIds\(this\.status\);/);
  assert.match(reload, /await Promise\.all\(\[\s*run\(this\.ank, \["status", "--json"\], repo\.root\),\s*\.\.\.READS\.map\(.*?\)\),\s*\.\.\.known\.map\(/);
  assert.match(reload, /const late = newlyHeld\(known, this\.status\);/);
  assert.match(reload, /\.\.\.late\.map\(/);
});
