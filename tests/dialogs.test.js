// The review and health dialogs: the reject command and its outcome, the
// review's lines, the health text and the ank check tab (lib/dialogs.js), and
// what the drawing code (dialogs.js, read as text: it imports herdr) may write
// and draw (ADR-c5e7, ADR-d162, ADR-df02).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  rejectReason, rejectCommand, rejectOutcome, reviewMeta, reviewLines, healthText, checkCommand,
} from "../mods/ank/lib/dialogs.js";

const source = (path) => readFileSync(new URL(`../mods/ank/${path}`, import.meta.url), "utf8");

test("reject: ank reject <id> --reason <text> in the repo root, the reason trimmed", () => {
  assert.deepEqual(rejectCommand({ ank: "ank.cmd", root: "C:\\repos\\demo", id: "ADR-4356697d1e82", reason: "  too broad, split it \n" }), {
    program: "ank.cmd",
    args: ["reject", "ADR-4356697d1e82", "--reason", "too broad, split it"],
    cwd: "C:\\repos\\demo",
  });
  assert.deepEqual(rejectCommand({ ank: "ank", root: "/r", id: "SPEC-abc123", reason: "no" }).args, ["reject", "SPEC-abc123", "--reason", "no"]);
});

test("reject: refused without a reason", () => {
  for (const reason of ["", "   ", "\n\t", undefined, null, 42]) {
    assert.throws(() => rejectCommand({ ank: "ank", root: "/r", id: "ADR-1", reason }), /needs a reason/);
  }
  assert.equal(rejectReason("  "), "");
  assert.equal(rejectReason(" why "), "why");
});

test("reject: only an ADR or spec id, a repo root and the ank program", () => {
  assert.throws(() => rejectCommand({ ank: "ank", root: "/r", id: "TASK-1", reason: "x" }), /not an ADR or spec id/);
  assert.throws(() => rejectCommand({ ank: "ank", root: "/r", id: "--force", reason: "x" }), /not an ADR or spec id/);
  assert.throws(() => rejectCommand({ ank: "ank", root: "", id: "ADR-1", reason: "x" }), /no repo root/);
  assert.throws(() => rejectCommand({ ank: "git", root: "/r", id: "ADR-1", reason: "x" }), /not ank/);
});

test("reject: the outcome reports ank's own words", () => {
  assert.deepEqual(rejectOutcome("ADR-1", { code: 0, stdout: "rejected ADR-1\n", stderr: "" }),
    { title: "Rejected ADR-1", body: "rejected ADR-1", level: "success" });
  assert.deepEqual(rejectOutcome("ADR-1", { code: 0, stdout: "", stderr: "" }),
    { title: "Rejected ADR-1", body: "ank reject ADR-1 succeeded", level: "success" });
  assert.deepEqual(rejectOutcome("ADR-1", { code: 6, stdout: "", stderr: "ADR-1 is accepted: run `ank show ADR-1`\n" }),
    { title: "ank refused to reject ADR-1", body: "ADR-1 is accepted: run `ank show ADR-1`", level: "error" });
  assert.equal(rejectOutcome("ADR-1", { code: 1, stdout: "out", stderr: "" }).body, "out");
  assert.equal(rejectOutcome("ADR-1", { code: 9, stdout: "", stderr: "" }).body, "ank reject exited 9");
  assert.equal(rejectOutcome("ADR-1", null, "ank.cmd").body, "ank.cmd could not be started");
});

test("review: the meta line names the kind and the id", () => {
  assert.equal(reviewMeta("adr", "ADR-1"), "ADR · ADR-1 · proposed");
  assert.equal(reviewMeta("spec", "SPEC-2"), "Spec · SPEC-2 · proposed");
});

test("review: rule, scope and body from readerView, null when absent", () => {
  assert.deepEqual(reviewLines({ rule: " Keep it pure. ", scope: ["mods/ank/**", "tests/**"], body: "# Why\n\nBecause." }),
    { rule: "Keep it pure.", scope: "Scope: mods/ank/**, tests/**", body: "# Why\n\nBecause." });
  assert.deepEqual(reviewLines({ rule: null, scope: [], body: "" }), { rule: null, scope: null, body: null });
  assert.deepEqual(reviewLines(null), { rule: null, scope: null, body: null });
});

test("health: the counts and what a fault and a signal mean", () => {
  const both = healthText({ faults: 2, signals: 1, repo: "demo" });
  assert.equal(both.summary, "2 faults and 1 signal in demo.");
  assert.equal(both.meanings.length, 2);
  assert.match(both.meanings[0], /^A fault breaks an invariant/);
  assert.match(both.meanings[1], /^A signal is owed by unsettled work/);
  assert.deepEqual(healthText({ faults: 1, signals: 0, repo: "demo" }).summary, "1 fault in demo.");
  assert.deepEqual(healthText({ faults: 0, signals: 3, repo: "demo" }).meanings.length, 1);
  assert.equal(healthText({}).summary, "No finding.");
});

test("health: ank check runs in a terminal tab in the repo root, left open on a shell", () => {
  assert.deepEqual(checkCommand({ root: "C:\\repos\\demo", platform: "windows" }), {
    name: "tab.new",
    args: { folder: "C:\\repos\\demo", name: "ank check", argv: ["pwsh", "-NoExit", "-Command", "ank check"] },
  });
  const unix = checkCommand({ root: "/r", platform: "linux" });
  assert.equal(unix.name, "tab.new");
  assert.equal(unix.args.folder, "/r");
  assert.deepEqual(unix.args.argv.slice(0, 2), ["sh", "-c"]);
  assert.match(unix.args.argv[2], /^ank check; exec /);
  assert.equal(checkCommand({ root: "/r", platform: "macos", shell: "/bin/zsh" }).args.argv[0], "/bin/zsh");
  assert.throws(() => checkCommand({ root: "" }), /no repo root/);
});

const view = source("dialogs.js").replace(/\/\/.*$/gm, "");

test("view: the only writing commands are accept and reject; check only through a tab", () => {
  assert.match(view, /acceptCommand\(/);
  assert.match(view, /rejectCommand\(/);
  assert.match(view, /checkCommand\(/);
  for (const verb of ["claim", "done", "release", "log", "close", "amend", "check", "new", "archive"]) {
    assert.doesNotMatch(view, new RegExp(`["'\`]${verb}["'\`]`), `no "${verb}" argument`);
  }
  const execs = [...view.matchAll(/exec\(([^)]*)\)/g)].map((m) => m[1]);
  assert.deepEqual(execs.length, 2, "one read (show), one write");
  assert.match(execs[0], /\["show", p\.id, "--json"\]/);
  assert.match(execs[1], /cmd\.program, cmd\.args/);
});

test("view: drawn like Herdr's confirm and prompt, colors from the theme", () => {
  assert.match(view, /\.bg\(t\.popover\)/);
  assert.match(view, /\.text_size\(15\)\.font_semibold\(\)/);
  assert.match(view, /\.h\(32\)/);
  assert.match(view, /\.on_click\(\(\) => closeOverlay\(props\(\)\.overlay\)\)\.child\("Esc"\)/);
  assert.match(view, /"Open beside"/);
  assert.match(view, /TextView\.markdown\(/);
  assert.match(view, /"Corpus health"/);
  assert.doesNotMatch(view, /["'`]#[0-9a-f]{3,8}["'`]/i, "no hex color literal");
  assert.doesNotMatch(view, /\brgba?\(|\bhsla?\(/, "no rgb() or hsl() color");
  assert.doesNotMatch(view, /font_family|\.font\(/, "no font of its own");
});

test("main: the dialog route draws Review or Health", () => {
  const main = source("main.js").replace(/\/\/.*$/gm, "");
  assert.match(main, /import \{ Review, Health \} from "\.\/dialogs\.js";/);
  assert.match(main, /new \(p\.dialog === "review" \? Review : Health\)\(this, cx\)/);
  assert.match(main, /if \(p\?\.dialog\) return this\.dialog\.render\(t\);/);
  assert.doesNotMatch(main, /not drawn yet/);
});
