import { useEffect, useId, useMemo, useState } from "react";
import type { PluginSidebarThread } from "@get-bb/plugin-sdk/app";
import { Icon } from "@/components/ui/icon";
import type { BotTasksData } from "@/lib/botTasks";
import { countsLine, FLEET_GROUP_WORDS, fleetSummary, fleetText, totalsLine } from "./panel/fleetSummary";
import type { WorkerSnapshot } from "./useDispatchWorkers";
import { readStored, writeStored } from "./useListSettings";

const FLEET_OPEN_KEY = "radar-sidebar:fleet-open:v1";

export function FleetStatus({ data, snapshot, yours, now, onShowWork }: {
  data: BotTasksData;
  snapshot: WorkerSnapshot;
  yours: Readonly<Record<string, readonly PluginSidebarThread[]>>;
  now: number;
  onShowWork: (key: string, from: HTMLElement) => void;
}) {
  const [open, setOpen] = useState(() => readStored(FLEET_OPEN_KEY, "closed", ["closed", "open"]) === "open");
  useEffect(() => { writeStored(FLEET_OPEN_KEY, open ? "open" : "closed"); }, [open]);
  const [copied, setCopied] = useState<"done" | "failed" | null>(null);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(null), 2000);
    return () => clearTimeout(timer);
  }, [copied]);
  const bodyId = useId();
  const summary = useMemo(() => fleetSummary(data, snapshot, now, yours), [data, snapshot, now, yours]);
  const { totals } = summary;
  const copy = () => {
    try {
      void navigator.clipboard.writeText(fleetText(summary, now)).then(() => setCopied("done"), () => setCopied("failed"));
    } catch { setCopied("failed"); }
  };
  return (
    <section className="radar-fleet" aria-label="Fleet status" data-open={open || undefined}>
      <div className="radar-fleet-head">
        <button type="button" className="radar-threads-toggle" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen(value => !value)}>
          <Icon name="ChevronRight" aria-hidden="true" className="radar-threads-chevron" />
          <span className="radar-threads-label"><span>Fleet status</span><span className="radar-threads-hint">Read from the boards, no bot turn</span></span>
          <span className="radar-threads-summary" data-tone={totals.needs ? "needs" : totals.stuck ? "failed" : "quiet"}>
            {totals.needs ? `${totals.needs} ${totals.needs === 1 ? "needs" : "need"} you` : totals.stuck ? `${totals.stuck} stuck` : totalsLine(totals)}
          </span>
        </button>
        {open ? <button type="button" className="radar-fleet-copy" onClick={copy} aria-live="polite">
          <Icon name={copied === "done" ? "Check" : "Copy"} aria-hidden="true" />
          <span>{copied === "done" ? "Copied" : copied === "failed" ? "Copy failed" : "Copy"}</span>
        </button> : null}
      </div>
      {open ? (
        <div id={bodyId} className="radar-fleet-body">
          <p className="radar-fleet-totals">{totalsLine(totals)}</p>
          {summary.bots.map(bot => (
            <div key={bot.key} className="radar-fleet-bot">
              <button type="button" className="radar-fleet-bot-head" onClick={event => onShowWork(bot.key, event.currentTarget)} aria-label={`${bot.name}: ${countsLine(bot.counts)}. Open its Work panel`}>
                <b>{bot.name}</b>
                <span>{countsLine(bot.counts)}</span>
              </button>
              <ul className="radar-fleet-lines">
                {bot.lines.map(line => (
                  <li key={line.key} data-group={line.group}>
                    <span className="radar-fleet-group">{FLEET_GROUP_WORDS[line.group]}{line.group === "people" && line.holder ? ` ${line.holder}` : ""}</span>
                    <bdi className="radar-fleet-title" dir="auto">{line.title}</bdi>
                    {line.status && line.status !== line.title ? <span className="radar-fleet-status">{line.status}</span> : null}
                  </li>
                ))}
              </ul>
              {bot.hidden ? <p className="radar-fleet-more">and {bot.hidden} more in its Work panel</p> : null}
            </div>
          ))}
          {summary.quiet.length ? <p className="radar-fleet-quiet">Nothing open: {summary.quiet.join(", ")}</p> : null}
        </div>
      ) : null}
    </section>
  );
}
