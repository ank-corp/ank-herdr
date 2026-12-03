<p align="center"><picture>
<source media="(prefers-color-scheme: dark)" srcset="docs/assets/header-dark.svg">
<img src="docs/assets/header.svg" alt="ank, an arrow, then Herdr" width="320" height="88"></picture></p>

<h1 align="center">ank for Herdr</h1>

<p align="center"><strong>Your <a href="https://ank.dekrow.com">ank</a> tasks and decisions, beside your terminals.</strong><br>
A <a href="https://herdr.dev">Herdr</a> layout with an ank card, a reader pane, a graph tab and notifications.</p>

<p align="center"><a href="https://herdr.dev/layouts"><img alt="Herdr layout" src="https://img.shields.io/badge/herdr-layout-8839ef"></a>
<a href="https://github.com/haksolot/ank"><img alt="ank 0.9.5 or later" src="https://img.shields.io/badge/ank-%E2%89%A5%200.9.5-1f2328"></a>
<img alt="Windows, macOS, Linux" src="https://img.shields.io/badge/platform-windows%20%7C%20macos%20%7C%20linux-lightgrey">
<a href="LICENSE"><img alt="Licence" src="https://img.shields.io/badge/licence-Apache--2.0-blue"></a></p>

<p align="center"><img src="preview.png" alt="The ank layout in Herdr: the sidebar, a terminal, and the ank card with Needs you, In progress, Ready and Blocked"></p>

The **ank card** sits next to your panes. It follows the repo of the focused
terminal and shows what needs you, what your agents are doing, and what is
ready to start. Click any item to read it, review proposals in place, and get
notified when an agent takes or finishes a task.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/graph-flow.png" alt="Flow view"><br><b>Flow</b>: decisions, then tasks in the order they unblock.</td>
    <td width="50%"><img src="docs/screenshots/graph-board.png" alt="Board view"><br><b>Board</b>: every entity by state.</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/graph-map.png" alt="Map view"><br><b>Map</b>: tasks, decisions and the files they cover.</td>
    <td width="50%"><img src="docs/screenshots/reader-notification.png" alt="Reader pane and a notification"><br><b>Reader and notifications</b>: open any entity beside your terminals.</td>
  </tr>
</table>

## Install

In Herdr, ask your agent:

```text
Read ~/.config/herdr-app/AGENTS.md, then add this layout: herdr.dev/layouts/ank-corp/ank-herdr
```

<details>
<summary>Or install by hand</summary>

1. Copy `layouts/ank.json` and `layouts/ank.svg` into `~/.config/herdr-app/layouts/`,
   and `mods/ank/` and `mods/ank-tabs/` into `~/.config/herdr-app/mods/`.
   If a name is taken, rename the new copy instead of overwriting.
2. Check both mods: `herdr-app check ~/.config/herdr-app/mods/ank`, then the same
   for `mods/ank-tabs`.
3. Pick **ank** in Herdr's layouts (`ctrl-shift-l`).

Your own layout is left as it was. Delete the copies to remove it.

</details>

**Requires** [ank](https://ank.dekrow.com) 0.9.5 or later and `git` on your `PATH`.
Works on Windows, macOS and Linux (tested on Windows 11).

## What it runs

The mod only runs `ank` and `git` on your machine, reads nothing else, and makes
no network calls. It reads with `ank status`, `find`, `review`, `context`, `show`
and `graph`, and writes only when you click **Accept** or **Reject**
(`ank accept`, `ank reject`). It never claims or closes a task. **ank check** and
the agents you start run in their own visible tabs.

The full list, and how everything is built, is in [RECIPE.md](RECIPE.md).

## Development

```sh
node --test tests/
herdr-app check mods/ank
herdr-app check mods/ank-tabs
```

`mods/ank-tabs/` is a copy of Herdr's tab bar (0.1.18) with the anchor toggle
added. It does not pick up later fixes to Herdr's tab bar until it is copied
again.

## License

[Apache 2.0](LICENSE). The Herdr icon in the header comes from
[Herdr](https://github.com/herdrdev/herdr) (Apache 2.0); its attribution is kept
in the SVG.
