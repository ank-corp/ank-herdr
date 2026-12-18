// The notifier's model: the ank repos it watches (the one the panel shows and
// every ank repo under the cwd of an open terminal), how that set moves as
// terminals open and close, which announcements are news, and the notify()
// payload. Pure: no herdr, gpui-kit or gpui-base import (ADR-5872);
// ../notifier.js runs ank and git, watches folders and calls notify().
import { resolveRepo, repoName } from "./repo.js";
import { statusView, openTasksView, proposedView } from "./adapters.js";
import { NO_PROPOSALS, queueOwed } from "./sections.js";
import { panelSnapshot } from "./notify.js";
import { anchorFor } from "./anchor.js";

// One spelling per folder: separators, a trailing slash and case do not make two.
export const repoKey = (p) => String(p ?? "").replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();

// The repos to watch, from the repo shown (or null) and what ank and git
// printed in each terminal cwd ({ cwd, ank, git }, as resolveRepo takes them):
// the repo shown first, then the others in terminal order, each once. A cwd in
// no ank repo, or where ank speaks another contract, adds nothing.
export function watchSet(shown, probes) {
  const out = [];
  const seen = new Set();
  const add = (repo) => {
    const k = repoKey(repo.root);
    if (seen.has(k)) return;
    seen.add(k);
    out.push(repo);
  };
  if (shown) add(shown);
  for (const { cwd, ank, git } of probes ?? []) {
    const r = resolveRepo({ cwd, last: null, ank, git });
    if (r.state === "repo") add(r.repo);
  }
  return out;
}

// Whether the repo at `root` is the one the panel shows: its reads are fed by
// the panel's own round, so a corpus change runs one round of ank reads for
// it, not two (ADR-ff77).
export const fedByPanel = (root, shown) => Boolean(shown?.root) && repoKey(root) === repoKey(shown.root);

// From the keys watched now and the set wanted, the repos to start watching
// and the keys whose watches are cancelled.
export function watchPlan(watched, repos) {
  const have = new Set(watched);
  const want = new Set(repos.map((r) => repoKey(r.root)));
  return {
    add: repos.filter((r) => !have.has(repoKey(r.root))),
    drop: [...have].filter((k) => !want.has(k)),
  };
}

// Worktrees of one repository share its common git dir, so its refs/ank and
// its claims: they form one group, and a claim they all see is one piece of news.
export const repoGroup = (repo) => repoKey(String(repo?.watch?.[1] ?? repo?.root ?? "").replace(/[\\/]refs[\\/]ank[\\/]*$/, ""));

// A task done in one worktree may still be open on another branch, where it
// reads as handed back: both mean it left its holder, and are said once.
const PHASE = { proposed: "proposed", taken: "held", done: "left", "handed back": "left" };

// The announcements of one read that are news for its group: those whose
// phase differs from the one last said for that entity in that group. Returns
// { out, last }, `last` a new map (plain JSON) and the one given left as is.
export function fresh(last, group, list) {
  const next = { ...(last ?? {}) };
  const out = [];
  for (const a of list ?? []) {
    const key = `${group}\n${a.id}`;
    const phase = PHASE[a.kind] ?? a.kind;
    if (next[key] === phase) continue;
    next[key] = phase;
    out.push(a);
  }
  return { out, last: next };
}

// The notify() payload of one announcement in the repo at `root`: the repo's
// name leads the body, the anchor follows the theme's background, and the
// action splits a reader pane on the entity, as the panel's rows open it.
export function notice(a, { root, ank, background, at }) {
  return {
    title: a.title,
    body: `${repoName(root)} · ${a.body}`,
    level: a.level,
    icon: anchorFor(background),
    action: { name: "pane.split", args: { direction: "right", mod: "ank", props: { reader: true, id: a.id, root, ank, at } } },
  };
}

// What one read of a repo runs, in its root (ADR-98bd); the queue's read,
// PROPOSED_READ, follows only when status counts a queue (owesProposals), and
// ank review never runs (ADR-ff77).
export const NOTIFY_READS = [
  { key: "status", args: ["status", "--json"] },
  { key: "open", args: ["find", "--status", "open", "--json"] },
];

// Whether a read owes the queue's read: its status result counts a queue.
// An unreadable status owes nothing, readSnapshot refusing it anyway.
export function owesProposals(status) {
  try {
    return queueOwed(statusView(status?.stdout ?? ""));
  } catch {
    return false;
  }
}

// The snapshot of one read from the results of NOTIFY_READS and, when status
// counts a queue, of PROPOSED_READ under "review" ({ code, stdout, stderr } by
// key, null where the program could not start); null when a read is missing or
// speaks another contract, so no diff is made against it.
export function readSnapshot(results) {
  try {
    if (NOTIFY_READS.some((r) => !results?.[r.key])) return null;
    const status = statusView(results.status.stdout);
    if (queueOwed(status) && !results.review) return null;
    return panelSnapshot({
      status,
      open: openTasksView(results.open.stdout),
      review: queueOwed(status) ? proposedView(results.review.stdout) : NO_PROPOSALS,
    });
  } catch {
    return null;
  }
}
