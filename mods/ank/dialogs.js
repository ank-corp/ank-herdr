// The panel's dialogs, drawn like Herdr's own confirm and prompt: popover
// background, 15px semibold title, a clickable Esc control, 32px buttons on
// the right. Review reads one proposed ADR or spec and accepts it, or rejects
// it with a reason; Health explains the header's findings count and opens a tab
// running ank check. The model is lib/dialogs.js (ADR-5872); this file only
// draws and calls herdr. The only writes are ank accept and ank reject
// --reason, at the person's click (ADR-c5e7).
import { div } from "gpui-kit";
import { v_flex, h_flex, InputState, Input, TextView } from "gpui-base";
import { exec, notify, props, closeOverlay, run, window } from "herdr";
import { execOptions, failure, ran } from "./lib/exec.js";
import { acceptCommand, acceptOutcome } from "./lib/accept.js";
import { readerView } from "./lib/reader.js";
import { rejectCommand, rejectOutcome, rejectReason, reviewMeta, reviewLines, healthText, checkCommand } from "./lib/dialogs.js";
import { openEntity } from "./reader.js";

const button = (t, id, label, { primary = false, enabled = true, onClick }) =>
  h_flex().id(id).h(32).px(14).items_center().rounded(8).text_size(12.5).font_medium()
    .border_1().border_color(primary && enabled ? t.solid : t.input)
    .bg(primary && enabled ? t.solid : t.raised)
    .text_color(!enabled ? t.dim : primary ? t.solid_foreground : t.foreground)
    .when(enabled, (el) => el.cursor_pointer().hover((s) => s.opacity(0.88)).on_click(onClick))
    .child(label);

const frame = (t, id, handle, onKey, title, children) =>
  v_flex().id(id).track_focus(handle).on_key_down(onKey).size_full().min_h(0).p(18).gap(12).bg(t.popover)
    .text_size(13).text_color(t.foreground)
    .child(h_flex().items_center()
      .child(div().flex_1().min_w(0).truncate().text_size(15).font_semibold().child(title))
      .child(div().id(`${id}-esc`).px(6).h(20).flex().items_center().rounded(5).text_size(11).text_color(t.dim).cursor_pointer()
        .hover((s) => s.bg(t.hover).text_color(t.foreground)).tooltip("Close").on_click(() => closeOverlay(props().overlay)).child("Esc")))
    .children(children);

const fail = (title, e) => notify({ title, body: String(e?.message ?? e), level: "error" });

// Review one proposed ADR or spec: read it, then accept, or reject with a reason.
export class Review {
  constructor(view, cx) {
    this.view = view;
    this.mode = props()?.mode === "reject" ? "reject" : "read";
    this.info = null;
    this.busy = false;
    this.reason = "";
    this.handle = cx.focus_handle();
    this.handle.focus();
    this.input = InputState.new({ placeholder: "What should change, or why not at all" });
    this.input.on("change", (_e, cx) => { this.reason = this.input.value(); cx.notify(); });
    this.input.on("submit", (_e, cx) => this.reject(cx));
    if (this.mode === "reject") this.input.focus();
    const p = props();
    cx.spawn(async (cx) => {
      const r = await exec(p.ank, ["show", p.id, "--json"], execOptions(p.root)).catch((e) => failure(p.ank, ["show"], e));
      try {
        this.info = reviewLines(readerView(r?.stdout ?? ""));
      } catch (e) {
        this.info = { rule: null, scope: null, body: null, error: r?.failed ? r.reason : (r?.stderr || String(e?.message ?? "ank show failed")).trim() };
      }
      cx.notify();
    });
  }

  // Runs one writing command, reports through notify() and closes the dialog.
  async write(cmd, outcome, cx) {
    const p = props();
    this.busy = true;
    cx.notify();
    const result = await exec(cmd.program, cmd.args, execOptions(cmd.cwd)).catch((e) => failure(cmd.program, cmd.args, e));
    notify(outcome(result));
    closeOverlay(p.overlay);
  }

  accept() {
    const p = props();
    if (this.busy || !p.gate?.enabled) return;
    let cmd;
    try { cmd = acceptCommand({ ank: p.ank, root: p.root, id: p.id }); } catch (e) { return fail(`Could not accept ${p.id}`, e); }
    this.view.cx.spawn((cx) => this.write(cmd, (r) => acceptOutcome(p.id, r, p.ank), cx));
  }

  reject() {
    const p = props();
    if (this.busy || !rejectReason(this.reason)) return;
    let cmd;
    try { cmd = rejectCommand({ ank: p.ank, root: p.root, id: p.id, reason: this.reason }); } catch (e) { return fail(`Could not reject ${p.id}`, e); }
    this.view.cx.spawn((cx) => this.write(cmd, (r) => rejectOutcome(p.id, r, p.ank), cx));
  }

  toRead(cx) {
    this.mode = "read";
    this.handle.focus();
    cx.notify();
  }

  render(t) {
    const p = props();
    const onKey = (e, cx) => {
      if (e.key === "escape") {
        if (this.mode === "reject") this.toRead(cx);
        else closeOverlay(p.overlay);
      } else if (e.key === "enter" && this.mode === "read") this.accept();
      else return;
      cx.stop_propagation();
    };
    const meta = div().text_size(11.5).text_color(t.dim).child(reviewMeta(p.kind, p.id));
    if (this.mode === "reject") {
      const ready = !this.busy && Boolean(rejectReason(this.reason));
      return frame(t, "ank-review", this.handle, onKey, `Reject ${p.title ?? p.id}`, [
        meta,
        div().pt(4).text_size(11.5).text_color(t.dim).child("Reason, kept in the document's log"),
        Input.new(this.input).h(36).px(10).rounded(9).border_1().border_color(t.accent).bg(t.background).text_size(12.8).text_color(t.foreground),
        div().flex_1(),
        h_flex().gap(8).justify_end()
          .child(button(t, "ank-back", "Back", { onClick: (_e, cx) => this.toRead(cx) }))
          .child(button(t, "ank-reject-go", this.busy ? "Rejecting…" : "Reject", { primary: true, enabled: ready, onClick: () => this.reject() })),
      ]);
    }
    const body = v_flex().id("ank-review-body").flex_1().min_h(0).gap(8).overflow_y_scrollbar();
    if (!this.info) body.child(div().text_color(t.dim).child("Reading…"));
    else {
      if (this.info.error) body.child(div().text_color(t.dim).child(this.info.error));
      if (this.info.rule) body.child(div().text_color(t.muted).child(this.info.rule));
      if (this.info.scope) body.child(div().text_size(11.5).text_color(t.dim).child(this.info.scope));
      if (this.info.body) body.child(div().pt(4).child(TextView.markdown(`ank-rv-${p.id}`, this.info.body).text_size(12.5).text_color(t.foreground)));
    }
    const gate = p.gate ?? { enabled: false, reason: "ank status not read yet" };
    return frame(t, "ank-review", this.handle, onKey, p.title ?? p.id, [
      meta,
      body,
      h_flex().gap(8).items_center()
        .child(div().id("ank-open-beside").flex_none().text_size(12).text_color(t.accent).cursor_pointer().hover((s) => s.underline())
          .on_click(() => { closeOverlay(p.overlay); openEntity(p.id, p.root, p.ank); }).child("Open beside"))
        .child(div().flex_1().min_w(0).truncate().text_size(11.5).text_color(t.dim).child(gate.enabled ? "" : gate.reason ?? ""))
        .child(button(t, "ank-reject", "Reject", { enabled: !this.busy, onClick: (_e, cx) => { this.mode = "reject"; this.input.focus(); cx.notify(); } }))
        .child(button(t, "ank-accept", this.busy ? "Accepting…" : "Accept", { primary: true, enabled: Boolean(gate.enabled) && !this.busy, onClick: () => this.accept() })),
    ]);
  }
}

// The corpus findings behind the header's count; ank check lists them in a
// terminal tab, where the person sees it run (the mod never runs it itself).
export class Health {
  constructor(_view, cx) {
    this.handle = cx.focus_handle();
    this.handle.focus();
  }

  check() {
    const p = props();
    closeOverlay(p.overlay);
    try {
      const { name, args } = checkCommand({ root: p.root, platform: window()?.platform, shell: p.shell });
      run(name, args);
    } catch (e) {
      fail("Could not open ank check", e);
    }
  }

  render(t) {
    const p = props();
    const { summary, meanings } = healthText(p);
    const onKey = (e, cx) => {
      if (e.key === "escape") closeOverlay(p.overlay);
      else if (e.key === "enter") this.check();
      else return;
      cx.stop_propagation();
    };
    return frame(t, "ank-health", this.handle, onKey, "Corpus health", [
      div().text_color(t.muted).child(summary),
      v_flex().gap(4).text_size(12).text_color(t.dim).children(meanings.map((m) => div().child(m))),
      div().flex_1(),
      h_flex().gap(8).justify_end()
        .child(button(t, "ank-health-close", "Close", { onClick: () => closeOverlay(p.overlay) }))
        .child(button(t, "ank-health-check", "Run ank check", { primary: true, onClick: () => this.check() })),
    ]);
  }
}
