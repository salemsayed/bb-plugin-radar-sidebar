export const POLL_MS = 5_000;

export interface PollerHost {
  visible(): boolean;
  every(ms: number, run: () => void): () => void;
  on(event: "focus" | "visibilitychange", run: () => void): () => void;
}

export interface Poller {
  hold(): () => void;
  now(): void;
}

export function createPoller(host: PollerHost, tick: () => void, ms = POLL_MS): Poller {
  let holders = 0;
  let stop: (() => void) | null = null;

  const start = () => {
    const timer = host.every(ms, () => { if (host.visible()) tick(); });
    const focus = host.on("focus", tick);
    const shown = host.on("visibilitychange", () => { if (host.visible()) tick(); });
    stop = () => { timer(); focus(); shown(); };
    tick();
  };

  return {
    hold() {
      holders += 1;
      if (holders === 1) start();
      let released = false;
      return () => {
        if (released) return;
        released = true;
        holders -= 1;
        if (holders === 0 && stop) { stop(); stop = null; }
      };
    },
    now() { if (holders > 0) tick(); },
  };
}

export function together(run: () => void): () => void {
  let queued = false;
  return () => {
    if (queued) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      run();
    });
  };
}

export function browserHost(): PollerHost {
  return {
    visible: () => typeof document === "undefined" || document.visibilityState !== "hidden",
    every(ms, run) {
      const timer = setInterval(run, ms);
      return () => clearInterval(timer);
    },
    on(event, run) {
      const target: EventTarget = event === "focus" ? window : document;
      target.addEventListener(event, run);
      return () => target.removeEventListener(event, run);
    },
  };
}
