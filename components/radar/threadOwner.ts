import type { PluginSidebarThread } from "@get-bb/plugin-sdk/app";
import type { BotTasksData } from "@/lib/botTasks";
import type { WorkerSnapshot } from "./useDispatchWorkers";

type Threads = ReadonlyMap<string, Pick<PluginSidebarThread, "lifecycleOwnerThreadId" | "parentThreadId">>;
type Workers = Pick<WorkerSnapshot, "byTask" | "byBot">;

export function botOfThread(threadId: string, data: Pick<BotTasksData, "bots">, threads: Threads): string | undefined {
  const byCoordinator = new Map(data.bots.map(b => [b.coordinatorThreadId, b.name]));
  let id: string | null | undefined = threadId;
  for (let hop = 0; id && hop < 4; hop++) {
    const name = byCoordinator.get(id);
    if (name) return name;
    const thread = threads.get(id);
    id = thread?.lifecycleOwnerThreadId ?? thread?.parentThreadId;
  }
  return undefined;
}

export function topicOwner(threadId: string, data: Pick<BotTasksData, "bots">): string | null {
  return data.bots.find(b => b.topics?.some(topic => topic.threadId === threadId))?.key ?? null;
}

export function ownerOf(threadId: string, data: Pick<BotTasksData, "bots">, snapshot: Workers, threads: Threads): string | null {
  const direct = (id: string) => data.bots.find(b => b.coordinatorThreadId === id || b.sidebarThreadIds?.includes(id) || b.desks.some(desk => desk.threadId === id)
    || b.topics?.some(topic => topic.threadId === id)
    || b.tasks.some(task => task.conversationThreadId === id || task.needs?.threadId === id || (snapshot.byTask[task.id] ?? []).some(a => a.threadId === id))
    || (snapshot.byBot[b.key] ?? []).some(a => a.threadId === id))?.key;
  let id: string | null | undefined = threadId;
  for (let hop = 0; id && hop < 4; hop++) {
    const key = direct(id);
    if (key) return key;
    const thread = threads.get(id);
    id = thread?.lifecycleOwnerThreadId ?? thread?.parentThreadId;
  }
  return null;
}
