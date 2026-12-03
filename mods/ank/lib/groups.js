// The four groups the panel draws (ADR-d162): Needs you, In progress, Ready,
// and Blocked folded by default. Pure: no herdr, gpui-kit or gpui-base import
// (ADR-5872). Built from the adapters' view models of status, find --status
// open, review and the repo-wide context read (CLAIMABLE_READ).
import { tasksSection, queueSection } from "./sections.js";
import { claimableIds } from "./start.js";

// The tooltip on the holder of a row whose claim lapsed.
export const LAPSED_TIP = "claim lapsed";

// Each group is { key, title, folded, rows }; a queue row is
// { id, short, kind, title }, a task row { id, short, title, status, holder },
// with lapsed: true when the claim expired.
//   needs    proposed ADRs and specs, waiting for the person
//   working  claimed tasks, by anyone, the reader included; a task whose claim
//            lapsed stays here with its last holder: ank still lists it in
//            progress, and only context reports it (status and find do not)
//   ready    open tasks ank judges claimable
//   blocked  open tasks ank does not judge claimable
export function panelGroups({ status, open, review, ready } = {}) {
  const tasks = tasksSection({ status, open }).rows;
  const seen = new Set(tasks.map((r) => r.id));
  const lapsed = (ready?.tasks ?? [])
    .filter((t) => t.phase === "lapsed" && !seen.has(t.id))
    .map((t) => ({ id: t.id, short: t.short, title: t.title ?? null, status: "claimed", holder: t.holder, lapsed: true }));
  const claimable = claimableIds(ready);
  const waiting = tasks.filter((r) => r.status !== "claimed");
  return [
    { key: "needs", title: "Needs you", folded: false, rows: queueSection({ review }).rows },
    { key: "working", title: "In progress", folded: false, rows: [...tasks.filter((r) => r.status === "claimed"), ...lapsed] },
    { key: "ready", title: "Ready", folded: false, rows: waiting.filter((r) => claimable.has(r.id)) },
    { key: "blocked", title: "Blocked", folded: true, rows: waiting.filter((r) => !claimable.has(r.id)) },
  ];
}
