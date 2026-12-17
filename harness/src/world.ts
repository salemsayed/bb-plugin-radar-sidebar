import { digestTimeline, type TimelineLike } from "@/lib/workingDigest";
import type { z } from "zod";
import type { PluginSidebarThread, PluginThreadActionEntry } from "@get-bb/plugin-sdk/app";
import type { deskRow, directoryBot, item, overview } from "@/lib/bots/shapes";

export type ItemInput = z.input<typeof item>;
export type OverviewInput = z.input<typeof overview>;
export type DirectoryInput = z.input<typeof directoryBot>;
export type DeskInput = z.input<typeof deskRow>;

interface BoardInput {
  work: unknown[];
  results: ItemInput[];
  receipts: unknown[];
  next?: { id: string; at: number } | null;
}

export interface World {
  now: number;
  timelines?: Record<string, TimelineLike>;
  board?: BoardInput;
  olderBoard?: BoardInput;
  revisions?: unknown[];
  desksVersion?: number;
  proposed?: number;
  reply?: unknown;
  older?: DeskInput[];
  unlisted?: number;
  highlights?: unknown;
  overview: OverviewInput;
  directory: DirectoryInput[];
  desks: DeskInput[] | null;
  sidebarThreads: PluginSidebarThread[];
  projects: { id: string; name: string }[];
  threadActions: PluginThreadActionEntry[];
  calls: { plugin: string; method: string; input: unknown }[];
}

let world: World | null = null;

export function setWorld(next: World): void {
  world = next;
}

export function currentWorld(): World {
  if (!world) throw new Error("The harness world is read before a scenario set it");
  return world;
}

function findItem(state: World, id: string): { list: ItemInput[]; at: number; row: OverviewInput["bots"][number] } {
  for (const row of state.overview.bots) {
    for (const list of [row.open, row.later, row.closedUnseen, row.owes] as ItemInput[][]) {
      const at = list.findIndex(entry => entry.id === id);
      if (at >= 0) return { list, at, row };
    }
  }
  const list = state.board?.results;
  const at = list?.findIndex(entry => entry.id === id) ?? -1;
  const row = state.overview.bots.find(bot => bot.key === list?.[at]?.bot);
  if (list && row && at >= 0) return { list, at, row };
  throw new Error(`No item ${id}`);
}

const NAMED_THREAD = /@thread:([a-z0-9_]+)/;

function place(state: World, input: { id: string; thread?: string }): { thread: string; seq: number } {
  if (input.thread) return { thread: input.thread, seq: 42 };
  const { list, at } = findItem(state, input.id);
  const item = list[at]!;
  return { thread: NAMED_THREAD.exec(JSON.stringify(item.body))?.[1] ?? item.asker, seq: 42 };
}

interface Write {
  id: string; answer?: string; text?: string; until?: number | null; onReply?: string;
  expected?: Pick<ItemInput, "state" | "laterUntil" | "openedAt"> & { replyRevision?: number };
}

function write(state: World, method: string, input: Write): { item: ItemInput; changedElsewhere?: true } {
  const { list, at, row } = findItem(state, input.id);
  const current = list[at]!;
  const wait = current.replyWait;
  if (input.expected && (input.expected.state !== current.state || input.expected.laterUntil !== (current.laterUntil ?? null) ||
    input.expected.openedAt !== current.openedAt || input.expected.replyRevision !== wait?.revision)) {
    return { item: current, changedElsewhere: true };
  }
  if (method === "item.clarify") {
    if (current.kind !== "question" || !current.clarify) throw new Error("Ask about this is not on for this card.");
    current.clarify = { ...current.clarify, waiting: true, entries: [...current.clarify.entries, { by: "salem", text: input.text ?? "", at: state.now }] };
    state.overview.version += 1;
    return { item: current };
  }
  if (input.onReply && (input.onReply !== wait?.handoff || input.until === null || !input.expected)) throw new Error("Missing handoff");
  if (wait && (method === "item.later" || method === "item.reopen")) {
    const status = wait.status === "answered" || wait.status === "withdrawn" ? wait.status : input.onReply ? "armed" : "offered";
    current.replyWait = { ...wait, revision: wait.revision + 1, status };
  }
  list.splice(at, 1);
  state.overview.version += 1;
  if (method === "item.dismiss") {
    const item = { ...current, replyWait: undefined, state: "withdrawn" as const, answer: null, laterUntil: null, closedBy: "card", seenAt: state.now, closedAt: state.now };
    state.board ??= { work: [], results: [], receipts: [] };
    state.board.results.unshift(item);
    return { item };
  }
  if (method === "item.answer") {
    const item = { ...current, replyWait: undefined, state: "answered" as const, answer: input.answer ?? "", closedBy: "card", closedAt: state.now };
    state.board ??= { work: [], results: [], receipts: [] };
    state.board.results.unshift(item);
    state.board.receipts.unshift({ id: item.id, state: "finished", thread: item.asker, redirected: false, retries: 0 });
    return { item };
  }
  if (method === "item.later") {
    const later = { ...current, state: "later" as const, laterUntil: input.until === undefined ? state.now + 19 * 3_600_000 : input.until };
    (row.later as ItemInput[]).push(later);
    return { item: later };
  }
  if (method === "item.reopen") {
    const open = { ...current, state: "open" as const, laterUntil: null, closedAt: null, seenAt: null, closedBy: null, answer: null };
    (row.open as ItemInput[]).push(open);
    return { item: open };
  }
  if (method === "handoff.cancel") {
    const item = { ...current, replyWait: undefined, state: "withdrawn" as const, answer: "Cancelled by Salem from the sidebar.", laterUntil: null, closedBy: "asker", seenAt: state.now, closedAt: state.now };
    state.board ??= { work: [], results: [], receipts: [] };
    state.board.results.unshift(item);
    return { item };
  }
  return { item: { ...current, state: current.state === "withdrawn" ? "withdrawn" : "answered", seenAt: state.now, closedAt: current.closedAt ?? state.now } };
}

function mutateWork(state: World, method: "work.cancel" | "work.clearDue", input: { bot: string; id: string; revision: number }) {
  const boards = [state.board, state.highlights as BoardInput | undefined].filter((b): b is BoardInput => !!b && Array.isArray(b.work));
  let updated: Record<string, unknown> | null = null;
  for (const board of boards) {
    const at = board.work.findIndex(entry => (entry as { id?: string; bot?: string }).id === input.id && (entry as { bot?: string }).bot === input.bot);
    if (at < 0) continue;
    const current = board.work[at] as Record<string, unknown>;
    if (current.revision !== input.revision && !updated) return { work: current, changedElsewhere: true as const };
    updated ??= method === "work.cancel"
      ? { ...current, phase: "cancelled", due: null, dependency: null, note: "Cancelled by Salem from the sidebar.", revision: (current.revision as number) + 1, at: state.now }
      : { ...current, due: null, note: "Deadline cleared by Salem from the sidebar.", revision: (current.revision as number) + 1, at: state.now };
    board.work[at] = updated;
  }
  if (!updated) throw new Error(`No work ${input.id}`);
  state.overview.version += 1;
  if (state.highlights && typeof state.highlights === "object") (state.highlights as { version?: number }).version = state.overview.version;
  return { work: updated };
}

function acknowledgeDelivery(state: World, id: string) {
  const boards = [state.board, state.highlights as BoardInput | undefined].filter((b): b is BoardInput => !!b && Array.isArray(b.receipts));
  let acknowledged = false;
  for (const board of boards) {
    const at = board.receipts.findIndex(entry => (entry as { id?: string }).id === id);
    if (at < 0) continue;
    const current = { ...(board.receipts[at] as Record<string, unknown>) };
    delete current.unconfirmed;
    current.acknowledged = true;
    board.receipts[at] = current;
    acknowledged = true;
  }
  if (acknowledged) {
    state.overview.version += 1;
    if (state.highlights && typeof state.highlights === "object") (state.highlights as { version?: number }).version = state.overview.version;
  }
  return { acknowledged };
}

export function answerRpc(plugin: string, method: string, input: unknown): unknown {
  const state = currentWorld();
  state.calls.push({ plugin, method, input });
  if (plugin === "radar-sidebar" && method === "working_digest") {
    const { threadIds } = input as { threadIds: string[] };
    return { digests: threadIds.map(id => digestTimeline(id, state.timelines?.[id] ?? {}, state.now)) };
  }
  if (plugin === "bots") {
    if (method === "work.revisions") return state.revisions ?? [];
    if (method === "work.cancel" || method === "work.clearDue") return mutateWork(state, method, input as { bot: string; id: string; revision: number });
    if (method === "delivery.acknowledge") return acknowledgeDelivery(state, (input as { id: string }).id);
    if (method === "handoff.cancel") return write(state, method, input as Write);
    if (method === "work.board" && input && state.olderBoard) return { version: state.overview.version, ...state.olderBoard };
    if (method === "work.active" || method === "work.board" || method === "sidebar") {
      const board = { version: state.overview.version, ...(state.board ?? { results: [], work: new URLSearchParams(location.search).get("work") === "demo" ? [
      { id: "demo", bot: "work", thread: "thr_demo", revision: 1, title: "Office installation", note: "Waiting for a date from the supplier", phase: "waiting", at: state.now - 9000000, due: state.now - 3600000, evidence: null, dependency: null },
      { id: "result", bot: "store", thread: "thr_result", revision: 4, title: "Reconcile returns", note: "12 of 12 matched", phase: "completed", at: state.now - 600000, due: null, evidence: "Checked against carrier receipts", dependency: null }
    ] : [] }) };
      return method === "sidebar" ? { ...state.overview, directory: state.directory, highlights: state.highlights ?? board } : board;
    }
    if (method === "item.reply") return state.reply ?? null;
    if (method === "sidebar.version") return { version: state.overview.version };
    if (method === "overview.version") return { version: state.overview.version };
    if (method === "overview") return state.overview;
    if (method === "directory.list") return { bots: state.directory };
    if (method === "item.place") return place(state, input as { id: string; thread?: string });
    if (method.startsWith("item.")) return write(state, method, input as Write);
  }
  if (plugin === "desks") {
    if (!state.desks) throw new Error("Unknown plugin desks");
    const version = state.desksVersion ?? 1;
    if (method === "sidebar") {
      const term = (input as { search?: string } | null)?.search;
      const older = term ? state.older?.filter(row => row.title.toLowerCase().includes(term.toLowerCase())) ?? [] : [];
      return { version, desks: input ? older : state.desks, proposed: state.proposed ?? 0,
        notListed: input ? 0 : state.unlisted ?? state.older?.length ?? 0, incomplete: false };
    }
    if (method === "version") return { version };
    if (method === "queue") return { counts: {}, desks: state.desks, skipped: 0, skippedByRule: {} };
  }
  throw new Error(`The harness has no answer for ${plugin}.${method}`);
}
