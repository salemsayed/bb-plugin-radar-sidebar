import { useLayoutEffect, useRef } from "react";

export function useReveal(expanded: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const row = ref.current;
    if (!expanded || !row || !row.getClientRects().length) return;
    const reveal = () => {
      row.scrollIntoView({ block: "nearest", inline: "nearest" });
      return row.getBoundingClientRect();
    };
    let last = reveal();
    const observer = new ResizeObserver(() => {
      const current = row.getBoundingClientRect();
      if (!current.height || Math.abs(current.top - last.top) > 1) observer.disconnect();
      else if (current.height > last.height) last = reveal();
      else last = current;
    });
    observer.observe(row);
    return () => observer.disconnect();
  }, [expanded]);
  return ref;
}
