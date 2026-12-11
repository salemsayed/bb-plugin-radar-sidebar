export interface LoopClock {
  set: (run: () => void, ms: number) => number;
  clear: (id: number) => void;
}

export interface LoopTrigger {
  add: (run: () => void) => void;
  remove: (run: () => void) => void;
}

const windowClock: LoopClock = {
  set: (run, ms) => window.setTimeout(run, ms),
  clear: id => window.clearTimeout(id),
};

const windowResize: LoopTrigger = {
  add: run => addEventListener("resize", run),
  remove: run => removeEventListener("resize", run),
};

export function measureLoop(measure: () => boolean, every: number, clock: LoopClock = windowClock, trigger: LoopTrigger = windowResize): () => void {
  let timer: number | null = null;
  let live = true;
  const cancel = () => {
    if (timer !== null) clock.clear(timer);
    timer = null;
  };
  const stop = () => {
    live = false;
    cancel();
    trigger.remove(run);
  };
  const run = () => {
    cancel();
    if (!live) return;
    if (!measure()) { stop(); return; }
    if (live) timer = clock.set(run, every);
  };
  trigger.add(run);
  run();
  return stop;
}
