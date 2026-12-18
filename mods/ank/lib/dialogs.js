// The review and health dialogs' model: the reject command and what it
// answered, the review's lines, the health text and the tab that runs ank
// check. Pure: no herdr, gpui-kit or gpui-base import (ADR-5872). The mod
// writes only ank accept and ank reject --reason, at the person's click, on
// any branch; ank check runs in a terminal tab the person sees (ADR-c5e7).

const RATIFIABLE = /^(ADR|SPEC)-[0-9a-f]+$/;

const isAnk = (program) => /^ank(\.cmd|\.exe)?$/i.test(String(program ?? "").split(/[\\/]/).pop());

const text = (s) => (typeof s === "string" ? s.trim() : "");

// The reason as ank will record it: trimmed, "" when there is none.
export const rejectReason = (reason) => text(reason);

// The exec behind one reject: `<ank> reject <id> --reason <text>` in the repo
// root. Refuses an empty reason: ank needs one, and the button waits for it.
export function rejectCommand({ ank, root, id, reason }) {
  if (typeof id !== "string" || !RATIFIABLE.test(id)) throw new Error(`not an ADR or spec id: ${id}`);
  if (typeof root !== "string" || root === "") throw new Error("no repo root to reject in");
  if (!isAnk(ank)) throw new Error(`not ank: ${ank}`);
  const why = rejectReason(reason);
  if (!why) throw new Error("a reject needs a reason");
  return { program: ank, args: ["reject", id, "--reason", why], cwd: root };
}

// The notify() payload for what `ank reject <id>` answered; `result` is the
// exec result { code, stdout, stderr }, or null when `program` could not start.
// A refusal carries ank's own message.
export function rejectOutcome(id, result, program = "ank") {
  if (result && result.code === 0) {
    return { title: `Rejected ${id}`, body: text(result.stdout) || `ank reject ${id} succeeded`, level: "success" };
  }
  const body = !result
    ? `${program} could not be started`
    : result.failed
      ? result.reason
      : text(result.stderr) || text(result.stdout) || `ank reject exited ${result.code}`;
  return { title: `ank refused to reject ${id}`, body, level: "error" };
}

// The line under the review's title: kind, id and state.
export function reviewMeta(kind, id) {
  return `${kind === "spec" ? "Spec" : "ADR"} · ${id} · proposed`;
}

// What the review shows of readerView(): the rule, the scope line and the body
// (markdown); each null when the entity has none.
export function reviewLines(view) {
  const scope = Array.isArray(view?.scope) ? view.scope : [];
  return {
    rule: text(view?.rule) || null,
    scope: scope.length ? `Scope: ${scope.join(", ")}` : null,
    body: text(view?.body) || null,
  };
}

const count = (k, word) => `${k} ${word}${k === 1 ? "" : "s"}`;

// The Corpus health dialog's text, from the header pill's counts.
export function healthText({ faults = 0, signals = 0, repo = "" } = {}) {
  const f = Number(faults) || 0;
  const s = Number(signals) || 0;
  const parts = [f ? count(f, "fault") : null, s ? count(s, "signal") : null].filter(Boolean);
  const where = repo ? ` in ${repo}` : "";
  const summary = parts.length ? `${parts.join(" and ")}${where}.` : `No finding${where}.`;
  const meanings = [];
  if (f > 0) meanings.push("A fault breaks an invariant: ank done and claims may refuse until it is fixed.");
  if (s > 0) meanings.push("A signal is owed by unsettled work: worth a look, nothing is blocked.");
  return { summary, meanings };
}

// The Herdr command that opens a terminal tab in the repo root running ank
// check, left open on a shell so the person reads what it listed.
export function checkCommand({ root, platform, shell } = {}) {
  if (typeof root !== "string" || root === "") throw new Error("no repo root to check");
  const argv = platform === "windows"
    ? ["pwsh", "-NoExit", "-Command", "ank check"]
    : [shell || "sh", "-c", "ank check; exec \"${SHELL:-sh}\""];
  return { name: "tab.new", args: { folder: root, name: "ank check", argv } };
}
