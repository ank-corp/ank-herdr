---
id: TASK-5fc4acf51934
type: task
slug: ank-reads-survive-slow-machines-explicit-exec-ti
title: "ank reads survive slow machines: explicit exec timeout, true failure reason"
created: 2026-12-18T11:41:10Z
author: claude-opus:perf
status: open
scope:
  - mods/ank/**
  - tests/**
  - RECIPE.md
blocked_by: []
done_criteria: |
  Every ank read the mod runs through herdr's exec passes an explicit timeout taken from one lib constant (at least 120000 ms, herdr's default being 30000); a rejected exec is kept with its reason instead of becoming null, and the panel, the reader, Recent and the graph show that reason (e.g. 'ank status timed out') instead of '<ank> could not be started' or 'ank find --json: no contract in the output'; the wording of the failure is a lib function covered by node tests; RECIPE.md's Watch out names exec's 30 s default; mod-check and unit pass.
criteria_by: creator
verify: [mod-check, unit]
schema: 4
version: 1
---

Seen 2026-12-18 with the installed pre-perf mod: the sidebar said 'ank.cmd could not be started' and the graph 'ank find --json: no contract in the output'. Every exec is wrapped in .catch(() => null), so a timeout (herdr.d.ts: exec timeout defaults to 30 s) reads as 'could not be started', and an empty find output as a contract error. ank reads take 2-6 s cold and above 20 s under contention on this workstation.
