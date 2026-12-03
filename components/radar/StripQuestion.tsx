import { useLayoutEffect, useRef, useState } from "react";
import { Isolated } from "./Isolated";
import { keepHyphens } from "./displayText";

export function StripQuestion({ text }: { text: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [clamped, setClamped] = useState(false);
  useLayoutEffect(() => { setOpen(false); }, [text]);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node || open) return;
    const check = () => setClamped(node.scrollHeight > node.clientHeight + 1);
    const observer = new ResizeObserver(check);
    observer.observe(node);
    check();
    return () => observer.disconnect();
  }, [text, open]);
  const more = clamped || open;
  return <div className="radar-ask-strip-ask">
    <span ref={ref} className="radar-ask-strip-question" dir="auto" data-open={open ? "" : undefined} data-clamped={clamped && !open ? "" : undefined}
      onClick={clamped && !open ? () => setOpen(true) : undefined}><Isolated text={keepHyphens(text)} /></span>
    {more ? <button type="button" className="radar-ask-strip-more" aria-expanded={open} onClick={() => setOpen(value => !value)}>{open ? "Show less" : "Show all"}</button> : null}
  </div>;
}
