---
id: ADR-d1628d3bebb2
type: adr
slug: panel-built-from-herdr-s-shipped-panel-component
title: Panel built from Herdr's shipped panel components
created: 2026-12-03T10:50:07Z
author: seanl@sean-laptop
status: accepted
scope:
  - mods/ank/**
constraint: |
  The panel, its dialogs, its reader pane and its graph tab reuse the shapes of Herdr's shipped mods (the Files and Changes card with its 42px header, the Agents rows, group headers and status glyphs, the confirm and prompt dialogs, icon buttons shown on hover, the tab bar's toggle buttons, icons from mods/workspace-chrome, lucide-style icons in the mod's folder, or the mod's anchor) and the panel shows four groups only: Needs you, In progress, Ready, and Blocked folded by default.
amends: [ADR-df0284618122]
ratified: 1c0c5c41f6dc
anchor: 99e51e3e2d25f333403737832e571fb885cf3141
verified:
  - by: seanl@sean-laptop
    at: 2026-12-03T11:20:44Z
schema: 4
version: 3
---

The first panel drew its own flat column: four sections, status words, ids on every row, the blocked_by tree and the constraints in full. It read as a foreign object in Herdr and was hard to scan. The mockup validated on 2026-12-03 rebuilt it from the shipped mods' parts and kept only what asks something of the person.

Dropped: the branch and identity line (the status bar shows the branch), the blocked_by tree (Blocked is a folded count), the constraints of the focused folder (ank context gives them to agents), ids on rows (in tooltips).

This amends ADR-df02 on one point: Herdr's toast draws notification icons as pictures, untinted, so the anchor ships twice with fixed fills (light for dark themes, dark for light ones), picked from the theme's background. Everything else still takes its colors from theme().
