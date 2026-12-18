---
id: TASK-6ef2dcd65893
type: task
slug: reader-startup-and-recent-drop-the-reads-they-do
title: "Reader, startup and Recent: drop the reads they do not need"
created: 2026-12-18T10:14:49Z
author: claude-opus:perf
status: done
scope:
  - mods/ank/**
  - tests/**
  - RECIPE.md
blocked_by: [TASK-6d922d04768f]
done_criteria: |
  Per ADR-ff77793068f4: the reader runs ank status only when the entity shown is a proposal; panel startup runs ank status and git once per folder, not once in restore and again in follow for the same root; Recent runs its ank show calls through the lib pool, at most 8 at a time; mod-check and unit pass.
criteria_by: creator
verify: [mod-check, unit]
proof:
  - type: test
    ref: local/04ccb4a9167a@7ab27c0
    tree: scope/2048e96ca9f2
    criteria: d36c3156aaf5
    verifier: mod-check@eb2d5a0db17e
    via: verifier
    reused: local
    by: claude-opus:perf
  - type: test
    ref: local/78e5ec3ff865@7ab27c0
    tree: scope/2048e96ca9f2
    criteria: d36c3156aaf5
    verifier: unit@60f17394a545
    via: verifier
    reused: local
    by: claude-opus:perf
schema: 4
version: 5
---
