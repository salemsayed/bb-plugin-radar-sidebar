# Bot panel actions harness

Presses every control in Radar's bot panel against a real core, in a throwaway bb, and checks what really happened: what core recorded, which message landed in which chat and whether it reads as Salem's answer, where the page went, and what the panel shows afterwards and after a reload. It runs on a desktop window and an emulated touch phone.

The looks harness one folder up (`harness/`, `npm run shoot`) renders the panel from fixtures. This one never uses fixtures: every task, question, desk and Not now is made through core's own commands and the panel's own buttons.

## Run

```sh
cd harness
npm install
npm run actions                       # both views, the Radar and core builds the live bb has installed
npm run actions -- --views phone      # one view
npm run actions -- --radar <dir> --core <dir>   # point at other builds
npm run actions -- --only later,desks --case not-now
```

Results go to `harness/actions/results/` (or `--out <dir>`): `results.md` (view × scenario × action, pass or fail, evidence, screenshot), `results.json`, `run.log`, `world-<view>.json` (the ids of everything seeded) and one screenshot per case. It exits 1 when any case fails.

A build is a plugin folder with its `dist/` built, such as a release under `~/.local/share/bot-releases/`. `candidate.sh <checkout or worktree> <out dir> [commit]` builds one from a commit the way `bb-deploy` does (git archive, the checkout's `node_modules`, `bb plugin build`). By default the run copies the folders the live bb has installed for `radar-sidebar`, `orchestrator-mode` and `genui` (read from the live bb's database, read-only), and copies Salem's live Radar settings.

## The test bb

- Its own data, ports and processes: `~/.cache/bb-tmp/radar-actions-iso` (`PANEL_ISO`), server 31566, host daemon 31568 (`PANEL_SERVER_PORT`, `PANEL_DAEMON_PORT`), the same bb version the live bb runs. Every CLI call goes through `env -i` with that data dir and server, so nothing reaches the live bb. `start.sh` and `stop.sh` start and stop it; `start.sh` first lowers its own OOM score to 200, the live bb daemon's, so the test bb's agents get 700 like live agents instead of 1000; `stop.sh` only stops a process group whose bb-app uses that data dir.
- Its ports sit below Linux's ephemeral range (32768-60999 here, `/proc/sys/net/ipv4/ip_local_port_range`), and `start.sh` refuses ports inside it. Every outgoing local connection takes a source port from that range, mostly even ones, and holds it while open and for 60 s in TIME-WAIT after it closes; bb then cannot listen on that port (`EADDRINUSE`) even though nothing listens there.
- One run at a time per test bb: its ports are fixed, so `run.mjs` first takes a lock by listening on 127.0.0.1 one port below the server port (31565 by default, `PANEL_LOCK_PORT`). A second run on the same ports, including `bb-deploy`'s smoke check, prints `waiting: another panel actions harness run holds the lock ...` with the holder's pid, start time and results folder (from `run-lock` in `PANEL_ISO`) and starts when the first ends. A run given other ports and its own `PANEL_ISO` takes another lock and runs alongside. The lock goes with the process, so a run that crashed or was killed never leaves it stuck.
- Every run wipes that folder and starts fresh. `--reuse` skips setup and seeding and presses on the world the last run left (for working on a case only; cases change the world).
- Stand-ins, installed only in the test bb (`stand-ins/`):
  - `echo-provider`: bb's scripted echo provider. `say_file:<path>` replies with that file's text, so a test bot can post an exact card; `hold_turn` keeps a worker running; `ask_user` opens a native question.
  - `judge`: plugin id `auto-effort`. Its `jev_decide` judges a bot's final result supported (so a task can finish) and refuses every other question as if Jev were down. Answer judging is therefore off in a build that still has it (the core before the one-path rebuild); the rebuilt core judges no answers at all: a question closes on a button or form answer, his exact option text (text that fits two open questions closes neither), a message naming it, Not now, a newer version, the bot's own `bb saelmbot question close`, or its source ending.
  - `automations`: plugin id `saelmbot-automations`, only the desk route; a desk prompt containing `no_capacity` is refused, so core defers that desk.
  - `clock.mjs`: started with `PANEL_CLOCK_OFFSET_MS`, the test bb runs that far in the past. Setup seeds at two days ago, yesterday and 13 hours ago, restarting bb between them, then seeds the present. That is how done history, old asks, overdue checks and failed checks get real timestamps.
- Every scenario is its own registered bot (Buttons Bot, Later Bot, Desk Bot, …) on the echo provider, so one scenario's answers never lock another's cards.
- Desks are seeded the way core's desk rules allow: a 🟠 desk through `desk ask` (its question is the only desk item in Needs you), a 🟢 desk through a card staged with `desk propose` on a Bricks desk (staging a chat desk card goes through core's ERBareeq chat adapter, which reads the real chat with Salem's chat script, so the harness never stages one), and resting states through `desk status` and `desk wake`. Desk rows and cards open the desk in core's Desks page (`/plugins/orchestrator-mode/desks/<thread>`), which replaces Radar's sidebar, so the driver goes back to bb's home before it opens a bot's panel.

## Files

- `run.mjs`: setup, seeding, then every case per view, then the results.
- `lib/world.mjs`: the scenarios and what each seeds in each phase.
- `lib/seed.mjs`: seeding verbs over core's commands (task create/change, workers, desks, needs, cards).
- `lib/cases.mjs`: the cases. Each presses controls and returns checks; `owner` marks a case that records a known fault left to its owner (for example the Needs you pipeline) instead of a panel fault.
- `lib/panel.mjs`: the browser driver (open a bot's panel, read the panel's state, press or tap, double tap, where the page went, the composer).
- `lib/bb.mjs`: the test bb's CLI and read-only database access. A thread is idle when no turn runs and nothing is queued except messages a plugin holds on purpose (core holds its follow-through note while the bot waits on a question to Salem).
- `lib/setup.mjs`: wipe, start, install builds and stand-ins, settings.
- `lib/sqlite.mjs`: every database read, live bb.db included, opens `file:<db>?mode=ro&readonly_shm=1` while a `-shm` exists (plain `mode=ro` otherwise). A plain read-only open can truncate the `-shm` of a bb server that lost its lock on it, and that server then dies with SIGBUS; `lib/sqlite.test.mjs` reproduces both (`node --test lib/sqlite.test.mjs`).
