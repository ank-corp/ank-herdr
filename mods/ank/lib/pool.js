// A bounded pool: what runs one ank process per entity runs it through here,
// a few at a time, so a refresh never starts dozens at once (ADR-ff77). Pure:
// no herdr, gpui-kit or gpui-base import (ADR-5872).

// Runs fn(item, i) over items with at most `limit` in flight (1 when the limit
// is under 1). onEach(item, result, i) is called as each lands; a rejection
// lands as null. stop(), when given, is asked before each start: true leaves
// the rest unstarted. Resolves to the results in the items' order.
export async function mapLimit(items, limit, fn, onEach, stop) {
  const list = Array.isArray(items) ? items : [];
  const out = new Array(list.length).fill(null);
  let next = 0;
  const worker = async () => {
    while (next < list.length) {
      if (stop?.()) return;
      const i = next++;
      let result = null;
      try {
        result = await fn(list[i], i);
      } catch {
        result = null;
      }
      out[i] = result;
      onEach?.(list[i], result, i);
    }
  };
  const n = Math.max(1, Math.min(Math.floor(limit) || 1, list.length));
  await Promise.all(Array.from({ length: list.length ? n : 0 }, worker));
  return out;
}
