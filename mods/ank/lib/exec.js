// What the mod gives herdr's exec, and what it keeps when exec rejects.
// herdr's exec times out after 30 s unless told otherwise, and an ank read
// can take longer on a loaded Windows workstation: every exec passes
// execOptions. A rejection (a timeout, a program that cannot start) is kept as
// a failure carrying its reason, so the views say what happened instead of
// "could not be started" or "no contract in the output". Pure: no herdr,
// gpui-kit or gpui-base import (ADR-5872).

// Milliseconds; herdr caps a timeout at 600000.
export const EXEC_TIMEOUT = 120000;

export const execOptions = (cwd) => ({ cwd, timeout: EXEC_TIMEOUT });

const isAnk = (program) => /^ank(\.cmd|\.exe)?$/i.test(String(program ?? "").split(/[\\/]/).pop());

// What a run is called in a message: "ank status", "git rev-parse".
const label = (program, args) => `${isAnk(program) ? "ank" : program}${args?.[0] ? ` ${args[0]}` : ""}`;

const said = (error) => String(typeof error === "string" ? error : error?.message ?? "").trim();

// Why exec rejected, in one line.
export function failureReason(program, args, error) {
  const msg = said(error);
  if (/timed?\s*out|timeout/i.test(msg)) return `${label(program, args)} timed out after ${Math.round(EXEC_TIMEOUT / 1000)} s`;
  if (/not found|no such|cannot find|enoent|not installed|not recognized/i.test(msg)) return `${program} could not be started: ${msg}`;
  return msg ? `${label(program, args)} failed: ${msg}` : `${label(program, args)} failed`;
}

// A rejected exec as a result nothing reads as output: no code, empty streams.
export const failure = (program, args, error) => ({ failed: true, code: null, stdout: "", stderr: "", reason: failureReason(program, args, error) });

// Whether the program ran and answered, refusals included.
export const ran = (r) => Boolean(r) && !r.failed;
