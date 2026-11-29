import type { BotTasksBot, CanonicalDeskLink } from "./botTasks";
import type { ActivityItem } from "./railActivity";
import { panelModel, type WorkItem } from "../components/radar/panel/panelModel";
import type { WorkerSnapshot } from "../components/radar/useDispatchWorkers";

const snapshot: WorkerSnapshot = { byBot: {}, byTask: {}, known: new Set(), failedChecks: new Set(), chat: new Set() };

export function railWork(bot: BotTasksBot, now: number, canonicalLinks?: readonly CanonicalDeskLink[]) {
  const model = panelModel({ bot, now, canonicalLinks, snapshot, yours: [] });
  function summary(item: WorkItem | undefined, group: ActivityItem["group"]): ActivityItem | null {
    return item ? { key: item.key, title: item.title, status: item.status.words, group } : null;
  }
  const work = summary(model.working[0], "working") ?? summary(model.waiting[0] ?? model.desks[0], "waiting")
    ?? (!model.stuck.length ? summary(model.doneToday[0], "done") : null);
  return { work, blocker: summary(model.stuck[0], "stuck") };
}
