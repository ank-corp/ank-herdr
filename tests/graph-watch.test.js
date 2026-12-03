// The folders the graph tab watches (TASK-2c35c878060c, ADR-5468): the same
// set the panel watches for its repo, .ank and refs/ank under the common git
// dir, as resolveRepo gives them from `ank status --json` and git (GIT_ARGS)
// run in the tab's root.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { graphWatch } from "../mods/ank/lib/graph.js";
import { resolveRepo } from "../mods/ank/lib/repo.js";

const fixture = (path) => readFileSync(new URL(`./fixtures/${path}`, import.meta.url), "utf8");
const inRepo = { code: 0, stdout: fixture("full/status.json"), stderr: "" };
const noRepo = { code: 1, stdout: "", stderr: fixture("norepo/status.stderr.json") };
const git = { code: 0, stdout: "C:/Users/me/work/proj\nC:/Users/me/work/proj/.git\n", stderr: "" };
const root = "C:/Users/me/work/proj";

test("graph watch: .ank and refs/ank under the git dir, the panel's set", () => {
  assert.deepEqual(graphWatch({ root, ank: inRepo, git }), [
    "C:/Users/me/work/proj/.ank",
    "C:/Users/me/work/proj/.git/refs/ank",
  ]);
  assert.deepEqual(graphWatch({ root, ank: inRepo, git }), resolveRepo({ cwd: root, last: null, ank: inRepo, git }).repo.watch);
});

test("graph watch: in a worktree, refs/ank is under the common git dir", () => {
  const wt = { code: 0, stdout: "C:/Users/me/wt/a\nC:/Users/me/work/proj/.git\n", stderr: "" };
  assert.deepEqual(graphWatch({ root: "C:/Users/me/wt/a", ank: inRepo, git: wt }), [
    "C:/Users/me/wt/a/.ank",
    "C:/Users/me/work/proj/.git/refs/ank",
  ]);
});

test("graph watch: when ank or git cannot say, .ank alone, as before", () => {
  const dot = [`${root}/.ank`];
  assert.deepEqual(graphWatch({ root, ank: null, git: null }), dot);
  assert.deepEqual(graphWatch({ root, ank: noRepo, git: null }), dot);
  assert.deepEqual(graphWatch({ root, ank: inRepo, git: null }), dot);
  assert.deepEqual(graphWatch({ root, ank: inRepo, git: { code: 128, stdout: "", stderr: "fatal" } }), dot);
  assert.deepEqual(graphWatch({ root, ank: { code: 0, stdout: '{"contract":"0.0.1"}', stderr: "" }, git }), dot);
});
