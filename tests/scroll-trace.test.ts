import test, { mock } from "node:test";
import assert from "node:assert/strict";
import type { TraceEvent } from "../lib/scrollPosition";

type Call = { method: string; events?: TraceEvent[] };
type Answer = { on: boolean } | Error;

const store = new Map<string, string>();
const frames: FrameRequestCallback[] = [];
const win = new EventTarget() as EventTarget & Record<string, unknown>;
Object.assign(globalThis, {
  window: win,
  document: Object.assign(new EventTarget(), { visibilityState: "visible", body: null, documentElement: null }),
  location: { pathname: "/", hash: "" },
  localStorage: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => { store.set(key, value); },
    removeItem: (key: string) => { store.delete(key); },
  },
  innerWidth: 400,
  innerHeight: 800,
  devicePixelRatio: 2,
  requestAnimationFrame: (callback: FrameRequestCallback) => { frames.push(callback); return frames.length; },
});

const { flushScrollTrace, startScrollTrace } = await import("../lib/scrollTrace");

const tracing = () => Boolean(win.__radarScrollDebug);
const settle = () => new Promise(resolve => setImmediate(resolve));
const runFrames = () => { for (const frame of frames.splice(0)) frame(0); };

function fakeRpc(debug: Answer[], trace: Answer[] = []) {
  const calls: Call[] = [];
  const answer = (queue: Answer[]) => {
    const next = queue.length > 1 ? queue.shift()! : queue[0] ?? { on: true };
    return next instanceof Error ? Promise.reject(next) : Promise.resolve(next);
  };
  const rpc = {
    call(method: "scroll_debug" | "scroll_trace", input: { events?: TraceEvent[] }) {
      calls.push({ method, events: input.events });
      return answer(method === "scroll_debug" ? debug : trace);
    },
  };
  return { rpc: rpc as Parameters<typeof flushScrollTrace>[0], calls };
}
const uploaded = (calls: Call[]) => calls.filter(call => call.method === "scroll_trace").flatMap(call => call.events ?? []).map(event => event.event);

mock.timers.enable({ apis: ["setTimeout", "setInterval"] });

test("turning tracing off and back on in the same page restarts listeners and sampling", async () => {
  const first = fakeRpc([{ on: true }], [{ on: false }]);
  const stopFirst = flushScrollTrace(first.rpc, "device");
  await settle();
  assert.equal(tracing(), true);
  assert.equal(frames.length, 1);
  mock.timers.tick(1000);
  await settle();
  assert.ok(uploaded(first.calls).includes("page"));
  assert.equal(tracing(), false);
  assert.equal(store.get("radar-scroll-debug"), undefined);
  stopFirst();
  runFrames();
  assert.equal(frames.length, 0);

  const second = fakeRpc([{ on: true }], [{ on: true }, { on: false }]);
  const stopSecond = flushScrollTrace(second.rpc, "device");
  await settle();
  assert.equal(tracing(), true);
  assert.equal(store.get("radar-scroll-debug"), "1");
  assert.equal(frames.length, 1);
  runFrames();
  assert.equal(frames.length, 1);
  document.dispatchEvent(new Event("visibilitychange"));
  mock.timers.tick(1000);
  await settle();
  assert.deepEqual(uploaded(second.calls).filter(event => event !== "route"), ["page", "visibilitychange"]);
  document.dispatchEvent(new Event("pagehide"));
  mock.timers.tick(1000);
  await settle();
  assert.equal(tracing(), false);
  stopSecond();
  frames.length = 0;
});

test("a late upload reply from an earlier tracing session does not turn off the current one", async () => {
  let reply: (answer: { on: boolean }) => void = () => {};
  const calls: Call[] = [];
  const stale = {
    call(method: "scroll_debug" | "scroll_trace", input: { events?: TraceEvent[] }) {
      calls.push({ method, events: input.events });
      return method === "scroll_debug" ? Promise.resolve({ on: true }) : new Promise<{ on: boolean }>(resolve => { reply = resolve; });
    },
  } as Parameters<typeof flushScrollTrace>[0];
  const stopFirst = flushScrollTrace(stale, "device");
  await settle();
  mock.timers.tick(1000);
  await settle();
  assert.equal(calls.filter(call => call.method === "scroll_trace").length, 1);
  stopFirst();

  const off = fakeRpc([{ on: false }]);
  const stopOff = flushScrollTrace(off.rpc, "device");
  await settle();
  assert.equal(tracing(), false);
  stopOff();

  const current = fakeRpc([{ on: true }], [{ on: false }]);
  const stopCurrent = flushScrollTrace(current.rpc, "device");
  await settle();
  assert.equal(tracing(), true);
  reply({ on: false });
  await settle();
  assert.equal(tracing(), true);
  assert.equal(store.get("radar-scroll-debug"), "1");

  mock.timers.tick(1000);
  await settle();
  assert.ok(uploaded(current.calls).includes("page"));
  assert.equal(tracing(), false);
  stopCurrent();
  frames.length = 0;
});

test("a late off reply from an unmounted page does not turn off tracing after a direct remount", async () => {
  let reply: (answer: { on: boolean }) => void = () => {};
  const stale = {
    call(method: "scroll_debug" | "scroll_trace") {
      return method === "scroll_debug" ? Promise.resolve({ on: true }) : new Promise<{ on: boolean }>(resolve => { reply = resolve; });
    },
  } as Parameters<typeof flushScrollTrace>[0];
  const stopFirst = flushScrollTrace(stale, "device");
  await settle();
  mock.timers.tick(1000);
  await settle();
  stopFirst();

  const current = fakeRpc([{ on: true }], [{ on: false }]);
  const stopCurrent = flushScrollTrace(current.rpc, "device");
  await settle();
  assert.equal(tracing(), true);
  reply({ on: false });
  await settle();
  assert.equal(tracing(), true);
  assert.equal(store.get("radar-scroll-debug"), "1");

  document.dispatchEvent(new Event("pagehide"));
  mock.timers.tick(1000);
  await settle();
  assert.equal(tracing(), false);
  stopCurrent();
  frames.length = 0;
});

test("a failed status check pauses sampling, keeps the buffer and retries with backoff until confirmed", async () => {
  store.set("radar-scroll-debug", "1");
  const retire = startScrollTrace();
  assert.equal(tracing(), true);
  const { rpc, calls } = fakeRpc([new Error("offline"), new Error("offline"), { on: true }]);
  const stop = flushScrollTrace(rpc, "device");
  await settle();
  assert.equal(tracing(), false);
  runFrames();
  assert.equal(frames.length, 0);
  mock.timers.tick(1000);
  await settle();
  assert.equal(calls.filter(call => call.method === "scroll_debug").length, 2);
  assert.equal(tracing(), false);
  mock.timers.tick(1999);
  await settle();
  assert.equal(calls.filter(call => call.method === "scroll_debug").length, 2);
  mock.timers.tick(1);
  await settle();
  assert.equal(calls.filter(call => call.method === "scroll_debug").length, 3);
  assert.equal(tracing(), true);
  assert.equal(frames.length, 1);
  mock.timers.tick(1000);
  await settle();
  assert.ok(uploaded(calls).includes("page"));
  stop();
  retire();
  frames.length = 0;
});
