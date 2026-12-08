import type { ReactNode } from "react";
import { Icon } from "@/components/ui/icon";
import { Isolated } from "../Isolated";
import type { TaskItem, WorkItem } from "./panelModel";
import { GROUP_TITLE } from "./status";
import { checksLine } from "./taskWords";

export function nextFollowUp(items: readonly TaskItem[], now: number): string {
  const next = items[0];
  if (!next) return "";
  const when = next.task.wakeAt !== undefined ? checksLine(next.task.wakeAt, now) : "";
  return when ? `${next.title}, ${when}` : next.title;
}

export function FollowUpsSection({ items, open, now, onToggle, renderRows }: { items: readonly TaskItem[]; open: boolean; now: number; onToggle: () => void; renderRows: (items: readonly WorkItem[]) => ReactNode }) {
  if (!items.length) return null;
  const next = nextFollowUp(items, now);
  return <section className="panel-section" data-group="followUps" aria-label={GROUP_TITLE.followUps}>
    <header className="panel-section-head"><h3>{GROUP_TITLE.followUps}</h3><span>{items.length}</span></header>
    {open ? renderRows(items) : null}
    <button type="button" className="panel-fold panel-follow-fold" aria-expanded={open} onClick={onToggle}>
      {open ? <span>Show less</span> : <span className="panel-follow-next">Next: <Isolated text={next} /></span>}
      {open ? null : <b>Show all</b>}
      <Icon name="ChevronDown" aria-hidden="true" />
    </button>
  </section>;
}
