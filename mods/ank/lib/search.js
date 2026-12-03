// The panel's search: `ank find <query> --json` and its results as rows of
// kind, title and state. Pure: no herdr, gpui-kit or gpui-base import (ADR-5872).
import { parseContract } from "./adapters.js";

// The args of the read for `query`, or null when there is nothing to search.
export function searchArgs(query) {
  const q = String(query ?? "").trim();
  return q ? ["find", q, "--json"] : null;
}

// The letter of a kind's glyph: A for an ADR, S for a spec, T for a task.
export const kindLetter = (kind) => (kind === "adr" ? "A" : kind === "spec" ? "S" : "T");

// The state shown at the row's end: the word before any detail
// ("claimed:worker-a" -> "claimed"), underscores as spaces.
export const stateLabel = (r) => String(r?.state ?? r?.status ?? "").split(":")[0].replace(/_/g, " ");

// The results of `ank find <query> --json`, in its order.
export function searchResults(stdout) {
  const f = parseContract(stdout, "find");
  return (Array.isArray(f.results) ? f.results : []).map((r) => ({
    id: r.id,
    kind: r.kind ?? null,
    letter: kindLetter(r.kind),
    title: r.title ?? r.id,
    state: stateLabel(r),
  }));
}
