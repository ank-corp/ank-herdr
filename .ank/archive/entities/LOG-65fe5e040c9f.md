---
id: LOG-65fe5e040c9f
type: log
title: Notifier in mods/ank/notifier.js, pure parts in lib/notifier.js (watchSet, watchPlan, repoGroup,
created: 2026-12-03T11:54:09Z
author: worker-notify
scope:
  - mods/ank/**
  - tests/**
about: TASK-82f2c69bbc77
seq: 2
schema: 4
version: 1
---

 fresh, notice, readSnapshot). Set = repo shown + ank repos under terminalCwds(terminals()), rebuilt from the panel's render only when the cwds or the shown root change (signature), stale probes dropped by a generation counter; repos leaving the set get their watchFolder promises cancelled. Each repo: first read kept silently, then one watch loop on .ank and refs/ank (parent fallback as the panel), index.db-only batches ignored via corpusChanges. Worktrees of one repo share refs/ank, so a claim shows in every worktree's status: notifications are deduped per common git dir by phase (proposed/held/left), done and handed back both count as 'left' since a task done on one branch reads as open on another. Body is prefixed with the repo name. Not handled: two panels open at once would each notify.
