import { useEffect, useRef } from "react";

export const LONG_PRESS_MS = 700;
const PRESS_SLOP_PX = 10;

export function openMenuAt(element: Element, x?: number, y?: number): void {
  const box = element.getBoundingClientRect();
  x ??= box.left + box.width / 2;
  y ??= box.top + box.height / 2;
  element.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 2 }));
}

const SWALLOW_AFTER_LIFT_MS = 600;

let dropLiftGuard: (() => void) | null = null;

function guardLift(): void {
  dropLiftGuard?.();
  const swallow = (event: MouseEvent) => {
    if (event.detail === 0 && (event as PointerEvent).pointerType !== "touch" && (event as PointerEvent).pointerType !== "pen") return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    drop();
  };
  const still = (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
  };
  const drop = () => {
    document.removeEventListener("click", swallow, true);
    document.removeEventListener("mousedown", still, true);
    document.removeEventListener("mouseup", still, true);
    document.removeEventListener("pointerdown", drop, true);
    if (dropLiftGuard === drop) dropLiftGuard = null;
  };
  document.addEventListener("mousedown", still, true);
  document.addEventListener("mouseup", still, true);
  document.addEventListener("click", swallow, true);
  document.addEventListener("pointerdown", drop, true);
  dropLiftGuard = drop;
}

export function useDeskPress() {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const swallowClick = useRef(false);
  const menuOpened = useRef(false);
  const dispatching = useRef(false);
  const release = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancel = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    start.current = null;
  };
  const armRelease = () => {
    if (swallowClick.current) release.current = setTimeout(() => { swallowClick.current = false; release.current = null; }, SWALLOW_AFTER_LIFT_MS);
  };
  useEffect(() => () => { cancel(); if (release.current) clearTimeout(release.current); }, []);
  return {
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
      if (release.current) clearTimeout(release.current);
      release.current = null;
      swallowClick.current = false;
      menuOpened.current = false;
      if (event.pointerType === "mouse") return;
      const target = event.currentTarget;
      const { clientX: x, clientY: y } = event;
      start.current = { x, y };
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        timer.current = null;
        swallowClick.current = true;
        guardLift();
        if (menuOpened.current) return;
        menuOpened.current = true;
        dispatching.current = true;
        try { openMenuAt(target, x, y); } finally { dispatching.current = false; }
      }, LONG_PRESS_MS);
    },
    onPointerMove: (event: React.PointerEvent<HTMLElement>) => {
      const from = start.current;
      if (from && Math.hypot(event.clientX - from.x, event.clientY - from.y) > PRESS_SLOP_PX) cancel();
    },
    onPointerUp: () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      start.current = null;
      armRelease();
    },
    onPointerCancel: () => { cancel(); armRelease(); },
    onContextMenu: (event: React.MouseEvent<HTMLElement>) => {
      if (dispatching.current) return;
      if (start.current || timer.current || swallowClick.current) {
        if (menuOpened.current) { event.preventDefault(); event.stopPropagation(); return; }
        menuOpened.current = true;
        swallowClick.current = true;
        guardLift();
        cancel();
      }
    },
    onClickCapture: (event: React.MouseEvent<HTMLElement>) => {
      if (!swallowClick.current) return;
      event.preventDefault();
      event.stopPropagation();
    },
  };
}
