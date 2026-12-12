import { useRef, type MouseEvent } from "react";

type Tap = { id: string; at: number; x: number; y: number };
const REPEAT_MS = 450;
const TAP_RADIUS = 24;

export function useCardTapGuard() {
  const prior = useRef<Tap | null>(null);
  return (event: MouseEvent<HTMLElement>) => {
    const button = (event.target as Element).closest("button, a");
    if (!button || !event.detail) {
      prior.current = null;
      return;
    }
    const id = button.closest<HTMLElement>("[data-review]")?.dataset.review;
    const { clientX: x, clientY: y, timeStamp: at } = event;
    const last = prior.current;
    if (last && last.id !== id && at - last.at < REPEAT_MS && Math.hypot(x - last.x, y - last.y) <= TAP_RADIUS) {
      event.preventDefault();
      event.stopPropagation();
      prior.current = { ...last, at };
      return;
    }
    prior.current = id ? { id, at, x, y } : null;
  };
}
