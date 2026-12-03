---
id: LOG-85af3b80f99c
type: log
title: "Lapsed rows keep status claimed with lapsed: true, so notify.js and the Ready/Blocked split need no"
created: 2026-12-03T12:34:48Z
author: worker-lapsed
scope:
  - mods/ank/**
  - tests/**
about: TASK-985ab955d532
seq: 2
schema: 4
version: 1
---

 change. Limit: other agents' lapsed claims come from the repo-wide context read; when the reader itself holds a claim, context is in execution mode and lists no task, so those rows are not drawn then (same limit as Ready). A lapsed task gets no last log line (heldIds reads status only). Glyph stays the spinner; only the holder is dimmed (t.dim+88) with tooltip 'claim lapsed'.
