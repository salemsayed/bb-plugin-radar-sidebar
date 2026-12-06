import { strict as assert } from "node:assert";
import { test } from "node:test";
import { measureLoop, type LoopClock, type LoopTrigger } from "../lib/measureLoop";
import { dismissRefocuses } from "../components/radar/stripDismiss";

function fakeClock() {
  const pending = new Map<number, () => void>();
  let next = 1;
  const clock: LoopClock = {
    set: (run, _ms) => { const id = next++; pending.set(id, run); return id; },
    clear: id => { pending.delete(id); },
  };
  const tick = () => { const due = [...pending.entries()]; pending.clear(); for (const [, run] of due) run(); };
  return { clock, pending, tick };
}

function fakeResize() {
  const listeners = new Set<() => void>();
  const trigger: LoopTrigger = { add: run => { listeners.add(run); }, remove: run => { listeners.delete(run); } };
  const fire = () => { for (const run of [...listeners]) run(); };
  return { trigger, listeners, fire };
}

test("repeated resizes keep exactly one measurement timer pending", () => {
  const { clock, pending, tick } = fakeClock();
  const { trigger, fire } = fakeResize();
  let measured = 0;
  const stop = measureLoop(() => { measured++; return true; }, 400, clock, trigger);
  assert.equal(pending.size, 1);
  for (let turn = 0; turn < 6; turn++) { fire(); assert.equal(pending.size, 1); }
  assert.equal(measured, 7);
  tick();
  assert.equal(measured, 8);
  assert.equal(pending.size, 1);
  stop();
});

test("unmounting stops the timer and the resize subscription even after many rotations", () => {
  const { clock, pending, tick } = fakeClock();
  const { trigger, listeners, fire } = fakeResize();
  let measured = 0;
  const stop = measureLoop(() => { measured++; return true; }, 400, clock, trigger);
  for (let turn = 0; turn < 5; turn++) { fire(); tick(); }
  stop();
  assert.equal(pending.size, 0);
  assert.equal(listeners.size, 0);
  const before = measured;
  fire();
  tick();
  assert.equal(measured, before);
});

test("a measurement that hands the question off ends the loop", () => {
  const { clock, pending } = fakeClock();
  const { trigger, listeners } = fakeResize();
  let measured = 0;
  measureLoop(() => { measured++; return false; }, 400, clock, trigger);
  assert.equal(measured, 1);
  assert.equal(pending.size, 0);
  assert.equal(listeners.size, 0);
});

test("stopping from inside a measurement schedules nothing more", () => {
  const { clock, pending, tick } = fakeClock();
  const { trigger, listeners } = fakeResize();
  let runs = 0;
  const stop: () => void = measureLoop(() => { if (runs++ > 0) stop(); return true; }, 400, clock, trigger);
  tick();
  assert.equal(pending.size, 0);
  assert.equal(listeners.size, 0);
});

test("hiding the strip by touch leaves focus alone so the iOS keyboard stays closed", () => {
  assert.equal(dismissRefocuses({ pointerType: "touch", detail: 1 }, true), false);
  assert.equal(dismissRefocuses({ pointerType: "pen", detail: 1 }, true), false);
  assert.equal(dismissRefocuses({ detail: 1 }, true), false);
  assert.equal(dismissRefocuses({ pointerType: "", detail: 1 }, true), false);
});

test("hiding the strip by mouse or keyboard returns focus to the composer", () => {
  assert.equal(dismissRefocuses({ pointerType: "mouse", detail: 1 }, false), true);
  assert.equal(dismissRefocuses({ pointerType: "mouse", detail: 1 }, true), true);
  assert.equal(dismissRefocuses({ pointerType: "", detail: 0 }, true), true);
  assert.equal(dismissRefocuses({ detail: 0 }, false), true);
  assert.equal(dismissRefocuses({ detail: 1 }, false), true);
});
