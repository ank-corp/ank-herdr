---
id: LOG-47a337bbe9a4
type: log
title: "ank reports a lapsed claim only through context --json: the task's state reads 'in_progress"
created: 2026-12-03T12:33:42Z
author: worker-lapsed
scope:
  - mods/ank/**
  - tests/**
about: TASK-985ab955d532
seq: 1
schema: 4
version: 1
---

 expired:<holder>' (ready false). status --json leaves it out of elsewhere and claim is null; find --status open leaves it out (in_progress). So today the panel draws it nowhere. Recorded from the demo repo as tests/fixtures/lapsed/. The reader's own lapsed claim comes as status.claim.lapsed true.
