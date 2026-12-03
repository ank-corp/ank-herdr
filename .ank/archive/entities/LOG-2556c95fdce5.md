---
id: LOG-2556c95fdce5
type: log
title: "The graph tab's props carry only root and ank, so it resolves its own watch set: ank status --json"
created: 2026-12-03T12:03:07Z
author: worker-graphwatch
scope:
  - mods/ank/**
  - tests/**
about: TASK-2c35c878060c
seq: 1
schema: 4
version: 1
---

 and git GIT_ARGS in its root, through resolveRepo (lib/graph.js graphWatch), falling back to .ank alone. Herdr calls close() only on the exported View, so main.js's close delegates to Graph.close, which cancels the pending watchFolder calls. Two watched folders can fire together (a done writes both), so load coalesces like the panel's reload (loading/dirty).
