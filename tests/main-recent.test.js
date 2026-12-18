// The panel's Recent view and search, read as text: main.js imports herdr, so
// it is read, not run. The reads come from lib/recent.js and lib/search.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const main = readFileSync(new URL("../mods/ank/main.js", import.meta.url), "utf8");
const code = main.replace(/\/\/.*$/gm, "");
const body = (name) => {
  const start = code.search(new RegExp(`\\n  (async )?${name}\\(`));
  assert.ok(start >= 0, `${name} is defined`);
  const next = code.slice(start + 1).search(/\n  (async )?[a-zA-Z]+\([^)]*\) \{/);
  return code.slice(start, next < 0 ? undefined : start + 1 + next);
};

test("recent: the clock button toggles Recent and starts its read", () => {
  const header = body("header");
  assert.match(header, /"ank-recent", "clock", this\.mode === "recent"/);
  assert.match(header, /this\.mode = this\.mode === "recent" \? "now" : "recent"/);
  assert.match(header, /this\.loadRecent\(cx\)/);
});

test("recent: one find and the shows of recentEntities, only while Recent is open", () => {
  const load = body("loadRecent");
  assert.equal(load.match(/run\(/g).length, 2);
  assert.match(load, /RECENT_FIND\.args/);
  assert.match(load, /recentEntities\(/);
  assert.match(load, /mapLimit\(entities, SHOW_LIMIT, \(e\) => run\(this\.ank, \["show", e\.id, "--json"\]/);
  assert.match(load, /recentFeed\(/);
  assert.match(load, /this\.mode !== "recent"/);
});

test("recent: a corpus change reads Recent again only while it is open", () => {
  assert.match(body("reload"), /if \(this\.mode === "recent"\) this\.loadRecent\(cx\)/);
});

test("recent: rows by day, a dot for logs and a ring for machinery, a click opens the reader", () => {
  const rows = body("feedRows");
  assert.match(rows, /feedDays\(this\.feed/);
  assert.match(rows, /when\(e\.human, \(el\) => el\.bg\(/);
  assert.match(rows, /when\(!e\.human, \(el\) => el\.border\(/);
  for (const part of [/e\.who/, /e\.entity\.title/, /e\.message/, /ago\(e\.timestamp/]) assert.match(rows, part);
  assert.match(rows, /openEntity\(e\.entity\.id/);
});

test("search: the button shows an input; closing clears it", () => {
  const header = body("header");
  assert.match(header, /"ank-search", "search", this\.searching/);
  assert.match(header, /this\.search\.set_value\(""\)/);
  assert.match(header, /this\.query = ""/);
  assert.match(header, /this\.results = null/);
  assert.match(body("draw"), /if \(this\.searching\) card\.child\([\s\S]*Input\.new\(this\.search\)/);
});

test("search: each change runs ank find <query> --json and rows open the reader", () => {
  assert.match(code, /this\.search\.on\("change", [\s\S]*?this\.find\(cx\)/);
  const find = body("find");
  assert.match(find, /searchArgs\(this\.query\)/);
  assert.match(find, /searchResults\(/);
  const rows = body("resultRows");
  assert.match(rows, /r\.letter/);
  assert.match(rows, /r\.state/);
  assert.match(rows, /this\.baseRow\("f", r,/);
});
