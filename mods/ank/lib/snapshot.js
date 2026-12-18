// The panel's last known state per repo: the stdout of each read it accepted
// (contract 1), kept in localStorage so the panel draws a repo at once when it
// is shown again, before any ank read returns (ADR-ff77). Restoring parses
// through the adapters again, so a stored contract or shape this build cannot
// read restores nothing. Pure: no herdr, gpui-kit or gpui-base import (ADR-5872).
import { statusView, openTasksView, contextView, proposedView } from "./adapters.js";
import { NO_PROPOSALS, queueOwed } from "./sections.js";

export const SNAPSHOT_KEY = "ank.panel.last";
// The repos kept, the most recently read first.
export const SNAPSHOT_REPOS = 8;

const key = (root) => String(root ?? "").replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();

function parse(text) {
  try {
    const v = JSON.parse(text ?? "");
    return v && typeof v === "object" && !Array.isArray(v) && v.schema === 1 && v.repos && typeof v.repos === "object" ? v : null;
  } catch {
    return null;
  }
}

// The panel's status and views from one stored entry; throws on anything it cannot read.
function views(e) {
  const status = statusView(e.status);
  return {
    status,
    views: {
      open: openTasksView(e.open),
      ready: contextView(e.ready),
      review: queueOwed(status) ? proposedView(e.review) : NO_PROPOSALS,
    },
  };
}

const isRepo = (r) => r && typeof r.root === "string" && r.root && Array.isArray(r.watch) && r.watch.every((w) => typeof w === "string");

// The stored text after a reload of `repo` read `reads` ({ status, open,
// ready, review, latest }: stdout strings, review null when no queue was
// counted, latest the claimed tasks' last log entries) at time `at` (ms).
// When a read cannot be accepted, the text given is returned unchanged.
export function storeSnapshot(text, repo, reads, at) {
  if (!isRepo(repo)) return text ?? null;
  const entry = {
    repo: { root: repo.root, watch: [...repo.watch] },
    status: reads?.status ?? null,
    open: reads?.open ?? null,
    ready: reads?.ready ?? null,
    review: reads?.review ?? null,
    latest: reads?.latest && typeof reads.latest === "object" ? reads.latest : {},
    at: Number(at) || 0,
  };
  try {
    views(entry);
  } catch {
    return text ?? null;
  }
  const repos = { ...(parse(text)?.repos ?? {}), [key(repo.root)]: entry };
  const kept = Object.entries(repos)
    .sort(([, a], [, b]) => (Number(b?.at) || 0) - (Number(a?.at) || 0))
    .slice(0, SNAPSHOT_REPOS);
  return JSON.stringify({ schema: 1, repos: Object.fromEntries(kept) });
}

// The last known state of the repo at `root`: { repo, status, views, latest },
// or null when none is stored or it cannot be read.
export function restoreSnapshot(text, root) {
  const e = parse(text)?.repos?.[key(root)];
  if (!e || !isRepo(e.repo)) return null;
  try {
    return { repo: { root: e.repo.root, watch: [...e.repo.watch] }, ...views(e), latest: e.latest && typeof e.latest === "object" ? e.latest : {} };
  } catch {
    return null;
  }
}
