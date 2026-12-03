// The panel's search: `ank find <query> --json`, its results as rows of kind,
// title and state.
import { test } from "node:test";
import assert from "node:assert/strict";
import { IncompatibleContract } from "../mods/ank/lib/adapters.js";
import { searchArgs, searchResults, kindLetter, stateLabel } from "../mods/ank/lib/search.js";

const find = (results) => JSON.stringify({ contract: 1, total: results.length, shown: results.length, hidden: 0, results });

test("search: the read is ank find <query> --json, the query trimmed", () => {
  assert.deepEqual(searchArgs("  panel "), ["find", "panel", "--json"]);
});

test("search: an empty or blank query reads nothing", () => {
  assert.equal(searchArgs(""), null);
  assert.equal(searchArgs("   "), null);
  assert.equal(searchArgs(undefined), null);
});

test("search: results keep find's order, with kind, title and state", () => {
  const rows = searchResults(find([
    { id: "TASK-1", kind: "task", status: "in_progress", state: "claimed:worker-a", title: "Recent" },
    { id: "ADR-2", kind: "adr", status: "accepted", state: "accepted", title: "Plain look" },
    { id: "SPEC-3", kind: "spec", status: "proposed", state: "proposed", title: "Feed" },
    { id: "TASK-4", kind: "task", status: "done", state: "finished:61d2c09 on task/lib", title: "lib" },
  ]));
  assert.deepEqual(rows, [
    { id: "TASK-1", kind: "task", letter: "T", title: "Recent", state: "claimed" },
    { id: "ADR-2", kind: "adr", letter: "A", title: "Plain look", state: "accepted" },
    { id: "SPEC-3", kind: "spec", letter: "S", title: "Feed", state: "proposed" },
    { id: "TASK-4", kind: "task", letter: "T", title: "lib", state: "finished" },
  ]);
});

test("search: no results is an empty list, a missing title falls back to the id", () => {
  assert.deepEqual(searchResults(find([])), []);
  assert.deepEqual(searchResults(find([{ id: "TASK-9", kind: "task", status: "open" }])), [
    { id: "TASK-9", kind: "task", letter: "T", title: "TASK-9", state: "open" },
  ]);
});

test("search: another contract is refused", () => {
  assert.throws(() => searchResults(JSON.stringify({ contract: 2, results: [] })), IncompatibleContract);
  assert.throws(() => searchResults("not json"), IncompatibleContract);
});

test("search: kind letters and state labels", () => {
  assert.equal(kindLetter("adr"), "A");
  assert.equal(kindLetter("spec"), "S");
  assert.equal(kindLetter("task"), "T");
  assert.equal(stateLabel({ state: "blocked_by:TASK-1" }), "blocked by");
  assert.equal(stateLabel({ status: "in_progress" }), "in progress");
  assert.equal(stateLabel({}), "");
});
