// The agent working on a task, found in herdr's agents(), panes(), spaces()
// and terminals() (shapes from herdr's gpui-kit.d.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { agentFor } from "../mods/ank/lib/agent.js";

const ID = "TASK-1ede51c2fb5b";
const program = (name) => ({ key: name.toLowerCase(), name, icon: null, tint: false, tile: null, color: null, shell: false, agent: true });

const space = (tabs) => ({ id: "s1", index: 1, name: "ank-herdr", named: false, folder: "", machine: null, branch: null, active: true, status: null, tabs });
const tab = (id, name) => ({ id, index: 1, name, named: true, active: false, status: null, panes: 1, zoomed: false, settled: false });
const agent = (over) => ({
  address: "t1",
  pane: "p1",
  space: "s1",
  space_name: "ank-herdr",
  tab: "tab1",
  tab_index: 1,
  tab_name: "1",
  status: "working",
  app: "claude-code",
  program: program("Claude Code"),
  title: "claude",
  pane_name: null,
  ...over,
});
const pane = (over) => ({ pane: "p9", terminal: "t9", tab: "tab9", title: "sh", name: null, cwd: "/r", branch: null, status: null, app: null, program: program("zsh"), focused: false, zoomed: false, ...over });
const term = (over) => ({ address: "t7", argv: ["claude"], name: null, labels: {}, state: "live", program: program("Claude Code"), ...over });

const world = (over = {}) => ({ agents: [], panes: [], spaces: [], terminals: [], ...over });

test("agent: none when nothing names the task", () => {
  assert.equal(agentFor(ID, world({ agents: [agent()], panes: [pane()], spaces: [space([tab("tab1", "1")])], terminals: [term()] })), null);
});

test("agent: an agent in the tab the start action named after the task", () => {
  const w = world({ agents: [agent({ pane: "p2", tab: "tabA" })], spaces: [space([tab("tabA", ID)])] });
  assert.deepEqual(agentFor(ID, w), { pane: "p2", name: "Claude Code" });
});

test("agent: an agent whose own tab_name is the task, without spaces()", () => {
  assert.deepEqual(agentFor(ID, world({ agents: [agent({ pane: "p3", tab_name: ID })] })), { pane: "p3", name: "Claude Code" });
});

test("agent: an agent whose pane is named after the task", () => {
  assert.deepEqual(agentFor(ID, world({ agents: [agent({ pane: "p4", pane_name: ID })] })), { pane: "p4", name: "Claude Code" });
});

test("agent: a terminal pane in a tab named after the task, though no agent reports", () => {
  const w = world({ panes: [pane({ pane: "p5", tab: "tabB" })], spaces: [space([tab("tabB", ID)])] });
  assert.deepEqual(agentFor(ID, w), { pane: "p5", name: "zsh" });
});

test("agent: a terminal pane named after the task", () => {
  assert.deepEqual(agentFor(ID, world({ panes: [pane({ pane: "p6", name: ID })] })), { pane: "p6", name: "zsh" });
});

test("agent: a mod pane named after the task is not an agent", () => {
  const modPane = { pane: "p8", terminal: null, mod: "ank", tab: "tabC", title: "ank", name: ID, focused: false, zoomed: false };
  assert.equal(agentFor(ID, world({ panes: [modPane], spaces: [space([tab("tabC", ID)])] })), null);
});

test("agent: a live core terminal whose argv names the task", () => {
  const w = world({ terminals: [term({ address: "t10", argv: ["claude", `Run ank claim ${ID}`] })] });
  assert.deepEqual(agentFor(ID, w), { terminal: "t10", name: "Claude Code" });
});

test("agent: a live core terminal whose name or labels name the task", () => {
  assert.deepEqual(agentFor(ID, world({ terminals: [term({ address: "t11", name: ID })] })), { terminal: "t11", name: ID });
  assert.deepEqual(agentFor(ID, world({ terminals: [term({ address: "t12", labels: { task: ID } })] })), { terminal: "t12", name: "Claude Code" });
  assert.deepEqual(agentFor(ID, world({ terminals: [term({ address: "t13", labels: [`ank:${ID}`] })] })), { terminal: "t13", name: "Claude Code" });
});

test("agent: a terminal that is not live, or names another task, is not the agent", () => {
  const w = world({ terminals: [term({ address: "t14", argv: [ID], state: "exited" }), term({ address: "t15", argv: ["TASK-028c74e9e62f"] })] });
  assert.equal(agentFor(ID, w), null);
});

test("agent: an agent pane wins over a core terminal naming the task", () => {
  const w = world({ agents: [agent({ pane: "p20", pane_name: ID })], terminals: [term({ address: "t20", argv: [ID] })] });
  assert.deepEqual(agentFor(ID, w), { pane: "p20", name: "Claude Code" });
});

test("agent: no id, no agent", () => {
  assert.equal(agentFor(null, world({ agents: [agent({ pane_name: null })] })), null);
});
