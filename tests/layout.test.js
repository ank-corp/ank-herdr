import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const repo = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, repo), "utf8");
const layout = JSON.parse(read("layouts/ank.json"));
const tabsMain = read("mods/ank-tabs/main.js");
const tabsManifest = JSON.parse(read("mods/ank-tabs/mod.json"));

function find(node, id) {
  if (node.id === id) return node;
  for (const child of node.children ?? []) {
    const hit = find(child, id);
    if (hit) return hit;
  }
  return null;
}

function walk(node, visit) {
  visit(node);
  for (const child of node.children ?? []) walk(child, visit);
}

// The toggle block ank-tabs adds to Herdr's tabs mod, from its marker comment to the window buttons.
function toggleBlock() {
  const start = tabsMain.indexOf("// ank-herdr: the ank panel's toggle");
  const end = tabsMain.indexOf(".when(w?.buttons");
  const changes = tabsMain.indexOf('panelButton("changes"');
  assert.ok(start >= 0, "the toggle block carries its ank-herdr marker");
  assert.ok(changes > 0 && start > changes, "the toggle sits after Files and Changes");
  assert.ok(end > start, "and before the window buttons");
  return tabsMain.slice(start, end);
}

// The tab icon block ank-tabs adds (ADR-2e3b): its marker comment and the one .when after it.
function tabIconBlock() {
  const start = tabsMain.indexOf("// ank-herdr: a tab whose lead pane is the ank mod");
  assert.ok(start >= 0, "the tab icon block carries its ank-herdr marker");
  const end = tabsMain.indexOf("\n", tabsMain.indexOf("\n", start) + 1);
  return tabsMain.slice(start, end);
}

test("root row is the sidebar and work only: no right-hand ank column", () => {
  assert.equal(layout.id, "root");
  assert.equal(layout.type, "row");
  assert.deepEqual(layout.children.map((c) => c.id), ["sidebar", "work"]);
});

test("the sidebar keeps main's spaces and agents lists", () => {
  const sidebar = find(layout, "sidebar");
  assert.equal(sidebar.type, "column");
  assert.equal(find(sidebar, "spaces").content.mod, "spaces");
  assert.equal(find(sidebar, "agents").content.mod, "agents");
});

test("work is the tab bar, work-body and the status bar; the tab bar is ank-tabs", () => {
  const work = find(layout, "work");
  assert.equal(work.type, "column");
  assert.deepEqual(work.children.map((c) => c.id), ["tabs", "work-body", "status"]);
  assert.deepEqual(find(work, "tabs").content, { mod: "ank-tabs" });
  assert.equal(find(work, "main").content.tab, "active");
});

test("the ank block is a card in work-body after the panel stack, 340 px (260 to 640)", () => {
  const body = find(layout, "work-body");
  assert.equal(body.type, "row");
  assert.deepEqual(body.children.map((c) => c.id), ["main", "panel", "ank"]);
  assert.equal(find(body, "panel-body").type, "stack");
  const ank = body.children.at(-1);
  assert.equal(ank.type, "block");
  assert.deepEqual(ank.content, { mod: "ank" }, "mod ank, no props pinning a root");
  assert.deepEqual(ank.size, { px: 340 });
  assert.equal(ank.min, 260);
  assert.equal(ank.max, 640);
  assert.notEqual(ank.hidden, true, "shown by default");
});

test("ids are unique and the ank mod appears once", () => {
  const ids = [];
  let ankMods = 0;
  walk(layout, (n) => {
    ids.push(n.id);
    if (n.content?.mod === "ank") ankMods++;
  });
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(ankMods, 1);
});

test("no theme, colors or fonts of its own (ADR-df02)", () => {
  const raw = JSON.stringify(layout);
  assert.doesNotMatch(raw, /#[0-9a-fA-F]{3,8}\b/, "no hex color");
  for (const key of ["theme", "themes", "font", "fonts", "font_family", "font_size", "colors"]) {
    assert.ok(!(key in layout), `root sets ${key}`);
  }
  walk(layout, (n) => {
    for (const key of Object.keys(n)) assert.doesNotMatch(key, /font|theme/i, `${n.id} sets ${key}`);
  });
});

test("ank-tabs is a clone of Herdr's tabs mod, its paths moved to its own folder", () => {
  assert.equal(tabsManifest.cloned_from?.name, "tabs");
  assert.match(tabsManifest.cloned_from?.version ?? "", /^\d+\.\d+\.\d+$/);
  assert.equal(tabsManifest.place, "none");
  assert.doesNotMatch(tabsMain, /mods\/tabs\//, "no path left in the shipped tabs folder");
  for (const icon of ["win-min", "win-max", "win-restore", "win-close"]) {
    assert.ok(tabsMain.includes(icon), `uses ${icon}`);
    assert.ok(existsSync(new URL(`mods/ank-tabs/${icon}.svg`, repo)), `ships ${icon}.svg`);
  }
});

test("its only changes are the toggle and the tab icon: two ank-herdr blocks, nothing else names ank", () => {
  assert.equal(tabsMain.split("ank-herdr:").length - 1, 2, "two marked changes");
  const outside = tabsMain.replace(toggleBlock(), "").replace(tabIconBlock(), "").replaceAll("mods/ank-tabs/", "");
  assert.doesNotMatch(outside, /\bank\b|anchor/, "no ank code outside the two blocks");
  assert.doesNotMatch(tabsMain, /ank-preview/, "nothing from the mockup's mod");
});

test("the toggle is a labeled anchor button, Ank, that hides and shows the ank block (ADR-08e70cd51653)", () => {
  const block = toggleBlock();
  assert.match(block, /find\(root, "ank"\)/, "drawn only when the layout has an ank block");
  assert.match(block, /\.id\("panel-ank"\)\.h\(26\)\.px\(8\)\.gap\(5\)/, "sized as Files and Changes");
  assert.match(block, /const on = !find\(root, "ank"\)\.hidden/, "selected while the ank block shows");
  assert.match(block, /\.bg\(on \? t\.selected : t\.chrome\)/, "drawn selected as Files and Changes are");
  assert.match(block, /run\(on \? "layout\.hide" : "layout\.show", \{ id: "ank" \}\)/);
  assert.match(block, /\.child\(svg\("mods\/ank\/anchor\.svg"\)\.size\(14\)\)\.child\("Ank"\)/, "the anchor, then the label");
  assert.doesNotMatch(block, /\.tooltip\(/, "no hover text");
  assert.doesNotMatch(block, /#[0-9a-fA-F]{3,8}\b/, "theme colors only");
});

test("a tab led by the ank mod with no program icon carries the anchor, muted or foreground when active", () => {
  const block = tabIconBlock();
  const icon = tabsMain.indexOf(".when(Boolean(program?.icon)");
  const name = tabsMain.indexOf(".child(div().max_w(170).truncate()");
  const at = tabsMain.indexOf(block);
  assert.ok(icon >= 0 && icon < at && at < name, "between the program icon and the tab's name");
  const when = block.split("\n")[1].trim();
  assert.match(when, /^\.when\(!program\?\.icon && lead\?\.mod === "ank", el => el\.child\(/, "only without a program icon, when the lead pane is the ank mod");
  assert.match(when, /svg\("mods\/ank\/anchor\.svg"\)\.size\(14\)/, "the anchor at the program icon's size");
  assert.match(when, /\.text_color\(c\.active \? t\.foreground : t\.muted\)/, "muted, foreground on the active tab");
  assert.equal((when.match(/\.child\(/g) ?? []).length, 1, "the icon only");
  assert.doesNotMatch(block, /#[0-9a-fA-F]{3,8}\b/, "theme colors only");
});

test("mods/ank ships the anchor three times", () => {
  const svgs = ["anchor", "anchor-light", "anchor-dark"].map((name) => read(`mods/ank/${name}.svg`));
  for (const svg of svgs) assert.match(svg, /^<svg[^>]*viewBox="1 1 22 22"/);
  const path = (svg) => svg.match(/ d="([^"]+)"/)[1];
  assert.equal(path(svgs[1]), path(svgs[0]), "same favicon path");
  assert.equal(path(svgs[2]), path(svgs[0]), "same favicon path");
  assert.match(svgs[0], /fill="currentColor"/, "the toggle's anchor takes the theme's color");
});
