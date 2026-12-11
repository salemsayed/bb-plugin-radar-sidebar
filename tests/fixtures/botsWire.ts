import { createFakeSdk } from "@get-bb/plugin-sdk/testing";
import type { z } from "zod";
import type { PluginCaller } from "../../lib/bots/calls";

export const T = Date.UTC(2026, 11, 10, 9, 0);
const MIN = 60_000;

type Wire = Record<string, unknown>;

function base(id: string, bot: string, at: number, extra: Wire = {}): Wire {
  return { id, bot, waitsOn: "salem", asker: `thr_chat_${bot}`, askerTitle: null, state: "open", laterUntil: null, answer: null, closedBy: null, seenAt: null, openedAt: at, closedAt: null, ...extra };
}

export const wire = {
  question(id: string, bot: string, question: string, extra: Wire = {}, body: Wire = {}): Wire {
    return { ...base(id, bot, T - 30 * MIN, extra), kind: "question", body: { question, options: [], recommend: null, why: null, fields: [], ...body } };
  },
  alert(id: string, bot: string, title: string, extra: Wire = {}): Wire {
    return { ...base(id, bot, T - 20 * MIN, extra), kind: "alert", body: { title, text: "", link: null } };
  },
  handoff(id: string, bot: string, request: string): Wire {
    return { ...base(id, bot, T - 40 * MIN, { waitsOn: bot, asker: "thr_chat_chief" }), kind: "handoff", body: { request, source: null } };
  },
};

export const PRIVATE_TEXT = "Should I book the cardiology follow-up for Monday at 4?";

export function overviewWire(version: number): Wire {
  return {
    version,
    bots: [
      {
        key: "personal", name: "Personal Bot", chat: "thr_chat_personal", private: true, order: 2,
        open: [wire.question("p1", "personal", PRIVATE_TEXT)], later: [], closedUnseen: [], owes: [],
      },
      {
        key: "work", name: "Work Bot", chat: "thr_chat_work", private: false, order: 1,
        open: [
          wire.question("w1", "work", "Merge the invoice export fix into release 4.2 today?", { asker: "thr_fix", askerTitle: "Invoice export fix" }, { options: ["Merge today", "Wait for Sunday"], recommend: "Merge today" }),
          wire.alert("w2", "work", "Nightly build failed on main"),
        ],
        later: [wire.question("w3", "work", "Approve the new homepage banner?", { state: "later", laterUntil: T + 24 * 60 * MIN })],
        closedUnseen: [
          wire.question("w4", "work", "Rename the 4.2 release?", { state: "withdrawn", answer: "Kept the old name", closedAt: T - 5 * MIN }),
          wire.question("w5", "work", "Which branch should the store bot use?", { waitsOn: "store", state: "answered", closedAt: T - 4 * MIN }),
        ],
        owes: [wire.handoff("h1", "work", "Check the payroll export columns")],
      },
      { key: "store", name: "Store Bot", chat: "thr_chat_store", private: false, order: 3, open: [], later: [], closedUnseen: [], owes: [] },
    ],
  };
}

export function queueWire(): Wire {
  return {
    counts: { "needs-you": 2, "in-work": 1 },
    desks: [
      { id: "d1", bot: "store", kind: "reply", key: "ahmed", revision: 3, thread: "thr_desk_d1", title: "Reply to Ahmed about the delivery date", label: "needs-you", summary: "Draft ready", ready: 1, openItems: 0, updatedAt: T - 10 * MIN },
      { id: "d2", bot: "store", kind: "reply", key: "mona", revision: 1, thread: "thr_desk_d2", title: "Reply to Mona", label: "needs-you", summary: "Waiting on the bot's own question", ready: 0, openItems: 1, updatedAt: T - 9 * MIN },
      { id: "d3", bot: "work", kind: "ticket", key: "t1", revision: 2, thread: null, title: "Ticket 118", label: "in-work", summary: "", ready: 0, openItems: 0, updatedAt: T - 8 * MIN },
    ],
    skipped: 0,
    skippedByRule: {},
  };
}

export interface FakeWorld {
  overviewVersion: number;
  desksVersion: number;
  desks: boolean;
  failBots: boolean;
  writeGate: Promise<void> | null;
}

export function fakeCaller(world: FakeWorld) {
  const { sdk, harness } = createFakeSdk({
    pluginId: "radar-sidebar",
    overrides: {
      plugins: {
        callRpc: async (args: { pluginId: string; method: string; input?: unknown; outputSchema: z.ZodType }) => {
          const reply = await answer(world, args.pluginId, args.method, args.input);
          return args.outputSchema.parse(reply);
        },
      },
    },
  });
  const caller: PluginCaller = sdk;
  const methods = () => harness.callsTo("plugins.callRpc").map(([args]) => {
    const call = args as { pluginId: string; method: string; input?: unknown };
    return `${call.pluginId}:${call.method}`;
  });
  const count = (name: string) => methods().filter(method => method === name).length;
  return { caller, harness, methods, count };
}

async function answer(world: FakeWorld, plugin: string, method: string, input: unknown): Promise<unknown> {
  if (plugin === "bots") {
    if (world.failBots) throw new Error("bots timed out");
    if (method === "overview.version") return { version: world.overviewVersion };
    if (method === "overview") return overviewWire(world.overviewVersion);
    if (method.startsWith("item.")) {
      if (world.writeGate) await world.writeGate;
      const { id, answer: text } = input as { id: string; answer?: string };
      world.overviewVersion += 1;
      return { item: wire.question(id, "work", "Merge the invoice export fix into release 4.2 today?", { state: "answered", answer: text ?? null, closedAt: T }) };
    }
  }
  if (plugin === "desks") {
    if (!world.desks) throw new Error("Unknown plugin desks");
    if (method === "version") return { version: world.desksVersion };
    if (method === "queue") return queueWire();
  }
  throw new Error(`Plugin ${plugin} has no rpc method ${method}`);
}
