// The ank panel, drawn with Herdr's own panel vocabulary (ADR-d162): the Files
// and Changes card with its 42px header, the Agents rows, and four groups.
// Everything that does not draw or call herdr lives in ./lib (ADR-5872).
import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { agents, shared, setShared, theme, focused, panes, spaces, terminals, exec, home, watchFolder, knownAgents, notify, pickFolder, run as command, openOverlay, closeOverlay, props } from "herdr";
import { CONTRACT } from "./lib/version.js";
import { IncompatibleContract, statusView, openTasksView, reviewView, contextView } from "./lib/adapters.js";
import { resolveRepo, sameRepo, ankProgram, repoName, parentDir, touches, corpusChanges, GIT_ARGS } from "./lib/repo.js";
import { READS as SECTION_READS } from "./lib/sections.js";
import { installedAgents, startCommand, CLAIMABLE_READ } from "./lib/start.js";
import { acceptGate } from "./lib/accept.js";
import { panelGroups } from "./lib/groups.js";
import { agentFor } from "./lib/agent.js";
import { ago } from "./lib/reader.js";
import { SHARED, healthPill, lastLog, rowTip, isSelected, goCommand, heldIds } from "./lib/panel.js";
import { terminalCwds, repoCandidates, pickOutcome, STORE_KEY, storeValue, storedRoot, restoredRepo } from "./lib/pick.js";
import { Reader, openEntity } from "./reader.js";
import { Graph } from "./graph.js";
import { graphTabName } from "./lib/graph.js";

const MOD = "ank";
const ICON = (name) => `mods/workspace-chrome/${name}.svg`;
// No constraints and no blocked_by tree: only the reads the four groups use.
const READS = [...SECTION_READS.filter((r) => r.key === "open" || r.key === "review"), CLAIMABLE_READ];
const ADAPT = { open: openTasksView, review: reviewView, ready: contextView };

// The focused terminal's folder, or null when it is a mod pane or on another
// machine (watchFolder watches this machine only).
function focusedCwd() {
  const f = focused();
  if (!f) return null;
  const pane = f.pane ? panes().find((p) => p.pane === f.pane) : null;
  const remote = f.pane === null ? f.terminal?.includes("/") : spaces().find((s) => s.active)?.machine;
  if (remote) return null;
  return pane?.cwd || f.cwd || null;
}

const run = (program, args, cwd) => exec(program, args, { cwd }).catch(() => null);

// Refreshes only on a change of focused folder and on watchFolder events on the
// repo's .ank/ and refs/ank (ADR-5468): no cx.timer, no sleep, no poll.
export default class Ank extends View {
  init(_props, cx) {
    this.cx = cx;
    // One mod, several views, routed on props: a reader pane, the graph tab, the agent picker popup, a dialog, the panel.
    if (props()?.reader) return void (this.reader = new Reader(this, cx));
    if (props()?.graph) return void (this.graph = new Graph(this, cx));
    const p = props();
    if (p?.start) return this.initPicker(cx);
    if (p?.dialog) return;
    this.ank = p?.ank ?? ankProgram(home());
    this.cwd = undefined;
    this.folder = null; // the last focused folder inside the shown repo
    this.repo = null;
    this.state = "empty";
    this.found = null;
    this.status = null;
    this.views = {};
    this.latest = {}; // task id -> its last log entry
    this.error = null;
    this.watches = [];
    this.loading = false;
    this.dirty = false;
    this.blockedOpen = false;
    this.hovered = null;
    this.choosing = false; // the header's repository chooser is open
    this.candidates = null; // repos under the open terminals, null while probed
    this.probed = null; // the terminal cwds the candidates were read from
    this.chooseError = null;
    this.restore();
    this.follow(this.target());
  }

  // The folder to show: props.root pins a repo, else the focused terminal's (ADR-2df9).
  target() {
    return props()?.root ?? focusedCwd();
  }

  // Herdr re-renders mods when focus moves; a new folder starts a resolution.
  render(_cx) {
    const t = theme();
    const p = props();
    if (this.reader) return this.reader.render(t);
    if (this.graph) return this.graph.render(t);
    if (p?.start) return this.drawPicker(t);
    if (p?.dialog) return this.drawDialog(t);
    const cwd = this.target();
    if (cwd !== this.cwd) this.follow(cwd);
    return this.draw(t);
  }

  // ---- the agent picker: a popup copy of this mod ----

  initPicker(cx) {
    this.agents = null;
    this.pickError = null;
    cx.spawn(async (cx) => {
      try {
        this.agents = installedAgents(await knownAgents());
      } catch (e) {
        this.pickError = `knownAgents failed: ${e?.message ?? e}`;
      }
      cx.notify();
    });
  }

  // Opens the agent's tab in the repo root; the agent claims the task itself
  // (ADR-c5e7): no ank command runs here.
  drawPicker(t) {
    const { start: id, root, title } = props();
    const box = v_flex().w_full().p(5).bg(t.popover).text_size(12.8)
      .child(div().px(8).pt(4).pb(6).text_size(11).text_color(t.dim).truncate().child(`Start an agent on ${title ?? id}`));
    const note = (s) => box.child(div().px(8).py(6).text_color(t.dim).child(s));
    if (this.pickError) return note(this.pickError);
    if (!this.agents) return note("Looking for agents…");
    if (this.agents.length === 0) return note("No installed agent.");
    return box.children(this.agents.map((a) => h_flex()
      .id(`agent-${a.key}`).h(31).px(8).gap(9).rounded(7).items_center().cursor_pointer()
      .text_color(t.foreground).hover((el) => el.bg(t.hover))
      .on_click(() => {
        closeOverlay(props().overlay);
        try {
          const { name, args } = startCommand({ root, agent: a, id });
          command(name, args);
        } catch (e) {
          notify({ title: `Could not start ${id}`, body: String(e?.message ?? e), level: "error" });
        }
      })
      .child(div().flex_1().truncate().child(a.name ?? a.key))));
  }

  // The review and health dialogs are TASK-c198's; until they land, the overlay says what it is for.
  drawDialog(t) {
    const p = props();
    const what = p.dialog === "review" ? (p.title ?? p.id ?? "") : "Corpus health";
    return v_flex().size_full().p(14).gap(6).bg(t.popover).text_size(12.8)
      .child(div().font_semibold().text_color(t.foreground).truncate().child(what))
      .child(div().text_color(t.dim).child("This dialog is not drawn yet."));
  }

  openPicker(r) {
    openOverlay({ mod: MOD, kind: "popup", at: "pointer", width: 240, height: 180, props: { start: r.id, title: r.title, root: this.repo?.root } });
  }

  openReview(r) {
    openOverlay({ mod: MOD, kind: "dialog", width: 560, height: 460,
      props: { dialog: "review", id: r.id, title: r.title, kind: r.kind, root: this.repo?.root, ank: this.ank, gate: acceptGate(this.status) } });
  }

  openHealth(pill) {
    openOverlay({ mod: MOD, kind: "dialog", width: 440, height: 220,
      props: { dialog: "health", faults: pill.faults, signals: pill.signals, root: this.repo?.root, repo: repoName(this.repo?.root ?? "") } });
  }

  // ---- data ----

  // The repo stored by the last run, re-read through ank; focus that has found
  // a repo meanwhile wins (ADR-2df9).
  restore() {
    const root = storedRoot(localStorage.getItem(STORE_KEY));
    if (!root) return;
    this.cx.spawn(async (cx) => {
      const ank = await run(this.ank, ["status", "--json"], root);
      const git = ank && ank.code === 0 ? await run("git", GIT_ARGS, root) : null;
      const repo = restoredRepo({ current: this.repo, root, ank, git });
      if (repo && !this.repo) {
        this.folder = root;
        await this.show(repo, cx);
      }
    });
  }

  // Shows `repo`, rewatches and stores it when it is another one, and reloads.
  async show(repo, cx) {
    this.state = "repo";
    this.found = null;
    if (!sameRepo(repo, this.repo)) {
      this.repo = repo;
      this.status = null;
      this.views = {};
      this.latest = {};
      this.watch(cx);
      localStorage.setItem(STORE_KEY, storeValue(repo));
    }
    await this.reload(cx);
  }

  // The chooser is drawn: probe the ank repos under the open terminals' cwds,
  // again whenever that set of folders changes (render runs on terminals()).
  probe() {
    const cwds = terminalCwds(terminals());
    const probed = cwds.join("|");
    if (probed === this.probed) return;
    this.probed = probed;
    this.candidates = null;
    this.cx.spawn(async (cx) => {
      const probes = await Promise.all(cwds.map(async (cwd) => {
        const ank = await run(this.ank, ["status", "--json"], cwd);
        const git = ank && ank.code === 0 ? await run("git", GIT_ARGS, cwd) : null;
        return { cwd, ank, git };
      }));
      if (probed === this.probed) this.candidates = repoCandidates(probes, this.repo);
      cx.notify();
    });
  }

  // A candidate's root, or (root null) the folder the system picker answers.
  choose(root, cx) {
    this.chooseError = null;
    cx.notify();
    this.cx.spawn(async (cx) => {
      let folder;
      try {
        folder = root ?? (await pickFolder({ prompt: "Show in ank" }));
      } catch (e) {
        this.chooseError = `pickFolder failed: ${e?.message ?? e}`;
        return cx.notify();
      }
      const ank = folder ? await run(this.ank, ["status", "--json"], folder) : null;
      const git = ank && ank.code === 0 ? await run("git", GIT_ARGS, folder) : null;
      const out = pickOutcome({ folder, ank, git });
      if (out.cancelled) return cx.notify();
      if (out.error) {
        this.chooseError = out.error;
        return cx.notify();
      }
      this.choosing = false;
      this.probed = null;
      this.folder = folder;
      await this.show(out.repo, cx);
    });
  }

  follow(cwd) {
    this.cwd = cwd;
    this.cx.spawn(async (cx) => {
      const ank = cwd ? await run(this.ank, ["status", "--json"], cwd) : null;
      const git = ank && ank.code === 0 ? await run("git", GIT_ARGS, cwd) : null;
      if (cwd !== this.cwd) return; // focus moved on while ank answered
      const next = resolveRepo({ cwd, last: this.repo, ank, git });
      this.state = next.state;
      this.found = next.found ?? null;
      if (next.state === "repo") {
        this.folder = cwd;
        return this.show(next.repo, cx);
      }
      await this.reload(cx);
    });
  }

  // One loop per watched folder. A folder that does not exist yet (refs/ank
  // before the first claim or ratification) rejects the watch: its parent is
  // watched instead, its batches filtered to that folder, until it exists.
  watch(cx) {
    for (const w of this.watches) w.cancel();
    this.watches = [];
    const repo = this.repo;
    if (!repo) return;
    const wait = async (dir) => {
      const pending = watchFolder(dir);
      this.watches.push(pending);
      try {
        return await pending;
      } finally {
        this.watches = this.watches.filter((w) => w !== pending);
      }
    };
    for (const dir of repo.watch) {
      cx.spawn(async (cx) => {
        while (this.repo === repo) {
          let paths;
          try {
            paths = await wait(dir);
          } catch {
            try {
              paths = await wait(parentDir(dir));
            } catch {
              return; // neither the folder nor its parent can be watched
            }
            if (!touches(paths, dir)) continue;
          }
          if (this.repo === repo && corpusChanges(paths).length) await this.reload(cx);
        }
      });
    }
  }

  // One round of ank reads at a time; events that land meanwhile owe one more.
  // The claimed tasks' shows give In progress its last log lines.
  async reload(cx) {
    if (this.loading) {
      this.dirty = true;
      return;
    }
    this.loading = true;
    try {
      do {
        this.dirty = false;
        const repo = this.repo;
        if (!repo) break;
        const [out, ...rest] = await Promise.all([
          run(this.ank, ["status", "--json"], repo.root),
          ...READS.map((r) => run(this.ank, r.args, repo.root)),
        ]);
        if (repo !== this.repo) continue;
        try {
          this.status = out ? statusView(out.stdout) : null;
          this.error = out ? null : `${this.ank} could not be started`;
          const views = {};
          READS.forEach((r, i) => {
            if (rest[i]) views[r.key] = ADAPT[r.key](rest[i].stdout);
          });
          this.views = views;
          const held = heldIds(this.status);
          const shows = await Promise.all(held.map((id) => run(this.ank, ["show", id, "--json"], repo.root)));
          if (repo !== this.repo) continue;
          const latest = {};
          held.forEach((id, i) => {
            const last = lastLog(shows[i]?.stdout);
            if (last) latest[id] = last;
          });
          this.latest = latest;
          if (this.status && this.state === "incompatible") this.state = "repo";
        } catch (e) {
          if (!(e instanceof IncompatibleContract)) throw e;
          this.state = "incompatible";
          this.found = e.found;
        }
      } while (this.dirty);
    } finally {
      this.loading = false;
    }
    cx.notify();
  }

  // ---- drawing, in the vocabulary of Files / Changes / Agents ----

  card(t) {
    return v_flex().id("ank").size_full().min_h(0).rounded(10).overflow_hidden().bg(t.background)
      .border_1().border_color(t.border).text_color(t.foreground).text_size(13);
  }

  iconButton(t, id, icon, on, tip, onClick) {
    return div().id(id).flex_none().p(3).rounded(5).cursor_pointer().text_color(on ? t.foreground : t.dim)
      .when(on, (el) => el.bg(t.selected)).hover((el) => el.bg(t.hover).text_color(t.foreground))
      .tooltip(tip).on_click((_e, cx) => onClick(cx)).child(svg(ICON(icon)).size(14));
  }

  header(t) {
    const pill = healthPill(this.status);
    return h_flex().h(42).flex_none().px(14).gap(8).items_center().border_b(1).border_color(t.border)
      .child(div().font_semibold().child("ank"))
      .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(t.dim).child(this.repo ? repoName(this.repo.root) : ""))
      .when(Boolean(pill), (el) => el.child(div().id("ank-health").flex_none().px(5).py(1).rounded(4).border_1().cursor_pointer()
        .border_color(pill.faults ? t.blocked + "66" : t.border).text_size(10).text_color(pill.faults ? t.blocked : t.muted)
        .hover((s) => s.bg(t.hover)).tooltip("Corpus health")
        .on_click(() => this.openHealth(pill))
        .child(pill.label)))
      // The graph opens as a tab of its own, left of Search.
      .child(div().id("ank-graph-open").flex_none().p(3).rounded(5).cursor_pointer().text_color(t.dim)
        .hover((el) => el.bg(t.hover).text_color(t.foreground)).tooltip("Graph of tasks and decisions")
        .on_click(() => this.repo && command("tab.new", { name: graphTabName(this.repo.root), mod: MOD, props: { graph: true, root: this.repo.root, ank: this.ank } }))
        .child(svg("mods/ank/graph.svg").size(14)))
      // Search and Recent draw here; their views land with TASK-1327.
      .child(this.iconButton(t, "ank-search", "search", false, "Search", () => {}))
      .child(this.iconButton(t, "ank-recent", "clock", false, "Recent activity", () => {}))
      .child(this.iconButton(t, "ank-repo", this.choosing ? "x" : "folder", this.choosing,
        this.choosing ? "Close" : "Show another repository", (cx) => {
          this.choosing = !this.choosing;
          this.chooseError = null;
          this.probed = null;
          cx.notify();
        }));
  }

  // The repos under the open terminals, then the system folder picker.
  chooser(t) {
    this.probe();
    const row = (id, onClick, children) => h_flex().id(id).h(30).px(8).gap(9).flex_none().items_center().rounded(8)
      .cursor_pointer().hover((el) => el.bg(t.hover)).on_click(onClick).children(children);
    const rows = [div().px(8).pt(8).pb(2).text_size(11).font_medium().text_color(t.dim).child("Repositories in your terminals")];
    if (!this.candidates) rows.push(div().px(8).py(6).text_size(12).text_color(t.dim).child("Looking…"));
    else if (this.candidates.length === 0) rows.push(div().px(8).py(6).text_size(12).text_color(t.dim).child("None besides this one."));
    else for (const c of this.candidates) {
      rows.push(row(`ank-cand-${c.root}`, (_e, cx) => this.choose(c.root, cx), [
        svg(ICON("git-branch")).size(14).flex_none().text_color(t.muted),
        div().flex_none().child(c.name),
        div().flex_1().min_w(0).truncate().text_size(11).text_color(t.dim).child(c.root),
      ]));
    }
    rows.push(row("ank-open-folder", (_e, cx) => this.choose(null, cx), [
      svg(ICON("folder-plus")).size(14).flex_none().text_color(t.muted),
      div().flex_1().text_color(t.muted).child("Open folder…"),
    ]));
    if (this.chooseError) rows.push(div().px(8).py(4).text_size(11).text_color(t.blocked).child(this.chooseError));
    return v_flex().flex_none().p(6).border_b(1).border_color(t.border).children(rows);
  }

  message(t, text) {
    return div().p(14).text_size(12).text_color(t.dim).child(text);
  }

  draw(t) {
    const card = this.card(t).child(this.header(t));
    if (this.state === "incompatible") {
      return card.child(this.message(t, `ank speaks contract ${this.found ?? "none"}; this panel reads contract ${CONTRACT}.`));
    }
    if (this.choosing || !this.repo) card.child(this.chooser(t));
    if (!this.repo) return card.child(this.message(t, "Focus a terminal inside an ank repository, or pick one above."));
    if (this.error) return card.child(this.message(t, this.error));
    if (!this.status) return card.child(this.message(t, "Reading…"));
    return card.child(v_flex().id("ank-list").flex_1().min_h(0).px(8).pb(8).overflow_y_scrollbar().children(this.rows(t)));
  }

  rows(t) {
    const [needs, working, ready, blocked] = panelGroups({ status: this.status, ...this.views });
    const out = [];
    const group = (key, label, color, n, foldable = false, open = true) => h_flex().id(`ank-g-${key}`).px(8).pt(8).h(30).flex_none()
      .gap(6).items_center().text_size(11).font_medium()
      .when(foldable, (el) => el.cursor_pointer().hover((s) => s.text_color(t.foreground)).on_click((_e, cx) => {
        this.blockedOpen = !this.blockedOpen;
        cx.notify();
      }))
      .child(div().text_color(color).child(label))
      .child(div().text_color(t.dim).child(String(n)))
      .child(div().flex_1())
      .when(foldable, (el) => el.child(svg(ICON(open ? "chevron-down" : "chevron-right")).size(11).flex_none().text_color(t.dim)));

    if (needs.rows.length) {
      out.push(group("needs", needs.title, t.blocked, needs.rows.length));
      for (const r of needs.rows) out.push(this.queueRow(r, t));
    }
    if (working.rows.length) {
      out.push(group("working", working.title, t.working, working.rows.length));
      for (const r of working.rows) out.push(this.workingRow(r, t));
    }
    if (ready.rows.length) {
      out.push(group("ready", ready.title, t.dim, ready.rows.length));
      for (const r of ready.rows) out.push(this.readyRow(r, t));
    }
    if (blocked.rows.length) {
      out.push(group("blocked", blocked.title, t.dim, blocked.rows.length, true, this.blockedOpen));
      if (this.blockedOpen) for (const r of blocked.rows) out.push(this.blockedRow(r, t));
    }
    if (!out.length) out.push(div().px(8).pt(14).text_size(12).text_color(t.dim).child("Nothing open. ank is quiet here."));
    return out;
  }

  selected(id) {
    return isSelected(shared(SHARED), id, this.repo?.root);
  }

  // One Agents row: glyph, title (the id in the tooltip), then what sits on the right.
  baseRow(key, r, glyph, titleColor, t, onClick = () => openEntity(r.id, this.repo?.root, this.ank)) {
    return h_flex().id(`ank-${key}-${r.id}`).px(8).h(30).flex_none().rounded(8).items_center().gap(9).cursor_pointer()
      .when(this.selected(r.id), (el) => el.bg(t.selected))
      .hover((el) => el.bg(t.hover))
      .on_click(onClick)
      .on_hover((on, cx) => {
        if (on) this.hovered = r.id;
        else if (this.hovered === r.id) this.hovered = null;
        cx.notify();
      })
      .tooltip(rowTip(r))
      .child(h_flex().w(14).flex_none().items_center().justify_center().child(glyph))
      .child(div().flex_1().min_w(0).truncate().text_color(titleColor).child(r.title ?? r.id));
  }

  // Needs you: a proposed ADR or spec; the click opens the review dialog.
  queueRow(r, t) {
    const glyph = div().px(3).h(14).rounded(3).bg(t.blocked + "26").text_size(9).font_bold().text_color(t.blocked)
      .flex().items_center().child(r.kind === "spec" ? "S" : "A");
    return this.baseRow("q", r, glyph, t.foreground, t, () => this.openReview(r))
      .when(this.hovered === r.id, (el) => el.child(svg(ICON("chevron-right")).size(12).flex_none().text_color(t.dim)));
  }

  // In progress: the title and the agent's last log line in one block, one hover, one selection.
  workingRow(r, t) {
    const glyph = svg(ICON("spinner")).size(12).flex_none().text_color(t.working).spin(900);
    const last = this.latest[r.id];
    const agent = agentFor(r.id, { agents: agents(), panes: panes(), spaces: spaces(), terminals: terminals() });
    const go = goCommand(agent);
    const button = go && div().id(`ank-go-${r.id}`).flex_none().p(2).rounded(4).text_color(t.dim).cursor_pointer()
      .hover((s) => s.bg(t.hover).text_color(t.foreground)).tooltip(`Go to ${agent.name}`)
      .on_click((_e, cx) => {
        cx.stop_propagation();
        command(go.name, go.args);
      })
      .child(svg(ICON("terminal")).size(13));
    return v_flex().id(`ank-w-${r.id}`).flex_none().px(8).py(6).gap(3).rounded(8).cursor_pointer()
      .when(this.selected(r.id), (el) => el.bg(t.selected)).hover((el) => el.bg(t.hover))
      .on_click(() => openEntity(r.id, this.repo?.root, this.ank))
      .tooltip(rowTip(r))
      .child(h_flex().h(18).gap(9).items_center().min_w(0)
        .child(h_flex().w(14).flex_none().items_center().justify_center().child(glyph))
        .child(div().flex_1().min_w(0).truncate().text_color(t.foreground).child(r.title ?? r.id))
        .child(div().flex_none().max_w(110).truncate().text_size(11).text_color(t.dim).child(r.holder ?? ""))
        .when(Boolean(button), (el) => el.child(button)))
      .when(Boolean(last), (el) => el.child(h_flex().pl(23).gap(6).text_size(11.5).min_w(0)
        .child(div().flex_1().min_w(0).truncate().text_color(t.muted).child(last.message))
        .child(div().flex_none().text_color(t.dim).child(ago(last.timestamp, Date.now())))));
  }

  // Ready: a ring; on hover, a terminal icon opens the agent picker as a popup.
  readyRow(r, t) {
    const glyph = div().size(7).rounded(4).border(1.5).border_color(t.idle ?? t.dim);
    return this.baseRow("r", r, glyph, t.foreground, t)
      .when(this.hovered === r.id, (el) => el.child(div().id(`ank-start-${r.id}`).flex_none().p(2).rounded(4).text_color(t.dim).cursor_pointer()
        .hover((s) => s.bg(t.hover).text_color(t.foreground)).tooltip("Start an agent on it")
        .on_click((_e, cx) => {
          cx.stop_propagation();
          this.openPicker(r);
        })
        .child(svg(ICON("terminal")).size(13))));
  }

  blockedRow(r, t) {
    const glyph = div().size(7).rounded(4).border(1.5).border_color(t.dim + "88");
    return this.baseRow("b", r, glyph, t.muted, t);
  }
}
