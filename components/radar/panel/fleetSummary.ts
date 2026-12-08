import type { PluginSidebarThread } from "@get-bb/plugin-sdk/app";
import { orderedBots, type BotTasksData } from "@/lib/botTasks";
import type { WorkerSnapshot } from "../useDispatchWorkers";
import { panelModel, type WorkItem } from "./panelModel";

export type FleetGroup = "needs" | "stuck" | "ready" | "working" | "people" | "followUps";
export interface FleetLine { group: FleetGroup; key: string; title: string; status: string; holder: string }
export interface FleetBot { key: string; name: string; threadId: string; counts: Record<FleetGroup, number>; lines: FleetLine[]; hidden: number }
export interface FleetTotals { needs: number; stuck: number; ready: number; working: number; waiting: number }
export interface FleetSummary { bots: FleetBot[]; totals: FleetTotals; quiet: string[] }

const SHOWN: Record<FleetGroup, number> = { needs: 5, stuck: 5, ready: 5, working: 3, people: 3, followUps: 2 };
export const FLEET_GROUP_WORDS: Record<FleetGroup, string> = { needs: "Needs you", stuck: "Stuck", ready: "Result ready", working: "Working", people: "Waits on", followUps: "Bot checks" };

const statusOf = (item: WorkItem) => [item.status.words, item.status.note].filter(Boolean).join(" · ");
const lineOf = (group: FleetGroup) => (item: WorkItem): FleetLine => ({ group, key: item.key, title: item.title, status: statusOf(item), holder: item.kind === "task" ? item.holder : "" });

export function fleetSummary(fleet: BotTasksData, snapshot: WorkerSnapshot, now: number, yours: Readonly<Record<string, readonly PluginSidebarThread[]>> = {}): FleetSummary {
  const totals: FleetTotals = { needs: 0, stuck: 0, ready: 0, working: 0, waiting: 0 };
  const bots: FleetBot[] = [];
  const quiet: string[] = [];
  for (const bot of orderedBots(fleet)) {
    const model = panelModel({ bot, snapshot, now, yours: yours[bot.key] ?? [], canonicalLinks: fleet.canonicalLinks?.[bot.key] });
    const ready = model.working.filter(item => item.status.mark === "ready");
    const working = model.working.filter(item => item.status.mark !== "ready");
    const groups: [FleetGroup, WorkItem[]][] = [
      ["needs", [...model.asks, ...model.deskAsks]], ["stuck", model.stuck], ["ready", ready], ["working", working],
      ["people", model.people], ["followUps", model.followUps],
    ];
    const lines = groups.flatMap(([group, items]) => items.slice(0, SHOWN[group]).map(lineOf(group)));
    const all = groups.reduce((n, [, items]) => n + items.length, 0);
    totals.needs += model.asks.length + model.deskAsks.length;
    totals.stuck += model.stuck.length;
    totals.ready += ready.length;
    totals.working += working.length;
    totals.waiting += model.people.length + model.followUps.length;
    if (!all) { quiet.push(bot.name); continue; }
    const counts = Object.fromEntries(groups.map(([group, items]) => [group, items.length])) as Record<FleetGroup, number>;
    bots.push({ key: bot.key, name: bot.name, threadId: bot.coordinatorThreadId, counts, lines, hidden: all - lines.length });
  }
  return { bots, totals, quiet };
}

export function totalsLine(totals: FleetTotals): string {
  const parts = [
    totals.needs && `${totals.needs} ${totals.needs === 1 ? "needs" : "need"} you`,
    totals.stuck && `${totals.stuck} stuck`,
    totals.ready && `${totals.ready} ${totals.ready === 1 ? "result" : "results"} ready`,
    totals.working && `${totals.working} working`,
    totals.waiting && `${totals.waiting} waiting`,
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : "Nothing open";
}

const COUNT_WORDS: Record<FleetGroup, [string, string]> = { needs: ["needs you", "need you"], stuck: ["stuck", "stuck"], ready: ["result ready", "results ready"], working: ["working", "working"], people: ["waits on someone", "wait on people"], followUps: ["bot check", "bot checks"] };

export function countsLine(counts: Record<FleetGroup, number>): string {
  return (Object.keys(COUNT_WORDS) as FleetGroup[]).filter(g => counts[g] > 0).map(g => `${counts[g]} ${COUNT_WORDS[g][counts[g] === 1 ? 0 : 1]}`).join(" · ");
}

const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });

export function fleetText(summary: FleetSummary, now: number): string {
  const out = [`Fleet status at ${time.format(now)}: ${totalsLine(summary.totals)}`];
  for (const bot of summary.bots) {
    out.push("", `${bot.name}: ${countsLine(bot.counts)}`);
    for (const line of bot.lines) out.push(`- ${FLEET_GROUP_WORDS[line.group]}${line.group === "people" && line.holder ? ` ${line.holder}` : ""}: ${line.title}${line.status ? ` (${line.status})` : ""}`);
    if (bot.hidden) out.push(`- and ${bot.hidden} more in its Work panel`);
  }
  if (summary.quiet.length) out.push("", `Nothing open: ${summary.quiet.join(", ")}`);
  return out.join("\n");
}
