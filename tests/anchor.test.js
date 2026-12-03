// The anchor drawn in a notification: toasts draw icons untinted, so a light
// anchor on a dark theme background and a dark one on a light background.
import { test } from "node:test";
import assert from "node:assert/strict";
import { anchorFor, ANCHOR_LIGHT, ANCHOR_DARK } from "../mods/ank/lib/anchor.js";

test("anchor: the files the mod ships", () => {
  assert.equal(ANCHOR_LIGHT, "mods/ank/anchor-light.svg");
  assert.equal(ANCHOR_DARK, "mods/ank/anchor-dark.svg");
});

test("anchor: a dark background takes the light anchor", () => {
  for (const bg of ["#000000", "#1e1e2e", "#282c34", "#0d1117"]) assert.equal(anchorFor(bg), "mods/ank/anchor-light.svg", bg);
});

test("anchor: a light background takes the dark anchor", () => {
  for (const bg of ["#ffffff", "#fafafa", "#eff1f5", "#fdf6e3"]) assert.equal(anchorFor(bg), "mods/ank/anchor-dark.svg", bg);
});

test("anchor: luminance weighs green over red and blue (pure green is light, pure blue and red dark)", () => {
  assert.equal(anchorFor("#00ff00"), "mods/ank/anchor-dark.svg");
  assert.equal(anchorFor("#0000ff"), "mods/ank/anchor-light.svg");
  assert.equal(anchorFor("#ff0000"), "mods/ank/anchor-light.svg");
});

test("anchor: alpha, short hex, no # and any case are read", () => {
  assert.equal(anchorFor("#ffffff80"), "mods/ank/anchor-dark.svg");
  assert.equal(anchorFor("#fff"), "mods/ank/anchor-dark.svg");
  assert.equal(anchorFor("FAFAFA"), "mods/ank/anchor-dark.svg");
  assert.equal(anchorFor("#1E1E2E"), "mods/ank/anchor-light.svg");
});

test("anchor: an unreadable background is taken as dark", () => {
  for (const bg of [undefined, null, "", "not a color"]) assert.equal(anchorFor(bg), "mods/ank/anchor-light.svg", String(bg));
});
