// The panel's small pure helpers: the header's health pill, an In progress
// row's last log line, row tooltips, the selection the reader shares, and the
// go-to-agent command. Pure: no herdr, gpui-kit or gpui-base import (ADR-5872).
import { readerView } from "./reader.js";

// The shared() key the reader reads and the panel highlights: { id, root, ank, at }.
export const SHARED = "ank.entity";

const plural = (n, word) => `${n} ${word}${n > 1 ? "s" : ""}`;

// The owed-findings pill, from statusView(): null when there is nothing owed
// (signals that owe nothing are not news); faults speak first.
export function healthPill(status) {
  const faults = status?.faults ?? 0;
  const signals = status?.owed ?? 0;
  if (faults + signals === 0) return null;
  return { faults, signals, label: faults ? plural(faults, "fault") : plural(signals, "signal") };
}

// The newest log entry of `ank show <id> --json` (the people's log, not the
// machinery), as { id, timestamp, who, message }; null when there is none or
// the show cannot be read.
export function lastLog(stdout) {
  if (typeof stdout !== "string") return null;
  try {
    const e = readerView(stdout).activity.find((a) => a.human);
    return e ? { id: e.id, timestamp: e.timestamp, who: e.who, message: e.message } : null;
  } catch {
    return null;
  }
}

// The tooltip of a row: ids are shown only there.
export const rowTip = (r) => `${r.id}${r.title ? ` · ${r.title}` : ""}`;

// Whether the reader shows `id` of the repo at `root`.
export function isSelected(sel, id, root) {
  return Boolean(sel && root && sel.id === id && sel.root === root);
}

// The Herdr command behind an In progress row's terminal icon, from agentFor():
// a pane is focused, a core terminal outside the window is peeked.
export function goCommand(agent) {
  if (agent?.pane) return { name: "pane.focus", args: { pane: agent.pane } };
  if (agent?.terminal) return { name: "terminal.peek", args: { terminal: agent.terminal } };
  return null;
}

// The claimed tasks whose last log line the panel reads: held elsewhere, then the reader's own.
export function heldIds(status) {
  return [...(status?.elsewhere ?? []).map((c) => c.id), status?.claim?.id].filter(Boolean);
}

// The claims `status` reports that the round before did not know (`known`,
// its heldIds): their shows start once status lands, the known ones' with it
// (ADR-ff77).
export function newlyHeld(known, status) {
  const before = new Set(known ?? []);
  return heldIds(status).filter((id) => !before.has(id));
}
