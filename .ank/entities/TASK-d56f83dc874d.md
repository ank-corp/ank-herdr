---
id: TASK-d56f83dc874d
type: task
slug: layout-ank-card-in-work-body-and-the-ank-tabs-to
title: "Layout: ank card in work-body and the ank-tabs toggle"
created: 2026-12-03T10:50:41Z
author: seanl@sean-laptop
status: done
scope:
  - layouts/**
  - mods/ank-tabs/**
  - mods/ank/anchor*.svg
  - tests/**
blocked_by: []
done_criteria: |
  layouts/ank.json drops the right-hand ank column and puts the ank block in work-body after the panel stack (340px, min 260, max 640) so it is a card like Files and Changes; its tabs block uses mods/ank-tabs, a herdr-app mod.clone of tabs whose only change is a 26px icon-only button left of + showing mods/ank/anchor.svg, selected while the ank block shows, toggling it with layout.hide and layout.show, with a Show ank / Hide ank tooltip; mods/ank ships anchor.svg, anchor-light.svg and anchor-dark.svg from ank's favicon path; tests/layout.test.js checks the block placement and the tabs mod; herdr-app check passes on both mods.
criteria_by: creator
verify: [mod-check, unit]
proof:
  - type: test
    ref: local/04ccb4a9167a@0ac06df
    tree: scope/1a3e62496be8
    criteria: b92fe127a57a
    verifier: mod-check@eb2d5a0db17e
    via: verifier
  - type: test
    ref: local/4b706de477c1@0ac06df
    tree: scope/1a3e62496be8
    criteria: b92fe127a57a
    verifier: unit@60f17394a545
    via: verifier
schema: 4
version: 3
---
