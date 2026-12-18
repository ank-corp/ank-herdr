// What the mod gives herdr's exec, and what it keeps when exec rejects
// (TASK-5fc4): herdr's timeout defaults to 30 s, and a rejection is kept with
// its reason instead of becoming null.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { EXEC_TIMEOUT, execOptions, failure, failureReason, ran } from "../mods/ank/lib/exec.js";
import { resolveRepo } from "../mods/ank/lib/repo.js";
import { pickOutcome } from "../mods/ank/lib/pick.js";
import { acceptOutcome } from "../mods/ank/lib/accept.js";
import { rejectOutcome } from "../mods/ank/lib/dialogs.js";

test("exec: one timeout for every read, well above herdr's 30 s default", () => {
  assert.ok(EXEC_TIMEOUT >= 120000);
  assert.ok(EXEC_TIMEOUT <= 600000, "herdr caps it at 10 minutes");
  assert.deepEqual(execOptions("C:/r"), { cwd: "C:/r", timeout: EXEC_TIMEOUT });
});

test("exec: a timeout is said as one, with the verb and the time waited", () => {
  assert.equal(failureReason("ank.cmd", ["status", "--json"], new Error("exec timed out after 120000ms")), "ank status timed out after 120 s");
  assert.equal(failureReason("ank", ["find", "", "--json"], "Timeout"), "ank find timed out after 120 s");
  assert.equal(failureReason("git", ["rev-parse"], { message: "process timeout" }), "git rev-parse timed out after 120 s");
});

test("exec: a program that cannot start says so, with what herdr answered", () => {
  assert.equal(failureReason("ank.cmd", ["status", "--json"], new Error("program not found")), "ank.cmd could not be started: program not found");
  assert.equal(failureReason("ank.cmd", ["show", "X", "--json"], new Error("No such folder: C:/gone")), "ank.cmd could not be started: No such folder: C:/gone");
});

test("exec: anything else is a failed run, with herdr's message, or none", () => {
  assert.equal(failureReason("ank.cmd", ["graph", "--json"], new Error("machine unreachable")), "ank graph failed: machine unreachable");
  assert.equal(failureReason("ank.cmd", ["graph", "--json"], undefined), "ank graph failed");
});

test("exec: a failure is a result nothing reads as output, kept with its reason", () => {
  const f = failure("ank.cmd", ["status", "--json"], new Error("timed out"));
  assert.deepEqual(f, { failed: true, code: null, stdout: "", stderr: "", reason: "ank status timed out after 120 s" });
  assert.equal(ran(f), false);
  assert.equal(ran(null), false);
  assert.equal(ran({ code: 1, stdout: "", stderr: "x" }), true, "ank ran and refused: that is an answer");
});

test("exec: a failed probe keeps the repo shown, never 'contract none'", () => {
  const f = failure("ank.cmd", ["status", "--json"], new Error("timed out"));
  const last = { root: "/r", watch: ["/r/.ank"] };
  assert.deepEqual(resolveRepo({ cwd: "/x", last, ank: f, git: null }), { repo: last, state: "kept" });
  assert.equal(resolveRepo({ cwd: "/x", last: null, ank: f, git: null }).state, "empty");
});

test("exec: a picked folder whose probe failed says why", () => {
  const f = failure("ank.cmd", ["status", "--json"], new Error("timed out"));
  assert.deepEqual(pickOutcome({ folder: "/x", ank: f, git: null }), { error: "ank status timed out after 120 s" });
});

test("exec: accept and reject say why a run failed", () => {
  const f = failure("ank.cmd", ["accept", "ADR-1"], new Error("timed out"));
  assert.equal(acceptOutcome("ADR-1", f, "ank.cmd").body, "ank accept timed out after 120 s");
  assert.equal(rejectOutcome("ADR-1", failure("ank.cmd", ["reject", "ADR-1"], new Error("not found")), "ank.cmd").body, "ank.cmd could not be started: not found");
  assert.equal(acceptOutcome("ADR-1", null, "ank.cmd").body, "ank.cmd could not be started");
});

const dir = new URL("../mods/ank/", import.meta.url);
const sources = readdirSync(dir).filter((f) => f.endsWith(".js")).map((f) => [f, readFileSync(new URL(f, dir), "utf8").replace(/\/\/.*$/gm, "")]);

test("exec: every exec the mod runs passes execOptions, and none swallows its failure as null", () => {
  let calls = 0;
  for (const [file, code] of sources) {
    for (const m of code.matchAll(/\bexec\(([^;]*)/g)) {
      calls++;
      assert.match(m[1], /execOptions\(/, `${file}: exec(${m[1].slice(0, 60)}`);
    }
    assert.doesNotMatch(code, /\.catch\(\(\) => null\)/, file);
  }
  assert.ok(calls >= 6);
});

test("exec: the panel, Recent, the search, the reader and the graph show the reason", () => {
  const src = Object.fromEntries(sources);
  assert.match(src["main.js"], /this\.error = ran\(out\) \? null : out\.reason/);
  assert.match(src["main.js"], /this\.feedError = /);
  assert.match(src["main.js"], /this\.searchError = /);
  assert.match(src["reader.js"], /r\?\.failed \? r\.reason/);
  assert.match(src["graph.js"], /if \(!ran\(found\)\) throw new Error\(found\.reason\)/);
});

test("exec: a start whose probe did not answer keeps the repo drawn and reads it, never drops it", () => {
  const main = Object.fromEntries(sources)["main.js"];
  const restore = main.slice(main.indexOf("  restore() {"), main.indexOf("  apply(last) {"));
  const guard = restore.indexOf("if (!ran(ank))"), drop = restore.indexOf("this.repo = null");
  assert.ok(guard > 0 && guard < drop, "the unanswered probe is handled before the drop");
  assert.match(restore.slice(guard, drop), /await this\.reload\(cx\)/);
});
