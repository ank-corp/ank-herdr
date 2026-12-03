// The terminal working on a task, for the panel's "go to agent" button. Pure:
// no herdr, gpui-kit or gpui-base import (ADR-5872); main.js hands in what
// herdr's agents(), panes(), spaces() and terminals() return.

const list = (v) => (Array.isArray(v) ? v : []);

// Whether a string, or any string inside an array or object, mentions `id`.
function mentions(value, id) {
  if (typeof value === "string") return value.includes(id);
  if (Array.isArray(value)) return value.some((v) => mentions(v, id));
  if (value && typeof value === "object") return Object.values(value).some((v) => mentions(v, id));
  return false;
}

// Task `id`'s agent, first found of:
//   an agent in the tab named after the id (start names it so), or in a pane named after it
//   a terminal pane in a tab named after the id, or itself named after it
//   a live core terminal whose argv, name or labels name the id
// as { pane, name } for the first two, { terminal, name } for the last; null when none.
export function agentFor(id, { agents, panes, spaces, terminals } = {}) {
  if (typeof id !== "string" || id === "") return null;
  const tabNames = new Map(list(spaces).flatMap((s) => list(s?.tabs)).map((t) => [t.id, t.name]));
  const namedTab = (tab) => tabNames.get(tab) === id;

  const agent = list(agents).find((a) => namedTab(a.tab) || a.tab_name === id || a.pane_name === id);
  if (agent) return { pane: agent.pane, name: agent.program?.name ?? agent.app ?? "agent" };

  const pane = list(panes).find((p) => p.terminal && (namedTab(p.tab) || p.name === id));
  if (pane) return { pane: pane.pane, name: pane.program?.name ?? "terminal" };

  const term = list(terminals).find((t) => t.state === "live" && (mentions(t.argv, id) || mentions(t.name, id) || mentions(t.labels, id)));
  if (term) return { terminal: term.address, name: term.name ?? term.program?.name ?? "terminal" };
  return null;
}
