import { useMemo, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
import ArrowDown01Icon from "@hugeicons/core-free-icons/ArrowDown01Icon";
import { groupParked, type ParkedGroup } from "@/lib/bots/parked";
import type { ItemRow } from "@/lib/bots/waits";
import { LaterToggle, Pager, Review, ReviewLine, type ReviewContext } from "./Review";

export function Saved({ rows, context, open, waiting, focus, onFocus, onJump, navigate }: {
  rows: ItemRow[]; context: ReviewContext; open: boolean; waiting: number;
  focus: string | null; onFocus: (id: string | null) => void; onJump: (id: string) => void; navigate: (saved: boolean, returnTo?: string) => void;
}) {
  const overview = useMemo(() => groupParked(rows), [rows]);
  const [folds, setFolds] = useState<Record<string, boolean>>({});
  const selected = open && focus ? overview?.groups.find(group => group.rows.some(row => row.id === focus)) : null;
  if (selected) {
    const cursor = selected.rows.findIndex(row => row.id === focus);
    const count = selected.rows.length;
    const back = () => {
      if (folds[selected.key] ?? selected.folded) setFolds(previous => ({ ...previous, [selected.key]: false }));
      onFocus(null);
      navigate(true, selected.rows[cursor]!.id);
    };
    return <section className="home-review rw-list" aria-label={selected.title}>
      <header className="home-parked-nav">
        <button type="button" className="home-back home-later" onClick={back}>
          <HugeiconsIcon icon={ArrowLeft01Icon} aria-hidden="true" />
          <span>All parked</span>
          {count > 1 ? <span aria-live="polite">{cursor + 1} of {count}</span> : null}
        </button>
        {count > 1 ? <Pager cursor={cursor} count={count} pick={at => onFocus(selected.rows[at]!.id)} /> : null}
      </header>
      <ReviewLine key={focus} row={selected.rows[cursor]!} context={context} open onPick={back} />
    </section>;
  }
  return <>
    <LaterToggle rows={rows} now={context.now} open={open} waiting={waiting} focus={overview?.focus}
      toggle={() => { if (overview) onFocus(null); navigate(!open); }} />
    {open && (overview ? overview.groups.map(group => <Section key={group.key} group={group} context={context}
      folded={folds[group.key] ?? group.folded}
      toggle={folded => setFolds(previous => ({ ...previous, [group.key]: folded }))} pick={onJump} />)
      : <Review context={context} rows={rows} saved focus={focus} onFocus={onFocus} onJump={onJump} />)}
  </>;
}

function Section({ group, context, folded, toggle, pick }: {
  group: ParkedGroup; context: ReviewContext; folded: boolean; toggle: (folded: boolean) => void; pick: (id: string) => void;
}) {
  return <section className="home-parked rw-list" aria-label={group.title}>
    <h2>
      <button type="button" className="home-later" aria-expanded={!folded} onClick={() => toggle(!folded)}>
        <span>{group.title}{group.updated ? <small>{group.updated} {group.updated === 1 ? "update" : "updates"}</small> : null}</span>
        <span>{group.rows.length}</span>
        <HugeiconsIcon icon={ArrowDown01Icon} aria-hidden="true" />
      </button>
    </h2>
    {!folded ? group.rows.map(row => <ReviewLine key={row.id} context={context} row={row} open={false} onPick={() => pick(row.id)} />) : null}
  </section>;
}
