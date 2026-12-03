---
id: ADR-d1f83d11fd92
type: adr
slug: the-ank-layout-ships-its-own-tab-bar-ank-tabs
title: The ank layout ships its own tab bar, ank-tabs
created: 2026-12-03T10:50:07Z
author: seanl@sean-laptop
status: proposed
scope:
  - layouts/**
  - mods/ank-tabs/**
constraint: |
  layouts/ank.json places the ank panel as a card in work-body beside the panes, and points its tab bar at mods/ank-tabs, a clone of Herdr's tabs mod whose only change is an icon-only anchor toggle left of the + button; when Herdr's tabs mod changes, ank-tabs is cloned again and the toggle reapplied.
schema: 4
version: 1
---

Herdr's tabs mod writes its Files and Changes buttons by hand and is replaced whole on every update; there is no slot for another mod's button. A clone is the only way to put the toggle where Files and Changes are. The cost: the clone never gets Herdr's fixes to the tab bar. Keeping the change to one block makes reapplying it after a re-clone mechanical.
