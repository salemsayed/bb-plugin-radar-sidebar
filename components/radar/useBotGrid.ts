import { useLayoutEffect, useState, type RefObject } from "react";
import { botGrid, sameGrid, tileMinWidth, type BotGrid } from "./botGrid";
import { textWidth } from "./textWidth";

function innerWidth(box: HTMLElement): number {
  const style = getComputedStyle(box);
  return box.clientWidth - (parseFloat(style.paddingInlineStart) || 0) - (parseFloat(style.paddingInlineEnd) || 0);
}

export function useBotGrid(list: RefObject<HTMLElement | null>, labels: readonly string[], enabled: boolean): BotGrid | null {
  const [grid, setGrid] = useState<BotGrid | null>(null);
  const key = labels.join("\n");
  useLayoutEffect(() => {
    const box = list.current;
    const names = key ? key.split("\n") : [];
    if (!enabled || !box || !names.length) { setGrid(null); return; }
    const measure = () => {
      const width = innerWidth(box);
      if (width <= 0) return;
      const label = box.querySelector<HTMLElement>(".stage-head b");
      const style = label ? getComputedStyle(label) : null;
      const font = `700 ${style?.fontSize ?? "12px"} ${style?.fontFamily ?? "sans-serif"}`;
      const widest = Math.max(...names.map(name => textWidth(name, font, style?.letterSpacing)));
      const next = botGrid(names.length, width, tileMinWidth(widest));
      setGrid(previous => sameGrid(previous, next) ? previous : next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    document.fonts?.addEventListener("loadingdone", measure);
    return () => { observer.disconnect(); document.fonts?.removeEventListener("loadingdone", measure); };
  }, [list, key, enabled]);
  return enabled ? grid : null;
}
