// Accepting a proposed ADR or spec from the ratification queue: a writing
// command the mod runs only at the person's click, on any branch (ADR-c5e7:
// ank ratifies through refs/ank/ratify/<id> and commits nothing).
// Pure: no herdr, gpui-kit or gpui-base import (ADR-5872).

const RATIFIABLE = /^(ADR|SPEC)-[0-9a-f]+$/;

const isAnk = (program) => /^ank(\.cmd|\.exe)?$/i.test(String(program ?? "").split(/[\\/]/).pop());

// Whether the accept buttons are live, from statusView(): as soon as ank status
// is read, whatever the branch (ADR-c5e7 supersedes the default-branch gate of
// ADR-99bc). `reason` is what a disabled button says.
export function acceptGate(status) {
  if (!status) return { enabled: false, reason: "ank status not read yet" };
  return { enabled: true, reason: null };
}

// The exec behind one accept: `<ank> accept <id>` in the repo root. `ank` is
// ankProgram(home()); the id must name an ADR or a spec, so no flag rides in.
export function acceptCommand({ ank, root, id }) {
  if (typeof id !== "string" || !RATIFIABLE.test(id)) throw new Error(`not an ADR or spec id: ${id}`);
  if (typeof root !== "string" || root === "") throw new Error("no repo root to accept in");
  if (!isAnk(ank)) throw new Error(`not ank: ${ank}`);
  return { program: ank, args: ["accept", id], cwd: root };
}

const text = (s) => (typeof s === "string" ? s.trim() : "");

// The notify() payload for what `ank accept <id>` answered. `result` is the
// exec result { code, stdout, stderr }, or null when `program` could not start.
// A refusal carries ank's own error message, which names the command that
// resolves it.
export function acceptOutcome(id, result, program = "ank") {
  if (result && result.code === 0) {
    return { title: `Accepted ${id}`, body: text(result.stdout) || `ank accept ${id} succeeded`, level: "success" };
  }
  const body = !result
    ? `${program} could not be started`
    : result.failed
      ? result.reason
      : text(result.stderr) || text(result.stdout) || `ank accept exited ${result.code}`;
  return { title: `ank refused to accept ${id}`, body, level: "error" };
}
