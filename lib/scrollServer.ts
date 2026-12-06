import type { BbPluginApi } from "@get-bb/plugin-sdk";
import { cliCommand, defineCli } from "@get-bb/plugin-sdk";
import { scrollContract, positionSchema, type ScrollPosition } from "./scrollPosition";

const DEBUG_HOURS = 6;
const EXPIRY_RETRY_MS = 60000;
export const TRACE_KEEP_MS = 24 * 3600000;
export const TRACE_KEEP_ROWS = 500;

type Database = ReturnType<BbPluginApi["storage"]["database"]>;

export function scrollTraceStore(db: Database, now = () => Date.now()) {
  db.exec("CREATE TABLE IF NOT EXISTS radar_scroll_debug(id INTEGER PRIMARY KEY CHECK(id=1),until INTEGER NOT NULL)");
  db.exec("CREATE TABLE IF NOT EXISTS radar_scroll_traces(id INTEGER PRIMARY KEY AUTOINCREMENT,received INTEGER NOT NULL,device_id TEXT NOT NULL,page TEXT NOT NULL,agent TEXT,events TEXT NOT NULL)");
  const debugUntil = db.prepare("SELECT until FROM radar_scroll_debug WHERE id=1");
  const setDebug = db.prepare("INSERT INTO radar_scroll_debug VALUES(1,?) ON CONFLICT(id) DO UPDATE SET until=excluded.until");
  const clearDebug = db.prepare("DELETE FROM radar_scroll_debug");
  const addTrace = db.prepare("INSERT INTO radar_scroll_traces(received,device_id,page,agent,events) VALUES(?,?,?,?,?)");
  const trimTraces = db.prepare("DELETE FROM radar_scroll_traces WHERE received<? OR id<=(SELECT id FROM radar_scroll_traces ORDER BY id DESC LIMIT 1 OFFSET ?)");
  const clearTraces = db.prepare("DELETE FROM radar_scroll_traces");
  const traceCount = db.prepare("SELECT COUNT(*) AS n, MAX(received) AS last FROM radar_scroll_traces WHERE received>?");
  const oldestTrace = db.prepare("SELECT MIN(received) AS oldest FROM radar_scroll_traces");
  const until = () => (debugUntil.get() as { until: number } | undefined)?.until ?? 0;
  const end = () => db.transaction(() => { clearDebug.run(); clearTraces.run(); })();
  const on = () => {
    if (until() > now()) return true;
    end();
    return false;
  };
  const tidy = () => { if (on()) trimTraces.run(now() - TRACE_KEEP_MS, TRACE_KEEP_ROWS); };
  return {
    on,
    until() { return on() ? until() : 0; },
    tidy,
    start(hours: number) {
      on();
      setDebug.run(now() + hours * 3600000);
    },
    stop: end,
    record(deviceId: string, page: string, agent: string | null, events: unknown) {
      if (!on()) return false;
      addTrace.run(now(), deviceId, page, agent, JSON.stringify(events));
      trimTraces.run(now() - TRACE_KEEP_MS, TRACE_KEEP_ROWS);
      return true;
    },
    nextTidy() {
      if (!on()) return null;
      const oldest = (oldestTrace.get() as { oldest: number | null }).oldest;
      return oldest === null ? until() : Math.min(until(), oldest + TRACE_KEEP_MS);
    },
    recent(sinceMs: number) { return traceCount.get(now() - sinceMs) as { n: number; last: number | null }; },
  };
}

export type ScrollTraceStore = ReturnType<typeof scrollTraceStore>;

type ExpiryOptions = { now?: () => number; warn?: (message: string) => void };

export function traceExpiry(store: Pick<ScrollTraceStore, "nextTidy" | "tidy">, { now = () => Date.now(), warn = () => {} }: ExpiryOptions = {}) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const cancel = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };
  const schedule = (delay: number) => {
    timer = setTimeout(fire, delay);
    timer.unref?.();
  };
  const retry = (error: unknown) => {
    warn(`scroll trace cleanup failed, retrying in ${EXPIRY_RETRY_MS / 1000}s: ${String(error)}`);
    cancel();
    schedule(EXPIRY_RETRY_MS);
  };
  const fire = () => {
    timer = null;
    try {
      store.tidy();
    } catch (error) {
      retry(error);
      return;
    }
    arm();
  };
  const arm = () => {
    let at: number | null;
    try {
      at = store.nextTidy();
    } catch (error) {
      if (timer === null) retry(error);
      return;
    }
    cancel();
    if (at !== null) schedule(Math.max(0, at - now()) + 1);
  };
  return { arm, cancel };
}

export function registerScroll(bb: BbPluginApi) {
  const db = bb.storage.database();
  db.exec("CREATE TABLE IF NOT EXISTS radar_scroll_positions(thread_id TEXT NOT NULL,device_id TEXT NOT NULL,position TEXT NOT NULL,PRIMARY KEY(thread_id,device_id))");
  const get = db.prepare("SELECT position FROM radar_scroll_positions WHERE thread_id=? AND device_id=?");
  const set = db.prepare("INSERT INTO radar_scroll_positions VALUES(?,?,?) ON CONFLICT(thread_id,device_id) DO UPDATE SET position=excluded.position");
  const traces = scrollTraceStore(db);
  const expiry = traceExpiry(traces, { warn: message => bb.log.warn(message) });
  expiry.arm();
  bb.onDispose(expiry.cancel);
  bb.rpc.register(scrollContract, {
    scroll_get: async ({ threadId, deviceId }) => {
      const row = get.get(threadId, deviceId) as { position: string } | undefined;
      return row ? positionSchema.parse(JSON.parse(row.position)) : null;
    },
    scroll_set: async ({ threadId, deviceId, position }: { threadId: string; deviceId: string; position: ScrollPosition }) => {
      set.run(threadId, deviceId, JSON.stringify(position));
      return { ok: true as const };
    },
    scroll_debug: async () => ({ on: traces.on() }),
    scroll_trace: async ({ deviceId, page, agent, events }) => {
      const on = traces.record(deviceId, page, agent ?? null, events);
      expiry.arm();
      return { on };
    },
  });
  bb.cli.register(defineCli({
    name: "radar-scroll",
    summary: "Radar scroll memory diagnostics",
    description: `Turn on scroll traces from every browser and app (stored in this plugin's database, table radar_scroll_traces). Tracing is off unless turned on here; while on, only the last ${TRACE_KEEP_ROWS} batches from the last ${TRACE_KEEP_MS / 3600000} hours are kept, and turning it off, or letting it expire, deletes them.`,
    commands: {
      debug: cliCommand({
        summary: "Turn scroll tracing on or off, or show its state",
        positionals: [{ name: "state", description: "on, off (also deletes stored traces) or status", required: true }],
        options: { hours: { type: "integer", min: 1, max: 48, default: DEBUG_HOURS, description: "How long tracing stays on" } },
        run(input) {
          const state = input.positionals.state;
          if (state === "on") traces.start(input.options.hours);
          else if (state === "off") traces.stop();
          else if (state !== "status") return { exitCode: 1, stderr: "state must be on, off or status\n" };
          expiry.arm();
          const until = traces.until();
          const recent = traces.recent(3600000);
          return { exitCode: 0, stdout: `${until ? `on until ${new Date(until).toISOString()}` : "off"}; ${recent.n} trace batches in the last hour${recent.last ? `, last ${new Date(recent.last).toISOString()}` : ""}\n` };
        },
      }),
    },
  }));
  return { tidy: traces.tidy };
}
