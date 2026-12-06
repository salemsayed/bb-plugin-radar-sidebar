import type { TraceEvent } from "./scrollPosition";
import { onScrollWrite } from "./scrollHook";
import { messageRows, rowSeq } from "./messageRows";

const FLAG_KEY = "radar-scroll-debug";
const BUFFER_MAX = 4000;
const BATCH_MAX = 400;
const FLUSH_MS = 1000;
const RETRY_MIN_MS = 1000;
const RETRY_MAX_MS = 60000;

type DebugWindow = Window & { __radarScrollDebug?: boolean };
const buffer: TraceEvent[] = [];
const page = `${Math.round(performance.timeOrigin)}-${Math.random().toString(36).slice(2, 8)}`;
let installed = false, retired = false, session = 0, generation = 0;
let hooked = new WeakSet<Element>();
const unhooks: (() => void)[] = [];
const removers: (() => void)[] = [];

function hookWrites(scroller: HTMLElement, threadId: string) {
  if (hooked.has(scroller)) return;
  hooked.add(scroller);
  unhooks.push(onScrollWrite(scroller, write => {
    if (traceOn()) emitTrace("write", threadId, { from: Math.round(write.from), to: Math.round(write.to), by: write.own ? "radar" : "host", via: write.via, gap: Math.round(scroller.scrollHeight - scroller.clientHeight - write.to) });
  }));
}

function traceOn() {
  return Boolean((window as DebugWindow).__radarScrollDebug);
}
export function emitTrace(event: string, threadId: string | null, data: unknown = null) {
  if (!traceOn()) return;
  window.dispatchEvent(new CustomEvent("radar-scroll-trace", { detail: { event, threadId, data, at: performance.now(), wallTime: performance.timeOrigin + performance.now(), hash: location.hash } }));
}

function scrollerOf(threadId: string) {
  for (const anchor of messageRows(threadId)) {
    for (let el = anchor.parentElement; el && el !== document.body; el = el.parentElement) {
      if (/^(auto|scroll)$/.test(getComputedStyle(el).overflowY) && el.clientHeight > 0) return el;
    }
    return null;
  }
  return null;
}
function opacityOf(el: Element | null) {
  let value = 1;
  for (let node = el; node && node !== document.documentElement; node = node.parentElement) value *= Number(getComputedStyle(node).opacity) || 0;
  return Math.round(value * 100) / 100;
}

function sample(id: number) {
  let scroller: HTMLElement | null = null, threadId: string | null = null, last = "", path = "";
  const step = () => {
    if (location.pathname !== path) { path = location.pathname; emitTrace("route", null, { path }); scroller = null; last = ""; }
    threadId = /\/threads\/([^/?#]+)$/.exec(location.pathname)?.[1] ?? null;
    if (threadId && !scroller?.isConnected) scroller = scrollerOf(threadId);
    if (threadId && scroller) {
      hookWrites(scroller, threadId);
      const rect = scroller.getBoundingClientRect();
      const top = rect.top + scroller.clientTop;
      const first = messageRows(undefined, scroller).find(e => { const b = e.getBoundingClientRect(); return b.bottom > top && b.top < rect.bottom; });
      const hit = document.elementFromPoint(rect.left + rect.width / 2, top + 8);
      const line = hit && scroller.contains(hit) && !hit.closest("[data-scroll-footer]") ? hit : null;
      const row = {
        seq: first ? rowSeq(first) : null,
        off: first ? Math.round(first.getBoundingClientRect().top - top) : null,
        st: Math.round(scroller.scrollTop),
        sh: scroller.scrollHeight,
        ch: scroller.clientHeight,
        gap: Math.round(scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop),
        op: opacityOf(first ?? scroller),
        line: line ? [(line.textContent ?? "").trim().slice(0, 24), Math.round(line.getBoundingClientRect().top - top)] : null,
      };
      const key = JSON.stringify(row);
      if (key !== last) { last = key; emitTrace("sample", threadId, row); }
    }
  };
  const loop = () => {
    if (id !== session || !traceOn() || retired) return;
    try { step(); } catch (error) { emitTrace("sample-error", null, String(error).slice(0, 200)); }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

function listen(target: EventTarget, type: string, listener: (event: Event) => void, options: AddEventListenerOptions) {
  target.addEventListener(type, listener, options);
  removers.push(() => target.removeEventListener(type, listener, options));
}

function installListeners() {
  installed = true;
  listen(window, "radar-scroll-trace", event => {
    buffer.push((event as CustomEvent<TraceEvent>).detail);
    if (buffer.length > BUFFER_MAX) buffer.splice(0, buffer.length - BUFFER_MAX);
  }, {});
  for (const type of ["visibilitychange", "pagehide", "pageshow", "freeze", "resume"]) listen(document, type, () => emitTrace(type, null, { state: document.visibilityState }), { capture: true });
  for (const type of ["touchstart", "touchend", "touchcancel", "pointercancel"]) listen(document, type, event => emitTrace(`in:${type}`, null, (event as TouchEvent).touches ? { touches: (event as TouchEvent).touches.length } : null), { capture: true, passive: true });
  emitTrace("page", null, { agent: navigator.userAgent, width: innerWidth, height: innerHeight, dpr: devicePixelRatio, path: location.pathname });
}

function resume() {
  if (retired || traceOn()) return;
  (window as DebugWindow).__radarScrollDebug = true;
  if (!installed) installListeners();
  sample(++session);
}

function pause() {
  (window as DebugWindow).__radarScrollDebug = false;
  session++;
}

function teardown() {
  pause();
  generation++;
  installed = false;
  for (const remove of removers.splice(0)) remove();
  for (const unhook of unhooks.splice(0)) unhook();
  hooked = new WeakSet();
  buffer.length = 0;
}

export function startScrollTrace() {
  try { if (localStorage.getItem(FLAG_KEY) === "1") resume(); } catch {}
  return () => {
    retired = true;
    teardown();
  };
}

type TraceRpc = {
  call(method: "scroll_debug", input: Record<string, never>): Promise<{ on: boolean }>;
  call(method: "scroll_trace", input: { deviceId: string; page: string; agent?: string; events: TraceEvent[] }): Promise<{ on: boolean }>;
};
export function flushScrollTrace(rpc: TraceRpc, deviceId: string) {
  let stopped = false, sending = false, sentAgent = false, delay = RETRY_MIN_MS;
  let timer: ReturnType<typeof setInterval> | null = null;
  let retry: ReturnType<typeof setTimeout> | null = null;
  const stopFlushing = () => {
    if (timer !== null) clearInterval(timer);
    timer = null;
  };
  const turnOff = () => {
    try { localStorage.removeItem(FLAG_KEY); } catch {}
    stopFlushing();
    teardown();
  };
  const send = async () => {
    sending = true;
    const sentIn = generation;
    const events = buffer.splice(0, BATCH_MAX);
    try {
      const result = await rpc.call("scroll_trace", sentAgent ? { deviceId, page, events } : { deviceId, page, agent: navigator.userAgent.slice(0, 400), events });
      sentAgent = true;
      if (!result.on && sentIn === generation) turnOff();
    } catch {
      if (sentIn === generation && buffer.length < BUFFER_MAX) buffer.unshift(...events);
    } finally {
      sending = false;
    }
  };
  const turnOn = () => {
    try { localStorage.setItem(FLAG_KEY, "1"); } catch {}
    generation++;
    resume();
    if (timer !== null) return;
    timer = setInterval(() => {
      if (stopped || retired || sending || !buffer.length) return;
      void send();
    }, FLUSH_MS);
  };
  const check = () => {
    retry = null;
    rpc.call("scroll_debug", {}).then(result => {
      if (stopped) return;
      delay = RETRY_MIN_MS;
      if (result.on) turnOn();
      else turnOff();
    }, () => {
      if (stopped) return;
      pause();
      retry = setTimeout(check, delay);
      delay = Math.min(delay * 2, RETRY_MAX_MS);
    });
  };
  check();
  return () => {
    stopped = true;
    stopFlushing();
    if (retry !== null) clearTimeout(retry);
    retry = null;
  };
}
