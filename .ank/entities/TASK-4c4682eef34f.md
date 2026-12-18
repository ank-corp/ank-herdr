---
id: TASK-4c4682eef34f
type: task
slug: search-and-focus-resolution-keep-one-ank-call-in
title: Search and focus resolution keep one ank call in flight
created: 2026-12-18T10:14:41Z
author: claude-opus:perf
status: open
scope:
  - mods/ank/**
  - tests/**
  - RECIPE.md
blocked_by: []
done_criteria: |
  Per ADR-ff77793068f4 and ADR-54688e8ada98: typing in the panel search runs at most one ank find at a time and, when it returns, one more for the latest query if it moved, with no timer; a focus change to a folder already resolved during the session reuses that resolution instead of running ank status and git again; the single-flight and the cache are lib functions covered by node tests; mod-check and unit pass.
criteria_by: creator
verify: [mod-check, unit]
schema: 4
version: 1
---
