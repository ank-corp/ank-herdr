---
id: TASK-b8a2da0e5ace
type: task
slug: panel-and-notifier-read-proposals-without-ank-re
title: Panel and notifier read proposals without ank review
created: 2026-12-18T10:15:10Z
author: claude-opus:perf
status: in_progress
scope:
  - mods/ank/**
  - tests/**
  - RECIPE.md
  - README.md
blocked_by: []
done_criteria: |
  Per ADR-ff77793068f4: no read the panel (main.js) or the notifier runs is ank review; the Needs you queue and the notifier snapshot take proposals from 'ank find --status proposed --type adr --type spec --json', run only when status.queue > 0 and treated as empty otherwise; lib adapters and the read lists are covered by node tests; mod-check and unit pass.
criteria_by: creator
verify: [mod-check, unit]
schema: 4
version: 3
---
