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

// The toggle block ank-tabs adds to Herdr's tabs mod, from its marker comment to the + button.
function toggleBlock() {
  const start = tabsMain.indexOf("// ank-herdr: the ank panel's toggle");
  const end = tabsMain.indexOf('.child(button("tab-new"');
  assert.ok(start >= 0, "the toggle block carries its ank-herdr marker");
  assert.ok(end > start, "the toggle sits left of the + button");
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

test("its only change is the anchor toggle: one ank-herdr block, nothing else names ank", () => {
  assert.equal(tabsMain.split("ank-herdr:").length - 1, 1, "one marked change");
  const outside = tabsMain.replace(toggleBlock(), "").replaceAll("mods/ank-tabs/", "");
  assert.doesNotMatch(outside, /\bank\b|anchor/, "no ank code outside the toggle");
  assert.doesNotMatch(tabsMain, /ank-preview/, "nothing from the mockup's mod");
});

test("the toggle is a 26 px icon-only anchor button that hides and shows the ank block", () => {
  const block = toggleBlock();
  assert.match(block, /find\(root, "ank"\)/, "drawn only when the layout has an ank block");
  assert.match(block, /\.id\("panel-ank"\)\.size\(26\)/, "26 px square");
  assert.match(block, /const on = !find\(root, "ank"\)\.hidden/, "selected while the ank block shows");
  assert.match(block, /\.bg\(on \? t\.selected : t\.chrome\)/, "drawn selected as Files and Changes are");
  assert.match(block, /run\(on \? "layout\.hide" : "layout\.show", \{ id: "ank" \}\)/);
  assert.match(block, /\.tooltip\(on \? "Hide ank" : "Show ank"\)/);
  assert.match(block, /svg\("mods\/ank\/anchor\.svg"\)/);
  const children = block.match(/\.child\(/g) ?? [];
  assert.equal(children.length, 2, "the button and its icon: no label");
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
