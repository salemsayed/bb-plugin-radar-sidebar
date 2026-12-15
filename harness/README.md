# Needs-you scenario harness

Renders Radar's real bot components (`BotsView` with its Needs-you list, the bot panel it opens, the Bot tab and the thread list's Needs-you lane) in a plain browser page, against a fake `bots` and `desks` plugin, so a change can be seen in every state before it ships.

Nothing here is part of the plugin build: `harness/` has its own `package.json`, and `bb plugin build` never imports it.

## Use

```sh
cd harness
npm install
npm run serve        # http://127.0.0.1:4173 lists every scenario, with desktop, phone, dark, bot panel, Bot tab and lane links
npm run shoot -- --out shots
```

`npm run crew -- --out shots` photographs the thread list itself (the `crew` scenario: a bot card with desk rows under it and two Today rows) at sidebar widths 240, 262, 320 and 460 px, on a 390 px phone and at the phone drawer's 275 px, light and dark. It prints how many characters of each title show, writes `crew-facts.json`, and exits 1 if a row is wider than the sidebar, its parts overlap or a page logs an error. Options: `--label <prefix>`, `--themes light,dark`, `--query <extra query>`.

`shoot` builds, then saves for every scenario a desktop and an emulated touch phone screenshot (`<id>-<view>.png`), the whole panel unscrolled (`-full.png`), the panel's text (`.txt`) and `index.json` with how many screens of scrolling each one needs. Options: `--only <id,id>`, `--themes light,dark`, `--views desktop,phone`, `--surface tab` for the Bot tab, `--expanded` to also open every row's details. It exits 1 if a page logs an error. It uses the Chrome at `HARNESS_CHROME`, else the system one.

## How it works

- `src/sdk.tsx` stands in for `@get-bb/plugin-sdk/app` (aliased in `build.mjs`). Its `callRpc` goes to `src/world.ts`, which plays the `bots` plugin (`overview`, `overview.version`, `directory.list`, `item.*`, each write bumping the version) and the `desks` plugin (`queue`, `version`). A scenario with `desks: null` answers "Unknown plugin desks", like a server without it. `window.harnessCalls()` lists every call made.
- `src/build.ts` has the fixture builders for items, desks and threads. The world is typed from Radar's own zod shapes (`lib/bots/shapes.ts`), so a fixture that drifts from them fails typecheck or parse.
- `src/scenarios.ts` holds the scenarios (`needs`, `quiet`, `no-desks`, `crew`, `pile`, `rtl`). Each has an `id`, a title, one sentence on what to look for, and a sketch. Add one by adding an entry; it appears in the index and in `shoot`.
- Query options: `view=phone|desktop`, `theme=dark`, `panel=open` opens the focus bot's work panel, `surface=tab` shows the Bot tab, `surface=lane` the thread list's lane, `surface=crew` the whole thread list, `width=320` sets the sidebar width, `settings={"twoLineTitles":true}` sets plugin settings, `bots=7` shows that many bots (up to 16) and `active=lab` opens that bot's chat.
- The clock is frozen at Thu 12 Nov 2026, 13:40 Cairo (`src/clock.ts`), so screenshots are comparable between runs.
- `theme/bb.css` is bb's own base layer, theme variables and Inter, captured from a running bb. After a bb update run `npm run theme` (reads `BB_SERVER_URL`, default `http://127.0.0.1:38886`; read-only).

Run `node work.mjs /tmp/radar-work-shots` for assertions and screenshots at 320, 390 and 1280 pixels. Use `botsRead=hold` or `deskRead=hold` to delay either opening read. Dispatch `releaseBots` or `releaseDesk` on the window to finish it. Set either option to `error` to exercise retry. The fixture never contacts a bot.

`npm run work -- /tmp/radar-work` runs the browser journeys, including delayed and failed reads, a previous server, concurrent changes, private items, RTL text, drafts, saved items, history and keyboard navigation. It also checks the actual sidebar widths of BB’s phone drawer at four viewport sizes, including label clipping and quick access to chats. To repeat against WebKit, set `HARNESS_WEBKIT` to a Playwright-compatible WebKit executable. Set `HARNESS_SKIP_BUILD=1` only when testing an unchanged build.
