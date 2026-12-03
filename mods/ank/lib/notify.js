// What changed in a repo between two reads, as notifications: a proposal
// arrived, a task was taken, done or handed back. Pure: no herdr, gpui-kit or
// gpui-base import (ADR-5872); main.js calls notify() with what this returns.
import { tasksSection, queueSection } from "./sections.js";

// What one read showed, from the views of status, find --status open and
// review, as plain JSON so it can be kept between reads:
//   queue    { <id>: { kind, title } }   proposed ADRs and specs
//   working  { <id>: { title, holder } } claimed tasks
//   open     [<id>]                      open tasks nobody holds
export function panelSnapshot({ status, open, review } = {}) {
  const tasks = tasksSection({ status, open }).rows;
  const queue = {};
  for (const r of queueSection({ review }).rows) queue[r.id] = { kind: r.kind, title: r.title };
  const working = {};
  for (const r of tasks.filter((t) => t.status === "claimed")) working[r.id] = { title: r.title, holder: r.holder };
  return { queue, working, open: tasks.filter((t) => t.status !== "claimed").map((t) => t.id) };
}

// The notifications owed from `before` to `now`, each
// { kind, id, title, body, level, holder }; none when `before` is null (the
// first read of a repo is not news).
export function announcements(before, now) {
  if (!before || !now) return [];
  const out = [];
  const say = (kind, id, title, body, level, holder = null) => out.push({ kind, id, title, body, level, holder });
  for (const [id, r] of Object.entries(now.queue ?? {})) {
    if (before.queue?.[id]) continue;
    say("proposed", id, "Waiting for you", `${r.kind === "spec" ? "Spec" : "ADR"} proposed: ${r.title ?? id}`, "info");
  }
  for (const [id, r] of Object.entries(now.working ?? {})) {
    if (before.working?.[id]) continue;
    say("taken", id, `${r.holder ?? "An agent"} took a task`, r.title ?? id, "info", r.holder ?? null);
  }
  const reopened = new Set(now.open ?? []);
  for (const [id, r] of Object.entries(before.working ?? {})) {
    if (now.working?.[id]) continue;
    if (reopened.has(id)) say("handed back", id, "Task handed back", r.title ?? id, "warning", r.holder ?? null);
    else say("done", id, "Task done", r.title ?? id, "success", r.holder ?? null);
  }
  return out;
}
