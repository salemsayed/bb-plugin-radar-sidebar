import { useState, type ReactNode } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import ArrowUpRight01Icon from "@hugeicons/core-free-icons/ArrowUpRight01Icon";
import ArrowUp01Icon from "@hugeicons/core-free-icons/ArrowUp01Icon";
import type { ParkedReview } from "@/lib/bots/shapes";
import { clock } from "@/lib/bots/words";

const labels = { focus: "Worth a look", decision: "Your decision", done: "Work completed", update: "Follow-up" };

export function ParkedContext({ review, now, open, close, dismiss, error, children }: {
  dismiss: ReactNode; error?: string;
  review: ParkedReview; now: number; open: (thread: string, seq?: number) => void; close?: () => void; children: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const folded = review.kind !== "focus";
  return <>
    <div className="home-evidence">
      {close && folded && !expanded ? <button className="home-tool" type="button" aria-label="Show less" onClick={close}>
        <HugeiconsIcon icon={ArrowUp01Icon} aria-hidden="true" />
      </button> : null}
      <span>{labels[review.kind]} · {clock(review.at, now)}</span>
      <h3 dir="auto">{review.title}</h3>
      <p dir="auto">{review.detail}</p>
      <div>
        <button type="button" onClick={() => open(review.thread, review.seq ?? undefined)}>
          {review.seq ? "View message" : "View chat"} <HugeiconsIcon icon={ArrowUpRight01Icon} aria-hidden="true" />
        </button>
        {folded ? <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? "Hide question" : "Show original question"}
        </button> : null}
        {folded && !expanded ? dismiss : null}
      </div>
      {folded && !expanded && error ? <p className="rw-note" role="alert">{error}</p> : null}
    </div>
    {!folded || expanded ? children : null}
  </>;
}
