import type { PluginSidebarThread } from "@get-bb/plugin-sdk/app";
import { NOW, DAY, HOUR, MINUTE, ago } from "./clock";
import type { DeskInput, ItemInput, World } from "./world";

export const BOTS = [
  { key: "chief", name: "Chief of Staff Bot" },
  { key: "personal", name: "Personal Bot" },
  { key: "home", name: "Home Bot" },
  { key: "bricks", name: "Bricks Bot" },
  { key: "work", name: "Work Bot" },
  { key: "erbareeq", name: "ERBareeq Bot" },
  { key: "store", name: "Store Bot" },
  { key: "lab", name: "Lab Bot" },
  { key: "redflag", name: "Red Flag Bot" },
  { key: "security", name: "Security Bot" },
  { key: "factory", name: "Factory Bot" },
  { key: "support", name: "Support Bot" },
  { key: "goldie", name: "Goldie Bot" },
] as const;
export type BotKey = typeof BOTS[number]["key"];
const EXTRA_BOTS = ["Atlas", "Nova", "Orbit", "Pixel", "Echo"].map(name => ({ key: name.toLowerCase(), name: `${name} Bot` }));

export function crewOf(count: number | null): readonly { key: string; name: string }[] {
  const crew = [...BOTS, ...EXTRA_BOTS];
  return count === null ? BOTS : crew.slice(0, Math.max(1, Math.min(count, crew.length)));
}

export function coordinator(key: string): string {
  return `thr_chat_${key}`;
}

let serial = 0;
function nextId(prefix: string): string {
  serial += 1;
  return `${prefix}_${String(serial).padStart(4, "0")}`;
}

interface Asked { asker?: string; askerTitle?: string; at: number }

function base(bot: BotKey, asked: Asked) {
  return {
    id: nextId("item"),
    bot,
    waitsOn: "salem",
    asker: asked.asker ?? coordinator(bot),
    askerTitle: asked.askerTitle ?? null,
    state: "open" as const,
    laterUntil: null,
    answer: null,
    closedBy: null,
    seenAt: null,
    openedAt: asked.at,
    closedAt: null,
  };
}

export const items = {
  question(bot: BotKey, body: { question: string; options?: string[]; recommend?: string; why?: string; fields?: { key: string; label: string; options?: string[] }[] }, asked: Asked): ItemInput {
    return { ...base(bot, asked), kind: "question", body: { question: body.question, options: body.options ?? [], recommend: body.recommend ?? null, why: body.why ?? null, fields: (body.fields ?? []).map(field => ({ ...field, options: field.options ?? [] })) } };
  },
  alert(bot: BotKey, body: { title: string; text?: string; link?: string }, asked: Asked): ItemInput {
    return { ...base(bot, asked), kind: "alert", body: { title: body.title, text: body.text ?? "", link: body.link ?? null } };
  },
  handoff(bot: BotKey, request: string, asked: Asked): ItemInput {
    return { ...base(bot, asked), waitsOn: bot, kind: "handoff", body: { request, source: null } };
  },
  later(item: ItemInput, until: number | null): ItemInput {
    return { ...item, state: "later", laterUntil: until };
  },
  closed(item: ItemInput, answer: string | null, at: number): ItemInput {
    return { ...item, state: "withdrawn", answer, closedBy: "owner", closedAt: at };
  },
};

export interface DeskSketch { title: string; summary?: string; label: "needs-you" | "in-work" | "waits" | "fyi" | "done"; at: number; ready?: number; openItems?: number; listed?: boolean; held?: boolean }

export interface BotContent {
  open?: ItemInput[];
  later?: ItemInput[];
  closedUnseen?: ItemInput[];
  owes?: number;
  desks?: DeskSketch[];
  workers?: { title: string; started: number; inactive?: boolean; hidden?: boolean }[];
  chatting?: boolean;
  lastReply?: number;
  unread?: boolean;
  private?: boolean;
  startedByYou?: { title: string; active: number; done?: boolean }[];
}

export interface Sketch {
  focus: BotKey;
  bots: Partial<Record<BotKey, BotContent>>;
  desks?: boolean;
  waiting?: { title: string; at: number }[];
}

function sidebarThread(fields: Pick<PluginSidebarThread, "id" | "projectId" | "displayTitle" | "latestAttentionAt"> & Partial<PluginSidebarThread>): PluginSidebarThread {
  return {
    title: fields.displayTitle, titleFallback: null, parentThreadId: null, lifecycleOwnerThreadId: null, parentNotifications: "auto", sourceThreadId: null, sectionId: null, originKind: null, originPluginId: null,
    providerId: "claude-code", status: "idle", runtimeStatus: "idle", queuedWork: "none", hasPendingInteraction: false, activity: { workflows: 0, backgroundAgents: 0, backgroundCommands: 0, planMode: 0 },
    indicator: "none", indicatorLabel: null, isUnread: false, isPinned: false, pinnedAt: null, pinSortKey: null, isArchived: false, archivedAt: null, href: `/threads/${fields.id}`, isHidden: false, environment: null, host: null,
    createdAt: fields.latestAttentionAt - DAY, updatedAt: fields.latestAttentionAt, lastReadAt: fields.latestAttentionAt, experimental_statusChangedAt: fields.latestAttentionAt,
    ...fields,
  } as PluginSidebarThread;
}

function deskOf(bot: string, desk: DeskSketch): DeskInput {
  const id = nextId("desk");
  return { id, bot, kind: "chat", key: id, revision: 1, thread: `thr_${id}`, title: desk.title, label: desk.label, summary: desk.summary ?? "", ready: desk.ready ?? (desk.label === "needs-you" ? 1 : 0), openItems: desk.openItems ?? 0, updatedAt: desk.at } as DeskInput;
}

function deskProject(key: string): string {
  return `proj_${key}_desks`;
}

function deskProjectName(name: string): string {
  return `${name.slice(0, 3).toUpperCase()} desks`;
}

export function buildWorld(sketch: Sketch, count: number | null = null): World {
  const crew = crewOf(count);
  const sidebarThreads: PluginSidebarThread[] = [];
  const desks: DeskInput[] = [];
  const overviewBots = crew.map(({ key, name }, order) => {
    const content = sketch.bots[key as BotKey] ?? {};
    const lastReply = content.lastReply ?? ago((order + 2) * 17 * MINUTE);
    sidebarThreads.push(sidebarThread({ id: coordinator(key), projectId: `proj_${key}`, displayTitle: name, latestAttentionAt: lastReply, isPinned: true, isUnread: !!content.unread, status: content.chatting ? "active" : "idle", experimental_statusChangedAt: content.chatting ? ago(2 * MINUTE) : lastReply }));
    for (const worker of content.workers ?? []) {
      sidebarThreads.push(sidebarThread({ id: nextId("thr_worker"), projectId: `proj_${key}`, displayTitle: worker.title, latestAttentionAt: NOW, parentThreadId: coordinator(key), lifecycleOwnerThreadId: coordinator(key), status: worker.inactive ? "idle" : "active", isHidden: !!worker.hidden, createdAt: worker.started, experimental_statusChangedAt: worker.started }));
    }
    for (const chat of content.startedByYou ?? []) sidebarThreads.push(sidebarThread({ id: nextId("thr_yours"), projectId: `proj_${key}`, displayTitle: chat.title, latestAttentionAt: ago(chat.active), ...(chat.done ? { indicator: "unread-success" as const, isUnread: true } : {}) }));
    for (const desk of content.desks ?? []) {
      const row = deskOf(key, desk);
      desks.push(row);
      if (desk.listed && row.thread) sidebarThreads.push(sidebarThread({ id: row.thread, projectId: deskProject(key), displayTitle: desk.title, latestAttentionAt: desk.at, lifecycleOwnerThreadId: coordinator(key), queuedWork: desk.held ? "waiting" : "none" }));
    }
    const owes = Array.from({ length: content.owes ?? 0 }, (_, index) => items.handoff(key as BotKey, `Handoff ${index + 1}`, { at: ago((index + 1) * HOUR), asker: coordinator("chief") }));
    return { key, name, chat: coordinator(key), private: !!content.private, order, open: content.open ?? [], later: content.later ?? [], closedUnseen: content.closedUnseen ?? [], owes };
  });
  for (const [index, wait] of (sketch.waiting ?? []).entries()) {
    sidebarThreads.push(sidebarThread({ id: `thr_waiting_${index}`, projectId: "proj_side", displayTitle: wait.title, latestAttentionAt: wait.at, hasPendingInteraction: true, indicator: "waiting-for-input", experimental_statusChangedAt: wait.at }));
  }
  return {
    now: NOW,
    overview: { bots: overviewBots, version: 1 },
    directory: crew.map(({ key, name }, order) => ({ key, name, chat: coordinator(key), homeProject: `proj_${key}`, projects: [], private: !!sketch.bots[key as BotKey]?.private, order })),
    desks: sketch.desks === false ? null : desks,
    sidebarThreads,
    projects: [...crew.flatMap(({ key, name }) => [{ id: `proj_${key}`, name }, { id: deskProject(key), name: deskProjectName(name) }]), { id: "proj_side", name: "Side projects" }],
    threadActions: [],
    calls: [],
  };
}
