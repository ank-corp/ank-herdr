// The reader pane's model, from `ank show <id> --json` (fixtures captured from
// this repo's own corpus with ank 0.9).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readerView, humanize, ago } from "../mods/ank/lib/reader.js";
import { IncompatibleContract } from "../mods/ank/lib/adapters.js";

const fixture = (path) => readFileSync(new URL(`./fixtures/${path}`, import.meta.url), "utf8");

test("reader: a task's frontmatter facts", () => {
  const r = readerView(fixture("show/task.json"));
  assert.equal(r.id, "TASK-296543daa308");
  assert.equal(r.kind, "task");
  assert.equal(r.title, "Publish on herdr.dev");
  assert.equal(r.status, "done");
  assert.equal(r.author, "seanl@sean-laptop");
  assert.equal(r.created, "2026-11-24T14:19:10Z");
  assert.deepEqual(r.scope, ["RECIPE.md", "preview.png", "README.md"]);
  assert.deepEqual(r.verify, ["mod-check", "unit"]);
  assert.equal(r.rule, null);
  assert.match(r.criterion, /^RECIPE\.md at the root follows the Herdr recipe order/);
  assert.match(r.criterion, /herdr\.dev\/mods\.$/);
  assert.equal(r.coordination, null);
});

test("reader: a task's blocked_by and unblocks come from show's resolved lists, with titles", () => {
  const r = readerView(fixture("show/task.json"));
  assert.deepEqual(r.blockedBy[0], {
    id: "TASK-56037490a750",
    short: "TASK-5603",
    status: "done",
    title: "Action: start an agent on a claimable task",
  });
  assert.equal(r.blockedBy.length, 4);
  assert.deepEqual(r.unblocks, []);
});

test("reader: the body is the document after the frontmatter, trimmed", () => {
  const r = readerView(fixture("show/task.json"));
  assert.equal(r.body, "If herdr.dev lists a repo under only one topic, log it and open a follow-up task rather than splitting the repo.");
});

test("reader: an ADR's rule, what it supersedes and amends", () => {
  const adr = readerView(fixture("show/adr.json"));
  assert.equal(adr.kind, "adr");
  assert.equal(adr.status, "accepted");
  assert.match(adr.rule, /^The mod's only writing commands are ank accept and ank reject --reason/);
  assert.equal(adr.criterion, null);
  assert.equal(adr.supersedes, "ADR-99bc8080b65b");
  assert.deepEqual(adr.scope, ["mods/ank/**"]);
  assert.match(adr.body, /^ADR-99bc gated accept on the default branch\./);

  const proposed = readerView(fixture("show/proposed.json"));
  assert.equal(proposed.status, "proposed");
  assert.deepEqual(proposed.amends, ["ADR-d1f83d11fd92"]);
  assert.deepEqual(proposed.blockedBy, []);
});

test("reader: activity merges the log and the machinery, newest first, the log marked human", () => {
  const r = readerView(fixture("show/task.json"));
  assert.deepEqual(
    r.activity.map((e) => [e.timestamp, e.human, e.message.slice(0, 24)]),
    [
      ["2026-11-24T15:26:37Z", true, "done, proof test:local/0"],
      ["2026-11-24T15:26:33Z", true, "herdr.dev at 2026-11-24T"],
      ["2026-11-24T15:25:16Z", true, "preview.png redone clean"],
      ["2026-11-24T15:07:05Z", true, "Part 1: RECIPE.md writte"],
      ["2026-11-24T14:58:24Z", false, "+blocked_by TASK-80f33d6"],
      ["2026-11-24T14:19:10Z", false, "created"],
    ],
  );
  assert.equal(r.activity[0].who, "claude-opus:t8");
});

test("reader: machinery messages are humanized: created, edited <field>, the rest without its version note", () => {
  assert.equal(humanize("created (version 0 to 1, produced cd1d2970d668)"), "created");
  assert.equal(humanize("done_criteria (version 1 to 2, replaced 1a, produced 2b)"), "edited done_criteria");
  assert.equal(humanize("title (version 2 to 3, replaced 1a, produced 2b)"), "edited title");
  assert.equal(
    humanize("+blocked_by TASK-80f33d6f530e (version 1 to 2, replaced af147cfc957e, produced a22e9baaff15)"),
    "+blocked_by TASK-80f33d6f530e",
  );
  assert.equal(humanize("-scope mods/** (version 1 to 2)"), "-scope mods/**");
});

test("reader: an edit in the machinery reads 'edited <field>' in the activity", () => {
  const j = JSON.parse(fixture("show/adr.json"));
  j.machinery.push({ id: "LOG-1", timestamp: "2026-12-03T12:00:00Z", who: "seanl@sean-laptop", message: "constraint (version 1 to 2, replaced a, produced b)", records: "edit" });
  const r = readerView(JSON.stringify(j));
  assert.deepEqual(
    r.activity.map((e) => [e.message, e.human]),
    [
      ["edited constraint", false],
      ["created", false],
    ],
  );
});

test("reader: CRLF content parses like LF content", () => {
  const j = JSON.parse(fixture("show/adr.json"));
  j.content = j.content.replace(/\n/g, "\r\n");
  const r = readerView(JSON.stringify(j));
  assert.equal(r.title, "The mod writes only ank accept and ank reject");
  assert.deepEqual(r.scope, ["mods/ank/**"]);
  assert.match(r.rule, /^The mod's only writing commands/);
  assert.match(r.body, /^ADR-99bc gated accept/);
});

test("reader: another contract is refused like every other read", () => {
  assert.throws(() => readerView(JSON.stringify({ contract: 2, id: "X" })), IncompatibleContract);
  assert.throws(() => readerView("not json"), IncompatibleContract);
});

test("ago: minutes, hours, days, from a given now", () => {
  const now = Date.parse("2026-12-03T12:00:00Z");
  assert.equal(ago("2026-12-03T11:59:40Z", now), "now");
  assert.equal(ago("2026-12-03T11:15:00Z", now), "45m");
  assert.equal(ago("2026-12-03T07:00:00Z", now), "5h");
  assert.equal(ago("2026-11-30T12:00:00Z", now), "3d");
  assert.equal(ago("not a date", now), "");
});
