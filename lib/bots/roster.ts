import { remainingDesk } from "./waits";
import { SALEM, type DirectoryBot, type Overview, type Queue, type TabCounts } from "./shapes";

export interface RosterBot {
  key: string;
  name: string;
  current: string;
  projectId: string;
  projects: string[];
  private: boolean;
  order: number;
  deskThreadIds: string[];
  actionableNeeds: number;
  unseenAttention: number;
  tabCounts?: TabCounts;
}

export function rosterOf(directory: readonly DirectoryBot[] | null, overview: Overview | null, queue: Queue | null): RosterBot[] {
  const listed = directory ?? [];
  const known = new Map(listed.map(bot => [bot.key, bot]));
  const rows = overview?.bots ?? [];
  const keys = rows.length ? rows.map(row => row.key) : listed.map(bot => bot.key);
  const desks = queue?.desks ?? [];
  const bots = keys.flatMap((key, index) => {
    const row = rows.find(entry => entry.key === key);
    const entry = known.get(key);
    const chat = row?.chat ?? entry?.chat;
    if (!chat) return [];
    const mine = desks.filter(desk => desk.bot === key);
    const bot: RosterBot = {
      key,
      name: row?.name ?? entry?.name ?? key,
      current: chat,
      projectId: entry?.homeProject ?? "",
      projects: entry?.projects ?? [],
      private: row?.private ?? entry?.private ?? false,
      order: row?.order ?? entry?.order ?? index,
      deskThreadIds: mine.flatMap(desk => desk.thread ? [desk.thread] : []),
      actionableNeeds: (row?.open.length ?? 0) + mine.filter(desk => remainingDesk(desk, overview)).length,
      unseenAttention: row?.closedUnseen.filter(item => item.waitsOn === SALEM).length ?? 0,
    };
    if (row?.tabCounts && !bot.private && !entry?.private) bot.tabCounts = row.tabCounts;
    return [{ bot, index }];
  });
  return bots.sort((a, b) => a.bot.order - b.bot.order || a.index - b.index).map(({ bot }) => bot);
}
