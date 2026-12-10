import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { scrollTraceStore, traceExpiry, TRACE_KEEP_MS, TRACE_KEEP_ROWS } from "../lib/scrollServer";
import { RETIRED_TABLES, tidyStorage } from "../lib/storageTidy";

type Db = Parameters<typeof scrollTraceStore>[0];
const HOUR = 3600000;
const count = (db: Database.Database) => (db.prepare("SELECT COUNT(*) AS n FROM radar_scroll_traces").get() as { n: number }).n;
const switches = (db: Database.Database) => (db.prepare("SELECT COUNT(*) AS n FROM radar_scroll_debug").get() as { n: number }).n;
const tables = (db: Database.Database) => (db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[]).map(row => row.name);

test("traces are refused and nothing is stored until tracing is turned on", () => {
  const db = new Database(":memory:");
  const store = scrollTraceStore(db as unknown as Db);
  assert.equal(store.on(), false);
  assert.equal(store.record("d", "p", null, []), false);
  assert.equal(count(db), 0);
});

test("while on, only the newest rows within the retention window are kept", () => {
  const db = new Database(":memory:");
  let now = 1_000 * HOUR;
  const store = scrollTraceStore(db as unknown as Db, () => now);
  store.start(48);
  for (let i = 0; i < TRACE_KEEP_ROWS + 40; i++) assert.equal(store.record("d", "p", null, [{ i }]), true);
  assert.equal(count(db), TRACE_KEEP_ROWS);
  const oldest = db.prepare("SELECT events FROM radar_scroll_traces ORDER BY id LIMIT 1").get() as { events: string };
  assert.deepEqual(JSON.parse(oldest.events), [{ i: 40 }]);
  now += TRACE_KEEP_MS + 1;
  store.record("d", "p", null, [{ i: "late" }]);
  assert.equal(count(db), 1);
});

test("turning tracing off, or letting it expire, deletes stored traces and the stale switch", () => {
  const db = new Database(":memory:");
  let now = 1_000 * HOUR;
  const store = scrollTraceStore(db as unknown as Db, () => now);
  store.start(1);
  store.record("d", "p", null, []);
  store.stop();
  assert.equal(count(db), 0);
  store.start(1);
  store.record("d", "p", null, []);
  now += 2 * HOUR;
  store.tidy();
  assert.equal(count(db), 0);
  assert.equal((db.prepare("SELECT COUNT(*) AS n FROM radar_scroll_debug").get() as { n: number }).n, 0);
  assert.equal(store.on(), false);
});

test("a status check after expiry clears the switch and deletes the expired traces", () => {
  const db = new Database(":memory:");
  let now = 1_000 * HOUR;
  const store = scrollTraceStore(db as unknown as Db, () => now);
  store.start(1);
  store.record("d", "p", null, []);
  now += 2 * HOUR;
  assert.equal(store.on(), false);
  assert.equal(count(db), 0);
  assert.equal(switches(db), 0);
  store.start(1);
  store.record("d", "p", null, []);
  now += 2 * HOUR;
  assert.equal(store.until(), 0);
  assert.equal(count(db), 0);
  assert.equal(switches(db), 0);
});

test("turning tracing back on after expiry starts empty instead of keeping the old session", () => {
  const db = new Database(":memory:");
  let now = 1_000 * HOUR;
  const store = scrollTraceStore(db as unknown as Db, () => now);
  store.start(1);
  for (let i = 0; i < 3; i++) store.record("d", "p", null, [{ i }]);
  now += 2 * HOUR;
  store.start(1);
  assert.equal(count(db), 0);
  store.record("d", "p", null, [{ i: "new" }]);
  assert.equal(count(db), 1);
  store.start(2);
  assert.equal(count(db), 1);
});

test("the expiry timer deletes traces when the switch runs out with no further uploads", () => {
  mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1_000 * HOUR });
  try {
    const db = new Database(":memory:");
    const store = scrollTraceStore(db as unknown as Db);
    const expiry = traceExpiry(store);
    store.start(1);
    expiry.arm();
    store.record("d", "p", null, []);
    mock.timers.tick(HOUR - 1);
    assert.equal(count(db), 1);
    mock.timers.tick(2);
    assert.equal(count(db), 0);
    assert.equal(switches(db), 0);
    store.start(1);
    expiry.arm();
    store.record("d", "p", null, []);
    store.start(3);
    expiry.arm();
    mock.timers.tick(HOUR + 1);
    assert.equal(count(db), 1);
    mock.timers.tick(2 * HOUR);
    assert.equal(count(db), 0);
    store.start(1);
    expiry.arm();
    expiry.cancel();
    store.record("d", "p", null, []);
    mock.timers.tick(2 * HOUR);
    assert.equal(count(db), 1);
  } finally {
    mock.timers.reset();
  }
});

test("while a long session sits idle, the cleanup timer still drops rows older than the retention window", () => {
  mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1_000 * HOUR });
  try {
    const db = new Database(":memory:");
    const store = scrollTraceStore(db as unknown as Db);
    const expiry = traceExpiry(store);
    store.start(48);
    expiry.arm();
    store.record("d", "p", null, [{ i: 1 }]);
    expiry.arm();
    mock.timers.tick(12 * HOUR);
    store.record("d", "p", null, [{ i: 2 }]);
    expiry.arm();
    mock.timers.tick(12 * HOUR + 1);
    assert.equal(count(db), 1);
    assert.equal(store.on(), true);
    mock.timers.tick(12 * HOUR);
    assert.equal(count(db), 0);
    assert.equal(store.on(), true);
    mock.timers.tick(24 * HOUR + 1);
    assert.equal(store.on(), false);
    assert.equal(switches(db), 0);
  } finally {
    mock.timers.reset();
  }
});

test("a failing cleanup logs a warning and retries instead of stopping for good", () => {
  mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1_000 * HOUR });
  try {
    const warnings: string[] = [];
    let failures = 2, tidied = 0, pending = true;
    const store = {
      nextTidy: () => pending ? 1_000 * HOUR + HOUR : null,
      tidy: () => {
        if (failures-- > 0) throw new Error("database is locked");
        tidied++;
        pending = false;
      },
    };
    const expiry = traceExpiry(store, { warn: message => { warnings.push(message); } });
    expiry.arm();
    mock.timers.tick(HOUR + 1);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /database is locked/);
    mock.timers.tick(59_999);
    assert.equal(warnings.length, 1);
    mock.timers.tick(1);
    assert.equal(warnings.length, 2);
    mock.timers.tick(60_000);
    assert.equal(tidied, 1);
    assert.equal(warnings.length, 2);
  } finally {
    mock.timers.reset();
  }
});

test("a failing schedule query keeps the pending cleanup retry, or starts one when none is pending", () => {
  mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1_000 * HOUR });
  try {
    const warnings: string[] = [];
    let tidyFails = 1, queryFails = 0, tidied = 0, pending = true;
    const store = {
      nextTidy: () => {
        if (queryFails > 0) { queryFails--; throw new Error("disk I/O error"); }
        return pending ? 1_000 * HOUR + HOUR : null;
      },
      tidy: () => {
        if (tidyFails-- > 0) throw new Error("database is locked");
        tidied++;
        pending = false;
      },
    };
    const expiry = traceExpiry(store, { warn: message => { warnings.push(message); } });
    expiry.arm();
    mock.timers.tick(HOUR + 1);
    assert.equal(warnings.length, 1);
    queryFails = 1;
    assert.doesNotThrow(() => expiry.arm());
    assert.equal(warnings.length, 1);
    mock.timers.tick(60_000);
    assert.equal(tidied, 1);

    pending = true;
    queryFails = 1;
    assert.doesNotThrow(() => expiry.arm());
    assert.equal(warnings.length, 2);
    assert.match(warnings[1], /disk I\/O error/);
    mock.timers.tick(59_999);
    assert.equal(tidied, 1);
    mock.timers.tick(1);
    assert.equal(tidied, 2);
  } finally {
    mock.timers.reset();
  }
});

test("startup tidy purges expired traces, drops retired tables and shrinks the file", () => {
  const dir = mkdtempSync(join(tmpdir(), "radar-tidy-"));
  try {
    const path = join(dir, "data.db");
    const db = new Database(path);
    db.pragma("journal_mode = WAL");
    for (const table of RETIRED_TABLES) db.exec(`CREATE TABLE "${table}"(id INTEGER PRIMARY KEY)`);
    db.exec("CREATE TABLE radar_scroll_positions(thread_id TEXT, device_id TEXT, position TEXT)");
    db.prepare("INSERT INTO radar_scroll_positions VALUES('t','d','{}')").run();
    db.exec("CREATE TABLE radar_scroll_debug(id INTEGER PRIMARY KEY CHECK(id=1),until INTEGER NOT NULL)");
    db.prepare("INSERT INTO radar_scroll_debug VALUES(1, ?)").run(Date.now() - HOUR);
    const store = scrollTraceStore(db as unknown as Db);
    const insert = db.prepare("INSERT INTO radar_scroll_traces(received,device_id,page,agent,events) VALUES(?,?,?,?,?)");
    const blob = "x".repeat(8000);
    db.transaction(() => { for (let i = 0; i < 2000; i++) insert.run(Date.now() - 2 * HOUR, "d", "p", null, blob); })();
    db.pragma("wal_checkpoint(TRUNCATE)");
    const before = statSync(path).size;
    const { reclaimed } = tidyStorage(db as unknown as Db, [store.tidy]);
    assert.ok(reclaimed > 0);
    assert.equal(count(db), 0);
    assert.deepEqual(tables(db).filter(name => (RETIRED_TABLES as readonly string[]).includes(name)), []);
    assert.equal((db.prepare("SELECT COUNT(*) AS n FROM radar_scroll_positions").get() as { n: number }).n, 1);
    assert.ok(statSync(path).size < before / 10);
    assert.deepEqual(tidyStorage(db as unknown as Db, [store.tidy]), { reclaimed: 0 });
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the old bots plugin's copies are dropped and everything else stays", async () => {
  const { dropOldBotCaches } = await import("../components/storage");
  const data = new Map([
    ["radar-sidebar:needs-cache:v1", "[]"],
    ["radar.botRoster.v1", "[]"],
    ["radar.botTasks.v1.work", "[]"],
    ["radar.workers.seed.v1", "{}"],
    ["radar-sidebar:scroll:v1", "{}"],
    ["radar.pins", "[]"],
  ]);
  dropOldBotCaches({
    get length() { return data.size; },
    key: (index: number) => [...data.keys()][index] ?? null,
    removeItem: (key: string) => { data.delete(key); },
  });
  assert.deepEqual([...data.keys()], ["radar-sidebar:scroll:v1", "radar.pins"]);
});
