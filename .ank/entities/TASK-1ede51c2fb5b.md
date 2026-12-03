---
id: TASK-1ede51c2fb5b
type: task
slug: lib-view-models-for-the-redesigned-panel
title: "lib: view models for the redesigned panel"
created: 2026-12-03T10:50:37Z
author: seanl@sean-laptop
status: done
scope:
  - mods/ank/**
  - tests/**
blocked_by: []
done_criteria: |
  lib/ holds, with node --test tests for each: the four groups from status, find, review and context (Needs you = proposed ADRs and specs, In progress = claimed, Ready = claimable, Blocked = open and not claimable); the owed signal count (signals minus unowed, carried by statusView); the reader model from ank show --json (frontmatter facts, body, log and machinery merged newest first, machinery messages humanized: 'created', 'edited <field>'); the Recent feed from find plus show results (newest 25 entities, 60 entries, grouped Today, Yesterday, then date); the notification diff between two reads (proposal arrived, task taken with holder, task done, task handed back; nothing on the first read of a repo); the agent matcher for a task id over agents(), panes(), spaces() and terminals() shapes (tab named after the id, pane named after it, live terminal whose argv, name or labels name it); the anchor file picked from the theme background luminance. acceptGate no longer requires the default branch, per the ADR superseding ADR-99bc. mod-check and unit pass.
criteria_by: creator
verify: [mod-check, unit]
method: tdd
proof:
  - type: test
    ref: local/04ccb4a9167a@61d2c09
    tree: scope/5bd3fc2b2ad2
    criteria: 241871d59266
    verifier: mod-check@eb2d5a0db17e
    via: verifier
  - type: test
    ref: local/cf8043ddfe87@61d2c09
    tree: scope/5bd3fc2b2ad2
    criteria: 241871d59266
    verifier: unit@60f17394a545
    via: verifier
schema: 4
version: 3
---
