// main.js draws the last known state of a repo at once (TASK-b232, ADR-ff77):
// it imports herdr, so it is read, not run.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const main = readFileSync(new URL("../mods/ank/main.js", import.meta.url), "utf8").replace(/\/\/.*$/gm, "");
const between = (a, b) => main.slice(main.indexOf(a), main.indexOf(b, main.indexOf(a)));

test("snapshot: each reload that read stores its accepted stdout per repo", () => {
  assert.match(main, /import \{ SNAPSHOT_KEY, storeSnapshot, restoreSnapshot \} from "\.\/lib\/snapshot\.js";/);
  const reload = between("  async reload(cx) {", "  loadRecent(cx) {");
  assert.match(reload, /localStorage\.setItem\(SNAPSHOT_KEY, storeSnapshot\(localStorage\.getItem\(SNAPSHOT_KEY\), repo,/);
  assert.match(reload, /this\.stale = false/);
});

test("snapshot: at start the stored repo is drawn before ank answers, then verified", () => {
  const restore = between("  restore() {", "  async show(repo, cx) {");
  const drawn = restore.indexOf("restoreSnapshot("), spawned = restore.indexOf("this.cx.spawn(");
  assert.ok(drawn > 0 && drawn < spawned, "the snapshot is applied before the first ank read starts");
  assert.match(restore, /this\.stale = true/);
  assert.match(restore, /this\.watch\(this\.cx\)/, "its folders are watched at once");
});

test("snapshot: switching repo draws the new one's last state at once", () => {
  const show = between("  async show(repo, cx) {", "  probe() {");
  assert.match(show, /restoreSnapshot\(localStorage\.getItem\(SNAPSHOT_KEY\), repo\.root\)/);
});

test("snapshot: the header marks a state not yet read again", () => {
  const header = between("  header(t) {", "  chooser(t) {");
  assert.match(header, /\.when\(this\.stale,/);
  assert.match(header, /tooltip\("Refreshing"\)/);
});
