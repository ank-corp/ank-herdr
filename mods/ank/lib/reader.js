// The reader pane's model: one entity's facts, document and activity, from
// `ank show <id> --json` (ADR-98bd: the JSON's `content` is the entity as ank
// prints it, parsed here, never a file read). Pure: no herdr, gpui-kit or
// gpui-base import (ADR-5872).
import { parseContract } from "./adapters.js";

const list = (v) => (Array.isArray(v) ? v : []);

// The frontmatter between the first two `---` lines, and the body after it.
function split(content) {
  const text = String(content ?? "").replace(/\r\n?/g, "\n");
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text);
  return m ? { fm: m[1], body: m[2].trim() } : { fm: "", body: text.trim() };
}

const escape = (k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// A scalar `key: value`, quotes taken off; null when absent or a block.
function scalar(fm, key) {
  const v = new RegExp(`^${escape(key)}: (.*)$`, "m").exec(fm)?.[1]?.trim();
  if (v === undefined || v === "" || v === "|") return null;
  const quoted = /^"(.*)"$/.exec(v) ?? /^'(.*)'$/.exec(v);
  return quoted ? quoted[1].replace(/\\"/g, '"') : v;
}

// A literal block `key: |` and its indented lines.
function block(fm, key) {
  const m = new RegExp(`^${escape(key)}: \\|[-+]?\\n((?:(?: {2}.*)?\\n?)+)`, "m").exec(fm);
  return m ? m[1].replace(/^ {2}/gm, "").trim() : null;
}

// A list, inline `[a, b]` or as `  - a` lines.
function seq(fm, key) {
  const inline = new RegExp(`^${escape(key)}: \\[(.*)\\]\\s*$`, "m").exec(fm);
  if (inline) return inline[1].split(",").map((s) => s.trim()).filter(Boolean);
  const m = new RegExp(`^${escape(key)}:\\n((?: {2}- .*\\n?)+)`, "m").exec(fm);
  return m ? m[1].split("\n").map((l) => l.replace(/^ {2}- /, "").trim()).filter(Boolean) : [];
}

// A machinery line for people: its "(version …)" note dropped, `created` as is,
// a bare field name as "edited <field>", and the rest (+blocked_by X) as ank
// wrote it.
export function humanize(message) {
  const plain = String(message ?? "").replace(/ \(version [^)]*\)$/, "").replace(/ \([^)]*\)$/, "");
  return /^\w+$/.test(plain) && plain !== "created" ? `edited ${plain}` : plain;
}

const time = (iso) => {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : -Infinity;
};

const linked = (v) => list(v).map((e) => ({ id: e.id, short: e.short ?? null, status: e.status ?? null, title: e.title ?? null }));

// `ank show <id> --json`. `activity` is the log (human: true, its message
// whole) and the machinery (human: false, humanized), newest first.
export function readerView(stdout) {
  const j = parseContract(stdout, "show");
  const { fm, body } = split(j.content);
  const entry = (human) => (e) => ({
    id: e.id ?? null,
    timestamp: e.timestamp ?? null,
    who: e.who ?? null,
    message: human ? String(e.message ?? "") : humanize(e.message),
    human,
  });
  const activity = [...list(j.log).map(entry(true)), ...list(j.machinery).map(entry(false))].sort(
    (a, b) => time(b.timestamp) - time(a.timestamp),
  );
  return {
    id: j.id ?? scalar(fm, "id"),
    kind: scalar(fm, "type"),
    title: scalar(fm, "title"),
    status: scalar(fm, "status"),
    author: scalar(fm, "author"),
    created: scalar(fm, "created"),
    scope: seq(fm, "scope"),
    verify: seq(fm, "verify"),
    method: scalar(fm, "method"),
    rule: block(fm, "constraint"),
    criterion: block(fm, "done_criteria"),
    supersedes: scalar(fm, "supersedes"),
    amends: seq(fm, "amends"),
    coordination: j.coordination ?? null,
    blockedBy: linked(j.blocked_by),
    unblocks: linked(j.unblocks),
    body,
    activity,
  };
}

// How long ago `iso` was, from `now` (ms): now, 45m, 5h, 3d; "" when unreadable.
export function ago(iso, now) {
  const ms = now - Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  const m = Math.floor(ms / 60000);
  if (m < 1) return "now";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}h` : `${Math.floor(h / 24)}d`;
}

// The shared key every ank pane reads to follow the selection: the panel (and
// the graph, and a link in the reader) sets { id, root, ank, at } there.
export const ENTITY_KEY = "ank.entity";

// What the reader shows: the newest of the shared selection and the pane's own
// props (a notification or a split opens it on an id), by `at`; null when
// neither names an entity.
export function readerSelection(fromShared, props) {
  const own = props?.id ? { id: props.id, root: props.root ?? null, ank: props.ank ?? null, at: props.at ?? 0 } : null;
  const shared = fromShared?.id ? fromShared : null;
  if (!shared) return own;
  if (!own) return shared;
  return (own.at ?? 0) > (shared.at ?? 0) ? own : shared;
}

// Whether `sel` asks for another read than the one `loaded` answers: another
// id, or the same id asked again (a newer `at`).
export const isNewSelection = (sel, loaded) => Boolean(sel) && (sel.id !== loaded?.id || (sel.at ?? 0) !== (loaded?.at ?? 0));

// The tab the window shows: the active tab of the active space, else the tab
// of the focused pane; null when neither is known.
export function shownTab(spaces, panes) {
  const space = (Array.isArray(spaces) ? spaces : []).find((s) => s.active);
  const tab = (space?.tabs ?? []).find((t) => t.active);
  if (tab) return tab.id;
  return (Array.isArray(panes) ? panes : []).find((p) => p.focused)?.tab ?? null;
}

// The open reader of tab `tab`: a pane of mod `mod` other than the graph (the
// graph is an ank pane too, named "Graph"); any tab's when `tab` is null.
export function readerPane(panes, tab, mod = "ank") {
  return (Array.isArray(panes) ? panes : []).find((p) => p.mod === mod && !p.terminal && p.name !== "Graph" && (!tab || p.tab === tab)) ?? null;
}

const PILLS = {
  proposed: ["Proposed", "blocked"],
  accepted: ["Accepted", "done"],
  rejected: ["Rejected", "dim"],
  superseded: ["Superseded", "dim"],
  open: ["Open", "idle"],
  in_progress: ["In progress", "working"],
  claimed: ["In progress", "working"],
  done: ["Done", "done"],
  closed: ["Closed", "dim"],
};

// The status pill: its label and the theme key that colors it.
export function statusPill(status) {
  const [label, tone] = PILLS[status] ?? [status ?? "?", "dim"];
  return { label, tone };
}

// The kind as the header names it.
export const kindLabel = (kind) => (kind === "adr" ? "ADR" : kind === "spec" ? "Spec" : "Task");

// The tab the reader opens on: the Document, or the Activity when the body is empty.
export const firstTab = (view) => (view?.body ? "doc" : "log");

// Whether the reader offers Reject and Accept: a proposal, an ADR or a spec.
export const isProposal = (view) => view?.status === "proposed" && (view.kind === "adr" || view.kind === "spec");
