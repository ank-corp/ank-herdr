---
id: LOG-678a1fdaee5a
type: log
title: RECIPE.md and README.md rewritten in f455f7b from the real files (mods/ank/*.js, lib/*.js,
created: 2026-12-03T12:00:19Z
author: worker-docs
scope:
  - RECIPE.md
  - README.md
  - preview.png
about: TASK-166fb05c85e4
seq: 4
schema: 4
version: 1
---

 mods/ank-tabs/main.js, layouts/ank.json) and ADRs c5e7, d162, d1f8, 2e3b and the older accepted ones. The graph tab is not in the criterion's list but is part of the mod: RECIPE covers it (toolbar, filters, Flow, Board, Map, selection, pan and zoom) and README lists its reads. Programs taken from a grep of exec and run calls: the card no longer runs ank context . --json nor ank graph --json (only the graph tab runs graph); it runs ank context --json at the root, ank show for claimed tasks, reader, review, Recent and graph, ank find "" and ank find <query>, ank accept and ank reject --reason; ank check runs only in a terminal tab (pwsh -NoExit on Windows). layouts/ank.json diffed against Herdr's main.json: only tabs -> ank-tabs and the ank block (340px, 260-640) in work-body. ank-tabs diffed against Herdr's tabs 0.1.18: the two ank-herdr blocks and the mods/ank-tabs paths. Observed, not changed: the graph tab watches .ank/ only, not refs/ank, so a claim alone may not refresh it (not verified on screen). preview.png not shot: left to the orchestrator. Verifiers: node --test tests/ 238/238, herdr-app check mods/ank and mods/ank-tabs pass.
