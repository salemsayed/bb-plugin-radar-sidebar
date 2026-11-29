import type { PluginSidebarThread } from "@get-bb/plugin-sdk/app";
import { answerOptions } from "@/lib/botTasks";
import { rowId, type Question } from "@/lib/questionRecords";
import type { NeedItem } from "./NeedsSummary";
import type { RosterBot } from "./bots";

export function railAsks(questions: readonly Question[], bots: readonly RosterBot[], threads: ReadonlyMap<string, PluginSidebarThread>): NeedItem[] {
  const names = new Map(bots.map(bot => [bot.key, bot.name]));
  return questions.filter(q => q.state === "open").map(q => {
    const kind = q.bot === null ? "thread" : q.deskId ? "desk" : "ask";
    const thread = kind === "thread" ? threads.get(q.threadId) : undefined;
    const options = answerOptions(q.options);
    const what = q.deskId ? q.question.split("\n")[0] || q.question : q.question;
    return {
      id: `${kind}:${rowId(q)}`,
      panelKey: q.deskId ? `desk:${q.deskId}` : `task:${q.taskId ?? rowId(q)}`,
      botKey: q.bot ?? "", botName: (q.bot ? names.get(q.bot) : thread?.displayTitle) ?? "A thread",
      kind, thread, what, at: q.askedAt, since: "asked", notNowKey: q.id, threadId: q.threadId, messageSeq: q.messageSeq,
      inPanel: kind === "ask" && !q.taskId && q.messageSeq === undefined,
      options, recommended: q.recommend && options.includes(q.recommend) ? q.recommend : undefined,
    };
  });
}
