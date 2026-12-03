# ank for Herdr

**Your [ank](https://ank.dekrow.com) tasks and decisions, beside your terminals.**
A [Herdr](https://herdr.dev) layout and mod that shows what needs you, what your
agents are working on and what is ready to start, in the repository you are
working in.

![The ank layout in Herdr: terminals on the left, the ank card on the right](preview.png)

## What you get

- **The ank card.** The corpus of the repo the focused terminal is in, as four
  groups: **Needs you** (proposals to ratify), **In progress** (who holds each
  task, and their last log line), **Ready**, and **Blocked**, folded. It follows
  you from terminal to terminal, or stays on a repo you pick.
- **A reader pane.** A click opens any task, ADR or spec beside your terminals.
- **Review in place.** A proposal opens a dialog that accepts it, or rejects it
  with a reason.
- **Hand work to an agent.** Start an installed agent on a Ready task, or jump
  to the terminal of the agent holding one.
- **The graph tab.** Flow, Board and Map views of the whole corpus, with search,
  filters, pan and zoom.
- **Recent and search.** The latest activity, and any entity by name.
- **Notifications.** A proposal arrives, a task is taken, done or handed back:
  in every ank repo under your open terminals.
- **One toggle.** An anchor in the tab bar shows and hides the card.

Everything is drawn in your Herdr theme and fonts.

## Install

Ask an agent running in Herdr:

> Read ~/.config/herdr-app/AGENTS.md, then add this layout: herdr.dev/layouts/ank-corp/ank-herdr

Or by hand, into your Herdr home (`~/.config/herdr-app`, or `HERDR_APP_HOME`):

1. Copy `layouts/ank.json` into `layouts/`, and `mods/ank/` and `mods/ank-tabs/`
   into `mods/`. If a name is taken, rename the new copy (and its `mod` name in
   the layout) instead of overwriting.
2. Check both mods:
   ```sh
   herdr-app check ~/.config/herdr-app/mods/ank
   herdr-app check ~/.config/herdr-app/mods/ank-tabs
   ```
3. Switch to the layout with `ctrl-shift-l`, or:
   ```sh
   herdr-app do layout.switch '{"name":"ank"}'
   ```

Your own layout stays as it was. Delete the three copies to remove it.

**Only the card?** Copy `mods/ank/` and add a block with
`"content": { "mod": "ank" }` to your own layout. Without `ank-tabs` there is
no toggle.

### Requirements

- [ank](https://ank.dekrow.com) on the `PATH` Herdr sees (JSON contract 1,
  tested with 0.9.5).
- `git` on the same `PATH`.
- On Windows, `pwsh` for the ank check tab.

## What's in the repo

| Path | What it is |
| --- | --- |
| `layouts/ank.json` | Herdr's `main` window, with the ank card beside the panes and its own tab bar. |
| `mods/ank/` | The card, the reader pane, the dialogs, the graph tab and the notifications. |
| `mods/ank-tabs/` | A copy of Herdr's tab bar (`tabs` 0.1.18), with the anchor toggle and the anchor icon on ank tabs. |
| `RECIPE.md` | The brief to build it all from scratch. |
| `tests/` | Unit tests for the mod's logic, run on recorded ank output. |

Herdr's tab bar has no slot for another mod's button, so the layout ships its
own copy. That copy only picks up Herdr's later fixes to the tab bar when it is
cloned again.

## What it runs and touches

The mod runs these programs with Herdr's `exec` (`ank` is `ank.cmd` on
Windows):

- **Reads**, in the repo shown and in each ank repo under an open terminal,
  again whenever its `.ank/` or `refs/ank` change:
  - `ank status --json`, `ank find --status open --json`, `ank review --json`,
    `ank context --json`;
  - `ank show <id> --json`, `ank find "" --json`, `ank find <query> --json` and
    `ank graph --json`, for the reader, the dialogs, Recent, the search and the
    graph tab;
  - `git rev-parse --path-format=absolute --show-toplevel --git-common-dir`, to
    find a repo's root and its `refs/ank`.
- **Writes**, only when you click:
  - `ank accept <id>` and `ank reject <id> --reason <text>`.

  It never claims, logs, releases or closes a task.

It also opens Herdr tabs that run in plain sight:

- **ank check**, from the corpus health dialog. The mod never runs it itself,
  because it prunes stale claim refs.
- **An agent you pick**, whose first message asks it to claim the task under
  its own ank identity.

It watches the `.ank/` and `refs/ank` folders of those repos. It reaches no
network and reads no files itself. In Herdr's `localStorage` it keeps the last
repo shown and the graph's last view. `ank-tabs` keeps the Files and Changes
panel's state per space, as Herdr's tab bar does.

## Development

The mod's logic lives in `mods/ank/lib/`, free of Herdr imports, and is tested
with Node:

```sh
node --test tests/
herdr-app check mods/ank
herdr-app check mods/ank-tabs
```

Tasks and decisions for this repo are kept in ank: run `ank context <path>`
before changing a file.
