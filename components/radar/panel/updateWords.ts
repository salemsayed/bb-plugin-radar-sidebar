import type { TaskUpdate } from "@/lib/botTasks";
import { ago } from "../elapsed";
import { capitalFirst, plainNote } from "../workText";
import { UPDATE_KIND } from "./status";

const AUDIENCE = /^\s*On (?:the bot|someone else|you|a worker|its worker)\s*:\s*/i;

export function updateTarget(update: Pick<TaskUpdate, "key">): "desk" | "thread" {
  return update.key.startsWith("desk:") ? "desk" : "thread";
}

export function updateSummary(summary: string): string {
  return capitalFirst(plainNote(summary.replace(AUDIENCE, "")).trim());
}

export function updateTitle(update: Pick<TaskUpdate, "title" | "kind">): string {
  return update.title || UPDATE_KIND[update.kind].words;
}

export interface UpdateLine { words: string; summary: string; age: string }

export function updateLine(update: Pick<TaskUpdate, "kind" | "summary" | "updatedAt">, now: number): UpdateLine {
  return { words: UPDATE_KIND[update.kind].words, summary: updateSummary(update.summary), age: ago(update.updatedAt, now) };
}

export function updateMeta(update: Pick<TaskUpdate, "kind" | "summary" | "updatedAt">, now: number): string {
  const { words, summary, age } = updateLine(update, now);
  return [words, age, summary].filter(Boolean).join(" · ");
}
