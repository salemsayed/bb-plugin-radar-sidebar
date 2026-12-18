import { CHARACTER_FILES } from "./characterFiles";
import type { SpriteClip } from "./motion";

export type CharacterPose = "idle" | "working" | "asking" | "desk" | "done" | "stuck" | "asleep" | "waiting" | "offline";

interface Clip { frames: number; cols: number; fps: number }

export const CHARACTER_CLIPS: Readonly<Record<CharacterPose, Clip>> = {
  idle: { frames: 12, cols: 6, fps: 15 },
  working: { frames: 24, cols: 6, fps: 15 },
  asking: { frames: 10, cols: 5, fps: 15 },
  desk: { frames: 10, cols: 5, fps: 15 },
  done: { frames: 10, cols: 5, fps: 15 },
  stuck: { frames: 8, cols: 4, fps: 15 },
  asleep: { frames: 12, cols: 6, fps: 8 },
  waiting: { frames: 10, cols: 5, fps: 12 },
  offline: { frames: 1, cols: 1, fps: 1 },
};

const ROUTE = "/api/v1/plugins/radar-sidebar/http/characters";

export function hasCharacter(bot: string): boolean {
  return Object.hasOwn(CHARACTER_FILES, bot);
}

function url(bot: string, name: string): string {
  const hash = CHARACTER_FILES[bot]?.[name] ?? "";
  return `${ROUTE}?f=${encodeURIComponent(`${bot}/${name}.webp`)}&h=${hash}`;
}

export function characterStill(bot: string, pose: CharacterPose): string {
  return url(bot, `${pose}-still`);
}

export function characterClip(bot: string, pose: CharacterPose, every?: number): SpriteClip | null {
  if (pose === "offline" || !CHARACTER_FILES[bot]?.[pose]) return null;
  const clip = CHARACTER_CLIPS[pose];
  return { sheet: url(bot, pose), frames: clip.frames, cols: clip.cols, rows: Math.ceil(clip.frames / clip.cols), fps: clip.fps, ...(every ? { every } : {}) };
}

export function characterRest(bot: string, pose: CharacterPose): SpriteClip | null {
  return pose === "idle" || pose === "asleep" ? characterClip(bot, pose) : null;
}

export const CHARACTER_FILE = /^([a-z][a-z0-9-]{0,31})\/((idle|working|asking|desk|done|stuck|asleep|waiting|offline)(-still)?)\.webp$/;

export function characterFile(path: string): { bot: string; name: string } | null {
  const match = CHARACTER_FILE.exec(path);
  if (!match || !Object.hasOwn(CHARACTER_FILES[match[1]!] ?? {}, match[2]!)) return null;
  return { bot: match[1]!, name: match[2]! };
}
