---
id: LOG-486755eeaddd
type: log
title: reader.js ported from the mockup's entity.js onto lib/reader.js readerView; routing helpers added
created: 2026-12-03T11:34:49Z
author: worker-reader
scope:
  - mods/ank/**
  - tests/**
about: TASK-c7d1f5267a21
seq: 2
schema: 4
version: 1
---

 to lib/reader.js (readerSelection, shownTab, readerPane, statusPill, firstTab, isProposal). openEntity finds the shown tab from spaces() (active space's active tab) rather than the focused pane, because a click in the panel card leaves no pane focused. main.js got 3 lines: the import, an init guard on props.reader, a render guard.
