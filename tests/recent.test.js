// The Recent feed: the newest entities from `ank find "" --json`, their log and
// machinery from `ank show <id> --json`, grouped by day.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { RECENT_FIND, recentEntities, recentFeed, feedDays } from "../mods/ank/lib/recent.js";

const fixture = (path) => readFileSync(new URL(`./fixtures/${path}`, import.meta.url), "utf8");

const hex = (n) => n.toString(16).padStart(12, "0");
const created = (n) => new Date(Date.UTC(2026, 10, 1, 0, n)).toISOString().replace(".000", "");
const find = (n) =>
  JSON.stringify({
    contract: 1,
    total: n,
    hidden: 0,
    results: Array.from({ length: n }, (_, i) => ({
      id: `TASK-${hex(i)}`,
      kind: "task",
      status: "open",
      state: "open",
      title: `Task ${i}`,
      created: created(i),
    })),
  });

test("recent: the read is find with an empty query, at the repo root", () => {
  assert.deepEqual(RECENT_FIND, { key: "recent", args: ["find", "", "--json"], at: "root" });
});

test("recent: the newest 25 entities by creation, newest first", () => {
  const picks = recentEntities(find(30));
  assert.equal(picks.length, 25);
  assert.deepEqual(picks[0], { id: "TASK-00000000001d", kind: "task", title: "Task 29", created: "2026-11-01T00:29:00Z" });
  assert.equal(picks[24].id, "TASK-000000000005");
});

test("recent: fewer than 25 entities are all kept", () => {
  assert.deepEqual(recentEntities(find(2)).map((e) => e.title), ["Task 1", "Task 0"]);
});

const show = (id, log, machinery) => JSON.stringify({ contract: 1, id, log, machinery, content: "" });
const at = (min) => new Date(Date.UTC(2026, 11, 3, 8, min)).toISOString().replace(".000", "");

test("recent: entries from every show, newest first, each with its entity, machinery humanized", () => {
  const entities = [
    { id: "ADR-aaaa00000001", kind: "adr", title: "A rule", created: at(0) },
    { id: "TASK-bbbb00000002", kind: "task", title: "A task", created: at(1) },
  ];
  const shows = [
    show("ADR-aaaa00000001", [], [{ id: "L1", timestamp: at(0), who: "sean", message: "created (version 0 to 1, produced x)", records: "create" }]),
    show(
      "TASK-bbbb00000002",
      [{ id: "L3", timestamp: at(5), who: "worker", message: "found the cause" }],
      [
        { id: "L2", timestamp: at(1), who: "sean", message: "created (version 0 to 1, produced y)", records: "create" },
        { id: "L4", timestamp: at(3), who: "sean", message: "title (version 1 to 2, produced z)", records: "edit" },
      ],
    ),
  ];
  const feed = recentFeed(entities, shows);
  assert.deepEqual(
    feed.map((e) => [e.timestamp, e.who, e.message, e.human, e.entity.id]),
    [
      [at(5), "worker", "found the cause", true, "TASK-bbbb00000002"],
      [at(3), "sean", "edited title", false, "TASK-bbbb00000002"],
      [at(1), "sean", "created", false, "TASK-bbbb00000002"],
      [at(0), "sean", "created", false, "ADR-aaaa00000001"],
    ],
  );
  assert.deepEqual(feed[0].entity, { id: "TASK-bbbb00000002", kind: "task", title: "A task" });
});

test("recent: at most 60 entries, the newest", () => {
  const entities = [{ id: "TASK-cccc00000003", kind: "task", title: "Busy", created: at(0) }];
  const log = Array.from({ length: 70 }, (_, i) => ({ id: `L${i}`, timestamp: new Date(Date.UTC(2026, 11, 1, 0, i)).toISOString(), who: "w", message: `m${i}` }));
  const feed = recentFeed(entities, [show("TASK-cccc00000003", log, [])]);
  assert.equal(feed.length, 60);
  assert.equal(feed[0].message, "m69");
  assert.equal(feed[59].message, "m10");
});

test("recent: a show that failed or speaks another contract is skipped, not fatal", () => {
  const entities = [
    { id: "TASK-dddd00000004", kind: "task", title: "Gone", created: at(0) },
    { id: "TASK-eeee00000005", kind: "task", title: "Here", created: at(1) },
  ];
  const shows = [null, show("TASK-eeee00000005", [{ id: "L", timestamp: at(2), who: "w", message: "hi" }], [])];
  assert.deepEqual(recentFeed(entities, shows).map((e) => e.entity.title), ["Here"]);
  assert.deepEqual(recentFeed(entities, ['{"contract":2}', "nope"]), []);
});

test("recent: a real show from this corpus feeds its entries", () => {
  const entities = [{ id: "TASK-296543daa308", kind: "task", title: "Publish on herdr.dev", created: "2026-11-24T14:19:10Z" }];
  const feed = recentFeed(entities, [fixture("show/task.json")]);
  assert.equal(feed.length, 6);
  assert.equal(feed.at(-1).message, "created");
});

test("feed days: Today, Yesterday, then the date, in local time, in feed order", () => {
  const local = (d, h) => new Date(2026, 11, d, h, 0).toISOString();
  const now = new Date(2026, 11, 3, 15, 0).getTime();
  const feed = [local(3, 14), local(3, 1), local(2, 23), local(2, 0), local(1, 12), new Date(2026, 10, 28, 9, 0).toISOString()].map(
    (timestamp, i) => ({ timestamp, message: `e${i}` }),
  );
  assert.deepEqual(
    feedDays(feed, now).map((d) => [d.label, d.entries.map((e) => e.message)]),
    [
      ["Today", ["e0", "e1"]],
      ["Yesterday", ["e2", "e3"]],
      ["2026-12-01", ["e4"]],
      ["2026-11-28", ["e5"]],
    ],
  );
});

test("feed days: an empty feed has no day", () => {
  assert.deepEqual(feedDays([], Date.now()), []);
});
