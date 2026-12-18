---
id: TASK-41a61f8bf7cf
type: task
slug: panel-reads-the-claims-last-logs-alongside-statu
title: Panel reads the claims' last logs alongside status
created: 2026-12-18T10:34:43Z
author: claude-opus:perf
status: open
scope:
  - mods/ank/**
  - tests/**
  - RECIPE.md
blocked_by: [TASK-6ef2dcd65893]
done_criteria: |
  Per ADR-ff77793068f4: a panel reload starts ank show for the tasks the previous round knew as claimed in the same Promise.all as status, open and context, then shows only the claims status newly reports; the choice of ids is a lib function covered by node tests; mod-check and unit pass.
criteria_by: creator
verify: [mod-check, unit]
schema: 4
version: 1
---
