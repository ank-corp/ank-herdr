// The store of `ank show <id> --json` stdout the views share: the graph,
// Recent, the panel and the reader keep each show they accepted, and the
// reader draws an entity from it as soon as it is selected, before its own
// show returns (ADR-ff77). One storage key per entity, and an index of them,
// least recently kept first, bounded to SHOW_ENTRIES. `storage` is anything
// with getItem, setItem and removeItem (localStorage in the mod). Pure: no
// herdr, gpui-kit or gpui-base import (ADR-5872).
import { parseContract } from "./adapters.js";

export const SHOW_INDEX = "ank.show.index";
export const SHOW_ENTRIES = 200;

const rootKey = (root) => String(root ?? "").replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();

export const showKey = (root, id) => `ank.show.${rootKey(root)}|${id}`;

// Whether `stdout` is a show of contract 1 naming `id`.
function readable(stdout, id) {
  try {
    return parseContract(stdout, "show").id === id;
  } catch {
    return false;
  }
}

function index(storage) {
  try {
    const v = JSON.parse(storage.getItem(SHOW_INDEX) ?? "[]");
    return Array.isArray(v) ? v.filter((k) => typeof k === "string") : [];
  } catch {
    return [];
  }
}

// Keeps the show of `id` in the repo at `root`; anything else is ignored,
// and a storage that throws costs only the cache.
export function keepShow(storage, root, id, stdout) {
  if (!storage || typeof stdout !== "string" || !readable(stdout, id)) return;
  try {
    const key = showKey(root, id);
    storage.setItem(key, stdout);
    const keys = [...index(storage).filter((k) => k !== key), key];
    for (const old of keys.splice(0, Math.max(0, keys.length - SHOW_ENTRIES))) storage.removeItem(old);
    storage.setItem(SHOW_INDEX, JSON.stringify(keys));
  } catch {}
}

// The show of `id` kept for the repo at `root`, or null.
export function cachedShow(storage, root, id) {
  try {
    const out = storage?.getItem(showKey(root, id)) ?? null;
    return out !== null && readable(out, id) ? out : null;
  } catch {
    return null;
  }
}
