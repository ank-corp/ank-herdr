// One ank call in flight, and at most one more owed (TASK-4c46, ADR-ff77,
// ADR-5468): no timer, the next call starts when the previous one lands.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { flight, takeOff, land, once } from "../mods/ank/lib/flight.js";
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

const main = readFileSync(new URL("../mods/ank/main.js", import.meta.url), "utf8").replace(/\r\n/g, "\n").replace(/\/\/.*$/gm, "");
const body = (name) => main.slice(main.indexOf(`  ${name}(`), main.indexOf("\n  }\n", main.indexOf(`  ${name}(`)));

test("search: one ank find in flight, one more when it lands if the query moved", () => {
  const find = body("find");
  assert.match(find, /if \(!takeOff\(this\.searchFlight\)\) return;/);
  assert.match(find, /while \(land\(this\.searchFlight\)\)|\} while \(land\(this\.searchFlight\)\)/);
  assert.doesNotMatch(main, /setTimeout|setInterval|\.timer\(/);
});

test("focus: a folder already resolved runs neither ank status nor git again", () => {
  const probe = body("probeFolder");
  const hit = probe.indexOf("cachedResolution(this.resolved, cwd)"), ran = probe.indexOf('["status", "--json"]');
  assert.ok(hit > 0 && hit < ran, "the cache is asked before ank runs");
  assert.match(probe, /keepResolution\(this\.resolved, cwd, \{ ank, git \}\)/);
  assert.match(probe, /once\(this\.probing, /, "two asks of one folder at once share one run");
  assert.match(body("follow"), /await this\.probeFolder\(cwd\)/);
});

test("start: restore and follow ask a folder through the same probe, never ank status twice for it", () => {
  assert.match(body("restore"), /await this\.probeFolder\(root\)/);
  for (const name of ["restore", "follow"]) assert.doesNotMatch(body(name), /\["status", "--json"\]/, name);
});

test("once: asks of one key while it runs share its promise; settled, the next ask runs again", async () => {
  const inflight = new Map();
  let runs = 0;
  const start = async () => { runs++; await new Promise((r) => setImmediate(r)); return runs; };
  const [a, b] = await Promise.all([once(inflight, "k", start), once(inflight, "k", start)]);
  assert.deepEqual([a, b, runs], [1, 1, 1]);
  assert.equal(inflight.size, 0);
  assert.equal(await once(inflight, "k", start), 2);
  await assert.rejects(once(inflight, "x", async () => { throw new Error("no"); }));
  assert.equal(inflight.size, 0, "a rejection frees the key too");
});

const reader = readFileSync(new URL("../mods/ank/reader.js", import.meta.url), "utf8").replace(/\r\n/g, "\n").replace(/\/\/.*$/gm, "");

test("reader: ank status runs only for a proposal, the one entity it gates", () => {
  const load = reader.slice(reader.indexOf("  load(sel) {"), reader.indexOf("  rename(name) {"));
  assert.equal(load.match(/\["status", "--json"\]/g).length, 1, "one status, wrapped in status()");
  assert.match(load, /const status = \(\) => exec\(sel\.ank, \["status", "--json"\]/);
  const calls = [...load.matchAll(/status\(\)/g)].map((m) => m.index);
  assert.equal(calls.length, 2);
  assert.match(load, /const early = drawn && isProposal\(this\.data\);[\s\S]*early \? status\(\) : null/);
  const guard = load.indexOf("!isProposal(this.data)) return");
  assert.ok(guard > 0 && guard < calls[1], "the late status runs only past the proposal guard");
});

test("Recent: its shows go through the pool, 8 at a time", () => {
  const recent = body("loadRecent");
  assert.match(recent, /mapLimit\(entities, SHOW_LIMIT, /);
  assert.doesNotMatch(recent, /Promise\.all\(entities\.map/);
});
