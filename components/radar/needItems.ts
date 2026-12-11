import type { PluginSidebarThread } from "@get-bb/plugin-sdk/app";
import { orderedBots, type BotTasksData } from "@/lib/botTasks";
import { owed } from "@/lib/waitingOnYou";
import { isWorkerAsk } from "@/lib/workerAnswer";
import { askOptions, deskNeedLine, stageTitle, taskAsk } from "./stage";
import { questionInPanel } from "./questions";
import { recommendedOption, withoutMarks } from "./recommend";

export interface NeedItem {
  id: string;
  botKey: string;
  botName: string;
  what: string;
  fullQuestion?: string;
  kind: "ask" | "desk" | "thread";
  at?: number;
  since?: "asked" | "open";
  threadId: string;
  messageSeq?: number;
  thread?: PluginSidebarThread;
  state?: "answered" | "gone" | "later";
  notNowKey?: string;
  title?: string;
  inPanel?: boolean;
  worker?: boolean;
  options?: string[];
  askedAt?: number;
  why?: string;
  recommended?: string;
}

export function needItems(data: BotTasksData): NeedItem[] {
  const items: NeedItem[] = [];
  for (const bot of orderedBots(data)) {
    for (const item of owed(bot)) {
      if (item.kind === "desk") {
        const desk = item.desk;
        items.push({ id: `desk:${desk.id}`, botKey: bot.key, botName: bot.name, what: deskNeedLine(desk), kind: "desk", at: desk.updatedAt, title: deskNeedLine(desk).replace(/\s+·.*$/, ""),
          threadId: desk.threadId ?? bot.coordinatorThreadId, ...(desk.question ? { notNowKey: desk.question.id } : {}) });
        continue;
      }
      const task = item.task;
      const title = stageTitle(task.title, task.outcome);
      const question = taskAsk(task);
      const place = askPlace(task, bot.coordinatorThreadId);
      const options = askOptions(task);
      const recommended = task.needs?.recommended ?? recommendedOption(options, task.needs?.question ?? "");
      const what = recommended ? withoutMarks(question) : question;
      items.push({ id: `ask:${task.id}`, botKey: bot.key, botName: bot.name, what: what || "Has a question for you", kind: "ask", title, ...(options.length ? { options } : {}),
        ...(task.needs?.question.includes("\n") ? { fullQuestion: task.needs.question } : {}),
        ...(task.needs?.why ? { why: task.needs.why } : {}), ...(recommended && options.includes(recommended) ? { recommended } : {}),
        ...askTime(task), ...place, ...(task.needs?.questionId ? { notNowKey: task.needs.questionId } : {}), ...(questionInPanel(task) ? { inPanel: true } : {}), ...(isWorkerAsk(task) ? { worker: true } : {}) });
    }
  }
  return oldestFirst(items);
}

export function outsideItems(data: Pick<BotTasksData, "questions">, threads: ReadonlyMap<string, PluginSidebarThread>): NeedItem[] {
  return data.questions.filter(q => q.bot === null && q.state === "open").map(q => {
    const thread = threads.get(q.threadId);
    return { id: `thread:${q.id}`, botKey: "", botName: thread?.displayTitle ?? "A thread", what: q.question || "Answer needed", kind: "thread" as const, at: q.askedAt, since: "asked" as const,
      threadId: q.threadId, ...(thread ? { thread } : {}), notNowKey: q.id };
  });
}

export function oldestFirst<T extends { at?: number }>(items: readonly T[]): T[] {
  return items.map((item, index) => ({ item, index })).sort((a, b) => (a.item.at ?? Infinity) - (b.item.at ?? Infinity) || a.index - b.index).map(({ item }) => item);
}

export function askPlace(task: Pick<BotTasksData["bots"][number]["tasks"][number], "needs" | "conversationThreadId">, coordinatorThreadId: string): { threadId: string; messageSeq?: number } {
  const needs = task.needs;
  if (!needs) return { threadId: task.conversationThreadId ?? coordinatorThreadId };
  if (needs.messageSeq !== undefined) return { threadId: needs.threadId, messageSeq: needs.messageSeq };
  return { threadId: needs.threadId };
}

export function askTime(task: Pick<BotTasksData["bots"][number]["tasks"][number], "needs" | "observedAt" | "ageMs">): { at?: number; since?: "asked" | "open" } {
  if (task.needs?.askedAt !== undefined) return { at: task.needs.askedAt, since: "asked" };
  return task.observedAt !== undefined ? { at: task.observedAt - task.ageMs, since: "open" } : {};
}
