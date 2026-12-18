# ank

Your [ank](https://ank.dekrow.com) tasks and decisions beside your terminals,
in Herdr's `main` window. An **ank card** beside the panes shows the corpus of
the repository the focused terminal is in, as four groups of what asks
something of you: proposals to ratify, tasks in progress, tasks ready to
start, and the blocked ones folded. A click opens
any entity in a **reader pane** beside the terminals; a proposal opens a
**review dialog** that accepts or rejects it. From the card's header you open
the **graph tab**, **Recent** activity, a **search**, and the **corpus
health**. **Notifications** tell you when a proposal arrives or a task is
taken, done or handed back, in every ank repo under your open terminals. The
layout's tab bar carries an anchor toggle that shows and hides the card.

![ank](preview.png)

## What you see

Everything is drawn in the person's Herdr theme and fonts, from the shapes of
Herdr's shipped mods: the Files and Changes card, the Agents rows, the confirm
and prompt dialogs, the tab bar's toggle buttons. Icons come from
`mods/workspace-chrome`, plus four of the mod's own (`anchor.svg`,
`graph.svg`, `fit.svg`, and the two toast anchors).

1. **Sidebar**, exactly as in `main`: brand, spaces, agents, footer.
2. **Tab bar** (42px), `main`'s, with one more button after Files and
   Changes: the **ank toggle**, the anchor and the label "Ank", drawn as
   Files and Changes are, `selected` background while the card is shown, no
   tooltip. A tab whose lead pane is the ank mod and
   has no program icon (the graph tab, a reader in its own tab) shows the
   anchor where the program icon would be.
3. **Work body**, an 8px padded row with 8px gaps: the active tab's panes as
   in `main`, the hidden Files/Changes panel, then the **ank card**, 340px
   (260 to 640): 10px radius, 1px `border`, `background`, 13px text.
4. **Status bar** (28px), as in `main`.

### The ank card

- **Header**, 42px, a `border` line under it: "ank" semibold, the repo's
  folder name in `dim` 12px, then:
  - a **health pill** when ank owes findings: "2 faults" bordered and
    written in `blocked`, else "3 signals" in `muted`; hidden when there are
    none (signals that owe nothing do not count). Click: the health dialog.
  - icon buttons, 14px icons, `selected` background while on: **graph**
    (`graph.svg`, "Graph of tasks and decisions"), **search**, **clock**
    (Recent activity), **folder** (show another repository; an `x` while the
    chooser is open).
- **Four groups**, in Agents rows (30px, 8px radius, `hover` background,
  `selected` on the entity the reader shows). A group header is its title in
  its color, its count in `dim`; an empty group is not drawn. Ids are only in
  tooltips (`TASK-2965… · title`).
  - **Needs you** (`blocked`): proposed ADRs and specs. Glyph: an `A` or `S`
    chip on `blocked` at 15%. A chevron on hover; the click opens the review
    dialog.
  - **In progress** (`working`): claimed tasks, by anyone. Glyph: Herdr's
    spinner. The title, the holder in `dim`, and a **terminal icon** when the
    agent working on it is found (tooltip "Go to <agent>"). Under it, the
    task's last log line in `muted` and its age ("12m", "3h", "2d").
    A task whose claim lapsed stays here with its last holder, drawn dimmer,
    tooltip "claim lapsed".
  - **Ready** (`dim`): open tasks ank judges claimable. Glyph: a ring in
    `idle`. On hover, a terminal icon, "Start an agent on it".
  - **Blocked** (`dim`), **folded by default**, a chevron at the right of its
    header: open tasks ank does not judge claimable. Glyph: a faded ring;
    titles in `muted`.
  - Nothing at all: "Nothing open. ank is quiet here."
- **Search**: the search button puts an input under the header ("Search
  titles, scopes, criteria", `accent` border). While it holds text the list is
  the results: "<n> found", then a kind chip (`T`, `A`, `S`), the title and
  the state ("open", "in progress", "accepted"). "Searching…", "Nothing
  matches “refund”."
- **Recent**: the clock button swaps the groups for the history, by day
  ("Today", "Yesterday", "2026-11-28"): a filled `accent` dot for a log entry,
  a `dim` ring for ank's own record ("created", "edited body",
  "+blocked_by TASK-…"); who in `foreground`, the entity's title in `dim`,
  the message, its age. "Reading the history…", "Nothing happened yet."
- **Repository chooser**, under the header: "Repositories in your
  terminals", then each ank repo found in the open terminals' folders
  (branch icon, folder name, root truncated in `dim`), "Looking…" or "None
  besides this one.", then **Open folder…**. An error line in `blocked`.

### The reader pane

A pane split to the right of the terminals, named after the entity's title.

- Top: a back chevron when you followed a link, "Task · TASK-…" in `dim`, a
  status pill at the right ("Proposed" `blocked`, "Accepted" `done`, "Open"
  `idle`, "In progress" `working`, "Done" `done`, others `dim`); the title at
  18px semibold; "by <author> · 3d ago".
- Facts, a label column in `dim`: **Rule** (an ADR's constraint), **Done
  when** (a task's criterion), **Held** (ank's coordination line, in
  `working`), **Scope** (globs as monospace chips), **Blocked by** and
  **Unblocks** (short ids in `accent`, title in the tooltip).
- Two toggles: **Document** (the body as markdown, or "No description: the
  facts above are the whole entity.") and **Activity <n>** (a timeline, newest
  first: filled dots for the log, rings for ank's record). It opens on the
  Activity when the body is empty.
- A proposal has a footer: "Waiting for your ratification", **Reject** and
  **Accept** (primary).
- Nothing selected: "Click a task, an ADR or a spec in the ank panel."

### The dialogs

Drawn like Herdr's confirm and prompt: `popover` background, 18px padding, a
15px semibold title, a clickable "Esc" at the right, 32px buttons at the
bottom right.

- **Review** (560 by 460): the proposal's title, "ADR · ADR-… · proposed",
  its rule in `muted`, "Scope: …", its body as markdown; at the bottom "Open
  beside" in `accent`, **Reject**, **Accept** (primary). Reject turns it into
  a prompt: "Reject <title>", "Reason, kept in the document's log", an input
  ("What should change, or why not at all"), **Back** and **Reject**, which
  stays disabled until the reason holds text.
- **Corpus health** (440 by 220): "2 faults and 1 signal in shop.", what a
  fault and a signal mean, **Close** and **Run ank check** (primary).

### The graph tab

A tab of its own, "ank graph · <repo>", its pane named "Graph".

- **Toolbar**, 42px: the anchor, "Graph", the repo name; **Flow**, **Board**,
  **Map** toggles; a legend ("blocks" solid, "binds" dashed in `done`); zoom
  out, the zoom percentage, zoom in, **Fit**.
- **Filters**, 42px: a search ("Search titles, ids, scopes, logs"), kind
  toggles Tasks, ADRs, Specs, and state toggles Proposed, Accepted, Open, In
  progress, Done, each with its count. Done is off at first.
- **Scopes**, 38px: one monospace chip per scope shown; while a search or a
  scope filters, "4 of 12 · Clear" at the right.
- **Flow**: a "Decisions" column (proposed first), then task columns by
  blocked_by depth ("Can start", "After 1 step", "After 2 steps"…), 228 by
  80 cards: kind chip, short id, status chip (and a spinner in progress),
  title, a second line (a decision's rule; a task's holder and last log, or
  its criterion), its log count. Curved `blocks` arrows between cards.
- **Board**: columns Proposed, Blocked, Ready, In progress, Done, Accepted
  on `chrome`, a dot of the column's tone and a count; Proposed, Done and
  Accepted only when not empty.
- **Map**: bubbles placed by a force layout (tasks grow with their logs),
  scopes as hubs linked by dotted lines, `blocks` arrows. "Laying out…" while
  it runs.
- A **selection bar** at the bottom when something is selected: its title,
  "waits on 2 · bound by 1 decision · last log 3h ago" (or "binds 4 tasks"),
  and **Open**.

### Notifications

Herdr toasts with the anchor (light on a dark theme, dark on a light one).
Title and body:

- "Waiting for you" / "shop · ADR proposed: <title>" (info)
- "<holder> took a task" / "shop · <title>" (info)
- "Task done" / "shop · <title>" (success)
- "Task handed back" / "shop · <title>" (warning)

## How it behaves

- **Follows focus.** When the focused terminal's folder changes, the card asks
  `ank status --json` there. Inside an ank repo it shows that repo; outside
  any, on another machine or on a mod pane, it keeps the last repo shown.
  With none yet: "Focus a terminal inside an ank repository, or pick one
  above." under the chooser. "Reading…" while the first reads run. A folder
  found in a repo once is not asked again in the session, and a focus that
  keeps the repo shown, or leaves for a folder in none, reads nothing: the
  watches keep the card fresh (ADR-ff77). At start the stored root and the
  focused folder go through one probe, so one folder is never asked twice.
- **Chooser.** The folder button, or no repo to show, opens it. Each open
  terminal folder on this machine is asked with `ank status --json`; the
  distinct repos are listed, the shown one left out, and asked again when the
  set of folders changes. Open folder… calls the system picker ("Show in
  ank"). A folder in no ank repo: "<folder> is in no ank repository."; a
  cancel changes nothing.
- **Remembered.** The root shown, followed or picked, is stored in
  `localStorage` (`repo`: `{"root": ...}`) and shown again at the next start
  if ank still answers there, unless focus found a repo first.
- **Drawn at once.** After each reload the card stores what it read, per
  repo, in `localStorage` (`ank.panel.last`: the accepted `--json` stdout of
  status, open tasks, context and the queue, and the claims' last logs; 8
  repos at most). At start, and whenever it shows a repo again, it draws that
  state before any ank read returns, with a small spinner after the repo name
  ("Refreshing") until its first reload lands (ADR-ff77). A stored contract it
  cannot read is ignored; a stored repo ank no longer answers in is dropped.
- **Refreshes on change, never on a timer.** It watches the repo's `.ank/`
  and the common git dir's `refs/ank`. Any claim, log, done or ratification,
  by anyone, reloads the card; a batch holding only `.ank/index.db*` is
  ignored. One round of reads at a time; changes landing meanwhile owe one
  more. Recent and a search are read again after each reload while open.
- **Groups.** Needs you is the proposed ADRs and specs, from `ank find
  --status proposed --type adr --type spec`, run only when `ank status` counts
  a queue; the panel never runs `ank review`, which costs several times any
  other read (ADR-ff77). In progress is the
  claims of `ank status` (the reader's own and `elsewhere`), each with the
  newest log entry of its `ank show` (the shows of the claims the last round
  knew start with status, only new claims wait for it), plus the lapsed claims, which only
  `ank context` reports ("in_progress expired:<holder>"). Ready and Blocked split
  `ank find --status open` on what `ank context` at the root judges ready.
  Clicking the Blocked header folds and unfolds it.
- **Go to agent.** On an In progress row, the terminal icon focuses the
  agent's pane (`pane.focus`), or peeks a core terminal outside the window
  (`terminal.peek`). The agent is the first found of: an agent in a tab or
  pane named after the task id, a terminal pane there, a live terminal whose
  argv, name or labels name the id. None found: no icon.
- **Start.** On a Ready row, the terminal icon opens a popup at the pointer:
  "Start an agent on <title>", "Looking for agents…", then Herdr's installed
  agents, most used first ("No installed agent."). Choosing one opens a tab
  in the repo root named after the task id, running that agent with the first
  message: "Run `ank claim <id>` under your own ank identity, then work that
  task until `ank done` closes it; if you cannot finish it, `ank release` it
  with the reason." The mod never claims.
- **Reader.** Clicking a row, a result or a Recent entry stores the selection
  in `shared("ank.entity")`; the reader of the shown tab follows it, and when
  there is none a new one splits off to the right. A Blocked by or Unblocks
  link moves the reader and pushes the back stack. It reads `ank show <id>
  --json`, and `ank status --json` only for a proposal, whose Accept it
  gates (ADR-ff77). Every show the graph, Recent, the panel
  or the reader accepted is kept in `localStorage` (`ank.show.<root>|<id>`,
  200 at most, the least recently kept dropped first): the reader draws a
  kept one as soon as the entity is selected, then its own show replaces it
  (ADR-ff77).
- **Accept** (review dialog, or the reader's footer; Enter in the dialog):
  runs `ank accept <id>` in the repo root, on any branch. The button reads
  "Accepting…"; the outcome is a notification, "Accepted <id>" with ank's
  line, or "ank refused to accept <id>" with ank's error whole. The dialog
  closes; the card reloads from the watch.
- **Reject**: the prompt above, Enter or the button runs `ank reject <id>
  --reason <text>`; "Rejected <id>" or "ank refused to reject <id>". Esc in
  the prompt goes back to the review; Esc in the review closes it. The
  reader's Reject opens the review dialog straight on the prompt.
- **Open beside** closes the review and opens the proposal in the reader.
- **Corpus health.** Run ank check (or Enter) opens a terminal tab named "ank
  check" in the repo root: `pwsh -NoExit -Command "ank check"` on Windows,
  else `sh -c 'ank check; exec "${SHELL:-sh}"'`, so the shell stays open on
  what it listed. The mod never runs `ank check` itself: it writes.
- **Search** runs `ank find <query> --json` as the input changes, one at a
  time: the keystrokes typed while one runs owe one more, run for the latest
  query when it lands, with no timer (ADR-ff77). Closing it clears the query
  and the results.
- **Recent** runs `ank find "" --json`, then `ank show --json` on the 25
  newest entities by creation, 8 at a time, and lists the 60 newest entries of their logs
  and records, only while Recent is open.
- **Graph tab.** The header's graph button opens it with `tab.new` (mod
  `ank`, props `{graph, root, ank}`). It reads `ank find "" --json` (tasks,
  ADRs and specs, not archived, superseded or rejected) and `ank graph
  --json` for the blocked_by edges, and draws the cards from them at once;
  then `ank show --json` fills each card's scope, rule, criterion, holder and
  logs, at most 8 shows at a time (ADR-ff77). It reads again on each change
  in `.ank/`, showing again only the entities whose find row moved, the tasks
  in progress, and the open or in progress tasks when a new LOG id appeared;
  the others keep their last show. The Map lays out again once the shows
  have landed, the last layout staying drawn meanwhile. `binds` joins a decision to each task whose scope
  overlaps its own. The view is remembered (`localStorage`
  `ank.graph.view`).
  - Click selects (a drag never does): the blocked_by chain up and down, the
    decisions binding it and its scopes stay lit, the rest dims. Hover lights
    the same way. A click on empty canvas clears it. Double-click or Open
    opens the reader beside the graph.
  - The search matches every word in id, title, rule, criterion, scopes,
    holder and logs; a scope chip (or a Map hub) filters on overlapping
    scopes. Board and Map hide what does not match; Flow dims it.
  - Drag or wheel pans; Ctrl or Shift + wheel, or a pinch, zooms around the
    pointer (25% to 250%); the percentage resets to 100%; Fit shows
    everything, never above 100%. Each view keeps its own camera.
  - Map runs 280 force steps in chunks of 20 with a yield between them, and
    caches the layout per set of shown entities.
- **Notifications.** The card keeps a set of repos: the one shown and every
  ank repo under an open terminal's folder on this machine, rebuilt when the
  terminal folders or the repo shown change. Each is read once silently
  (`ank status`, `ank find --status open`, and the proposals' `ank find` when
  status counts a queue, all `--json`), then
  read again on each change in its `.ank/` or `refs/ank`, and the difference
  is announced: a new proposal, a new claim, a claim gone (done, or handed
  back when the task is open again). Worktrees of one repo share `refs/ank`,
  so a change is said once per common git dir. Clicking the toast splits a
  reader on the entity. The repo the card shows is never read by the
  notifier: the card feeds it each round of its own reads, so a change there
  runs one round of ank reads, not two (ADR-ff77).
- **The ank toggle** shows or hides the layout block `ank`
  (`layout.show`/`layout.hide`); it is drawn only when the layout has that
  block.
- **Another ank version.** If ank answers in a contract other than 1, or none,
  the card shows only "ank speaks contract <n>; this panel reads contract 1."

## Built from

- **Layout `layouts/ank.json`**: a file copy of Herdr's shipped
  `layouts/main.json` (not `layout.clone`) with three changes: the `tabs`
  block points at `ank-tabs`, `work-body` gets a fourth child after `panel`:
  `{ "id": "ank", "type": "block", "size": { "px": 340 }, "min": 260,
  "max": 640, "content": { "mod": "ank" } }`, and the root names its
  picture for Herdr's layout settings: `"preview": "layouts/ank.svg"`, a
  320x200 sketch in Catppuccin Mocha colors of the sidebar, the tab bar with
  the anchor toggle, a terminal and the ank card with its anchor. No `theme`,
  `colors` or `font`.
- **Mod `mods/ank-tabs/`**: a clone of Herdr's `tabs` mod 0.1.18
  (`cloned_from` in `mod.json`, `mods/tabs/` paths rewritten to
  `mods/ank-tabs/`, its window-button SVGs copied). Two blocks marked
  `// ank-herdr:` are the only changes: the ank toggle after Files and
  Changes, and the anchor on ank tabs. When Herdr's `tabs` changes, clone it
  again and reapply both blocks.
- **Mod `mods/ank/`**: `mod.json` is `{ "place": "right", "size": 320 }`.
  One mod, several views, routed on `props()` in `main.js`: `reader` (the
  reader pane, `reader.js`), `graph` (the graph tab, `graph.js`), `start`
  (the agent picker popup), `dialog` (`review` or `health`, `dialogs.js`),
  else the card. `notifier.js` runs the notifications. Every piece of logic
  is in `lib/`, with no import of `herdr`, `gpui-kit` or `gpui-base`:
  - `version.js`: `CONTRACT = 1`.
  - `adapters.js`: `ank <verb> --json` to view models; `IncompatibleContract`.
  - `repo.js`: `resolveRepo`, `ankProgram`, `GIT_ARGS`, `touches`,
    `corpusChanges`, `parentDir`, `repoName`.
  - `sections.js`, `groups.js`: the task and queue rows, the four groups.
  - `panel.js`: the health pill, last log, tooltips, selection, go command.
  - `agent.js`: `agentFor`, the agent working on a task.
  - `start.js`: the start message, installed agents, `startCommand`,
    `claimableIds`.
  - `accept.js`, `dialogs.js`: accept and reject commands and outcomes, the
    review lines, the health text, `checkCommand`.
  - `reader.js`: `readerView` from `ank show --json`, `ago`, the selection.
  - `recent.js`, `search.js`: the Recent feed and the search results.
  - `graph.js`: the graph's reads and which shows a reload owes, filters,
    light set, Flow and Board layouts, camera, force steps.
  - `pool.js`: `mapLimit`, the bounded pool per-entity shows go through.
  - `snapshot.js`, `showcache.js`: the panel's last known state per repo,
    and the shows the views share.
  - `notify.js`, `notifier.js`, `anchor.js`: snapshots and announcements,
    the watched set, dedupe, the toast payload and its anchor.
  - `pick.js`: the chooser's candidates, a pick's outcome, the stored repo.
- **`herdr` functions**: `theme`, `props`, `focused`, `panes`, `spaces`,
  `terminals`, `agents`, `knownAgents`, `exec`, `home`, `watchFolder`,
  `pickFolder`, `notify`, `shared`, `setShared`, `openOverlay`,
  `closeOverlay`, `run` and `window`; ank-tabs also `layout` and `settings`;
  and the built-in `localStorage`. Herdr commands run: `tab.new`,
  `pane.split`, `pane.rename`, `pane.focus`, `terminal.peek`, and in ank-tabs
  `layout.show`, `layout.hide`.
- **Programs it runs** (`exec`; `ank` is `ank.cmd` on Windows), in the repo
  root unless said:
  - `ank status --json`, also in the focused folder, the stored root, a
    picked folder and each open terminal's folder;
  - `ank find --status open --json`, `ank context --json`, and `ank find
    --status proposed --type adr --type spec --json` when status counts a
    queue; never `ank review`;
  - `ank show <id> --json`: claimed tasks, the reader, the review dialog,
    Recent and the graph;
  - `ank find "" --json` (Recent, graph), `ank find <query> --json`
    (search), `ank graph --json` (graph tab only);
  - `ank accept <id>` and `ank reject <id> --reason <text>`, at a click;
  - `git rev-parse --path-format=absolute --show-toplevel --git-common-dir`,
    where ank has answered.
  - Not through `exec`: the "ank check" terminal tab runs `ank check` in a
    shell the person sees, and a started agent runs in its own tab.
- **Tests**: `node --test tests/` (Node 24); fixtures in `tests/fixtures/`
  are real `ank --json` captures from ank 0.9.5.

## Watch out

- **Windows: exec `ank.cmd`, not `ank`.** Herdr's `exec` does no PATHEXT
  lookup, and the extensionless `ank` npm installs is a sh shim.
- **`exec` times out after 30 s by default** and then rejects. On a loaded
  Windows workstation one ank read can pass that: every exec passes
  `execOptions` (`lib/exec.js`, 120 s), and a rejection is kept with its
  reason, never as null, or a timeout reads as "could not be started" and an
  empty `find` as "no contract in the output". A failed read keeps the last
  state drawn and says why above it.
- **ank prints errors on stderr.** Outside an ank repo, `ank status --json`
  exits 1 with stdout empty and the JSON on stderr: read stderr when stdout is
  empty, or every folder outside a repo reads as "contract none".
- **No ank verb prints the repo root**: take it, and the common git dir for
  `refs/ank`, from `git rev-parse`.
- **`refs/ank` does not exist** before the first claim or ratification, and
  `watchFolder` on a missing folder rejects: watch `refs/` and keep only
  batches touching `refs/ank`.
- **The mod hears itself**: every ank read rewrites `.ank/index.db*`. Drop
  those paths, or a reload triggers a reload for ever.
- `watchFolder` reports Windows paths as `\\?\C:\...`: normalise before
  comparing.
- `ank find --status open` leaves out `in_progress` tasks: claims come from
  `ank status`. The reader's own claim has no title there.
- Under a claim held by the mod's own identity, `ank context` lists no task:
  nothing is Ready then, every open task falls under Blocked.
- The mod's `exec` has no `ANK_AGENT`: ank's identity is `<user>@<host>`, and
  an accept or reject is recorded under it. `tab.new` cannot set `ANK_AGENT`
  either, which is why the started agent claims under its own.
- `ank accept` ratifies through `refs/ank/ratify/<id>` and commits nothing:
  it works on any branch, and binds once the ref reaches the remote.
- `ank reject` needs a reason; `ank check` writes (it prunes stale claim
  refs), so it runs in a terminal tab, never through `exec`.
- The ank check tab needs `pwsh` (PowerShell 7) on Windows.
- Herdr's toasts draw an icon as a picture, untinted: the anchor ships twice
  (`anchor-light.svg`, `anchor-dark.svg`), picked from the theme's
  `background`.
- Herdr's `tabs` mod has no slot for another mod's button and is replaced on
  every update: ank-tabs is a clone, and never gets Herdr's tab bar fixes
  until cloned again.
- A mod pane has no program icon after `tab.new`: ank-tabs tells ank tabs by
  the lead pane's `mod`.
- The reader looks for an ank pane in the shown tab that is not named
  "Graph": the graph tab renames its pane so a click there splits a reader
  beside it instead of replacing the graph.
- Herdr interrupts a long render: the Map's force layout runs in a task, in
  chunks, with a yield between them.
- Copying a new mod folder into the Herdr home can make Herdr add it as a
  block to the layout in use: a test copy of `mods/ank` under another name
  landed in a layout that way.
- The graph tab watches `.ank/` only, not `refs/ank`.
- Two ank cards open at once would each post the same notifications.
- Remote terminals are not followed, nor offered in the chooser, nor watched
  for notifications: `watchFolder` watches this machine only.
- `localStorage` values are strings: store `JSON.stringify` and read back
  defensively.
- Assumes `ank` (contract 1, tested with 0.9.5) and `git` on the PATH Herdr
  sees.

## Done when

- `node --test tests/` passes, and `herdr-app check mods/ank` and
  `herdr-app check mods/ank-tabs` pass.
- `layout.switch {"name":"ank"}` shows `main`'s sidebar, tab bar and active
  tab with the ank card beside the panes, and no `layout.error`; the anchor
  toggle hides and shows the card.
- Focusing a terminal inside an ank repo shows its name and its groups;
  focusing one outside any keeps it, never "contract none".
- With no repo shown, the chooser lists the ank repos of the open terminals
  and Open folder…; a pick is shown again after a restart.
- `ank claim <id>` in any terminal moves the task to In progress with no
  click and no timer, and a toast says who took it.
- A Ready row's start opens a tab in the repo root running the chosen agent
  with the claim message; an In progress row's terminal icon focuses the
  agent.
- Clicking a row opens the reader beside the terminals; a Needs you row opens
  the review, whose Accept notifies "Accepted <id>" and whose Reject, with a
  reason, notifies "Rejected <id>"; the row leaves Needs you.
- The health pill opens Corpus health, and Run ank check opens a tab running
  `ank check`.
- Recent lists the corpus history by day; a search lists what `ank find`
  finds.
- The graph button opens a tab with the anchor icon, in Flow, Board and Map,
  with search, filters, selection, pan, zoom and Fit.
