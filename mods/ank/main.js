// The ank panel, drawn with Herdr's own panel vocabulary (ADR-d162): the Files
// and Changes card with its 42px header, the Agents rows, and four groups.
// Everything that does not draw or call herdr lives in ./lib (ADR-5872).
import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, InputState, Input } from "gpui-base";
import { agents, shared, setShared, theme, focused, panes, spaces, terminals, exec, home, watchFolder, knownAgents, notify, pickFolder, run as command, openOverlay, closeOverlay, props } from "herdr";
import { CONTRACT } from "./lib/version.js";
import { execOptions, failure, ran } from "./lib/exec.js";
import { IncompatibleContract, statusView, openTasksView, proposedView, contextView } from "./lib/adapters.js";
import { resolveRepo, sameRepo, ankProgram, repoName, parentDir, touches, corpusChanges, GIT_ARGS, keepResolution, cachedResolution, folderKey } from "./lib/repo.js";
import { flight, takeOff, land, once } from "./lib/flight.js";
import { mapLimit } from "./lib/pool.js";
import { SHOW_LIMIT } from "./lib/graph.js";
import { READS as SECTION_READS, PROPOSED_READ, NO_PROPOSALS, queueOwed } from "./lib/sections.js";
import { installedAgents, startCommand, CLAIMABLE_READ } from "./lib/start.js";
import { acceptGate } from "./lib/accept.js";
import { panelGroups, LAPSED_TIP } from "./lib/groups.js";
import { agentFor } from "./lib/agent.js";
import { ago } from "./lib/reader.js";
import { SHARED, healthPill, lastLog, rowTip, isSelected, goCommand, heldIds, newlyHeld } from "./lib/panel.js";
import { terminalCwds, repoCandidates, pickOutcome, STORE_KEY, storeValue, storedRoot, restoredRepo } from "./lib/pick.js";
import { RECENT_FIND, recentEntities, recentFeed, feedDays } from "./lib/recent.js";
import { searchArgs, searchResults } from "./lib/search.js";
import { SNAPSHOT_KEY, storeSnapshot, restoreSnapshot } from "./lib/snapshot.js";
import { keepShow } from "./lib/showcache.js";
import { Reader, openEntity } from "./reader.js";
import { Review, Health } from "./dialogs.js";
import { Graph } from "./graph.js";
import { graphTabName } from "./lib/graph.js";
import { Notifier } from "./notifier.js";

const MOD = "ank";
const ICON = (name) => `mods/workspace-chrome/${name}.svg`;
// No constraints and no blocked_by tree: only the reads the four groups use.
// The queue's read (PROPOSED_READ) is not among them: it follows status, and
// only when status counts a queue (ADR-ff77).
const READS = [...SECTION_READS.filter((r) => r.key === "open"), CLAIMABLE_READ];
const ADAPT = { open: openTasksView, ready: contextView };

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

// A rejected exec (a timeout, a program that cannot start) is kept with its
// reason, never null: the views say what happened (lib/exec.js).
const run = (program, args, cwd) => exec(program, args, execOptions(cwd)).catch((e) => failure(program, args, e));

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
    if (p?.dialog) return void (this.dialog = new (p.dialog === "review" ? Review : Health)(this, cx));
    this.ank = p?.ank ?? ankProgram(home());
    this.cwd = undefined;
    this.folder = null; // the last focused folder inside the shown repo
    this.repo = null;
    this.state = "empty";
    this.found = null;
    this.status = null;
    this.views = {};
    this.latest = {}; // task id -> its last log entry
    this.stale = false; // what is drawn is the last known state, not yet read again
    this.restored = null; // the repo drawn from its last known state at start, until verified
    this.resolved = new Map(); // focused folders resolved to a repo this session (keepResolution)
    this.probing = new Map(); // folder -> the ank status and git run under way there
    this.searchFlight = flight(); // one ank find in flight, one more owed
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
    this.mode = "now"; // "now", or "recent" while the clock button is on
    this.feed = null; // the Recent feed, read only while Recent is open
    this.feedLoading = false;
    this.feedDirty = false;
    this.feedError = null; // why the last Recent read failed
    this.searchError = null; // why the last search failed
    this.searching = false; // the search input is shown under the header
    this.query = "";
    this.results = null;
    this.search = InputState.new({ placeholder: "Search titles, scopes, criteria" });
    this.search.on("change", (_e, cx) => {
      this.query = this.search.value();
      this.find(cx);
    });
    // Test hooks for the shots: a layout or tab.new prop opens Recent or a search.
    if (p?.view === "recent") this.mode = "recent";
    if (p?.query) {
      this.searching = true;
      this.search.set_value(p.query);
      this.query = p.query;
    }
    this.restore();
    this.follow(this.target());
    // Notifications for the repo shown and the ank repos under the open terminals.
    this.notifier = new Notifier({ cx, ank: this.ank, shown: () => this.repo });
  }

  // The graph tab goes: its folder watches are cancelled (ADR-5468).
  async close(_cx) {
    this.graph?.close();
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
    if (p?.dialog) return this.dialog.render(t);
    const cwd = this.target();
    if (cwd !== this.cwd) this.follow(cwd);
    this.notifier.sync(); // the watched set follows terminals() and the repo shown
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
  // ank status then git in a folder, as resolveRepo takes them: a folder
  // resolved to a repo this session is not asked again, and two asks of one
  // folder at once (restore and follow at start) share one run (ADR-ff77).
  probeFolder(cwd) {
    const hit = cachedResolution(this.resolved, cwd);
    if (hit) return Promise.resolve(hit);
    return once(this.probing, folderKey(cwd), async () => {
      const ank = await run(this.ank, ["status", "--json"], cwd);
      const git = ank && ank.code === 0 ? await run("git", GIT_ARGS, cwd) : null;
      keepResolution(this.resolved, cwd, { ank, git });
      return { ank, git };
    });
  }

  // Its last known state is drawn at once, watched, then verified (ADR-ff77):
  // a stored repo that is no longer one is dropped.
  restore() {
    const root = storedRoot(localStorage.getItem(STORE_KEY));
    if (!root) return;
    const last = restoreSnapshot(localStorage.getItem(SNAPSHOT_KEY), root);
    if (last && !this.repo) {
      this.repo = last.repo;
      this.restored = last.repo;
      this.state = "repo";
      this.folder = root;
      this.apply(last);
      this.watch(this.cx);
    }
    this.cx.spawn(async (cx) => {
      const { ank, git } = await this.probeFolder(root);
      const drawn = this.restored !== null && this.repo === this.restored;
      if (!ran(ank)) {
        // ank did not answer (a timeout): nothing says the repo is gone. Keep it
        // drawn and read it; a failed read says why above the rows.
        this.restored = null;
        if (drawn) await this.reload(cx);
        return;
      }
      const repo = restoredRepo({ current: drawn ? null : this.repo, root, ank, git });
      this.restored = null;
      if (repo && (!this.repo || drawn)) {
        this.folder = root;
        await this.show(repo, cx);
      } else if (!repo && drawn) {
        this.repo = null;
        this.status = null;
        this.views = {};
        this.latest = {};
        this.stale = false;
        this.state = "empty";
        this.watch(cx);
        cx.notify();
      }
    });
  }

  // Draws a last known state (restoreSnapshot), marked stale until read again.
  apply(last) {
    this.status = last.status;
    this.views = last.views;
    this.latest = last.latest;
    this.stale = true;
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
      this.feed = null;
      this.results = null;
      this.stale = false;
      this.restored = null;
      const last = restoreSnapshot(localStorage.getItem(SNAPSHOT_KEY), repo.root);
      if (last) this.apply(last);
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

  // A folder resolved this session runs neither ank status nor git again, and
  // a focus that keeps the repo shown reads nothing: its watches keep it fresh
  // (ADR-5468, ADR-ff77).
  follow(cwd) {
    this.cwd = cwd;
    this.cx.spawn(async (cx) => {
      const { ank, git } = cwd ? await this.probeFolder(cwd) : { ank: null, git: null };
      if (cwd !== this.cwd) return; // focus moved on while ank answered
      const next = resolveRepo({ cwd, last: this.repo, ank, git });
      this.state = next.state;
      this.found = next.found ?? null;
      const current = this.status && !this.stale;
      if (next.state === "repo") {
        this.folder = cwd;
        if (sameRepo(next.repo, this.repo) && current) return cx.notify();
        return this.show(next.repo, cx);
      }
      if (current && next.state === "kept") return cx.notify();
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
  // The claimed tasks' shows give In progress its last log lines; the queue is
  // read beside them, only when status counts one.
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
        // The claims the last round knew have their shows started with status;
        // only the ones status newly reports wait for it (ADR-ff77).
        const known = heldIds(this.status);
        const [out, ...rest] = await Promise.all([
          run(this.ank, ["status", "--json"], repo.root),
          ...READS.map((r) => run(this.ank, r.args, repo.root)),
          ...known.map((id) => run(this.ank, ["show", id, "--json"], repo.root)),
        ]);
        const early = rest.splice(READS.length);
        if (repo !== this.repo) continue;
        try {
          // ank status did not answer (a timeout): the last state stays drawn, marked, with why.
          this.error = ran(out) ? null : out.reason;
          if (this.error) {
            this.stale = Boolean(this.status);
            continue;
          }
          this.status = statusView(out.stdout);
          const views = {};
          READS.forEach((r, i) => {
            views[r.key] = ran(rest[i]) ? ADAPT[r.key](rest[i].stdout) : this.views[r.key];
          });
          const held = heldIds(this.status);
          const owed = queueOwed(this.status);
          const late = newlyHeld(known, this.status);
          const [proposed, ...lateShows] = await Promise.all([
            owed ? run(this.ank, PROPOSED_READ.args, repo.root) : null,
            ...late.map((id) => run(this.ank, ["show", id, "--json"], repo.root)),
          ]);
          if (repo !== this.repo) continue;
          const showOf = new Map([...known.map((id, i) => [id, early[i]]), ...late.map((id, i) => [id, lateShows[i]])]);
          const shows = held.map((id) => showOf.get(id));
          if (!owed) views.review = NO_PROPOSALS;
          else views.review = ran(proposed) ? proposedView(proposed.stdout) : this.views.review;
          this.views = views;
          const latest = {};
          held.forEach((id, i) => {
            const last = lastLog(shows[i]?.stdout);
            if (last) latest[id] = last;
            keepShow(localStorage, repo.root, id, shows[i]?.stdout); // the reader opens it at once
          });
          this.latest = latest;
          this.stale = false;
          // The notifier diffs this same round: the repo shown is read once (ADR-ff77).
          this.notifier?.feed(repo, { status: out, open: rest[READS.findIndex((r) => r.key === "open")], review: owed ? proposed : null });
          // Kept for the next time this repo is shown (ADR-ff77).
          const got = Object.fromEntries(READS.map((r, i) => [r.key, rest[i]?.stdout ?? null]));
          try {
            localStorage.setItem(SNAPSHOT_KEY, storeSnapshot(localStorage.getItem(SNAPSHOT_KEY), repo, {
              status: out?.stdout ?? null, open: got.open, ready: got.ready, review: owed ? proposed?.stdout ?? null : null, latest,
            }, Date.now()) ?? "");
          } catch {}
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
    // A corpus change reads Recent again while it is open, and the search.
    if (this.mode === "recent") this.loadRecent(cx);
    if (searchArgs(this.query)) this.find(cx);
    cx.notify();
  }

  // Recent: one ank find, then ank show on its newest entities (at most 25);
  // run only while Recent is open. A change landing meanwhile owes one more.
  loadRecent(cx) {
    if (this.feedLoading) {
      this.feedDirty = true;
      return;
    }
    this.feedLoading = true;
    this.cx.spawn(async (cx) => {
      try {
        do {
          this.feedDirty = false;
          const repo = this.repo;
          if (!repo || this.mode !== "recent") break;
          const found = await run(this.ank, RECENT_FIND.args, repo.root);
          if (repo !== this.repo) continue;
          this.feedError = ran(found) ? null : found.reason;
          if (this.feedError) continue;
          let entities;
          try {
            entities = recentEntities(found?.stdout ?? "");
          } catch (e) {
            if (!(e instanceof IncompatibleContract)) throw e;
            entities = [];
          }
          const shows = await mapLimit(entities, SHOW_LIMIT, (e) => run(this.ank, ["show", e.id, "--json"], repo.root));
          if (repo !== this.repo) continue;
          entities.forEach((e, i) => keepShow(localStorage, repo.root, e.id, shows[i]?.stdout));
          this.feed = recentFeed(entities, shows.map((s) => s?.stdout ?? null));
        } while (this.feedDirty);
      } finally {
        this.feedLoading = false;
        cx.notify();
      }
    });
  }

  // The search: ank find <query> --json, one in flight; the keystrokes typed
  // meanwhile owe one more, run for the latest query when it lands (ADR-ff77).
  find(cx) {
    if (!searchArgs(this.query)) {
      this.results = null;
      return cx.notify();
    }
    if (!this.repo) return;
    if (!takeOff(this.searchFlight)) return;
    this.cx.spawn(async (cx) => {
      try {
        do {
          const args = searchArgs(this.query);
          const repo = this.repo;
          if (!args || !repo) continue;
          const r = await run(this.ank, args, repo.root);
          if (repo !== this.repo || args[1] !== searchArgs(this.query)?.[1]) continue; // the query moved on: one more is owed
          this.searchError = ran(r) ? null : r.reason;
          if (this.searchError) {
            cx.notify();
            continue;
          }
          try {
            this.results = searchResults(r?.stdout ?? "");
          } catch (e) {
            if (!(e instanceof IncompatibleContract)) throw e;
            this.results = [];
          }
          cx.notify();
        } while (land(this.searchFlight));
      } catch (e) {
        this.searchFlight = flight(); // never stuck in flight
        throw e;
      }
    });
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
      // The last known state is drawn until a read lands: a discreet spinner says so.
      .when(this.stale, (el) => el.child(div().id("ank-stale").flex_none().tooltip("Refreshing")
        .child(svg(ICON("spinner")).size(11).text_color(t.dim).spin(900))))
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
      .child(this.iconButton(t, "ank-search", "search", this.searching, this.searching ? "Close search" : "Search", (cx) => {
        this.searching = !this.searching;
        if (this.searching) this.search.focus();
        else {
          // Closing the search clears it.
          this.search.set_value("");
          this.query = "";
          this.results = null;
        }
        cx.notify();
      }))
      .child(this.iconButton(t, "ank-recent", "clock", this.mode === "recent",
        this.mode === "recent" ? "Back to what is open" : "Recent activity", (cx) => {
          this.mode = this.mode === "recent" ? "now" : "recent";
          if (this.mode === "recent") this.loadRecent(cx);
          else this.feed = null;
          cx.notify();
        }))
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
    if (this.error && !this.status) return card.child(this.message(t, this.error));
    if (!this.status) return card.child(this.message(t, "Reading…"));
    // A read that failed (a timeout) over the last state drawn: say why, keep the rows.
    if (this.error) card.child(div().flex_none().px(14).py(6).border_b(1).border_color(t.border).text_size(11.5).text_color(t.blocked).child(this.error));
    if (this.searching) card.child(h_flex().flex_none().p(8).border_b(1).border_color(t.border)
      .child(Input.new(this.search).h(30).px(10).rounded(8).border_1().border_color(t.accent).bg(t.background)
        .text_size(12.5).text_color(t.foreground)));
    const list = searchArgs(this.query) ? this.resultRows(t) : this.mode === "recent" ? this.feedRows(t) : this.rows(t);
    return card.child(v_flex().id("ank-list").flex_1().min_h(0).px(8).pb(8).overflow_y_scrollbar().children(list));
  }

  note(t, text) {
    return div().px(8).pt(12).text_size(12).text_color(t.dim).child(text);
  }

  // The search's results: kind, title, state; a click opens the reader.
  resultRows(t) {
    if (this.searchError) return [this.note(t, this.searchError)];
    if (!this.results) return [this.note(t, "Searching…")];
    if (!this.results.length) return [this.note(t, `Nothing matches “${this.query.trim()}”.`)];
    return [div().px(8).pt(8).h(30).flex_none().flex().items_center().text_size(11).font_medium().text_color(t.dim)
      .child(`${this.results.length} found`),
    ...this.results.map((r) => {
      const glyph = div().px(3).h(14).rounded(3).bg(t.raised).text_size(9).font_bold().text_color(t.muted)
        .flex().items_center().child(r.letter);
      return this.baseRow("f", r, glyph, t.foreground, t)
        .child(div().flex_none().text_size(11).text_color(t.dim).child(r.state));
    })];
  }

  // Recent: the feed by day; a filled dot for a log entry, a ring for
  // machinery; who, the entity's title, the message and its age.
  feedRows(t) {
    if (this.feedError && !this.feed) return [this.note(t, this.feedError)];
    if (!this.feed) return [this.note(t, "Reading the history…")];
    if (!this.feed.length) return [this.note(t, "Nothing happened yet.")];
    const now = Date.now();
    const out = [];
    let n = 0;
    for (const day of feedDays(this.feed, now)) {
      out.push(div().px(8).pt(8).h(30).flex_none().flex().items_center().text_size(11).font_medium().text_color(t.dim).child(day.label));
      for (const e of day.entries) {
        const dot = div().size(7).rounded(4)
          .when(e.human, (el) => el.bg(t.accent))
          .when(!e.human, (el) => el.border(1.5).border_color(t.dim));
        out.push(h_flex().id(`ank-feed-${n++}`).px(8).py(5).flex_none().rounded(8).gap(9).items_start().cursor_pointer()
          .hover((el) => el.bg(t.hover))
          .on_click(() => openEntity(e.entity.id, this.repo?.root, this.ank))
          .tooltip(rowTip(e.entity))
          .child(h_flex().w(14).h(18).flex_none().items_center().justify_center().child(dot))
          .child(v_flex().flex_1().min_w(0)
            .child(h_flex().gap(6).min_w(0).text_size(11.5)
              .child(div().flex_none().font_medium().text_color(t.foreground).child(e.who ?? "?"))
              .child(div().flex_1().min_w(0).truncate().text_color(t.dim).child(e.entity.title ?? e.entity.id)))
            .child(div().text_size(12.5).text_color(e.human ? t.foreground : t.muted).child(e.message)))
          .child(div().flex_none().text_size(11).text_color(t.dim).child(ago(e.timestamp, now))));
      }
    }
    return out;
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
  // A lapsed claim's holder is drawn dimmer, its tooltip saying so.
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
        .child(r.lapsed
          ? div().id(`ank-lapsed-${r.id}`).flex_none().max_w(110).truncate().text_size(11).text_color(t.dim + "88")
            .tooltip(LAPSED_TIP).child(r.holder ?? "")
          : div().flex_none().max_w(110).truncate().text_size(11).text_color(t.dim).child(r.holder ?? ""))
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
