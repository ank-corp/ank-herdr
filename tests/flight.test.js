// One ank call in flight, and at most one more owed (TASK-4c46, ADR-ff77,
// ADR-5468): no timer, the next call starts when the previous one lands.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { flight, takeOff, land } from "../mods/ank/lib/flight.js";
import { resolveRepo, keepResolution, cachedResolution, RESOLVED_MAX } from "../mods/ank/lib/repo.js";
import { CONTRACT } from "../mods/ank/lib/version.js";

test("flight: the first request starts, the ones meanwhile owe one more, said when it lands", () => {
  const f = flight();
  assert.equal(takeOff(f), true);
  assert.equal(takeOff(f), false);
  assert.equal(takeOff(f), false);
  assert.equal(land(f), true, "five keystrokes meanwhile owe one call, not five");
  assert.equal(land(f), false);
  assert.equal(takeOff(f), true, "landed: the next request starts again");
});

const ok = (stdout) => ({ code: 0, stdout, stderr: "" });
const inRepo = (root) => ({ ank: ok(JSON.stringify({ contract: CONTRACT, branch: "main" })), git: ok(`${root}\n${root}/.git\n`) });
const outside = { ank: { code: 2, stdout: "", stderr: JSON.stringify({ contract: CONTRACT, error: "no .ank" }) }, git: null };

test("focus: a folder resolved to a repo is reused, whatever its spelling", () => {
  const cache = new Map();
  keepResolution(cache, "C:\\x\\shop\\api", inRepo("C:/x/shop"));
  const hit = cachedResolution(cache, "c:/x/shop/api/");
  assert.deepEqual(resolveRepo({ cwd: "c:/x/shop/api", last: null, ...hit }).repo.root, "C:/x/shop");
});

test("focus: only a resolution to a repo is kept: a folder not in one is asked again", () => {
  const cache = new Map();
  keepResolution(cache, "C:/tmp", outside);
  keepResolution(cache, "C:/y", { ank: ok(JSON.stringify({ contract: 99 })), git: null });
  keepResolution(cache, "C:/z", { ank: null, git: null });
  assert.equal(cachedResolution(cache, "C:/tmp"), null);
  assert.equal(cachedResolution(cache, "C:/y"), null);
  assert.equal(cachedResolution(cache, "C:/z"), null);
  assert.equal(cachedResolution(cache, null), null);
});

test("focus: the cache is bounded, the oldest folder dropped first", () => {
  const cache = new Map();
  for (let i = 0; i <= RESOLVED_MAX; i++) keepResolution(cache, `C:/r${i}`, inRepo(`C:/r${i}`));
  assert.equal(cache.size, RESOLVED_MAX);
  assert.equal(cachedResolution(cache, "C:/r0"), null);
  assert.ok(cachedResolution(cache, `C:/r${RESOLVED_MAX}`));
});

const main = readFileSync(new URL("../mods/ank/main.js", import.meta.url), "utf8").replace(/\/\/.*$/gm, "");
const body = (name) => main.slice(main.indexOf(`  ${name}(`), main.indexOf("\n  }\n", main.indexOf(`  ${name}(`)));

test("search: one ank find in flight, one more when it lands if the query moved", () => {
  const find = body("find");
  assert.match(find, /if \(!takeOff\(this\.searchFlight\)\) return;/);
  assert.match(find, /while \(land\(this\.searchFlight\)\)|\} while \(land\(this\.searchFlight\)\)/);
  assert.doesNotMatch(main, /setTimeout|setInterval|\.timer\(/);
});

test("focus: a folder already resolved runs neither ank status nor git again", () => {
  const follow = body("follow");
  const hit = follow.indexOf("cachedResolution(this.resolved, cwd)"), probe = follow.indexOf('["status", "--json"]');
  assert.ok(hit > 0 && hit < probe, "the cache is asked before ank runs");
  assert.match(follow, /keepResolution\(this\.resolved, cwd, \{ ank, git \}\)/);
});
