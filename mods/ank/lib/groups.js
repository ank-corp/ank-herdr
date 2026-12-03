// The four groups the panel draws (ADR-d162): Needs you, In progress, Ready,
// and Blocked folded by default. Pure: no herdr, gpui-kit or gpui-base import
// (ADR-5872). Built from the adapters' view models of status, find --status
// open, review and the repo-wide context read (CLAIMABLE_READ).
import { tasksSection, queueSection } from "./sections.js";
import { claimableIds } from "./start.js";

// Each group is { key, title, folded, rows }; a queue row is
// { id, short, kind, title }, a task row { id, short, title, status, holder }.
//   needs    proposed ADRs and specs, waiting for the person
//   working  claimed tasks, by anyone, the reader included
//   ready    open tasks ank judges claimable
//   blocked  open tasks ank does not judge claimable
export function panelGroups({ status, open, review, ready } = {}) {
  const tasks = tasksSection({ status, open }).rows;
  const claimable = claimableIds(ready);
  const waiting = tasks.filter((r) => r.status !== "claimed");
  return [
    { key: "needs", title: "Needs you", folded: false, rows: queueSection({ review }).rows },
    { key: "working", title: "In progress", folded: false, rows: tasks.filter((r) => r.status === "claimed") },
    { key: "ready", title: "Ready", folded: false, rows: waiting.filter((r) => claimable.has(r.id)) },
    { key: "blocked", title: "Blocked", folded: true, rows: waiting.filter((r) => !claimable.has(r.id)) },
  ];
}
