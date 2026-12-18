// One ank call in flight, and at most one more owed: requests landing while a
// call runs mark one more, made when it lands, with no timer (ADR-5468,
// ADR-ff77). Pure: no herdr, gpui-kit or gpui-base import (ADR-5872).

export const flight = () => ({ running: false, owed: false });

// A request: true when the caller starts the call now, false when one is
// running and this request is owed instead.
export function takeOff(f) {
  if (f.running) {
    f.owed = true;
    return false;
  }
  f.running = true;
  return true;
}

// The call landed: true when one more is owed (the caller makes it, still in
// flight), false when the flight is over.
export function land(f) {
  if (f.owed) {
    f.owed = false;
    return true;
  }
  f.running = false;
  return false;
}

// One run per key at a time: asks of `key` while start() runs share its
// promise; once it settles, resolved or rejected, the next ask runs again.
export function once(inflight, key, start) {
  if (inflight.has(key)) return inflight.get(key);
  const p = Promise.resolve()
    .then(start)
    .finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}
