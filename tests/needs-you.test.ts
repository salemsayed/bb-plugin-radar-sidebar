import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { botsCalls, desksCalls } from "../lib/bots/calls";
import { createFeed, STALE_AFTER_MS } from "../lib/bots/feed";
import type { LiveWaits } from "../lib/bots/live";
import { overviewSource, queueSource } from "../lib/bots/sources";
import { buildWaits, type WaitThread } from "../lib/bots/waits";
import { createWrites, HOLD_MS } from "../lib/bots/writes";
import { botLook } from "../components/radar/botLook";
import { WaitsList } from "../components/radar/needs/WaitsList";
import { fakeCaller, PRIVATE_TEXT, T, type FakeWorld } from "./fixtures/botsWire";

function setup(overrides: Partial<FakeWorld> = {}) {
  const world: FakeWorld = { overviewVersion: 7, desksVersion: 3, desks: true, failBots: false, writeGate: null, ...overrides };
  const fake = fakeCaller(world);
  let clock = T;
  const now = () => clock;
  const bots = createFeed(overviewSource(botsCalls(fake.caller), now));
  const desks = createFeed(queueSource(desksCalls(fake.caller), now));
  const pending: (() => void)[] = [];
  const writes = createWrites({ write: botsCalls(fake.caller).write, written: () => undefined, now, later: (_ms, run) => { pending.push(run); } });
  return {
    world, fake, bots, desks, writes,
    tick(ms: number) { clock += ms; },
    flushHolds() { for (const run of pending.splice(0)) run(); },
    async check() { await Promise.all([bots.check(), desks.check()]); },
  };
}

type Setup = ReturnType<typeof setup>;

const THREADS: WaitThread[] = [
  { id: "thr_fix", title: "Invoice export fix", at: T - 30 * 60_000 },
  { id: "thr_backup", title: "Move the photo backup to the new disk", at: T - 12 * 60_000 },
];

function liveOf(env: Setup, threads: readonly WaitThread[] = []): LiveWaits {
  const overview = env.bots.get();
  const queue = env.desks.get();
  const writing = env.writes.get();
  const stale = overview.stale ? overview : queue.stale ? queue : null;
  return {
    waits: buildWaits({ overview: overview.data, queue: queue.data, threads, holds: writing.holds, now: T }),
    ready: overview.status !== "loading",
    stale: stale ? { since: stale.okAt } : null,
    writing,
    run: env.writes.run,
    place: async () => null,
  };
}

function render(live: LiveWaits): string {
  return renderToStaticMarkup(createElement(WaitsList, { live, now: T, nav: { openThread: () => undefined } }));
}

function rowsIn(markup: string): number {
  return markup.match(/<li [^>]*data-row="/g)?.length ?? 0;
}

function countIn(markup: string): number {
  const found = /class="rw-list[^"]*"[^>]*data-count="(\d+)"/.exec(markup);
  assert.ok(found, "the list carries its count");
  return Number(found[1]);
}

test("one overview read builds the whole list: asks, closed rows, desks, Later and handoffs", async () => {
  const env = setup();
  await env.check();
  assert.equal(env.fake.count("bots:overview"), 1);
  assert.equal(env.fake.count("desks:queue"), 1);
  assert.equal(env.fake.methods().filter(method => method.startsWith("bots:") && method !== "bots:overview.version" && method !== "bots:overview").length, 0);

  const { waits } = liveOf(env);
  assert.deepEqual(waits.groups.map(group => group.bot.key), ["work", "personal", "store"]);
  const work = waits.groups[0]!;
  assert.deepEqual(work.rows.map(row => row.id), ["w1", "w4", "w2"]);
  assert.equal(work.owes, 1);
  assert.deepEqual(waits.groups[2]!.rows.map(row => row.id), ["desk:d1"]);
  assert.deepEqual(waits.later.map(row => row.id), ["w3"]);
  assert.equal(waits.count, 5);
});

test("the Needs-you count is exactly the number of rows shown", async () => {
  const env = setup();
  await env.check();
  const plain = render(liveOf(env, THREADS));
  assert.equal(rowsIn(plain), 6);
  assert.equal(countIn(plain), rowsIn(plain));
  assert.equal(plain.match(/data-row="thread"/g)?.length, 1);
  assert.match(plain, /Move the photo backup to the new disk/);

  await env.writes.run("w1", "answer", "Merge today");
  await env.check();
  const answered = render(liveOf(env, THREADS));
  assert.match(answered, /You answered: Merge today/);
  assert.equal(countIn(answered), rowsIn(answered));

  env.flushHolds();
  const settled = render(liveOf(env, THREADS));
  assert.equal(countIn(settled), rowsIn(settled));
});

test("an unchanged version reads nothing; a new version reads once", async () => {
  const env = setup();
  await env.check();
  await env.check();
  await env.check();
  assert.equal(env.fake.count("bots:overview.version"), 3);
  assert.equal(env.fake.count("bots:overview"), 1);
  assert.equal(env.fake.count("desks:version"), 3);
  assert.equal(env.fake.count("desks:queue"), 1);
  const before = env.bots.get().data;

  env.world.overviewVersion += 1;
  await env.check();
  assert.equal(env.fake.count("bots:overview"), 2);
  assert.equal(env.fake.count("desks:queue"), 1);
  assert.notEqual(env.bots.get().data, before);
});

test("a server without the desks plugin shows no desk rows and no error", async () => {
  const env = setup({ desks: false });
  await env.check();
  env.tick(STALE_AFTER_MS * 2);
  await env.check();
  assert.equal(env.desks.get().status, "absent");
  assert.equal(env.desks.get().stale, false);
  const live = liveOf(env);
  assert.equal(live.stale, null);
  const markup = render(live);
  assert.doesNotMatch(markup, /data-row="desk"/);
  assert.doesNotMatch(markup, /rw-stale/);
  assert.equal(countIn(markup), 4);
  assert.equal(countIn(markup), rowsIn(markup));
});

test("a bots plugin that stops answering keeps the last list and says since when", async () => {
  const env = setup();
  await env.check();
  env.world.failBots = true;
  await env.check();
  env.tick(STALE_AFTER_MS - 1_000);
  await env.check();
  assert.equal(liveOf(env).stale, null);
  env.tick(2_000);
  await env.check();
  const live = liveOf(env);
  assert.deepEqual(live.stale, { since: T });
  assert.equal(live.waits.count, 5);
  assert.match(render(live), /Not updated since/);

  env.world.failBots = false;
  await env.check();
  assert.equal(liveOf(env).stale, null);
});

test("a double tap on an answer sends one answer", async () => {
  let open: () => void = () => undefined;
  const env = setup({ writeGate: new Promise<void>(resolve => { open = resolve; }) });
  await env.check();
  const first = env.writes.run("w1", "answer", "Merge today");
  const second = env.writes.run("w1", "answer", "Merge today");
  const third = env.writes.run("w1", "seen");
  open();
  const results = await Promise.all([first, second, third]);
  assert.equal(results.filter(Boolean).length, 1);
  assert.equal(env.fake.count("bots:item.answer"), 1);
  assert.equal(env.fake.count("bots:item.seen"), 0);
  assert.deepEqual(env.fake.harness.callsTo("plugins.callRpc").map(([args]) => args).filter(args => (args as { method: string }).method === "item.answer").map(args => (args as { input: unknown }).input), [{ id: "w1", answer: "Merge today" }]);

  assert.equal(await env.writes.run("w1", "answer", "Merge today"), null);
  assert.equal(env.fake.count("bots:item.answer"), 1);
  assert.equal(env.writes.get().holds.get("w1")?.until, T + HOLD_MS);
  env.flushHolds();
  assert.equal(env.writes.get().holds.size, 0);
});

test("a private bot shows its count but not the question text", async () => {
  const env = setup();
  await env.check();
  const live = liveOf(env);
  const markup = render(live);
  assert.ok(!markup.includes(PRIVATE_TEXT), "the private question text is hidden");
  assert.match(markup, /Private question/);
  assert.match(markup, /Merge the invoice export fix into release 4\.2 today\?/);

  const personal = live.waits.groups.find(group => group.bot.key === "personal");
  const look = botLook({ group: personal, tally: live.waits.tally.get("personal"), private: true, running: [], chatting: false, now: T });
  assert.equal(look.line, "1 question for you");
  assert.equal(look.ask, "Private");
  const open = botLook({ group: personal, tally: live.waits.tally.get("personal"), private: false, running: [], chatting: false, now: T });
  assert.equal(open.ask, PRIVATE_TEXT);
});

test("several open items show as rows and only the next question is open", async () => {
  const env = setup();
  await env.check();
  const markup = render(liveOf(env));
  assert.equal(markup.match(/class="rw-card"/g)?.length, 1);
  assert.equal(markup.match(/class="rw-peek"/g)?.length, 2);
  assert.match(markup, /Merge today/);
  assert.match(markup, /aria-label="Show less"/);
  assert.equal(markup.match(/class="rw-tick"/g)?.length, 1);
  assert.match(markup, /aria-label="Done: Nightly build failed on main"/);
});

test("a list with one open item shows it open with nothing to fold", async () => {
  const env = setup();
  await env.check();
  const live = liveOf(env);
  const waits = buildWaits({ overview: env.bots.get().data, queue: env.desks.get().data, holds: live.writing.holds, now: T, bot: "personal" });
  const markup = render({ ...live, waits });
  assert.equal(markup.match(/class="rw-card"/g)?.length, 1);
  assert.doesNotMatch(markup, /rw-peek|rw-fold/);
});

test("all-clear waits for both feeds, tolerates missing optional desks and signals failed refresh", async () => {
  const { inboxStatus } = await import("../lib/bots/feed");
  for (const bots of ["loading","ready","absent","failing"] as const) {
    for (const desks of ["loading","ready","absent","failing"] as const) {
      for (const known of [true,false]) {
        assert.equal(inboxStatus(bots, desks, known) === null, bots === "ready" && (desks === "ready" || (desks === "absent" && !known)));
      }
    }
  }
});

test("work view masks private records without sorting overdue work ahead of newer updates", async () => {
  const { workRows, workBoard } = await import("../lib/bots/work");
  const env = setup();
  await env.check();
  const data = env.bots.get().data!;
  const work = { thread: "thr_test", title: PRIVATE_TEXT, note: PRIVATE_TEXT, evidence: null, at: T, due: T - 10, dependency: null, phase: "active", revision: 1 };
  const board = workBoard.parse({ work: [{ ...work, bot: "personal", id: "p", at: T - 20 }, { ...work, id: "w", bot: "work", due: T + 10, title: "Test", note: "Started" }], results: [], version: 1 });
  const rows = workRows(data, board, T);
  assert.equal(rows[0]?.id, "w");
  assert.ok(rows.find(row => row.id === "p")?.risk);
  assert.equal(JSON.stringify(rows).includes(PRIVATE_TEXT), false);
});

test("turn outcomes stay separate from completed assignments and open the true delivery thread", async () => {
  const { workRows, workBoard } = await import("../lib/bots/work");
  const env = setup();
  await env.check();
  const data = env.bots.get().data!;
  const decision = { ...data.bots.find(b => b.key === "work")!.open[0]!, answer: "Yes", state: "answered" };
  const labels = { queued: "Queued", sent: "Sent to BB", finished: "Turn finished", failed: "Delivery failed", removed: "Removed from queue", stopped: "Turn stopped" };
  for (const [state, label] of Object.entries(labels)) {
    const receipts = [{ id: decision.id, state, thread: "thr_changed", redirected: true, retries: 1 }];
    const board = workBoard.parse({ version: 1, results: [decision], work: [], receipts });
    const row = workRows(data, board, T).find(entry => entry.result)!;
    assert.equal(row.state, label + " · redirected · resent");
    assert.equal(row.thread, "thr_changed");
  }
});
