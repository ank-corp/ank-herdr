---
id: TASK-942ca83ce2fd
type: task
slug: social-preview-image-for-the-repo-link
title: Social preview image for the repo link
created: 2026-12-03T13:23:34Z
author: claude-opus:t8
status: done
scope:
  - docs/**
blocked_by: []
done_criteria: |
  docs/assets/social-preview.png is 1280x640 (GitHub's size), dark Mocha, with the ank-to-Herdr logo, the title, the pitch, the repo address and the layout's terminal and ank card in full. mod-check and unit pass.
criteria_by: creator
verify: [mod-check, unit]
proof:
  - type: test
    ref: local/04ccb4a9167a@1820a5e
    tree: scope/c22c226b1187
    criteria: 4e9cce8db61d
    verifier: mod-check@eb2d5a0db17e
    via: verifier
  - type: test
    ref: local/2c569ad8c0af@1820a5e
    tree: scope/c22c226b1187
    criteria: 4e9cce8db61d
    verifier: unit@60f17394a545
    via: verifier
schema: 4
version: 3
---
