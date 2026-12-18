import assert from "node:assert/strict";
import { test } from "node:test";
import { createRestBeats, pickDue, REST_EVERY, REST_FIRST, REST_SLACK, type RestClock } from "../components/radar/crew/restBeats";

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

function fakeClock(seed = 7) {
  let now = 0;
  let timers: { at: number; run: () => void; id: number }[] = [];
  let ids = 0;
  let sets = 0;
  const clock: RestClock = {
    now: () => now,
    random: seeded(seed),
    setTimer(run, ms) {
      sets++;
      const timer = { at: now + ms, run, id: ids++ };
      timers.push(timer);
      return timer.id;
    },
    clearTimer(id) {
      timers = timers.filter(timer => timer.id !== id);
    },
  };
  return {
    clock,
    pending: () => timers.length,
    sets: () => sets,
    advance(ms: number) {
      const end = now + ms;
      for (;;) {
        timers.sort((a, b) => a.at - b.at);
        const next = timers[0];
        if (!next || next.at > end) break;
        timers.shift();
        now = next.at;
        next.run();
      }
      now = end;
    },
  };
}

test("a face rests 6 to 14 s between plays and first moves within 1.5 to 9 s", () => {
  const fake = fakeClock(3);
  const beats = createRestBeats(fake.clock);
  const plays: number[] = [];
  beats.join(() => plays.push(fake.clock.now()));
  fake.advance(10 * 60_000);
  assert.ok(plays.length >= 40, `got ${plays.length}`);
  assert.ok(plays[0]! >= REST_FIRST.min && plays[0]! <= REST_FIRST.max);
  for (let i = 1; i < plays.length; i++) {
    const gap = plays[i]! - plays[i - 1]!;
    assert.ok(gap >= REST_EVERY.min - 1 && gap <= REST_EVERY.max + 1, `gap ${gap}`);
  }
  assert.ok(new Set(plays.slice(1).map((at, i) => Math.round((at - plays[i]!) / 1000))).size >= 5, "random, not a fixed beat");
});

test("a rail of faces never moves in sync", () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const fake = fakeClock(seed);
    const beats = createRestBeats(fake.clock);
    const plays: { face: number; at: number }[] = [];
    for (let face = 0; face < 14; face++) beats.join(() => plays.push({ face, at: fake.clock.now() }));
    fake.advance(5 * 60_000);
    const together = plays.filter((play, i) => i > 0 && play.at - plays[i - 1]!.at <= REST_SLACK).length;
    assert.ok(together <= plays.length * 0.05, `seed ${seed}: ${together} of ${plays.length} together`);
    for (let face = 0; face < 14; face++) assert.ok(plays.filter(play => play.face === face).length >= 15, `face ${face}`);
  }
});

test("the next slot stays inside the window and clear of the others", () => {
  const random = seeded(11);
  for (let round = 0; round < 200; round++) {
    const at = pickDue(0, REST_EVERY, Array.from({ length: round % 12 }, () => 6000 + random() * 8000), random);
    assert.ok(at >= REST_EVERY.min && at <= REST_EVERY.max, String(at));
  }
  assert.ok(Math.abs(pickDue(0, { min: 0, max: 1000 }, [500], seeded(5), 32) - 500) > 300);
});

test("one shared timer, none with no face showing, and a face that leaves stays still", () => {
  const fake = fakeClock();
  const beats = createRestBeats(fake.clock);
  assert.equal(fake.pending(), 0);
  let left = 0;
  const leaveFirst = beats.join(() => left++);
  const leaves = Array.from({ length: 19 }, () => beats.join(() => {}));
  assert.equal(fake.pending(), 1, "twenty faces share one timer");
  fake.advance(30_000);
  const before = left;
  leaveFirst();
  leaveFirst();
  fake.advance(30_000);
  assert.equal(left, before);
  for (const leave of leaves) leave();
  assert.equal(beats.faces(), 0);
  assert.equal(fake.pending(), 0);
  const sets = fake.sets();
  fake.advance(60_000);
  assert.equal(fake.sets(), sets, "no wakeups with nothing on screen");
});
