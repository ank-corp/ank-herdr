// The ank graph, a tab of its own (tab.new {mod: "ank", props: {graph}}), in
// three views: Flow (decisions, then tasks in columns by blocked_by depth),
// Board (columns by state) and Map (bubbles placed by a force layout, scopes as
// hubs). Search and filters apply to all three. Each view is a free canvas:
// drag or scroll to pan, Ctrl or Shift + wheel (or a pinch) to zoom, Fit to see
// everything again. The model is lib/graph.js (ADR-5872); this file only draws
// and calls herdr.
import { div, svg, PathBuilder } from "gpui-kit";
import { v_flex, h_flex, InputState, Input } from "gpui-base";
import { exec, props, watchFolder, run as command, panes, spaces } from "herdr";
import { execOptions, failure, ran } from "./lib/exec.js";
import { openEntity } from "./reader.js";
import { ago } from "./lib/reader.js";
import { corpusChanges, repoName, parentDir, touches, GIT_ARGS } from "./lib/repo.js";
import {
  VIEW_KEY, VIEWS, KINDS, STATES, DEFAULT_STATES, W, H, PAD, MAP_ITERATIONS,
  storedView, graphEntities, graphEdges, graphNode, short, visible, matches, filtering, scopesOf, countBy, relations,
  lightSet, flowLayout, boardColumns, boardSize, zoomAt, fitCamera, wheelZoom, isDrag, mapKey, forceSeed, forceStep,
  forceDone, statusChip, kindTone, kindLetter, cardLine, logCount, selectionLine, filterCount, graphTabName, graphWatch,
  SHOW_LIMIT, rowSig, logIds, baseNode, keptNode, refreshPlan,
} from "./lib/graph.js";
import { mapLimit } from "./lib/pool.js";
import { keepShow } from "./lib/showcache.js";

const MOD = "ank";
const ICON = (name) => `mods/workspace-chrome/${name}.svg`;
const OWN = (name) => `mods/ank/${name}.svg`;

function readView() {
  try { return storedView(localStorage.getItem(VIEW_KEY)); } catch { return null; }
}

export class Graph {
  constructor(view, cx) {
    this.view = view;
    this.nodes = null;
    this.error = null;
    this.hovered = null;
    // props().view and props().select open a view and a selection: no click
    // reaches a mod from outside, so the shots of the three views need them.
    this.selected = props()?.select ?? null;
    this.scope = null;
    this.mode = storedView(props()?.view) ?? readView() ?? "flow";
    this.cams = Object.fromEntries(VIEWS.map(([k]) => [k, { x: 0, y: 0, z: 1 }]));
    this.size = {}; // unscaled content size per view, for Fit
    this.port = null; // the viewport's bounds, as the last pointer event saw them
    this.drag = null;
    this.dragged = false;
    this.mapCache = null;
    this.laying = null;
    this.layoutGen = 0; // bumped when the shows of a load have landed: the Map lays out again
    this.details = new Map(); // id -> { sig, node, shown }: the last show of each entity
    this.logs = null; // the LOG ids the last find listed
    this.named = false;
    this.kinds = new Set(KINDS.map(([k]) => k));
    this.states = new Set(DEFAULT_STATES);
    this.query = "";
    this.search = InputState.new({ placeholder: "Search titles, ids, scopes, logs" });
    this.search.on("change", (_e, cx) => { this.query = this.search.value(); cx.notify(); });
    this.watches = []; // the pending watchFolder calls, cancelled by close()
    this.closed = false;
    this.loading = false;
    this.dirty = false;
    this.load(cx);
    this.watch(cx);
  }

  // The folders the panel watches for this repo (graphWatch): .ank and refs/ank
  // under the common git dir, so a claim, a release or a done taken in a
  // terminal redraws the graph, with no timer (ADR-5468).
  watch(cx) {
    const { root, ank } = props();
    const run = (program, args) => exec(program, args, execOptions(root)).catch((e) => failure(program, args, e));
    cx.spawn(async (cx) => {
      const status = await run(ank, ["status", "--json"]);
      const git = status && status.code === 0 ? await run("git", GIT_ARGS) : null;
      if (this.closed) return;
      for (const dir of graphWatch({ root, ank: status, git })) cx.spawn((cx) => this.follow(dir, cx));
    });
  }

  // One loop per folder. A folder that does not exist yet (refs/ank before the
  // first claim) rejects the watch: its parent is watched instead, its batches
  // filtered to that folder. Every ank read rewrites .ank/index.db*: a batch
  // holding only those is the graph hearing itself, and reloading on it would loop.
  async follow(dir, cx) {
    const wait = async (d) => {
      const pending = watchFolder(d);
      this.watches.push(pending);
      try {
        return await pending;
      } finally {
        this.watches = this.watches.filter((w) => w !== pending);
      }
    };
    while (!this.closed) {
      let paths;
      try {
        paths = await wait(dir);
      } catch {
        if (this.closed) return;
        try {
          paths = await wait(parentDir(dir));
        } catch {
          return; // neither the folder nor its parent can be watched
        }
        if (!touches(paths, dir)) continue;
      }
      if (!this.closed && corpusChanges(paths).length) this.load(cx);
    }
  }

  // The tab goes: its watches are cancelled and its loops end.
  close() {
    this.closed = true;
    for (const w of this.watches) w.cancel();
    this.watches = [];
  }

  // One round of ank reads at a time; events that land meanwhile owe one more.
  // find and graph first, and the nodes are drawn from them at once; then the
  // shows refreshPlan owes, SHOW_LIMIT at a time, each node filled as its show
  // lands, the others keeping their last show's details (ADR-ff77). An event
  // landing meanwhile stops starting shows: the next round owes them again.
  load(cx) {
    if (this.loading) {
      this.dirty = true;
      return;
    }
    this.loading = true;
    const { root, ank } = props();
    const run = (args) => exec(ank, args, execOptions(root)).catch((e) => failure(ank, args, e));
    cx.spawn(async (cx) => {
      try {
        do {
          this.dirty = false;
          try {
            const [found, graph] = await Promise.all([run(["find", "", "--json"]), run(["graph", "--json"])]);
            if (this.closed) return;
            if (!ran(found)) throw new Error(found.reason); // a timeout says so, not "no contract"
            const wanted = graphEntities(found.stdout);
            const logs = logIds(found.stdout).join("|");
            let edges = new Map();
            try { edges = graphEdges(graph?.stdout ?? ""); } catch {}
            const plan = refreshPlan({ entries: wanted, previous: this.details, logsChanged: this.logs !== null && logs !== this.logs });
            this.logs = logs;
            const ids = new Set(wanted.map((e) => e.id));
            for (const id of [...this.details.keys()]) if (!ids.has(id)) this.details.delete(id);
            this.nodes = wanted.map((e) => {
              const p = this.details.get(e.id);
              return p?.shown ? keptNode(p.node, e, edges) : baseNode(e, edges);
            });
            this.error = null;
            this.relayout(cx);
            this.rename();
            cx.notify();
            const byId = new Map(wanted.map((e) => [e.id, e]));
            await mapLimit(plan.show, SHOW_LIMIT, (id) => run(["show", id, "--json"]), (id, r) => {
              if (this.closed) return;
              const e = byId.get(id);
              const shown = Boolean(r && r.code === 0 && r.stdout);
              const n = shown ? graphNode(e, r.stdout, edges) : null;
              if (shown) keepShow(localStorage, root, id, r.stdout); // the reader opens it at once
              // A failed show keeps the last details and is owed again (shown: false).
              this.details.set(id, { sig: rowSig(e), node: n ?? this.details.get(id)?.node ?? null, shown });
              if (n) this.nodes = this.nodes.map((x) => (x.id === id ? n : x));
              cx.notify();
            }, () => this.closed || this.dirty);
          } catch (e) {
            this.error = String(e?.message ?? e);
            this.nodes = this.nodes ?? null;
          }
        } while (this.dirty && !this.closed);
      } finally {
        this.loading = false;
      }
      this.layoutGen++;
      this.relayout(cx);
      this.rename();
      cx.notify();
    });
  }

  // The pane's name in its header: Graph, so the reader never mistakes it for itself.
  rename() {
    if (this.named) return;
    const name = graphTabName(props().root);
    const tabs = new Map(spaces().flatMap((sp) => sp.tabs ?? []).map((tb) => [tb.id, tb]));
    const me = props()?.pane ?? panes().find((p) => p.mod === MOD && !p.terminal && tabs.get(p.tab)?.name === name)?.pane;
    if (!me) return;
    this.named = true;
    command("pane.rename", { pane: me, name: "Graph" });
  }

  // ---- filters ----

  shown() {
    return visible(this.nodes, this.kinds, this.states);
  }

  filtering() {
    return filtering(this.query, this.scope);
  }

  matches(n) {
    return matches(n, this.query, this.scope);
  }

  // ---- camera ----

  cam() {
    return this.cams[this.mode];
  }

  zoom(px, py, factor) {
    this.cams[this.mode] = zoomAt(this.cam(), px, py, factor);
  }

  local(e) {
    if (e.bounds) this.port = e.bounds;
    if (e.local_position) return e.local_position;
    const b = this.port ?? { x: 0, y: 0 };
    return { x: e.position.x - b.x, y: e.position.y - b.y };
  }

  fit() {
    this.cams[this.mode] = fitCamera(this.size[this.mode], this.port);
  }

  // Zoom from the toolbar: around the viewport's center.
  step(factor) {
    const b = this.port;
    this.zoom(b ? b.width / 2 : 0, b ? b.height / 2 : 0, factor);
  }

  viewport(t, content) {
    const c = this.cam();
    return div().id(`g-port-${this.mode}`).relative().flex_1().min_h(0).overflow_hidden()
      .when(Boolean(this.drag), (el) => el.cursor_grabbing())
      .on_scroll_wheel((e, cx) => {
        const p = this.local(e);
        const f = wheelZoom(e.delta, e.modifiers);
        if (f) this.zoom(p.x, p.y, f);
        else {
          const c = this.cam();
          c.x += e.delta.x;
          c.y += e.delta.y;
        }
        cx.notify();
      })
      .on_pinch((e, cx) => { const p = this.local(e); this.zoom(p.x, p.y, 1 + e.delta); cx.notify(); })
      .on_mouse_down("left", (e, _cx) => {
        this.local(e);
        const c = this.cam();
        this.drag = { px: e.position.x, py: e.position.y, x: c.x, y: c.y };
        this.dragged = false;
      })
      .on_mouse_move((e, cx) => {
        this.port = e.bounds ?? this.port;
        if (!this.drag) return;
        if (e.pressed_button !== "left") { this.drag = null; cx.notify(); return; }
        const dx = e.position.x - this.drag.px, dy = e.position.y - this.drag.py;
        if (!this.dragged && !isDrag(dx, dy)) return;
        this.dragged = true;
        const c = this.cam();
        c.x = this.drag.x + dx;
        c.y = this.drag.y + dy;
        cx.notify();
      })
      .on_mouse_up("left", (_e, cx) => { this.drag = null; cx.notify(); })
      .on_click((_e, cx) => { if (!this.dragged && !this.hovered && this.selected) { this.selected = null; cx.notify(); } })
      .child(content.absolute().left(c.x).top(c.y));
  }

  // ---- edges ----

  // `ends(from, to)` gives the scaled path and head builders; `ends(id)` says
  // whether an entity is placed.
  paintEdges(t, rel, lit, ends, z) {
    const on = (e) => lit && lit.has(e.from) && lit.has(e.to);
    const out = [];
    const paint = (edges, width, color, dashed = false, arrows = true) => {
      edges = edges.filter((e) => ends(e.from) && ends(e.to));
      if (!edges.length) return;
      let b = PathBuilder.stroke(width * Math.max(0.6, z));
      if (dashed) b = b.dash_array([4 * z, 4 * z]);
      let a = PathBuilder.fill();
      for (const e of edges) {
        const { path, head } = ends(e.from, e.to);
        b = path(b);
        if (arrows) a = head(a);
      }
      out.push(window.paint_path(b.build(), color).absolute().top(0).left(0).size_full());
      if (arrows) out.push(window.paint_path(a.build(), color).absolute().top(0).left(0).size_full());
    };
    paint(rel.blocks.filter((e) => !on(e)), 1.5, lit ? t.border : t.muted + "99");
    paint(rel.blocks.filter(on), 2, t.accent);
    if (this.selected ?? this.hovered ?? this.filtering()) paint(rel.binds.filter(on), 1.25, t.done + "cc", true, false);
    return out;
  }

  // ---- Flow ----

  flowView(t, shown, rel, lit, z) {
    const g = flowLayout(shown);
    this.size.flow = { w: g.width, h: g.height };
    const ends = (from, to) => {
      const a = g.pos.get(from), b = to ? g.pos.get(to) : null;
      if (!a || (to && !b)) return null;
      if (!to) return true;
      const x1 = (a.x + W) * z, y1 = (a.y + H / 2) * z, x2 = (b.x - 6) * z, y2 = (b.y + H / 2) * z, dx = Math.max(40 * z, (x2 - x1) / 2);
      const tip = b.x * z;
      return {
        path: (p) => p.move_to(x1, y1).cubic_bezier_to(x2, y2, x1 + dx, y1, x2 - dx, y2),
        head: (p) => p.add_polygon([[tip - 7 * z, y2 - 4 * z], [tip, y2], [tip - 7 * z, y2 + 4 * z]], true),
      };
    };
    return div().relative().w(g.width * z).h(g.height * z)
      .children(this.paintEdges(t, rel, lit, ends, z))
      .children(g.heads.map(([text, x]) => div().absolute().left(x * z).top(PAD * z).text_size(11 * z).font_medium().text_color(t.dim).child(text)))
      .children(shown.map((n) => this.card(t, n, lit, z, (el) => el.absolute().left(g.pos.get(n.id).x * z).top(g.pos.get(n.id).y * z).w(W * z))));
  }

  // ---- Board ----

  boardView(t, shown, rel, lit, z) {
    const cols = boardColumns(shown, rel, { query: this.query, scope: this.scope });
    this.size.board = boardSize(cols);
    const CW = W + 20;
    return h_flex().items_start().gap(12 * z).p(PAD * z)
      .children(cols.map(([label, tone, items]) => v_flex().w(CW * z).flex_none().gap(8 * z).p(8 * z).rounded(10 * z).bg(t.chrome).border_1().border_color(t.border)
        .child(h_flex().h(24 * z).px(4 * z).gap(6 * z).items_center().text_size(11 * z).font_medium()
          .child(div().size(7 * z).rounded(4 * z).bg(t[tone] ?? t.dim))
          .child(div().text_color(t.foreground).child(label))
          .child(div().text_color(t.dim).child(String(items.length))))
        .children(items.length ? items.map((n) => this.card(t, n, lit, z, (el) => el.w_full()))
          : [div().px(4 * z).pb(6 * z).text_size(12 * z).text_color(t.dim).child("Nothing here.")])));
  }

  // ---- Map ----

  // The force layout runs here, in a task, MAP_ITERATIONS steps in chunks of
  // 20 with a yield between them (Herdr interrupts a long render), cached per
  // set of shown ids.
  // The Map's cache key: the shown ids and the load generation, so the layout
  // is made again once a load's shows have brought scopes and edges.
  mapKeyOf(shown) {
    return `${this.layoutGen}|${mapKey(shown)}`;
  }

  async simulate(shown, cx) {
    const key = this.mapKeyOf(shown);
    if (this.mapCache?.key === key || this.laying === key) return;
    this.laying = key;
    const sim = forceSeed(shown);
    for (let it = 0; it < MAP_ITERATIONS; it++) {
      if (it % 20 === 0) {
        await cx.sleep(0);
        if (this.laying !== key) return;
      }
      forceStep(sim, it);
    }
    this.mapCache = { ...forceDone(sim), key, ids: mapKey(shown) };
    this.laying = null;
    cx.notify();
  }

  relayout(cx) {
    if (this.mode !== "map" || !this.nodes) return;
    const shown = this.shown();
    if (this.mapCache?.key === this.mapKeyOf(shown)) return;
    cx.spawn((cx) => this.simulate(shown, cx));
  }

  mapView(t, shown, rel, lit, z) {
    // The last layout of these ids stays drawn while the next one is made.
    if (this.mapCache?.ids !== mapKey(shown)) return div().p(18).text_color(t.dim).child("Laying out…");
    const m = this.mapCache;
    this.size.map = { w: m.width, h: m.height };
    const dim = (id) => lit && !lit.has(id);
    const hide = (n) => this.filtering() && !(this.selected ?? this.hovered) && !this.matches(n);
    const line = (from, to) => {
      const a = m.at.get(from), b = to ? m.at.get(to) : null;
      if (!a || (to && !b)) return null;
      if (!to) return true;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy) || 1, ux = dx / d, uy = dy / d;
      const x1 = (a.x + ux * a.r) * z, y1 = (a.y + uy * a.r) * z, x2 = (b.x - ux * (b.r + 3)) * z, y2 = (b.y - uy * (b.r + 3)) * z;
      return {
        path: (p) => p.move_to(x1, y1).line_to(x2, y2),
        head: (p) => p.add_polygon([[x2 - (ux * 8 + uy * 4) * z, y2 - (uy * 8 - ux * 4) * z], [x2, y2], [x2 - (ux * 8 - uy * 4) * z, y2 - (uy * 8 + ux * 4) * z]], true),
      };
    };
    let links = PathBuilder.stroke(Math.max(0.6, z)).dash_array([2 * z, 4 * z]);
    let any = false;
    for (const n of shown) for (const s of n.scope) {
      const a = m.at.get(n.id), b = m.at.get(`scope:${s}`);
      if (!a || !b) continue;
      links = links.move_to(a.x * z, a.y * z).line_to(b.x * z, b.y * z);
      any = true;
    }
    const nodes = shown.filter((n) => !hide(n)).map((n) => {
      const p = m.at.get(n.id), r = p.r * z;
      const color = t[statusChip(n.status).tone] ?? t.dim;
      const sel = this.selected === n.id;
      return v_flex().id(`gm-${n.id}`).absolute().left((p.x - 80) * z).top(p.y * z - r).w(160 * z).items_center().gap(4 * z)
        .when(dim(n.id), (el) => el.opacity(0.3))
        .child(div().id(`gmb-${n.id}`).size(r * 2).rounded(r).flex().items_center().justify_center().cursor_pointer()
          .bg(color + (sel ? "55" : "26")).border(sel ? 2.5 : 1.5).border_color(sel ? t.accent : color)
          .hover((s) => s.bg(color + "40"))
          .on_hover((h, cx) => this.hover(n.id, h, cx))
          .on_click((e, cx) => this.pick(n, e, cx))
          .tooltip(`${n.id} · ${n.title} · double-click to open`)
          .child(n.status === "in_progress"
            ? svg(ICON("spinner")).size(14 * z).text_color(color).spin(900)
            : div().text_size(11 * z).font_bold().text_color(color).child(kindLetter(n.kind))))
        .child(div().max_w(160 * z).truncate().text_size(11.5 * z).text_color(sel ? t.foreground : t.muted).child(n.title))
        .when(Boolean(logCount(n)), (el) => el.child(div().text_size(10.5 * z).text_color(t.dim).child(logCount(n))));
    });
    const hubs = m.pts.filter((p) => p.hub).map((p) => div().absolute().left((p.x - 60) * z).top((p.y - 11) * z).w(120 * z).flex().justify_center()
      .when(dim(p.id), (el) => el.opacity(0.3))
      .child(div().id(`gh-${p.hub}`).px(7 * z).h(22 * z).flex().items_center().rounded(11 * z).cursor_pointer()
        .font_family("JetBrains Mono").text_size(11 * z).bg(this.scope === p.hub ? t.selected : t.raised).text_color(t.muted)
        .border_1().border_color(this.scope === p.hub ? t.accent : t.border)
        .on_click((_e, cx) => { if (this.dragged) return; this.scope = this.scope === p.hub ? null : p.hub; this.selected = null; cx.notify(); })
        .child(p.hub)));
    return div().relative().w(m.width * z).h(m.height * z)
      .when(any, (el) => el.child(window.paint_path(links.build(), t.border).absolute().top(0).left(0).size_full()))
      .children(this.paintEdges(t, rel, lit, line, z))
      .children(hubs)
      .children(nodes);
  }

  // ---- shared pieces ----

  hover(id, on, cx) {
    this.hovered = on ? id : this.hovered === id ? null : this.hovered;
    cx.notify();
  }

  // A click selects (a drag never does); a double-click opens the reader as a
  // split beside the graph: openEntity never takes the pane named Graph.
  pick(n, e, cx) {
    if (this.dragged) return;
    if (e?.click_count === 2) return this.open(n.id);
    this.selected = this.selected === n.id ? null : n.id;
    cx.notify();
  }

  open(id) {
    const { root, ank } = props();
    openEntity(id, root, ank);
  }

  card(t, n, lit, z, place) {
    const { label, tone } = statusChip(n.status);
    const color = t[tone] ?? t.dim;
    // A decision's chip takes its state's color: proposed asks for you, accepted binds.
    const chip = kindTone(n) ? t[kindTone(n)] ?? t.dim : t.muted;
    const sel = this.selected === n.id;
    const dim = lit && !lit.has(n.id);
    const logs = logCount(n);
    return place(v_flex().id(`g-${n.id}`).h(H * z).flex_none().px(10 * z).py(8 * z).gap(3 * z).rounded(8 * z)
      .bg(sel ? t.raised : t.background).border_1().border_color(sel ? t.accent : t.border).cursor_pointer()
      .when(Boolean(dim), (el) => el.opacity(0.32))
      .hover((s) => s.border_color(sel ? t.accent : t.muted))
      .on_hover((h, cx) => this.hover(n.id, h, cx))
      .on_click((e, cx) => this.pick(n, e, cx))
      .tooltip(`${n.id} · double-click to open`)
      .child(h_flex().h(16 * z).flex_none().gap(6 * z).items_center().text_size(11 * z)
        .child(div().px(3 * z).h(14 * z).rounded(3 * z).bg(n.kind === "task" ? t.raised : chip + "26").text_size(9 * z).font_bold()
          .text_color(chip).flex().items_center().child(kindLetter(n.kind)))
        .child(div().text_color(t.dim).child(short(n.id)))
        .child(div().flex_1())
        .when(n.status === "in_progress", (el) => el.child(svg(ICON("spinner")).size(11 * z).text_color(t.working).spin(900)))
        .child(div().px(5 * z).h(16 * z).flex().items_center().rounded(4 * z).bg(color + "26").text_size(10 * z).font_semibold().text_color(color).child(label)))
      .child(div().h(19 * z).flex_none().truncate().font_medium().text_size(13 * z).text_color(t.foreground).child(n.title))
      .child(h_flex().h(17 * z).flex_none().gap(6 * z).min_w(0).text_size(11.5 * z)
        .child(div().flex_1().min_w(0).truncate().text_color(t.muted).child(cardLine(n)))
        .when(Boolean(logs), (el) => el.child(div().flex_none().text_color(t.dim).child(logs)))));
  }

  // The tab bar's toggle buttons.
  toggle(t, id, text, on, onClick, count) {
    return h_flex().id(id).h(26).px(8).gap(5).flex_none().items_center().rounded(6).text_size(12).cursor_pointer()
      .bg(on ? t.selected : t.background).text_color(on ? t.foreground : t.muted).hover((s) => s.bg(t.hover))
      .on_click((_e, cx) => { onClick(); this.selected = null; this.relayout(cx); cx.notify(); })
      .child(text)
      .when(count !== undefined, (el) => el.child(div().text_size(11).text_color(t.dim).child(String(count))));
  }

  iconButton(t, id, icon, tip, onClick) {
    return div().id(id).size(26).flex_none().flex().items_center().justify_center().rounded(6).cursor_pointer()
      .hover((s) => s.bg(t.hover)).tooltip(tip)
      .on_click((_e, cx) => { onClick(); cx.notify(); })
      .child(svg(icon).size(14).text_color(t.muted));
  }

  toolbar(t) {
    const legend = (text, dashed, color) => h_flex().gap(6).items_center().text_size(11.5).text_color(t.dim)
      .child(div().relative().w(20).h(8).child(window.paint_path((dashed ? PathBuilder.stroke(1.25).dash_array([3, 3]) : PathBuilder.stroke(1.5)).move_to(0, 4).line_to(20, 4).build(), color).absolute().top(0).left(0).size_full()))
      .child(text);
    const sep = () => div().w(1).h(18).mx(4).flex_none().bg(t.border);
    return h_flex().h(42).flex_none().px(14).gap(4).items_center().border_b(1).border_color(t.border)
      .child(svg(OWN("anchor")).size(14).text_color(t.foreground).mr(4))
      .child(div().font_semibold().child("Graph"))
      .child(div().ml(4).text_size(12).text_color(t.dim).child(repoName(String(props().root ?? ""))))
      .child(sep())
      .children(VIEWS.map(([k, label]) => this.toggle(t, `g-v-${k}`, label, this.mode === k, () => {
        this.mode = k;
        try { localStorage.setItem(VIEW_KEY, k); } catch {}
      })))
      .child(div().flex_1())
      .child(legend("blocks", false, t.muted))
      .child(div().w(8))
      .child(legend("binds", true, t.done))
      .child(sep())
      .child(this.iconButton(t, "g-zoom-out", ICON("minus"), "Zoom out (Ctrl or Shift + wheel)", () => this.step(1 / 1.2)))
      .child(div().id("g-zoom").w(44).flex_none().flex().justify_center().text_size(11.5).text_color(t.muted).cursor_pointer()
        .hover((s) => s.text_color(t.foreground)).tooltip("Back to 100%")
        .on_click((_e, cx) => { this.cams[this.mode] = { x: 0, y: 0, z: 1 }; cx.notify(); })
        .child(`${Math.round(this.cam().z * 100)}%`))
      .child(this.iconButton(t, "g-zoom-in", ICON("plus"), "Zoom in (Ctrl or Shift + wheel)", () => this.step(1.2)))
      .child(this.iconButton(t, "g-fit", OWN("fit"), "Fit: reset zoom and position", () => this.fit()));
  }

  filters(t) {
    const sep = () => div().w(1).h(18).mx(4).flex_none().bg(t.border);
    const byKind = countBy(this.nodes, "kind"), byState = countBy(this.nodes, "state");
    const flip = (set, k) => () => (set.has(k) ? set.delete(k) : set.add(k));
    return h_flex().id("g-filters").h(42).flex_none().px(14).gap(4).items_center().overflow_x_scrollbar().border_b(1).border_color(t.border)
      .child(div().w(240).flex_none().mr(6).child(Input.new(this.search).h(28).px(10).rounded(8).border_1()
        .border_color(this.query ? t.accent : t.input).bg(t.background).text_size(12.5).text_color(t.foreground)))
      .children(KINDS.map(([k, label]) => this.toggle(t, `g-k-${k}`, label, this.kinds.has(k), flip(this.kinds, k), byKind(k))))
      .child(sep())
      .children(STATES.map(([k, label]) => this.toggle(t, `g-s-${k}`, label, this.states.has(k), flip(this.states, k), byState(k))));
  }

  scopes(t, shown) {
    return h_flex().id("g-scopes").h(38).flex_none().px(14).gap(6).items_center().overflow_x_scrollbar().border_b(1).border_color(t.border)
      .child(div().flex_none().text_size(11.5).text_color(t.dim).pr(4).child("Scope"))
      .children(scopesOf(shown).map((s) => {
        const on = this.scope === s;
        return div().id(`g-scope-${s}`).flex_none().px(7).h(22).flex().items_center().rounded(5).cursor_pointer()
          .font_family("JetBrains Mono").text_size(11).bg(on ? t.selected : t.raised).text_color(on ? t.foreground : t.muted)
          .border_1().border_color(on ? t.accent : t.raised).hover((el) => el.bg(t.hover))
          .on_click((_e, cx) => { this.scope = on ? null : s; this.selected = null; cx.notify(); })
          .child(s);
      }))
      .when(this.filtering(), (el) => el.child(div().flex_1()).child(div().id("g-clear").flex_none().px(8).h(22).flex().items_center().rounded(5)
        .text_size(11.5).text_color(t.muted).cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.foreground))
        .on_click((_e, cx) => { this.scope = null; this.search.set_value(""); this.query = ""; cx.notify(); })
        .child(filterCount(shown, this.query, this.scope))));
  }

  selectionBar(t, rel) {
    const s = this.selected && this.nodes.find((n) => n.id === this.selected);
    if (!s) return null;
    return h_flex().h(46).flex_none().px(14).gap(10).items_center().border_t(1).border_color(t.border)
      .child(div().font_semibold().truncate().child(s.title))
      .child(div().text_size(12).text_color(t.dim).child(selectionLine(s, rel, s.last ? ago(s.last.timestamp, Date.now()) : null)))
      .child(div().flex_1())
      .child(h_flex().id("g-open").h(30).px(12).items_center().rounded(8).text_size(12.5).font_medium().cursor_pointer()
        .bg(t.solid).text_color(t.solid_foreground).hover((el) => el.opacity(0.88))
        .on_click((_e, cx) => { cx.stop_propagation(); this.open(s.id); }).child("Open"));
  }

  render(t) {
    const page = v_flex().id("ank-graph").size_full().min_h(0).bg(t.background).text_color(t.foreground).text_size(13)
      .child(this.toolbar(t));
    if (!this.nodes) return page.child(div().p(18).text_color(this.error ? t.blocked : t.dim).child(this.error ?? "Reading the corpus…"));
    const shown = this.shown();
    page.child(this.filters(t)).child(this.scopes(t, shown));
    // The last read failed (a timeout): the cards drawn are the last ones read.
    if (this.error) page.child(div().flex_none().px(14).py(6).border_b(1).border_color(t.border).text_size(11.5).text_color(t.blocked).child(this.error));
    const rel = relations(shown);
    const lit = lightSet(shown, rel, { focus: this.selected ?? this.hovered, query: this.query, scope: this.scope });
    const z = this.cam().z;
    if (!shown.length) page.child(div().flex_1().p(18).text_color(t.dim).child("Nothing to show with these filters."));
    else {
      const body = this.mode === "board" ? this.boardView(t, shown, rel, lit, z)
        : this.mode === "map" ? this.mapView(t, shown, rel, lit, z)
        : this.flowView(t, shown, rel, lit, z);
      page.child(this.viewport(t, body));
    }
    const bar = this.selectionBar(t, rel);
    return bar ? page.child(bar) : page;
  }
}
