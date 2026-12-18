export interface RestWindow { readonly min: number; readonly max: number }

export const REST_EVERY: RestWindow = { min: 6000, max: 14000 };
export const REST_FIRST: RestWindow = { min: 1500, max: 9000 };
export const REST_TRIES = 8;
export const REST_SLACK = 40;

export interface RestClock {
  now(): number;
  random(): number;
  setTimer(run: () => void, ms: number): unknown;
  clearTimer(timer: unknown): void;
}

export function pickDue(now: number, window: RestWindow, others: Iterable<number>, random: () => number, tries = REST_TRIES): number {
  const taken = [...others];
  const draw = () => now + window.min + random() * (window.max - window.min);
  let best = draw();
  if (!taken.length) return Math.round(best);
  let room = -1;
  for (let i = 0; i < tries; i++) {
    const at = i ? draw() : best;
    let near = Infinity;
    for (const other of taken) near = Math.min(near, Math.abs(other - at));
    if (near > room) {
      room = near;
      best = at;
    }
  }
  return Math.round(best);
}

export function createRestBeats(clock: RestClock) {
  const faces = new Map<number, { due: number; play: () => void }>();
  let timer: unknown = null;
  let armedAt = Infinity;
  let ids = 0;

  const dues = (except?: number): number[] => {
    const list: number[] = [];
    for (const [id, face] of faces) if (id !== except) list.push(face.due);
    return list;
  };

  const arm = (): void => {
    let soonest = Infinity;
    for (const face of faces.values()) soonest = Math.min(soonest, face.due);
    if (soonest === armedAt && timer !== null) return;
    if (timer !== null) clock.clearTimer(timer);
    timer = null;
    armedAt = soonest;
    if (soonest === Infinity) return;
    timer = clock.setTimer(fire, Math.max(0, soonest - clock.now()));
  };

  const fire = (): void => {
    timer = null;
    armedAt = Infinity;
    const now = clock.now();
    const ready: (() => void)[] = [];
    for (const [id, face] of faces) {
      if (face.due > now + REST_SLACK) continue;
      face.due = pickDue(now, REST_EVERY, dues(id), clock.random);
      ready.push(face.play);
    }
    arm();
    for (const play of ready) play();
  };

  return {
    join(play: () => void): () => void {
      const id = ids++;
      faces.set(id, { due: pickDue(clock.now(), REST_FIRST, dues(), clock.random), play });
      arm();
      return () => {
        if (faces.delete(id)) arm();
      };
    },
    faces: (): number => faces.size,
    armed: (): boolean => timer !== null,
  };
}
