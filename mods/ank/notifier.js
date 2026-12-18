// The notifier: posts a notify() for each change the notification diff reports
// in the repo the panel shows and in every other ank repo under the cwd of an
// open terminal. Each repo is watched on its .ank/ and refs/ank folders
// (ADR-5468): no timer, no poll; the set follows terminals() because the panel
// calls sync() from its render, which herdr runs again when terminals change.
// The model is lib/notifier.js (ADR-5872); this file only calls herdr.
import { exec, notify, terminals, theme, watchFolder } from "herdr";
import { execOptions, failure } from "./lib/exec.js";
import { GIT_ARGS, parentDir, touches, corpusChanges } from "./lib/repo.js";
import { terminalCwds } from "./lib/pick.js";
import { announcements } from "./lib/notify.js";
import { watchSet, watchPlan, repoKey, repoGroup, fresh, notice, NOTIFY_READS, readSnapshot, owesProposals, fedByPanel } from "./lib/notifier.js";
import { PROPOSED_READ } from "./lib/sections.js";

const run = (program, args, cwd) => exec(program, args, execOptions(cwd)).catch((e) => failure(program, args, e));

export class Notifier {
  // `shown` answers the repo the panel shows, or null.
  constructor({ cx, ank, shown }) {
    this.cx = cx;
    this.ank = ank;
    this.shown = shown;
    this.entries = new Map(); // repoKey -> { repo, group, snapshot, watches, alive, loading, dirty }
    this.said = {}; // group + id -> the phase last said, so worktrees of one repo say a change once
    this.signature = null; // the terminal cwds and the repo shown the set was last built from
    this.generation = 0;
    this.fed = null; // { key, results }: the panel's last round of reads
  }

  // The panel's round of reads for the repo it shows ({ status, open, review }
  // as NOTIFY_READS and PROPOSED_READ give them): that repo is never read here.
  feed(repo, results) {
    const key = repoKey(repo.root);
    this.fed = { key, results };
    const entry = this.entries.get(key);
    if (entry) this.digest(entry, results);
  }

  // Cheap when nothing moved: the set is rebuilt only when the terminal cwds or
  // the repo shown change.
  sync() {
    const cwds = terminalCwds(terminals());
    const shown = this.shown();
    const signature = JSON.stringify([shown?.root ?? null, cwds]);
    if (signature === this.signature) return;
    this.signature = signature;
    const generation = ++this.generation;
    this.cx.spawn(async () => {
      const probes = await Promise.all(cwds.map(async (cwd) => {
        const ank = await run(this.ank, ["status", "--json"], cwd);
        const git = ank && ank.code === 0 ? await run("git", GIT_ARGS, cwd) : null;
        return { cwd, ank, git };
      }));
      if (generation !== this.generation) return; // terminals moved on while ank answered
      const plan = watchPlan([...this.entries.keys()], watchSet(this.shown(), probes));
      for (const key of plan.drop) this.stop(key);
      for (const repo of plan.add) this.start(repo);
    });
  }

  stop(key) {
    const entry = this.entries.get(key);
    if (!entry) return;
    entry.alive = false;
    for (const w of entry.watches) w.cancel();
    entry.watches = [];
    this.entries.delete(key);
  }

  // The first read is kept, not said; then one loop per watched folder.
  start(repo) {
    const entry = { repo, group: repoGroup(repo), snapshot: null, watches: [], alive: true, loading: false, dirty: false };
    this.entries.set(repoKey(repo.root), entry);
    this.cx.spawn(async () => {
      // The repo the panel shows starts from the panel's last read, if any.
      const fed = this.fed?.key === repoKey(repo.root) ? this.fed.results : null;
      if (fed) this.digest(entry, fed);
      else if (!fedByPanel(repo.root, this.shown())) await this.read(entry);
      for (const dir of repo.watch) this.cx.spawn(() => this.loop(entry, dir));
    });
  }

  // A folder that does not exist yet (refs/ank before the first claim) rejects
  // the watch: its parent is watched instead, its batches filtered to it.
  async loop(entry, dir) {
    const wait = async (d) => {
      const pending = watchFolder(d);
      entry.watches.push(pending);
      try {
        return await pending;
      } finally {
        entry.watches = entry.watches.filter((w) => w !== pending);
      }
    };
    while (entry.alive) {
      let paths;
      try {
        paths = await wait(dir);
      } catch {
        if (!entry.alive) return;
        try {
          paths = await wait(parentDir(dir));
        } catch {
          return; // neither the folder nor its parent can be watched
        }
        if (!touches(paths, dir)) continue;
      }
      // A batch of only .ank/index.db* is an ank read hearing itself.
      if (!entry.alive || !corpusChanges(paths).length) continue;
      if (fedByPanel(entry.repo.root, this.shown())) continue; // the panel reads it and feeds us
      await this.read(entry);
    }
  }

  // One round of reads (or the panel's, fed) diffed against the last snapshot,
  // and the news said. A failed or foreign read keeps the last snapshot.
  digest(entry, results) {
    if (!entry.alive) return;
    const now = readSnapshot(results);
    if (!now) return;
    const before = entry.snapshot;
    entry.snapshot = now;
    // The first read of a repo says nothing: announcements(null, now) is empty.
    const { out, last } = fresh(this.said, entry.group, announcements(before, now));
    this.said = last;
    const background = theme()?.background;
    for (const a of out) notify(notice(a, { root: entry.repo.root, ank: this.ank, background, at: Date.now() }));
  }

  // One read at a time per repo; events landing meanwhile owe one more.
  async read(entry) {
    if (entry.loading) {
      entry.dirty = true;
      return;
    }
    entry.loading = true;
    try {
      do {
        entry.dirty = false;
        const root = entry.repo.root;
        const outs = await Promise.all(NOTIFY_READS.map((r) => run(this.ank, r.args, root)));
        if (!entry.alive) return;
        const results = {};
        NOTIFY_READS.forEach((r, i) => (results[r.key] = outs[i]));
        // The queue only when status counts one: ank review never runs (ADR-ff77).
        if (owesProposals(results.status)) {
          results.review = await run(this.ank, PROPOSED_READ.args, root);
          if (!entry.alive) return;
        }
        this.digest(entry, results);
      } while (entry.dirty && entry.alive);
    } finally {
      entry.loading = false;
    }
  }
}
