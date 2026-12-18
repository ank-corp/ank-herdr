---
id: LOG-9f6376dcaa1b
type: log
title: "Not done here, worth a task: ank show LOG-<id> --json carries 'about: <subject id>' in its content,"
created: 2026-12-18T10:47:19Z
author: claude-opus:perf
scope:
  - mods/ank/**
  - tests/**
  - RECIPE.md
about: TASK-6d922d04768f
seq: 3
schema: 4
version: 1
---

 so a reload could show each new LOG id (usually 1-2) and then re-show only its subject; that would also catch amends to ADRs and attests on done tasks, which the LOG-set rule leaves stale until their find row moves.
