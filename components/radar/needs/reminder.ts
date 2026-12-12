import type { Item } from "@/lib/bots/shapes";
import { clock } from "@/lib/bots/words";
import { shortBotName } from "../bots";

export function replyDeadline(item: Item, now: number, hidden = false): string | undefined {
  const wait = item.replyWait;
  if (hidden || wait?.status !== "armed" || item.state !== "later" || item.laterUntil === null) return;
  return "When " + shortBotName(wait.name) + " replies or " + clock(item.laterUntil, now);
}
