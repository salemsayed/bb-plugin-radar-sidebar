import { useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import ArrowDown01Icon from "@hugeicons/core-free-icons/ArrowDown01Icon";
import Clock01Icon from "@hugeicons/core-free-icons/Clock01Icon";
import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
import type { Timeline } from "@/lib/bots/home";
import { useWorkingDigests } from "../useWorkingDigests";
import { shortBotName } from "../bots";
import type { WaitsNavigation } from "../needs/WaitsList";
import { ActivityLine, type WarningActionsControl } from "./Activity";

const PAGE = 20;
const PREVIEW = 3;
const WARNING_PREVIEW = 2;

export function Updates({ timeline, activity, history, setHistory, find, now, open, loading, error, more, only, warningActions }: {
  activity: Timeline["activity"];
  timeline: Timeline; history: boolean; setHistory: (value: boolean) => void; find: (id: string) => void;
  now: number; open: WaitsNavigation["openThread"]; loading: boolean; error: boolean; more?: () => void; only: boolean;
  warningActions?: WarningActionsControl;
}) {
  const [selected, select] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const [expanded, expand] = useState(false);
  const [runningOpen, setRunningOpen] = useState(false);
  const { warnings, updates, running } = timeline;
  const digests = useWorkingDigests(runningOpen && !history ? running.filter(row => row.activeChat).map(row => row.thread) : []);
  const warned = new Set(warnings.map(row => row.id));
  const entries = history ? activity.filter(row => !warned.has(row.id)) : updates;
  const visible = entries.slice(0, history ? limit : only ? 4 : PREVIEW);
  const pending = new Set([...timeline.now, ...timeline.saved].map(row => row.id));
  const toggle = () => { setHistory(!history); setLimit(PAGE); };
  const line = (row: Timeline["activity"][number]) => <ActivityLine key={row.id} row={row} now={now} open={open} selected={selected === row.id}
    pick={select} scoped={only} onFind={row.link && pending.has(row.link) ? find : undefined} warningActions={warningActions} />;
  const runningOwners = only ? "" : [...new Set(running.map(row => shortBotName(row.owner)))].join(", ");
  const title = history ? "Activity" : "Updates";
  return <>
    {!history && running.length ? <section className="home-running" aria-label="Running">
      <button type="button" className="home-running-toggle" aria-expanded={runningOpen} onClick={() => setRunningOpen(!runningOpen)}>
        <span className="home-running-dot" aria-hidden="true" />
        <span className="home-running-count">{running.length} running</span>
        {runningOwners ? <span className="home-running-who">{runningOwners}</span> : null}
        <HugeiconsIcon icon={ArrowDown01Icon} aria-hidden="true" />
      </button>
      {runningOpen ? <div className="home-running-list">{running.map(row => {
        const chat = row.activeChat && digests.get(row.thread)?.chat;
        return line(chat && chat.readAt >= row.at ? { ...row, title: chat.title } : row);
      })}</div> : null}
    </section> : null}
    {!history && !visible.length ? <button type="button" className="home-history" aria-expanded={false} onClick={toggle}>
      <HugeiconsIcon icon={Clock01Icon} aria-hidden="true" />Activity history<HugeiconsIcon icon={ArrowRight01Icon} aria-hidden="true" />
    </button> : <section className="home-activity" aria-label={title}>
      <header className="home-head">
        <h2>{title}</h2>
        <button type="button" className="home-all" aria-expanded={history} onClick={toggle}>
          {history ? "Show fewer" : "View all activity"}
        </button>
      </header>
      {visible.map(line)}
      {history && loading ? <p className="home-status" role="status">Loading history…</p> : null}
      {history && !visible.length && !loading && !error ? <p className="home-status">No other activity yet.</p> : null}
      {history && entries.length > limit ? <button type="button" className="home-older" onClick={() => setLimit(limit + PAGE)}>Show more</button> : null}
      {history && entries.length <= limit && more ? <button type="button" className="home-older" onClick={() => { more(); setLimit(limit + PAGE); }}>Load older answers</button> : null}
    </section>}
    {warnings.length ? <section className="home-warnings" aria-label="Warnings">
      <header className="home-head">
        <h2>Warnings <span>{warnings.length}</span></h2>
        {warnings.length > WARNING_PREVIEW ? <button type="button" className="home-all" aria-expanded={expanded}
          aria-label={expanded ? "Show fewer warnings" : "Show all warnings"} onClick={() => expand(!expanded)}>
          {expanded ? "Show fewer" : "Show all"}
        </button> : null}
      </header>
      {(expanded ? warnings : warnings.slice(0, WARNING_PREVIEW)).map(line)}
    </section> : null}
  </>;
}
