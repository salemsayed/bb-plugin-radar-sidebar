import { z } from "zod";

export const BOTS_PLUGIN = "bots";
export const DESKS_PLUGIN = "desks";
export const SALEM = "salem";

const text = z.string();
const nullableText = z.string().nullable().default(null);
const time = z.number();

export const askBody = z.object({
  question: text,
  choices: z.array(z.object({ id: text, label: text, attachment: text.optional() })).optional(),
  quick: z.literal("reply-length").optional(),
  options: z.array(text).default([]),
  recommend: nullableText,
  why: nullableText,
  fields: z.array(z.object({ key: text, label: text, options: z.array(text).default([]) })).default([]),
});

export const alertBody = z.object({ title: text, text: text.default(""), link: nullableText, closesItself: z.boolean().default(false) });

export const handoffBody = z.object({ request: text, source: nullableText });

const itemBase = {
  contentRevision: text.optional(),
  id: text,
  bot: text,
  waitsOn: text,
  asker: text,
  askerTitle: nullableText,
  state: z.enum(["open", "later", "answered", "withdrawn"]),
  laterUntil: time.nullable().default(null),
  replyWait: z.object({
    handoff: text, name: text, revision: z.number(), excerpt: nullableText, truncated: z.literal(true).optional(),
    status: z.enum(["offered", "armed", "elapsed", "answered", "withdrawn"]),
  }).optional(),
  clarify: z.object({
    name: text,
    entries: z.array(z.object({ by: z.enum(["salem", "owner"]), text, at: time, revised: z.literal(true).optional() })),
    waiting: z.boolean(),
  }).optional(),
  answer: nullableText,
  closedBy: nullableText,
  seenAt: time.nullable().default(null),
  openedAt: time,
  closedAt: time.nullable().default(null),
};

export const item = z.discriminatedUnion("kind", [
  z.object({ ...itemBase, kind: z.literal("question"), body: askBody }),
  z.object({ ...itemBase, kind: z.literal("alert"), body: alertBody }),
  z.object({ ...itemBase, kind: z.literal("handoff"), body: handoffBody }),
]);

function rowsOf<T extends z.ZodType>(row: T) {
  return z.array(z.unknown()).default([]).transform(rows => rows.flatMap(value => {
    const parsed = row.safeParse(value);
    return parsed.success ? [parsed.data as z.infer<T>] : [];
  }));
}

const items = rowsOf(item);

const count = z.number().int().nonnegative();
const tabCounts = z.object({ salem: count, person: count, bot: count });
export type TabCounts = z.infer<typeof tabCounts>;

export const botOverview = z.object({
  key: text,
  tabCounts: tabCounts.optional().catch(undefined),
  name: text,
  chat: text,
  private: z.boolean().default(false),
  order: z.number().default(0),
  open: items,
  later: items,
  closedUnseen: items,
  owes: items,
});

export const parkedReview = z.object({
  id: text, bot: text, openedAt: time,
  kind: z.enum(["focus", "update", "decision", "done"]),
  title: text.trim().min(1).max(100), detail: text.trim().min(1).max(240), thread: text.min(1),
  seq: time.int().positive().nullable(), at: time,
});

export type ParkedReview = z.infer<typeof parkedReview>;

export const overview = z.object({
  workerRequests: z.array(z.object({ thread: z.string(), at: z.number(), text: z.string().max(340) })).optional().catch(undefined),
  bots: z.array(botOverview), version: z.number(), parked: rowsOf(parkedReview).catch([]).optional() });

export const version = z.object({ version: z.number() });

export const directoryBot = z.object({
  key: text,
  name: text,
  chat: text,
  homeProject: text,
  projects: z.array(text).default([]),
  private: z.boolean().default(false),
  order: z.number().default(0),
});

export const directory = z.object({ bots: rowsOf(directoryBot) });

export const itemResult = z.object({ item, changedElsewhere: z.literal(true).optional() });

export const place = z.object({ thread: text, seq: z.number().nullable() });

export const deskRow = z.object({
  id: text,
  bot: text,
  kind: text,
  thread: text.nullable().default(null),
  title: text,
  label: text,
  summary: text.default(""),
  ready: z.number().default(0),
  openItems: z.number().default(0),
  questionOnly: z.boolean().optional(),
  replyHead: z.object({ id: text, rev: time, stagedAt: time }).optional(),
  updatedAt: time,
});

export const queue = z.object({
  desks: rowsOf(deskRow),
  proposed: z.number().optional(),
  incomplete: z.boolean().optional(),
  questionsUnavailable: z.boolean().optional(),
  notListed: z.number().optional(),
});

export type AskBody = z.infer<typeof askBody>;
export type Item = z.infer<typeof item>;
export type Question = Extract<Item, { kind: "question" }>;
export type Alert = Extract<Item, { kind: "alert" }>;
export type BotOverview = z.infer<typeof botOverview>;
export type Overview = z.infer<typeof overview>;
export type DirectoryBot = z.infer<typeof directoryBot>;
export type DeskRow = z.infer<typeof deskRow>;
export type Queue = z.infer<typeof queue>;
