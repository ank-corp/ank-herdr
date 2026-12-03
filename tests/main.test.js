// The panel's drawing code, read as text: what it must not draw and where its
// colors come from (ADR-d162, ADR-df02). main.js imports herdr, so it is read,
// not run.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const main = readFileSync(new URL("../mods/ank/main.js", import.meta.url), "utf8");
const manifest = JSON.parse(readFileSync(new URL("../mods/ank/mod.json", import.meta.url), "utf8"));
const code = main.replace(/\/\/.*$/gm, ""); // comments may name what the code does not do

test("main: colors come from theme() only", () => {
  assert.doesNotMatch(code, /["'`]#[0-9a-f]{3,8}["'`]/i, "no hex color literal");
  assert.doesNotMatch(code, /\brgba?\(|\bhsla?\(/, "no rgb() or hsl() color");
  assert.doesNotMatch(code, /font_family|\.font\(/, "no font of its own");
});

test("main: no constraints, no blocked_by tree, no branch or identity line", () => {
  assert.doesNotMatch(code, /constraintsSection|treeSection|graphView/);
  assert.doesNotMatch(code, /\.branch\b|\.identity\b/);
  assert.doesNotMatch(code, /"context"\s*[,\]]/, "no folder context read");
});

test("main: the four groups come from panelGroups, Blocked folded by default", () => {
  assert.match(code, /panelGroups\(/);
  assert.match(code, /this\.blockedOpen = false/);
});

test("main: ids only in tooltips", () => {
  assert.doesNotMatch(code, /\.child\(r\.(id|short)\)/);
  assert.doesNotMatch(code, /\.child\(`[^`]*\$\{r\.(id|short)\}/);
  assert.match(code, /\.tooltip\(rowTip\(r\)\)/);
});

test("main: overlays, picker and reader name the mod ank", () => {
  assert.match(code, /const MOD = "ank";/);
  for (const m of code.matchAll(/mod: ([^,}]+)/g)) assert.equal(m[1].trim(), "MOD");
  assert.match(code, /import \{[^}]*\bSHARED\b[^}]*\} from "\.\/lib\/panel\.js"/);
  assert.match(code, /import \{[^}]*\bopenEntity\b[^}]*\} from "\.\/reader\.js"/);
});

test("main: the view dispatch routes on props before the panel", () => {
  const render = code.slice(code.indexOf("render(_cx)"));
  assert.ok(render.indexOf("p?.start") < render.indexOf("this.draw(t)"));
  assert.ok(render.indexOf("p?.dialog") < render.indexOf("this.draw(t)"));
});

test("mod.json: the mockup's manifest", () => {
  assert.deepEqual(manifest, { place: "right", size: 320 });
});

test("main: a lapsed holder is drawn dim with the tooltip 'claim lapsed'", () => {
  assert.match(code, /import \{[^}]*\bLAPSED_TIP\b[^}]*\} from "\.\/lib\/groups\.js"/);
  assert.match(code, /r\.lapsed/);
  assert.match(code, /\.tooltip\(LAPSED_TIP\)/);
});
