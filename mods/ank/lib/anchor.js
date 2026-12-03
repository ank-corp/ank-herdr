// The anchor a notification carries. Toasts draw icons as pictures, untinted,
// so the file is picked from the theme's background: a light anchor on a dark
// background, a dark one on a light background. Pure: no herdr, gpui-kit or
// gpui-base import (ADR-5872).

export const ANCHOR_LIGHT = "mods/ank/anchor-light.svg";
export const ANCHOR_DARK = "mods/ank/anchor-dark.svg";

// "#rrggbb", "#rrggbbaa", "#rgb" (with or without #) to [r, g, b]; null otherwise.
function rgb(color) {
  let hex = String(color ?? "").trim().replace(/^#/, "");
  if (/^[0-9a-f]{3,4}$/i.test(hex)) hex = [...hex.slice(0, 3)].map((c) => c + c).join("");
  if (!/^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(hex)) return null;
  return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
}

// theme().background to the anchor file; an unreadable color counts as dark.
export function anchorFor(background) {
  const c = rgb(background);
  if (!c) return ANCHOR_LIGHT;
  const [r, g, b] = c;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 128 ? ANCHOR_LIGHT : ANCHOR_DARK;
}
