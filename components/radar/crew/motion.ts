import { useEffect, useRef, useSyncExternalStore, type RefObject } from "react";
import { createRestBeats } from "./restBeats";

const CREW_BEAT_MS = 320;
const CREW_MAX_LIVE = 3;
const PHASES = 4;

type CrewElement = HTMLElement | SVGElement;
type Part = "root" | "pupils" | "hands";
export type CrewLoop = "typing" | "tick" | "slow-tick" | "sprite";
export interface SpriteClip { sheet: string; frames: number; cols: number; rows: number; fps: number; every?: number }

interface LoopClip { id: string; part: Part; frames: readonly Keyframe[]; beatsPerFrame: number }
interface EnterClip { id: string; part: Part; frames: readonly Keyframe[]; frameMs: number }

const PART_SELECTOR: Record<Exclude<Part, "root">, string> = { pupils: ":scope > .crew-pupils", hands: ":scope > .crew-hands" };

const still: Keyframe = { transform: "none" };
const shift = (x: string): Keyframe => ({ transform: `translateX(${x})` });
const turns = Array.from({ length: 8 }, (_, step): Keyframe => ({ rotate: `${step * 45}deg` }));

const LOOPS: Record<Exclude<CrewLoop, "sprite">, readonly LoopClip[]> = {
  typing: [
    { id: "crew-loop-bob", part: "root", beatsPerFrame: 1, frames: [still, { transform: "translateY(2.2%)" }] },
    { id: "crew-loop-dart", part: "pupils", beatsPerFrame: 1, frames: [shift("-2.6%"), shift("-2.6%"), shift("-2.6%"), still, shift("2.6%"), shift("2.6%"), shift("2.6%"), still] },
  ],
  tick: [{ id: "crew-loop-tick", part: "root", beatsPerFrame: 1, frames: turns }],
  "slow-tick": [{ id: "crew-loop-tick", part: "root", beatsPerFrame: 2, frames: turns }],
};

const POP: EnterClip = { id: "crew-enter-pop", part: "root", frameMs: 75, frames: [{ transform: "scale(1.1, 0.88)" }, { transform: "scale(0.93, 1.1) translateY(-5%)" }, { transform: "scale(1.04, 0.97)" }, still] };
const ENTERS: Record<string, readonly EnterClip[]> = {
  asking: [POP, { id: "crew-enter-wave", part: "hands", frameMs: 160, frames: [{ transform: "rotate(-12deg)" }, { transform: "rotate(6deg)" }, { transform: "rotate(-12deg)" }, { transform: "rotate(6deg)" }, { transform: "rotate(-12deg)" }, still] }],
  done: [{ id: "crew-enter-cheer", part: "root", frameMs: 80, frames: [{ transform: "scale(1.12, 0.86)" }, { transform: "scale(0.92, 1.1) translateY(-16%)" }, { transform: "translateY(-20%)" }, { transform: "scale(0.96, 1.05) translateY(-9%)" }, { transform: "scale(1.08, 0.92)" }, still] }],
  blocked: [{ id: "crew-enter-shudder", part: "root", frameMs: 80, frames: [{ transform: "translateX(-5%) rotate(-3deg)" }, { transform: "translateX(5%) rotate(3deg)" }, { transform: "translateX(-3%) rotate(-2deg)" }, still] }],
};

interface Member {
  element: CrewElement;
  width: number;
  loop: CrewLoop | null;
  sprite: SpriteClip | null;
  rest: SpriteClip | null;
  visible: boolean;
  entering: boolean;
  resting: boolean;
  leaveRest: (() => void) | null;
  playing: Animation[];
  pending: object | null;
}

const members = new Map<CrewElement, Member>();
let observer: IntersectionObserver | null = null;
let reduced: MediaQueryList | null = null;
let enabled = true;
let electing = false;
const restBeats = createRestBeats({
  now: () => performance.now(),
  random: () => Math.random(),
  setTimer: (run, ms) => window.setTimeout(run, ms),
  clearTimer: timer => window.clearTimeout(timer as number),
});

function motionAllowed(): boolean {
  return enabled && document.visibilityState === "visible" && !reduced?.matches;
}

function inDocumentOrder(a: Member, b: Member): number {
  return a.element.compareDocumentPosition(b.element) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
}

function partOf(element: CrewElement, part: Part): Element | null {
  return part === "root" ? element : element.querySelector(PART_SELECTOR[part]);
}

function held(frames: readonly Keyframe[]): Keyframe[] {
  return [...frames.map((frame, index) => ({ ...frame, offset: index / frames.length, easing: "step-end" })), { ...frames[0], offset: 1 }];
}

function cell(clip: SpriteClip, index: number): string {
  const x = clip.cols > 1 ? (index % clip.cols) / (clip.cols - 1) * 100 : 0;
  const y = clip.rows > 1 ? Math.floor(index / clip.cols) / (clip.rows - 1) * 100 : 0;
  return `${x}% ${y}%`;
}

export function spriteFrames(clip: SpriteClip, duration: number): Keyframe[] {
  const step = 1000 / clip.fps;
  return [
    ...Array.from({ length: clip.frames }, (_, index): Keyframe => ({ backgroundPosition: cell(clip, index), offset: Math.min(1, index * step / duration), easing: "step-end" })),
    { backgroundPosition: cell(clip, 0), offset: 1 },
  ];
}

const sheets = new Map<string, Promise<void>>();
function loaded(url: string): Promise<void> {
  let ready = sheets.get(url);
  if (!ready) {
    ready = new Promise<void>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve();
      image.onerror = () => { sheets.delete(url); reject(new Error("sheet")); };
      image.src = url;
    });
    sheets.set(url, ready);
  }
  return ready;
}

function spriteLayer(element: CrewElement): HTMLElement | null {
  return element.querySelector<HTMLElement>(":scope > .crew-sprite");
}

function showSheet(element: CrewElement, clip: SpriteClip | null): void {
  const layer = spriteLayer(element);
  if (!layer) return;
  layer.style.backgroundImage = clip ? `url("${clip.sheet}")` : "";
  layer.style.backgroundSize = clip ? `${clip.cols * 100}% ${clip.rows * 100}%` : "";
  element.classList.toggle("crew-playing", !!clip);
}

function playSprite(member: Member, clip: SpriteClip, iterations: number, done?: () => void): void {
  const layer = spriteLayer(member.element);
  if (!layer) { done?.(); return; }
  const duration = Math.max(clip.every ?? 0, clip.frames * 1000 / clip.fps);
  const token = {};
  member.pending = token;
  loaded(clip.sheet).then(() => {
    if (member.pending !== token || !members.has(member.element)) return;
    showSheet(member.element, clip);
    const animation = layer.animate(spriteFrames(clip, duration), { duration, iterations });
    animation.id = "crew-sprite";
    member.playing.push(animation);
    if (done) void animation.finished.then(() => {
      showSheet(member.element, null);
      member.playing = member.playing.filter(item => item !== animation);
      done();
    }, () => { if (member.pending === token) done(); });
  }, () => { if (member.pending === token) done?.(); });
}

function startLoop(member: Member, phase: number): void {
  if (!member.loop) return;
  if (member.loop === "sprite") {
    if (member.sprite) playSprite(member, member.sprite, Infinity);
    return;
  }
  for (const clip of LOOPS[member.loop]) {
    const target = partOf(member.element, clip.part);
    if (!target) continue;
    const frameMs = CREW_BEAT_MS * clip.beatsPerFrame;
    const lead = phase * Math.ceil(clip.frames.length / PHASES);
    const animation = target.animate(held(clip.frames), { duration: frameMs * clip.frames.length, iterations: Infinity, delay: -lead * frameMs });
    animation.id = clip.id;
    animation.startTime = 0;
    member.playing.push(animation);
  }
}

function stopLoop(member: Member): void {
  member.pending = null;
  member.entering = false;
  member.resting = false;
  for (const animation of member.playing) animation.cancel();
  member.playing = [];
  if (member.sprite || member.element.classList.contains("crew-playing")) showSheet(member.element, null);
}

function chosen(candidates: Member[]): Member[] {
  if (candidates.length <= CREW_MAX_LIVE) return candidates;
  return [...candidates].sort((a, b) => b.width - a.width || inDocumentOrder(a, b)).slice(0, CREW_MAX_LIVE);
}

function restBeat(member: Member): void {
  if (!member.rest || !member.visible || !motionAllowed() || member.entering || member.resting || member.playing.length) return;
  member.resting = true;
  playSprite(member, member.rest, 1, () => { member.resting = false; });
}

function syncRest(member: Member, allowed: boolean): void {
  const wanted = allowed && member.visible && !!member.rest && members.has(member.element);
  if (wanted && !member.leaveRest) member.leaveRest = restBeats.join(() => restBeat(member));
  else if (!wanted && member.leaveRest) {
    member.leaveRest();
    member.leaveRest = null;
  }
}

function elect(): void {
  electing = false;
  const allowed = motionAllowed();
  const candidates = allowed ? [...members.values()].filter(member => member.loop && member.visible) : [];
  const next = chosen(candidates);
  for (const member of members.values()) {
    syncRest(member, allowed);
    if (!member.playing.length || next.includes(member)) continue;
    if ((member.entering || member.resting) && member.visible && allowed) continue;
    stopLoop(member);
  }
  next.forEach((member, index) => {
    if (!member.playing.length && !member.entering) startLoop(member, index % PHASES);
  });
}

function requestElection(): void {
  if (electing) return;
  electing = true;
  queueMicrotask(elect);
}

function start(): void {
  if (observer) return;
  observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const member = members.get(entry.target as CrewElement);
      if (!member) continue;
      member.visible = entry.isIntersecting;
      member.width = Math.round(entry.boundingClientRect.width);
    }
    requestElection();
  });
  reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  reduced.addEventListener("change", requestElection);
  document.addEventListener("visibilitychange", requestElection);
}

function join(element: CrewElement): () => void {
  start();
  const member: Member = { element, width: 0, loop: null, sprite: null, rest: null, visible: false, entering: false, resting: false, leaveRest: null, playing: [], pending: null };
  members.set(element, member);
  observer!.observe(element);
  return () => {
    observer!.unobserve(element);
    members.delete(element);
    syncRest(member, false);
    stopLoop(member);
    requestElection();
  };
}

function setLoop(element: CrewElement, loop: CrewLoop | null, sprite: SpriteClip | null, rest: SpriteClip | null): void {
  const member = members.get(element);
  if (!member) return;
  const sameLoop = member.loop === loop && member.sprite?.sheet === sprite?.sheet && member.sprite?.every === sprite?.every;
  const sameRest = member.rest?.sheet === rest?.sheet;
  if (sameLoop && sameRest) return;
  if (!sameLoop || member.resting) stopLoop(member);
  member.loop = loop;
  member.sprite = sprite;
  member.rest = rest;
  requestElection();
}

function playEnter(element: CrewElement, pose: string, sprite: SpriteClip | null): void {
  const member = members.get(element);
  if (!member?.visible || !motionAllowed()) return;
  stopLoop(member);
  member.entering = true;
  if (sprite) {
    playSprite(member, sprite, 1, () => {
      member.entering = false;
      requestElection();
    });
    return;
  }
  const entrance = (ENTERS[pose] ?? [POP]).flatMap(clip => {
    const target = partOf(element, clip.part);
    if (!target) return [];
    const animation = target.animate(held(clip.frames), { duration: clip.frameMs * clip.frames.length });
    animation.id = clip.id;
    return [animation];
  });
  void Promise.allSettled(entrance.map(animation => animation.finished)).then(() => {
    member.entering = false;
    requestElection();
  });
}

const motionListeners = new Set<() => void>();

export function crewMotionEnabled(): boolean {
  return enabled;
}

export function subscribeCrewMotion(listener: () => void): () => void {
  motionListeners.add(listener);
  return () => { motionListeners.delete(listener); };
}

export function useCrewMotionEnabled(): boolean {
  return useSyncExternalStore(subscribeCrewMotion, crewMotionEnabled, crewMotionEnabled);
}

export function setCrewMotionEnabled(on: boolean): void {
  if (enabled === on) return;
  enabled = on;
  for (const listener of motionListeners) listener();
  requestElection();
}

export function useCrewMotion(ref: RefObject<CrewElement | null>, { loop, pose, sprite = null, enter = null, rest = null }: { loop: CrewLoop | null; pose?: string; sprite?: SpriteClip | null; enter?: SpriteClip | null; rest?: SpriteClip | null }): void {
  const joined = useRef<{ element: CrewElement; leave: () => void } | null>(null);
  const seen = useRef<string | undefined>(undefined);
  useEffect(() => {
    const element = ref.current;
    if (joined.current?.element !== element) {
      joined.current?.leave();
      joined.current = element ? { element, leave: join(element) } : null;
    }
    if (element) setLoop(element, loop, loop === "sprite" ? sprite : null, rest);
  });
  useEffect(() => () => {
    joined.current?.leave();
    joined.current = null;
  }, []);
  useEffect(() => {
    const before = seen.current;
    seen.current = pose;
    if (pose !== undefined && before !== undefined && before !== pose && ref.current) playEnter(ref.current, pose, enter);
  }, [ref, pose, enter]);
}
