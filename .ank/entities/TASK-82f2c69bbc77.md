---
id: TASK-82f2c69bbc77
type: task
slug: notifications-for-the-ank-repos-under-the-open-t
title: Notifications for the ank repos under the open terminals
created: 2026-12-03T10:50:41Z
author: seanl@sean-laptop
status: done
scope:
  - mods/ank/**
  - tests/**
blocked_by: [TASK-028c74e9e62f, TASK-c7d1f5267a21]
done_criteria: |
  The mod posts a notify() for each change the notification diff reports (proposal arrived, task taken with its holder, task done, task handed back) in the repo shown and in every other ank repo under the cwd of an open terminal, the set following terminals() as they open and close; each repo is watched on its .ank and refs/ank folders as ADR-5468 requires (no timer); the first read of a repo posts nothing; each notification carries the anchor matching the theme and an action that opens the entity in the reader. mod-check and unit pass, and a herdr-app shot of a notification raised by a claim in a second repo is attached as proof.
criteria_by: creator
verify: [mod-check, unit]
proof:
  - type: test
    ref: local/04ccb4a9167a@6b0d373
    tree: scope/09d849251f43
    criteria: 299c7324c8c5
    verifier: mod-check@eb2d5a0db17e
    via: verifier
  - type: test
    ref: local/3a99420e555e@6b0d373
    tree: scope/09d849251f43
    criteria: 299c7324c8c5
    verifier: unit@60f17394a545
    via: verifier
schema: 4
version: 4
---
