// The ank reader: a mod pane beside the terminals (pane.split {mod: "ank"}).
// It shows the entity the panel last selected (the shared ENTITY_KEY) or the
// one its own props name, whichever is newer: what it is, what it says, and
// what happened to it over time. The model is lib/reader.js (ADR-5872); this
// file only draws and calls herdr.
import { div, svg } from "gpui-kit";
import { v_flex, h_flex, TextView } from "gpui-base";
import { exec, shared, setShared, openOverlay, run, panes, spaces, props, notify } from "herdr";
import { execOptions, failure, ran } from "./lib/exec.js";
import { statusView } from "./lib/adapters.js";
import { acceptGate, acceptCommand, acceptOutcome } from "./lib/accept.js";
import { keepShow, cachedShow } from "./lib/showcache.js";
import {
  ENTITY_KEY, readerView, ago, readerSelection, isNewSelection, shownTab, readerPane, statusPill, kindLabel, firstTab, isProposal,
} from "./lib/reader.js";

export const SHARED = ENTITY_KEY;
const MOD = "ank";
const ICON = (name) => `mods/workspace-chrome/${name}.svg`;

// Opens the reader on `id`: the open reader of the shown tab follows the
// shared selection, else one splits off to the right.
export function openEntity(id, root, ank) {
  setShared(SHARED, { id, root, ank, at: Date.now() });
  if (!readerPane(panes(), shownTab(spaces(), panes()), MOD)) {
    run("pane.split", { direction: "right", mod: MOD, props: { reader: true, id, root, ank, at: Date.now() } });
  }
}

const message = (e, fallback) => String(e?.message ?? fallback).trim();

export class Reader {
  constructor(view, cx) {
    this.view = view;
    this.cx = cx;
    this.loaded = null; // the selection the shown data answers
    this.data = null;
    this.tab = "doc";
    this.back = [];
    this.gate = null;
    this.busy = false;
    this.named = null;
  }

  // A show another view already read is drawn at once (ADR-ff77), then
  // replaced by this one's own; if ank could not even start, it stays.
  load(sel) {
    this.loaded = sel;
    this.data = null;
    const kept = cachedShow(localStorage, sel.root, sel.id);
    if (kept) {
      try {
        this.data = readerView(kept);
        this.tab = firstTab(this.data);
        this.rename(this.data.title ?? sel.id);
      } catch {
        this.data = null;
      }
    }
    const drawn = Boolean(this.data);
    // ank status only gates Accept, so it runs for a proposal only (ADR-ff77):
    // beside the show when the kept one says so, else once the show says so.
    const ask = (args) => exec(sel.ank, args, execOptions(sel.root)).catch((e) => failure(sel.ank, args, e));
    const status = () => exec(sel.ank, ["status", "--json"], execOptions(sel.root)).catch((e) => failure(sel.ank, ["status"], e));
    this.cx.spawn(async (cx) => {
      const early = drawn && isProposal(this.data);
      const [r, st0] = await Promise.all([
        ask(["show", sel.id, "--json"]),
        early ? status() : null,
      ]);
      if (this.loaded !== sel) return;
      try {
        this.data = readerView(r?.stdout ?? "");
        if (!drawn) this.tab = firstTab(this.data); // a tab picked meanwhile stays
        this.rename(this.data.title ?? sel.id);
        keepShow(localStorage, sel.root, sel.id, r.stdout);
      } catch (e) {
        // ank did not answer (a timeout): a kept show stays drawn, else why it failed.
        if (!(drawn && !ran(r))) this.data = { error: r?.failed ? r.reason : (r?.stderr || message(e, "ank show failed")).trim() };
      }
      cx.notify();
      if (!this.data || this.data.error || !isProposal(this.data)) return void (this.gate = null);
      const st = st0 ?? (await status());
      if (this.loaded !== sel) return;
      if (st?.failed) this.gate = { enabled: false, reason: st.reason };
      else try { this.gate = acceptGate(statusView(st?.stdout ?? "")); } catch (e) { this.gate = { enabled: false, reason: message(e, "ank status unreadable") }; }
      cx.notify();
    });
  }

  // The pane's name in its header: the entity's title, not the mod's name.
  rename(name) {
    const me = props()?.pane ?? readerPane(panes(), shownTab(spaces(), panes()), MOD)?.pane;
    if (me && name !== this.named) {
      this.named = name;
      run("pane.rename", { pane: me, name });
    }
  }

  go(id, cx) {
    if (this.loaded?.id) this.back.push(this.loaded.id);
    setShared(SHARED, { ...this.loaded, id, at: Date.now() });
    cx.notify();
  }

  goBack(cx) {
    const id = this.back.pop();
    if (id) setShared(SHARED, { ...this.loaded, id, at: Date.now() });
    cx.notify();
  }

  accept(cx) {
    const sel = this.loaded;
    if (this.busy || !this.gate?.enabled) return;
    let cmd;
    try { cmd = acceptCommand({ ank: sel.ank, root: sel.root, id: this.data.id }); } catch (e) {
      notify({ title: `Cannot accept ${this.data.id}`, body: message(e, "refused"), level: "error" });
      return;
    }
    this.busy = true;
    cx.notify();
    this.cx.spawn(async (cx) => {
      const r = await exec(cmd.program, cmd.args, execOptions(cmd.cwd)).catch((e) => failure(cmd.program, cmd.args, e));
      notify(acceptOutcome(this.data.id, r, cmd.program));
      this.busy = false;
      this.load({ ...sel, at: Date.now() });
      cx.notify();
    });
  }

  render(t) {
    const sel = readerSelection(shared(SHARED), props());
    if (isNewSelection(sel, this.loaded)) this.load(sel);
    const page = v_flex().id("ank-reader").size_full().min_h(0).bg(t.background).text_color(t.foreground).text_size(13);
    if (!sel) return page.child(div().p(18).text_color(t.dim).child("Click a task, an ADR or a spec in the ank panel."));
    const d = this.data;
    if (!d) return page.child(div().p(18).text_color(t.dim).child(`Reading ${sel.id}…`));
    if (d.error) return page.child(div().p(18).text_color(t.blocked).child(d.error));
    const now = Date.now();

    const pill = statusPill(d.status);
    const color = t[pill.tone] ?? t.dim;
    const link = (e) => div().id(`ank-link-${e.id}`).text_color(t.accent).cursor_pointer().hover((s) => s.underline())
      .when(Boolean(e.title), (el) => el.tooltip(e.title))
      .on_click((_e, cx) => this.go(e.id, cx)).child(e.short ?? e.id);
    const fact = (name, value) => h_flex().gap(12).items_start().min_w(0)
      .child(div().w(84).flex_none().text_size(11.5).text_color(t.dim).child(name))
      .child(div().flex_1().min_w(0).child(value));

    const facts = v_flex().gap(7).px(18).pb(14);
    if (d.rule) facts.child(fact("Rule", div().text_color(t.foreground).child(d.rule)));
    if (d.criterion) facts.child(fact("Done when", div().text_color(t.foreground).child(d.criterion)));
    if (d.coordination) facts.child(fact("Held", div().text_color(t.working).child(String(d.coordination))));
    if (d.scope.length) facts.child(fact("Scope", h_flex().gap(6).flex_wrap().children(d.scope.map((s) =>
      div().px(5).py(1).rounded(4).bg(t.raised).text_size(11.5).font_family("JetBrains Mono").child(s)))));
    if (d.blockedBy.length) facts.child(fact("Blocked by", h_flex().gap(8).flex_wrap().children(d.blockedBy.map(link))));
    if (d.unblocks.length) facts.child(fact("Unblocks", h_flex().gap(8).flex_wrap().children(d.unblocks.map(link))));

    const seg = (key, text, n) => {
      const on = this.tab === key;
      return h_flex().id(`ank-seg-${key}`).h(26).px(8).gap(5).items_center().rounded(6).text_size(12).cursor_pointer()
        .bg(on ? t.selected : t.background).text_color(on ? t.foreground : t.muted).hover((s) => s.bg(t.hover))
        .on_click((_e, cx) => { this.tab = key; cx.notify(); })
        .child(text).when(n !== undefined, (el) => el.child(div().text_size(11).text_color(t.dim).child(String(n))));
    };

    const head = v_flex().gap(8).px(18).pt(16).pb(12)
      .child(h_flex().gap(8).items_center()
        .when(this.back.length > 0, (el) => el.child(div().id("ank-back").p(2).rounded(4).text_color(t.dim).cursor_pointer()
          .hover((s) => s.bg(t.hover).text_color(t.foreground)).tooltip("Back")
          .on_click((_e, cx) => this.goBack(cx))
          .child(svg(ICON("chevron-left")).size(13))))
        .child(div().text_size(11.5).text_color(t.dim).child(`${kindLabel(d.kind)} · ${d.id}`))
        .child(div().flex_1())
        .child(div().px(6).h(18).flex().items_center().rounded(5).bg(color + "26").text_size(10.5).font_semibold().text_color(color).child(pill.label)))
      .child(div().text_size(18).font_semibold().child(d.title ?? d.id))
      .when(Boolean(d.author), (el) => el.child(div().text_size(11.5).text_color(t.dim)
        .child(`by ${d.author}${d.created ? ` · ${ago(d.created, now)} ago` : ""}`)));

    const tabs = h_flex().gap(3).px(14).pb(8).border_b(1).border_color(t.border)
      .child(seg("doc", "Document")).child(seg("log", "Activity", d.activity.length));

    let body;
    if (this.tab === "doc") {
      body = d.body
        ? TextView.markdown(`ank-md-${d.id}`, d.body).text_size(13).text_color(t.foreground)
        : div().text_color(t.dim).child("No description: the facts above are the whole entity.");
    } else if (!d.activity.length) {
      body = div().text_color(t.dim).child("Nothing logged yet.");
    } else {
      body = v_flex().children(d.activity.map((e, i) => {
        const last = i === d.activity.length - 1;
        return h_flex().gap(10).items_start().min_w(0)
          .child(v_flex().w(9).flex_none().items_center().h_full()
            .child(div().mt(5).size(7).rounded(4).when(e.human, (el) => el.bg(t.accent)).when(!e.human, (el) => el.border(1.5).border_color(t.dim)))
            .when(!last, (el) => el.child(div().w(1).flex_1().min_h(18).bg(t.border))))
          .child(v_flex().flex_1().min_w(0).pb(12)
            .child(h_flex().gap(6).text_size(11.5)
              .child(div().text_color(e.human ? t.foreground : t.muted).font_medium().child(e.who ?? "?"))
              .child(div().text_color(t.dim).child(ago(e.timestamp, now))))
            .child(div().text_color(e.human ? t.foreground : t.dim).text_size(e.human ? 13 : 12).child(e.message)));
      }));
    }

    const btn = (id, text, primary, enabled, onClick) => h_flex().id(id).h(32).px(14).items_center().rounded(8).text_size(12.5).font_medium()
      .border_1().border_color(primary && enabled ? t.solid : t.input).bg(primary && enabled ? t.solid : t.raised)
      .text_color(!enabled ? t.dim : primary ? t.solid_foreground : t.foreground)
      .when(enabled, (el) => el.cursor_pointer().hover((s) => s.opacity(0.88)).on_click(onClick)).child(text);
    // A proposal: Reject opens the review dialog in reason mode (ank reject needs a reason), Accept runs ank accept.
    const footer = !isProposal(d) ? null : h_flex().flex_none().gap(8).items_center().px(18).py(12).border_t(1).border_color(t.border)
      .child(div().flex_1().min_w(0).truncate().text_size(11.5).text_color(t.dim).child(this.gate?.enabled ? "Waiting for your ratification" : this.gate?.reason ?? ""))
      .child(btn("ank-r-reject", "Reject", false, !this.busy, () => openOverlay({ mod: MOD, kind: "dialog", width: 560, height: 300,
        props: { dialog: "review", mode: "reject", id: d.id, title: d.title, kind: d.kind, root: this.loaded.root, ank: this.loaded.ank, gate: this.gate } })))
      .child(btn("ank-r-accept", this.busy ? "Accepting…" : "Accept", true, Boolean(this.gate?.enabled) && !this.busy, (_e, cx) => this.accept(cx)));
    return page
      .child(head)
      .child(facts)
      .child(tabs)
      .child(div().id("ank-reader-body").flex_1().min_h(0).overflow_y_scrollbar().px(18).py(14).child(body))
      .when(Boolean(footer), (el) => el.child(footer));
  }
}
