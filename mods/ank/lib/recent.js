// The panel's Recent feed: what happened lately in the corpus, read from
// `ank find "" --json` (every entity) and `ank show <id> --json` for the newest
// of them. Pure: no herdr, gpui-kit or gpui-base import (ADR-5872).
import { parseContract } from "./adapters.js";
import { readerView } from "./reader.js";

export const RECENT_ENTITIES = 25;
export const RECENT_ENTRIES = 60;

// The read listing every entity, run at the repo root.
export const RECENT_FIND = { key: "recent", args: ["find", "", "--json"], at: "root" };

const time = (iso) => {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : -Infinity;
};
const newestFirst = (a, b) => time(b) - time(a);

// The newest entities by creation, newest first: the ones main.js runs
// `ank show <id> --json` on, in this order.
export function recentEntities(findStdout) {
  const f = parseContract(findStdout, "find");
  return (Array.isArray(f.results) ? f.results : [])
    .map((r) => ({ id: r.id, kind: r.kind ?? null, title: r.title ?? null, created: r.created ?? null }))
    .sort((a, b) => newestFirst(a.created, b.created))
    .slice(0, RECENT_ENTITIES);
}

// From the entities and the stdout of each one's show (aligned; null when ank
// could not run), the newest entries of their logs and machinery, each with
// { id, timestamp, who, message, human, entity: { id, kind, title } }. A show
// that cannot be read is left out.
export function recentFeed(entities, shows) {
  const feed = [];
  (entities ?? []).forEach((e, i) => {
    let view;
    try {
      view = readerView(shows?.[i] ?? "");
    } catch {
      return;
    }
    const entity = { id: e.id, kind: e.kind ?? null, title: e.title ?? null };
    for (const entry of view.activity) feed.push({ ...entry, entity });
  });
  return feed.sort((a, b) => newestFirst(a.timestamp, b.timestamp)).slice(0, RECENT_ENTRIES);
}

const pad = (n) => String(n).padStart(2, "0");
const midnight = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

// The label of the local day `iso` falls on, seen from `now` (ms): Today,
// Yesterday, or the date as YYYY-MM-DD.
export function dayLabel(iso, now) {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "";
  const days = Math.round((midnight(new Date(now)) - midnight(d)) / 86400000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// The feed cut into days, in its order: [{ label, entries }].
export function feedDays(feed, now) {
  const days = [];
  for (const entry of feed ?? []) {
    const label = dayLabel(entry.timestamp, now);
    if (days.at(-1)?.label !== label) days.push({ label, entries: [] });
    days.at(-1).entries.push(entry);
  }
  return days;
}
