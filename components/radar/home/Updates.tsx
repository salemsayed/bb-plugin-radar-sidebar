import { useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import Clock01Icon from "@hugeicons/core-free-icons/Clock01Icon";
import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
import type { Timeline } from "@/lib/bots/home";
import type { WaitsNavigation } from "../needs/WaitsList";
import { ActivityLine } from "./Activity";

const PAGE = 20;

export function Updates({ timeline, history, setHistory, find, now, open, loading, error, more, only }: {
  timeline: Timeline; history: boolean; setHistory: (value: boolean) => void; find: (id: string) => void;
  now: number; open: WaitsNavigation["openThread"]; loading: boolean; error: boolean; more?: () => void; only: boolean;
}) {
  const [selected, select] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const active = timeline.activity.filter(row => !row.result || row.risk);
  const risks = active.filter(row => row.risk).length;
  const preview = timeline.activity.filter(row => !row.result || row.risk || row.kind === "work" || row.kind === "decision" && row.receipt);
  const visible = history ? timeline.activity.slice(0, limit) : preview.slice(0, Math.max(only ? 4 : 2, risks));
  const pending = new Set([...timeline.now, ...timeline.saved].map(row => row.id));
  const toggle = () => { setHistory(!history); setLimit(PAGE); };
  if (!history && !visible.length) return <button type="button" className="home-history" aria-expanded={false} onClick={toggle}>
    <HugeiconsIcon icon={Clock01Icon} aria-hidden="true" />Activity history<HugeiconsIcon icon={ArrowRight01Icon} aria-hidden="true" />
  </button>;
  return <section className="home-activity" aria-label="Updates">
    <header className="home-head">
      <h2>{history ? "Activity" : "Updates"}</h2>
      <button type="button" className="home-all" aria-expanded={history} onClick={toggle}>
        {history ? "Show fewer" : active.length > visible.length ? "View all activity" : "View history"}
      </button>
    </header>
    {visible.map(row => <ActivityLine key={row.id} row={row} now={now} open={open} selected={selected === row.id}
      pick={select} scoped={only} onFind={row.link && pending.has(row.link) ? find : undefined} />)}
    {history && loading ? <p className="home-status" role="status">Loading history…</p> : null}
    {history && !visible.length && !loading && !error ? <p className="home-status">No activity yet.</p> : null}
    {history && timeline.activity.length > limit ? <button type="button" className="home-older" onClick={() => setLimit(limit + PAGE)}>Show more</button> : null}
    {history && timeline.activity.length <= limit && more ? <button type="button" className="home-older" onClick={() => { more(); setLimit(limit + PAGE); }}>Load older answers</button> : null}
  </section>;
}
