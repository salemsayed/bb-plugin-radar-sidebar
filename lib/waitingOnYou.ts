import { needsYou, sortDesks, type BotDesk, type BotTaskRow, type BotTasksBot } from "./botTasks";

export type Owed = { kind: "task"; id: string; task: BotTaskRow } | { kind: "desk"; id: string; desk: BotDesk };

export function owed(bot: Pick<BotTasksBot, "tasks" | "desks" | "waiting">): Owed[] {
  const asks = bot.tasks.filter(task => task.displayState === "needs");
  const desks = sortDesks(bot.desks.filter(needsYou));
  const task = (row: BotTaskRow): Owed => ({ kind: "task", id: `task:${row.id}`, task: row });
  const desk = (row: BotDesk): Owed => ({ kind: "desk", id: `desk:${row.id}`, desk: row });
  if (!bot.waiting) return [...asks.map(task), ...desks.map(desk)];
  return bot.waiting.flatMap((item): Owed[] => {
    if (item.kind === "desk") {
      const found = desks.find(row => `desk:${row.id}` === item.id);
      return found ? [{ ...desk(found), id: item.id }] : [];
    }
    const found = asks.find(row => item.kind === "task" ? `task:${row.id}` === item.id : row.needs?.questionId === item.questionId);
    return found ? [{ ...task(found), id: item.id }] : [];
  });
}

export const owedCount = (bot: Pick<BotTasksBot, "tasks" | "desks" | "waiting">) => owed(bot).length;
