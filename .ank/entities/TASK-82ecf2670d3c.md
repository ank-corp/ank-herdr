---
id: TASK-82ecf2670d3c
type: task
slug: readme-header-ank-to-herdr-logo-and-badges
title: "README header: ank-to-Herdr logo and badges"
created: 2026-12-03T13:19:23Z
author: claude-opus:t8
status: done
scope:
  - README.md
  - docs/**
blocked_by: []
done_criteria: |
  Sean's ask of 2026-12-03, after the ank repo's README: a centered header with the ank anchor, an arrow and the Herdr icon (light and dark SVGs under docs/assets/, the Herdr icon's Apache-2.0 attribution kept), the title, a two-line pitch and badges (Herdr layout, ank version, platforms, licence). mod-check and unit pass.
criteria_by: creator
verify: [mod-check, unit]
proof:
  - type: test
    ref: local/04ccb4a9167a@7f7a25c
    tree: scope/20bc91975a35
    criteria: 797ac3d3e3e1
    verifier: mod-check@eb2d5a0db17e
    via: verifier
  - type: test
    ref: local/1189b5ce50f5@7f7a25c
    tree: scope/20bc91975a35
    criteria: 797ac3d3e3e1
    verifier: unit@60f17394a545
    via: verifier
schema: 4
version: 3
---
