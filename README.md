# ank-herdr

A [Herdr](https://herdr.dev) desktop mod and layout for [ank](https://ank.dekrow.com), the stupid coordination tool.

![ank layout](preview.png)

- `mods/ank/`: a card showing the ank corpus of the repo the focused terminal is in, as four groups: Needs you (proposals to ratify), In progress, Ready, and Blocked folded. A click opens any task, ADR or spec in a reader pane beside the terminals; a proposal opens a review dialog that accepts it, or rejects it with a reason. From a Ready task you start an installed agent, from an In progress one you go to its agent. The header opens a graph tab (Flow, Board and Map views, with search and filters), the Recent activity, a search, the corpus health, and a chooser for another repo: the ank repos under your open terminals, or any folder. Notifications say when a proposal arrives or a task is taken, done or handed back, in every ank repo under your open terminals. The repo shown is remembered across restarts.
- `mods/ank-tabs/`: a clone of Herdr's own tab bar (the `tabs` mod, 0.1.18) with an anchor toggle left of `+` that shows and hides the ank card, and the anchor as the icon of the ank tabs. Herdr's tab bar has no slot for another mod's button, so the layout ships its own copy: it does not get Herdr's later fixes to the tab bar until it is cloned again.
- `layouts/ank.json`: Herdr's `main` window with that tab bar and the ank card beside the panes.

`RECIPE.md` is the brief to build it from scratch.

## Install

Ask an agent running in Herdr:

> Add herdr.dev/layouts/ank-corp/ank-herdr

Or copy the folders by hand into your Herdr home (`~/.config/herdr-app`, or `HERDR_APP_HOME`):

1. Copy `layouts/ank.json` to `layouts/`, and `mods/ank/` and `mods/ank-tabs/` to `mods/`. If a name is already taken, rename the new one (and its `mod` name in the layout) rather than overwrite.
2. Run `herdr-app check ~/.config/herdr-app/mods/ank` and `herdr-app check ~/.config/herdr-app/mods/ank-tabs`.
3. Switch to it: `herdr-app do layout.switch '{"name":"ank"}'`, or `ctrl-shift-l`. Your own layout stays as it was; deleting the three copies removes it.

To use only the card in your own layout, copy `mods/ank/` and add a block with `"content": { "mod": "ank" }`; without `ank-tabs` there is no toggle.

Requires [ank](https://ank.dekrow.com) (JSON contract 1, tested with 0.9.5) and `git` on the PATH Herdr sees; on Windows, `pwsh` for the ank check tab.

## What the mod runs

The mod runs programs on your machine with Herdr's `exec`, `ank` being `ank.cmd` on Windows:

- `ank status --json`, in the repo shown, in the focused terminal's folder when focus moves, and in each open terminal's folder, to find the ank repos there (for the chooser and the notifications).
- `ank find --status open --json` and `ank review --json`, in the repo shown and in each ank repo under an open terminal, whenever its `.ank/` or `refs/ank` change; `ank context --json` too in the repo shown, for what is ready.
- `ank show <id> --json`: for the claimed tasks' last log lines, the reader pane, the review dialog, Recent and the graph tab.
- `ank find "" --json` for Recent and the graph tab, `ank find <query> --json` for the search, and `ank graph --json` for the graph tab.
- `ank accept <id>` and `ank reject <id> --reason <text>`: its only writing commands, run when you click Accept or Reject, on any branch. It never claims, logs, releases or closes a task.
- `git rev-parse --path-format=absolute --show-toplevel --git-common-dir`, to find a repo's root and the folder holding `refs/ank`.

It also opens Herdr tabs that run programs in plain sight:

- **ank check**: Run ank check in the Corpus health dialog opens a terminal tab in the repo root running `ank check` (`pwsh -NoExit -Command "ank check"` on Windows, `sh -c 'ank check; exec "${SHELL:-sh}"'` elsewhere). The mod never runs it itself, because it writes: it prunes stale claim refs.
- **Start an agent**: a new tab running the installed agent you pick, whose first message asks it to claim the task under its own ank identity.

It watches the `.ank/` and `refs/ank` folders of the repo shown and of the ank repos under your open terminals, reaches no network, and reads no files itself. It keeps the root of the repo it last showed and the graph's last view in Herdr's `localStorage` for the mod; `ank-tabs` keeps the Files and Changes panel's state per space, as Herdr's tab bar does.
