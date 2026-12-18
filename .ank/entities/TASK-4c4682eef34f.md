---
id: TASK-4c4682eef34f
type: task
slug: search-and-focus-resolution-keep-one-ank-call-in
title: Search and focus resolution keep one ank call in flight
created: 2026-12-18T10:14:41Z
author: claude-opus:perf
status: done
scope:
  - mods/ank/**
  - tests/**
  - RECIPE.md
blocked_by: []
done_criteria: |
  Per ADR-ff77793068f4 and ADR-54688e8ada98: typing in the panel search runs at most one ank find at a time and, when it returns, one more for the latest query if it moved, with no timer; a focus change to a folder already resolved during the session reuses that resolution instead of running ank status and git again; the single-flight and the cache are lib functions covered by node tests; mod-check and unit pass.
criteria_by: creator
verify: [mod-check, unit]
proof:
  - type: test
    ref: local/04ccb4a9167a@129461c
    tree: scope/5b98d9c80e89
    criteria: 7763039aae35
    verifier: mod-check@eb2d5a0db17e
    via: verifier
    reused: local
    by: claude-opus:perf
  - type: test
    ref: local/00978a6debeb@129461c
    tree: scope/5b98d9c80e89
    criteria: 7763039aae35
    verifier: unit@60f17394a545
    via: verifier
    reused: local
    by: claude-opus:perf
schema: 4
version: 3
---
