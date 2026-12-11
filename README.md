<div align="center">

<img src="docs/logo.svg" width="96" height="96" alt="Radar Sidebar logo">

# Radar Sidebar

### See which of your threads needs you, at a glance.

Radar replaces BB's sidebar thread list with a layout built
for people juggling dozens of agent threads at once.<br>
Grouping, folding and attention states do the sorting for you, so nothing that
needs a decision hides at the bottom of the list.

![Licence: MIT](https://img.shields.io/badge/licence-MIT-blue)
![bb ≥ 0.46](https://img.shields.io/badge/bb-%E2%89%A5%200.46-22d3ee)
![Plugin SDK ≥ 0.6.79](https://img.shields.io/badge/plugin%20sdk-%E2%89%A5%200.6.79-0369a1)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)

[Features](#features) · [Install](#install) · [Bot shortcuts](#navigation-and-bot-shortcuts) · [How it works](#how-it-works) · [Settings](#settings) · [Development](#development)

<br>

<img src="docs/screenshots/hero.png" alt="Radar's thread list beside an open thread waiting for approval: two threads need input, one runs a background command, one is working and one has failed" width="900">

</div>

<br>

> [!NOTE]
> The screenshots are real BB captures populated with fictional demo data.

## The problem

You have forty agent threads open across six projects. Two are waiting for a
decision, one failed twenty minutes ago, and three finished while you were
somewhere else. BB's sidebar sorts them all the same way, so finding the ones
that need you is a manual sweep — and the moment you click a thread to look, it
jumps to the top of "Today" and you lose track of what was actually moving.

Radar is opinionated about the difference between *recent* and *important*.
Activity decides where a thread sits, not when you last opened it. Threads that
need something from you are impossible to miss, and threads that are simply
quiet get out of the way.

|  | Without Radar | With Radar |
| --- | :---: | :---: |
| Tell working from finished without reading | ❌ | ✅ distinct icon, word and colour per state |
| Opening a thread changes its group | ❌ it jumps to Today | ✅ grouping keys off real activity |
| See what a collapsed family is hiding | ❌ | ✅ count, unread rollup and loudest state |
| Spot a thread waiting for your input | ❌ | ✅ amber wash, bar and slow pulse |
| Tell which provider and model a thread runs | ❌ | ✅ icon, model and thinking on the row |
| Arrange the nav once for both surfaces | ❌ | ✅ shared with BB's own sidebar settings |

## Reading and notifications

Opening the displayed thread in a focused, visible client marks it read and reports presence. Radar never changes notification preferences. The matching bots core release uses steady coordinator input-only levels and sends finished-reply pushes itself, skipping open destinations while BB keeps questions, approvals and errors. See [behavior, mobile evidence and live checks](docs/thread-presence.md).

## Features

<table>
<tr>
<td width="50%" valign="top">

### 🛰️ Activity grouping

Threads group by Today, Yesterday, Previous 7 days, Previous 30 days or Older,
keyed off last *activity* — not last read. A thread you merely opened stays
where it belongs, and anything running or waiting surfaces to Today. Group by
project or section instead with the `grouping` setting. In section view, choose **New
section**, enter a name, then **Create section**. Drag threads onto its header
or use **Move to section** in a thread's right-click menu.

</td>
<td width="50%" valign="top">

### 🔴 One colour per meaning

**Blue** = running (a spinner, or one pulsing icon for background work),
**green** = done, **amber** = needs you, **red** = failed, **muted** =
queued (a clock: a message waiting behind a running turn) or held (a pause
icon and HELD: a message parked on an idle thread until you send it; held
threads are not live and stay out of the Working drawer). Running blue is
the plugin's own (BB's dark theme has no blue accent), mixed toward the
theme's text colour so it stays readable in light and dark. Project and
section chips only use hues outside red-to-amber, so a chip never looks like
a state. A leading status emoji in a bot's title (🟢 ✅ ❌ ⏳) is dropped from
the row, which already shows state in colour; tooltips keep the full title.
Group headers read "2 unread · 4", or just the total. A **tinted row** with a left bar means act on it: only needs-you
(amber) and failed (red) rows are tinted, and only they glow. Unread rows
just get a bold title, plus a blue pip when no DONE badge already says so.
Rows keep their height when their state changes, and hold their order while
your pointer or finger is on the list, so nothing moves under a click or tap.

</td>
</tr>
<tr>
<td valign="top">

### 🪢 Nested families

Child threads sit under their parent with indent guides, and the family sorts by
its freshest activity, so a running child floats its parent. Fold a family and
the summary tells you how many are hidden, how many are unseen, and the loudest
state inside.

</td>
<td valign="top">

### 🔎 Hover peek card

Pause on a row for a preview with the thread's original goal, its branch and
pull request, and a stacked context-window meter marked at the auto-compaction
threshold. It is interactive, so you can pin, split or archive from the card.

</td>
</tr>
<tr>
<td valign="top">

### 🧭 Navigation that follows BB

BB’s native rail owns destination order, visibility and More. Radar adds bot shortcuts within the thread list; there is no Crew destination.

</td>
<td valign="top">

### ⌨️ Keyboard and bulk control

Arrow keys walk the list, <kbd>Enter</kbd> opens, <kbd>Space</kbd> folds,
<kbd>E</kbd> archives, <kbd>P</kbd> pins and <kbd>X</kbd> selects. Shortcuts
stay out of text fields, open dialogs and menus, and buttons or links outside the
list, so they never steal keys from the rest of BB. <kbd>⌘</kbd>-click or <kbd>⇧</kbd>-click also selects several,
to act on them together from a floating dock. Swipe a row, by touch or with two fingers on a trackpad,
to mark it read or archive it; each direction's action is a setting. A swipe
starts only when the movement is clearly sideways, so a diagonal scroll stays
a scroll, and a finger must pull the row 40% of its width (at least 64px)
before the action arms. The **Waiting** filter shows threads that need you
(a question or approval), not held or queued messages.

</td>
</tr>
</table>

<div align="center">
<table>
<tr>
<td align="center"><img src="docs/screenshots/families.png" alt="Today group with needs-you, background-command, failed and finished rows, one expanded family and one folded family" width="440"><br><sub><b>Attention states and nested families</b></sub></td>
<td align="center"><img src="docs/screenshots/hover-card.png" alt="Peek card beside a thread running a background command, showing its goal, model, section, branch and context use" width="440"><br><sub><b>Hover peek card</b></sub></td>
</tr>
<tr>
<td align="center"><img src="docs/screenshots/group-by-project.png" alt="Threads grouped under Tidewater and Lantern project headers" width="440"><br><sub><b>Grouped by project</b></sub></td>
<td align="center"><img src="docs/screenshots/group-by-section.png" alt="Threads grouped under Bugs and Research section headers" width="440"><br><sub><b>Grouped by section</b></sub></td>
</tr>
<tr>
<td align="center"><img src="docs/screenshots/filters-smart-views.png" alt="Waiting status chip active, showing 2 of 15 threads" width="440"><br><sub><b>Status chips</b></sub></td>
<td align="center"><img src="docs/screenshots/bulk-select.png" alt="Three selected threads and the bulk bar with Archive, Pin and Read" width="440"><br><sub><b>Multi-select and bulk actions</b></sub></td>
</tr>
<tr>
<td align="center"><img src="docs/screenshots/compact.png" alt="The same list in compact density" width="440"><br><sub><b>Compact density</b></sub></td>
<td align="center"><img src="docs/screenshots/context-menu.png" alt="Right-click menu on a thread, with its Move to section choices" width="440"><br><sub><b>Right-click menu</b></sub></td>
</tr>
<tr>
<td align="center" colspan="2"><img src="docs/screenshots/settings.png" alt="Radar Sidebar settings page with the plugin settings" width="440"><br><sub><b>Plugin settings</b></sub></td>
</tr>
</table>
</div>

## Install

```sh
bb plugin install 'git:https://github.com/MacHatter1/bb-plugin-radar-sidebar.git@^0.5.2' --yes
```

The Git semver range tracks compatible `v0.5.x` releases. If you installed
an earlier minor series, rerun this command to move to the new range.

Then choose **Radar** under **Settings → Appearance → Sidebar**. BB keeps its native navigation rail.

<details>
<summary><b>Install from a local clone</b></summary>

```sh
git clone https://github.com/MacHatter1/bb-plugin-radar-sidebar
cd bb-plugin-radar-sidebar
npm install && bb plugin build
bb plugin install path:$PWD --yes
```

</details>

**Requirements**

- bb **0.46+** with Plugin SDK **0.6.79+**

This fork (`salemsayed/bb-plugin-radar-sidebar`, 0.6.x) reaches Salem's bb only through `bb-deploy radar-sidebar`, which builds committed main.

## Where to find it

| Where | What |
| --- | --- |
| **Sidebar thread list** | Grouped, folded, attention-coloured threads with a filter, and one short view-options panel: status chips (Any, Live, Waiting, Unread, Pinned), **Archived** and **Hidden workers** toggles, and Collapse all / Expand all. |
| **Needs-you lane** | The one place for what waits on you: the bots’ saved asks, reminders and alerts (Done or Seen, Snooze, Undo, the bot’s recommended reply) above the threads waiting for an answer or approval. |
| **Native navigation rail** | BB destinations only. Bot shortcuts sit in Radar’s list header. |
| **Row hover** | A single ⋯ menu (pin, rename, archive and more); a peek card after a short pause. |
| **View options → Hidden workers** | Lists the worker threads a bot hid after relaying their result, dimmed with a “hidden” chip under their bot; their menu has **Show thread**, and a visible worker’s has **Hide**. bb’s sidebar feed leaves hidden threads out, so with this on Radar fetches them itself (`threads.list` with hidden threads included, per project in the feed and the bot roster) every minute, on window focus and right after Show thread or Hide; off, it fetches nothing. Hidden threads with no parent or owner are not workers and stay out. Off by default and remembered per client. |
| **Settings → Appearance** | Choose Radar for the thread list. |

## Navigation and bot shortcuts

BB owns the native navigation rail, destination order, More menu, footer and New thread control. Radar replaces only the thread list and follows BB's desktop and mobile navigation.

Enable **Bot shortcuts** (`botRail`) to show a compact row of bot faces above the filter. A face opens its current coordinator and shows that bot's workers. Tap the selected face again from its coordinator, or **All** at the start of the row, to show every thread. (BB's rail Home only switches the sidebar to this list; it does not clear the bot filter.) On desktop, hover or focus a face for the latest reply, worker state, context usage and links. Arrow keys traverse the faces; Escape closes details.

Bot state and unread badges retain their existing meaning. Hidden bots stay hidden unless they need attention; saved bot selection and visibility preferences are preserved. Turning shortcuts off restores the in-list deck. Existing `botRail` settings continue to work independently of the retired `railNav` and `wideRail` settings.

## Compatibility notes

SDK 0.6.33 removes the sidebar navigation replacement API. Radar no longer registers or imports it, and emits no CSS for BB's shell. Reminders remain native message and thread-panel actions; there is no Crew `navPanel` and no per-thread Attention panel. The old navigation and labelled-rail settings are retired, while BB keeps the user's destination arrangement.

Thread menus use BB's shared action registry, including per-thread notification settings and other plugins' actions. On mobile, menus and choices use BB's native drawers. Keyboard, swipe and bulk archive/delete actions keep BB's confirmation and Undo flows. This version requires SDK 0.6.37 and no longer uses the retired sidebar thread-action hook.

## How it works

```mermaid
flowchart LR
  H[BB host sidebar hooks] --> D[pure derivation<br/>grouping · folding · filters]
  D --> R[rendered list]
  R -->|actions| A[BB host actions &amp; public SDK]
  A --> H
```

- **Reads BB's live state, owns none of it.** Threads, projects and sections
  come from the host's sidebar hooks; pins, reads, renames and archives route
  through BB's own actions, so optimistic updates, confirmations and toasts
  behave exactly as they do in the stock list.
- **Derivation stays out of the components.** Grouping, tree building and
  filter matching live in one hook, `useThreadGroups`, and time bucketing is
  a plain function with no React, so the rows only render.
- **Model info is fetched, then cached per window.** The options endpoint
  resolves *defaults*, so model and thinking are shown only while a thread is
  actually in flight. Remounts within the same run reuse cached values;
  new activity, a restart or window focus triggers a refresh.
- **Large lists defer offscreen content.** Lightweight links preserve BB's
  shortcut order and keyboard navigation. Nearby rows render full controls;
  measured heights preserve spacing, and native archive/delete actions remain
  available for bulk selection. Offscreen model requests and gestures pause.
- **It will not move a thread between projects.** BB's thread API exposes no
  `projectId` on update, so project grouping is view-only; drag-to-organise
  files threads into sections, which BB does allow.

## Privacy

- 🛰️ **Nothing leaves the machine.** Radar makes no network requests of its own;
  every read and write goes to your BB server through the plugin SDK.
- 🧾 **Almost no storage of its own.** The plugin SQLite database holds only each
  thread's confirmed read point (`presence_read_point`). Preferences live in
  browser `localStorage`, except nav placement, which is BB's own synced state.
- 🔒 **No secrets.** The plugin defines no secret settings and reads none.

## Settings

`bb plugin config radar-sidebar`, or **Settings → Installed plugins → Radar Sidebar**.

<details>
<summary><b>All settings</b></summary>

| Setting | Default | |
| --- | --- | --- |
| `botRail` | `false` | Bot shortcuts and worker filtering in the list header. Off restores the in-list deck. |
| `botsPage` | `false` | Leave bot coordinators and workers out of the whole list, with no bot shortcuts, deck or saved bot asks. Overrides `botRail` and `botsDeck`. The Bots sidebar already keeps bot chats out of its Threads section. |
| `botsSwitch` | `false` | One list, no tabs (Salem, 2026-11-05). Bots on top: the Needs-you list, then one row per bot from the bots plugin; a bot's face and name open its chat, its right side opens its work panel (Chat · More, Needs you, Now, Desks, Started by you), and hold or right-click opens its coordinator's thread menu. A **Threads** section at the bottom, collapsed by default and remembered per device (`radar-sidebar:threads-open:v1`), lists only threads no bot owns: not a coordinator, not a coordinator's or desk's child or lifecycle-owned worker, not a desk, not made by a plugin (`originPluginId`), not hidden or archived, and not a child whose owner the list cannot see. It stays empty with "Checking which threads are yours…" until the bot roster has loaded, so nothing a bot owns can flash in. Collapsed, a dot shows when one of them is unread, waiting or failed; right-click or hold opens bb's thread menu. **All threads** in a bot's ⋯ menu opens the full thread list with a Bots button to come back. Off: the list exactly as before. |
| `botsDeck` | `true` | Registered bot coordinators as cards at the top of the list, with their workers folded beneath; used while `botRail` is off. |
| `needsYouLane` | `true` | The Needs-you lane: one group above everything else for bot questions, alerts, desks and threads waiting on you. |
| `nestByOwner` | `true` | A thread without a parent nests under the thread that owns its lifecycle, so plugin-run workers sit under their coordinator. |
| `hideEmptySections` | `false` | In section view, leave out sections with nothing shown; dragging onto a section still works while it has threads. |
| `hideWorking` | `false` | Move threads with work in flight into a folded **Working** drawer under the list. They come back when they finish or need you; pinned threads and the open thread stay put, and search or a status filter shows them in place. On desktop, hover the drawer's header to peek at every running thread: its latest words and step, todo progress, run time, context use, and flags for stalls, failing commands, a full context or a waiting question. |
| `hoverCard` | `true` | Show the hover peek card. |
| `celebrate` | `true` | Pop the check badge once when a thread finishes. |
| `motion` | `true` | Pulse rows that need input or have failed. Also respects `prefers-reduced-motion`. |
| `defaultDensity` | `"comfortable"` | **Row density**: `comfortable` or `compact` rows on a desktop. Touch screens always use compact rows. |
| `grouping` | `"time"` | **Group threads by**: `time` (last activity), `project`, or `section` (your own sections, with **New section** and drag to file). |
| `twoLineTitles` | `false` | Enable **Two-line titles** to wrap long titles, including mentions, before truncating. Short titles keep their project chip and time beside them when they fit; otherwise metadata wraps below, aligned with the title text. Applies in both densities. |
| `swipeActions` | `true` | Swipe a row left or right to act on it: one finger on a touch screen, two fingers on a trackpad. A swipe starts only once sideways travel passes 12px and 1.5× the vertical travel, and arms at 40% of the row (at least 64px); a quick flick commits only after the gesture has armed once. A trackpad swipe stopped short rests open with its action as a button. A mouse's clicks, drags and Shift+wheel are unaffected. |
| `swipeRight` | `"Mark read / unread"` | Action for a rightward swipe: `Mark read / unread`, `Pin / unpin`, `Archive / unarchive`, `Open in split`, `Rename`, `More actions`, `Delete…` (BB confirms) or `Nothing`. |
| `swipeLeft` | `"Archive / unarchive"` | Action for a leftward swipe, from the same list. |

**Archived** and **Hidden workers** are per-client view options rather than
plugin settings: they live in the view-options panel and are stored in this
browser, as is the status filter.

The list never waits on settings: until they load it uses the defaults above,
except that `defaultDensity`, `twoLineTitles` and `grouping` use the value this
client last saw, so the list paints at its final layout. In two-line mode, the hover ⋯ sits
on the row's last line of plain text (the subtitle, or the project chip and
time on a row without one), so it stays off a wrapped title and
off the PR badge. A row that is only one line tall still has it over the end
of its title, as in one-line mode. It never changes the row's layout.

</details>

<details>
<summary><b>Turning it off</b></summary>

```sh
bb plugin disable radar-sidebar
bb plugin enable radar-sidebar
```

`bb plugin remove radar-sidebar` removes the plugin and its settings. Disabling
it returns the sidebar to BB's own list immediately.

</details>

## Development

```sh
npm install
npm run typecheck
npm run build
# Then prove it live with a failing-before/working-after reproduction and raw evidence.
# Release from committed main with bb-deploy radar-sidebar.
```

```
server.ts               settings, plus RPCs: presence (open, heartbeat, read_point) and working_digest; no CLI
app.tsx                 registers the thread list, the Bot tab and the bot work action
app.css                 the one stylesheet entry: @imports styles/*.css in cascade order
styles/                 per-area CSS on BB theme tokens, behind the radar- prefix:
                        base, header, hover-card, groups, row, swipe, row-layout,
                        context-menu, states, dock, drag, gates, bots,
                        drawer, needs (+ styles.test.ts, the guards)
components/radar/       the list, bot shortcuts, menus and peek card
  RadarThreadList.tsx   composition root: thread data, bots, groups, order freeze
  RadarListHeader.tsx   search, view options, status chips, active filter pills
  RadarGroupList.tsx    groups, rows, folds, drag to sections/projects, group menu
  RadarWorkingDrawer.tsx  the Working drawer and its hover peek
  RadarListStates.tsx   loading, error and empty states, archived pager
  RadarBulkBar.tsx      the multi-select dock
  useListSettings.ts    plugin settings, view state and persisted prefs
  useListKeyboard.ts    keyboard focus and navigation, selection, bulk actions
  RadarThreadRow.tsx    one row: states, badges, swipe, menus, hover card
components/radar/*.ts   grouping hook, time bucketing, bot scope and model cache
lib/swipe.ts            swipe actions and gesture math, shared with server.ts
components/storage.ts   one-time migration of codex-sidebar: preferences
components/ui/          vendored BB UI primitives
skills/                 the bundled agent skill
assets/icon.svg         the plugin icon BB shows (bb.branding.icon)
docs/                   logo and screenshots
```

No unit tests. Prove it live in the installed sidebar with real threads, a reproduction failing before and working after, and raw evidence with the commit.

`PLUGIN_OVERVIEW.md` is the store listing. Keep it in step with
`bb.description` in `package.json`.

## Licence

[MIT](LICENSE)


## Needs you

Radar reads two plugins and keeps no copy of what they say:

- **bots**: `overview` (each bot's open questions and alerts for Salem, rows a bot closed that he has not seen, Later items and open handoffs between bots), `overview.version`, `directory.list`, and the writes `item.answer`, `item.later`, `item.seen` and `item.reopen`.
- **desks**: `queue` and `version`. A desk labelled needs-you is a row, unless it waits only on its own bot's open items.

While the page is visible Radar asks both for their version number every 5 seconds, on window focus and right after its own write, and reads `overview` or `queue` only when the number changed. If a plugin stops answering, the last list stays and after 30 seconds "Not updated since HH:MM" shows; it clears on the next good answer. A server without `desks` has no desk rows and shows no error.

One list, grouped by bot in the bots' order:

- A question shows its options as buttons, the bot's recommendation marked "suggested", a text answer with Send, then Later and Open chat. A question with a form shows each field on the card: its choices as a row to tap, or a box to type in, then Send answers once every field has an answer, sent as one "field: answer" line for each; the text answer stays for an answer in your own words. An open card shows its whole text, however long. The "for …" link in its header and a thread link in its text that names no message open that thread at the reply the bot wrote when it raised the item (the bots plugin's `item.place`). Open chat opens the place the bots plugin picks: that reply in the asking chat, or when the asking chat has none, as for a question carried from the old plugin into a bot's new chat, the reply in the thread the item's own text names. When no place comes back within 1.5 seconds, the thread opens as usual.
- An alert offers Done and Later, and Open when it carries a link. Swipe right for Done, left for Later.
- A row the bot closed stays until Seen (or a swipe right), with Reopen.
- A desk row opens that desk in the Desks panel (`/plugins/desks/desks/<id>`). Radar never approves or sends a desk.
- Threads waiting for input that no item or desk already covers come last, under Threads.
- After an answer the row shows what was sent for three seconds, then leaves. Another tap while a write or that receipt is on screen sends nothing.
- A private bot's text stays behind Show; its count still shows.
- Later folds to "Later · N · next back HH:MM". Under it each item is a row that opens in place as its card: the whole text, the buttons or the answer box, and Open chat. It is answered there; a Later card has no Later button. In a bot's work panel the fold starts open when nothing else of that bot waits.
- Handoffs are a quiet count per bot, never rows to answer.

The heading count is exactly the rows shown, a row in its three-second receipt included. Bot rows, the Bot work action, bot shortcuts and hover cards count from the same read. With `botsSwitch` the list sits at the top of the Bots sidebar; with `needsYouLane` it is the lane at the top of the thread list, folded to "Needs you · N" in the All view and remembered per client (`radar-sidebar:needs-lane-open:v1`).

Running work in a bot's row and panel comes from bb's own sidebar threads.

### Bot views

Inbox orders bot groups by questions, desks, alerts and receipts. Groups at the same priority are sorted oldest first. Tap a face to open chat. Team shows the full rows and work menus. Parked questions have no reminder. Later returns scheduled questions. Live lists active assignments, handoffs and visible workers. Results includes finished assignments and the last 100 closed items, with decisions labelled separately. Both views support text search. Opening a row goes to its thread.

Inbox links to Live when a job is blocked or overdue, or a handoff has been open for a day. Parked and Later support local search and one-at-a-time review. Search excludes the text of unrevealed private questions. Results shows the answer delivery status where available. A finished turn does not prove that the assignment succeeded.
