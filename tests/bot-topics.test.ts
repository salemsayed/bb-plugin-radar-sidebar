import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { botTasksSchema } from "../lib/botTasks";
import { archiveTopic, canArchive, listBotTopics, openTopic, openTopics, reopenTopic, sortTopics, topicLabel, topicListSchema, topicSchema, type BotTopicView } from "../lib/botTopics";
import { ArchivedRow, BotTopicList, TopicRow } from "../components/radar/BotTopicList";
import { createTopicActionStore, hideSettled, TOPIC_SETTLE_MS, type TopicActions } from "../components/radar/topicActions";
import { toggledTopics, topicsExpanded } from "../components/radar/topicsCollapsed";
import { ownerOf, topicOwner } from "../components/radar/threadOwner";

const NOW = 1_800_000_000_000;

function topic(fields: Partial<BotTopicView> & Pick<BotTopicView, "threadId">): BotTopicView {
  return { botKey: "erbareeq", kind: "task", title: fields.threadId, state: "active", statusLine: "", createdAt: NOW - 86_400_000, updatedAt: NOW - 3_600_000, ...fields };
}

function bot(extra: Record<string, unknown> = {}) {
  return { key: "erbareeq", name: "ERBareeq Bot", coordinatorThreadId: "thr_coord", tasks: [], desks: [], ...extra };
}

type Props = Record<string, unknown> & { children?: ReactNode };

function elements(node: ReactNode): ReactElement<Props>[] {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!isValidElement<Props>(node)) return [];
  return [node, ...elements(node.props.children)];
}

function byClass(node: ReactNode, name: string): ReactElement<Props> | undefined {
  return elements(node).find(element => typeof element.props.className === "string" && element.props.className.split(" ").includes(name));
}

function click(element: ReactElement<Props> | undefined) {
  let stopped = false;
  assert.ok(element, "element exists");
  (element.props.onClick as (event: { stopPropagation(): void }) => void)({ stopPropagation: () => { stopped = true; } });
  return stopped;
}

function fakeSdk(answer: (method: string, input: unknown) => unknown = () => ({})) {
  const calls: { pluginId: string; method: string; input: unknown }[] = [];
  const sdk = { plugins: { callRpc: async ({ pluginId, method, input, outputSchema }: { pluginId: string; method: string; input: unknown; outputSchema: { parse(value: unknown): unknown } }) => {
    calls.push({ pluginId, method, input });
    return outputSchema.parse(answer(method, input));
  } } };
  return { sdk: sdk as never, calls };
}

function actions(overrides: Partial<TopicActions> = {}): TopicActions {
  return { revision: 0, status: () => null, visible: topics => [...(topics ?? [])], archive: async () => true, reopen: async () => true, history: async () => [], ...overrides };
}

test("a bot without topic fields parses exactly as before, with empty topic defaults", () => {
  const parsed = botTasksSchema.parse({ bots: [bot()] }).bots[0]!;
  assert.deepEqual(parsed.topics, []);
  assert.equal(parsed.archivedTopicsCount, 0);
  assert.equal(parsed.topicsEnabled, undefined);
});

test("topic rows parse forward-compatibly: unknown states and kinds fall back, broken rows drop alone", () => {
  const parsed = botTasksSchema.parse({ bots: [bot({
    topicsEnabled: true,
    archivedTopicsCount: -3,
    topics: [
      { threadId: "thr_a", botKey: "erbareeq", kind: "meeting", title: "Plan", state: "snoozed", statusLine: "Later", createdAt: 1, updatedAt: 2, futureField: true },
      { title: "no thread id" },
      "garbage",
      { threadId: "thr_b", kind: "desk", state: "needs_you", waitReason: 7, createdAt: "x" },
    ],
  })] }).bots[0]!;
  assert.equal(parsed.topicsEnabled, true);
  assert.equal(parsed.archivedTopicsCount, 0);
  assert.deepEqual(parsed.topics?.map(t => [t.threadId, t.kind, t.state]), [["thr_a", "task", "active"], ["thr_b", "desk", "needs_you"]]);
  const second = parsed.topics![1]!;
  assert.equal(second.waitReason, null);
  assert.equal(second.createdAt, 0);
  assert.equal(second.title, "");
  assert.equal(botTasksSchema.parse({ bots: [bot({ topics: "not a list" })] }).bots[0]!.topics?.length, 0);
});

test("a full topic row keeps every contract field", () => {
  const row = { threadId: "thr_x", botKey: "lab", kind: "repair", title: "Fix", state: "waiting", statusLine: "Waiting", waitReason: "Salem", wakeAt: 5, originThreadId: "thr_o", originSeq: 9, deskId: "d", automationId: "a", createdAt: 1, updatedAt: 2, archivedAt: null };
  assert.deepEqual(topicSchema.parse(row), row);
});

test("topic_list answers parse as a bare list or a { topics } object", () => {
  assert.equal(topicListSchema.parse([topic({ threadId: "a" })]).length, 1);
  assert.equal(topicListSchema.parse({ topics: [topic({ threadId: "a" }), { bad: true }] }).length, 1);
  assert.deepEqual(topicListSchema.parse(null), []);
});

test("sortTopics ranks needs you, active, waiting, done, archived, then newest first", () => {
  const sorted = sortTopics([
    topic({ threadId: "done", state: "done", updatedAt: 9 }),
    topic({ threadId: "wait", state: "waiting", updatedAt: 9 }),
    topic({ threadId: "active-old", state: "active", updatedAt: 1 }),
    topic({ threadId: "archived", state: "archived", updatedAt: 99 }),
    topic({ threadId: "active-new", state: "active", updatedAt: 5 }),
    topic({ threadId: "ask", state: "needs_you", updatedAt: 0 }),
  ]);
  assert.deepEqual(sorted.map(t => t.threadId), ["ask", "active-new", "active-old", "wait", "done", "archived"]);
  assert.deepEqual(openTopics(sorted).map(t => t.threadId), ["ask", "active-new", "active-old", "wait", "done"]);
});

test("labels and archive rules follow state, with desk and alert kinds named", () => {
  assert.equal(topicLabel({ kind: "desk", state: "active" }), "Desk");
  assert.equal(topicLabel({ kind: "desk", state: "needs_you" }), "Needs you");
  assert.equal(topicLabel({ kind: "alert", state: "active" }), "Alert");
  assert.equal(topicLabel({ kind: "task", state: "waiting" }), "Waiting");
  assert.equal(topicLabel({ kind: "desk", state: "done" }), "Done");
  assert.deepEqual((["active", "needs_you", "waiting", "done"] as const).map(state => canArchive({ state })), [false, false, true, true]);
});

test("opening a desk topic goes through the desk opener, any other kind opens its thread", () => {
  const opened: string[] = [];
  const to = { thread: (id: string) => opened.push(`thread:${id}`), desk: (id: string) => opened.push(`desk:${id}`) };
  openTopic(topic({ threadId: "thr_desk", kind: "desk" }), to);
  openTopic(topic({ threadId: "thr_task", kind: "task" }), to);
  openTopic(topic({ threadId: "thr_alert", kind: "alert" }), to);
  assert.deepEqual(opened, ["desk:thr_desk", "thread:thr_task", "thread:thr_alert"]);
});

test("the RPC helpers call orchestrator-mode with the shared contract inputs", async () => {
  const { sdk, calls } = fakeSdk(method => method === "topic_list" ? { topics: [topic({ threadId: "thr_old", state: "archived" })] } : { ok: true });
  await archiveTopic(sdk, "thr_1");
  await reopenTopic(sdk, "thr_2");
  const listed = await listBotTopics(sdk, "erbareeq", true);
  assert.deepEqual(calls, [
    { pluginId: "orchestrator-mode", method: "topic_archive", input: { threadId: "thr_1" } },
    { pluginId: "orchestrator-mode", method: "topic_reopen", input: { threadId: "thr_2" } },
    { pluginId: "orchestrator-mode", method: "topic_list", input: { bot: "erbareeq", includeArchived: true, limit: 50 } },
  ]);
  assert.deepEqual(listed.map(t => t.threadId), ["thr_old"]);
});

test("archiving shows pending, then hides the topic and refreshes the sidebar", async () => {
  let refreshed = 0;
  let clock = NOW;
  const store = createTopicActionStore({ refresh: () => { refreshed += 1; }, clock: () => clock });
  let release!: () => void;
  const { sdk, calls } = fakeSdk();
  const slow = { plugins: { callRpc: async (input: never) => { await new Promise<void>(done => { release = done; }); return (sdk as { plugins: { callRpc(input: never): Promise<unknown> } }).plugins.callRpc(input); } } };
  const running = store.archive(slow as never, "thr_done");
  assert.deepEqual(store.read().byThread.get("thr_done"), { action: "archive", status: "pending", at: NOW });
  assert.equal(await store.archive(slow as never, "thr_done"), false);
  release();
  assert.equal(await running, true);
  assert.equal(calls.length, 1);
  assert.equal(refreshed, 1);
  assert.equal(store.read().revision, 1);
  const rows = [topic({ threadId: "thr_done", state: "done" }), topic({ threadId: "thr_live" })];
  assert.deepEqual(hideSettled(rows, store.read().byThread, clock).map(t => t.threadId), ["thr_live"]);
  clock += TOPIC_SETTLE_MS;
  assert.deepEqual(hideSettled(rows, store.read().byThread, clock).map(t => t.threadId), ["thr_done", "thr_live"]);
});

test("a failed archive keeps the topic and marks it failed; reopen calls topic_reopen", async () => {
  let refreshed = 0;
  const store = createTopicActionStore({ refresh: () => { refreshed += 1; } });
  const failing = { plugins: { callRpc: async () => { throw new Error("offline"); } } };
  assert.equal(await store.archive(failing as never, "thr_w"), false);
  assert.equal(store.read().byThread.get("thr_w")?.status, "failed");
  assert.equal(hideSettled([topic({ threadId: "thr_w", state: "waiting" })], store.read().byThread, Date.now()).length, 1);
  assert.equal(refreshed, 0);
  const { sdk, calls } = fakeSdk();
  assert.equal(await store.reopen(sdk, "thr_w"), true);
  assert.equal(calls[0]?.method, "topic_reopen");
  assert.deepEqual(store.read().byThread.get("thr_w")?.action, "reopen");
  assert.equal(refreshed, 1);
});

test("topics start expanded only when a bot has open topics, and a toggle is remembered per bot", () => {
  assert.equal(topicsExpanded({}, "erbareeq", true), true);
  assert.equal(topicsExpanded({}, "store", false), false);
  const collapsed = toggledTopics({}, "erbareeq", true);
  assert.deepEqual(collapsed, { erbareeq: true });
  assert.equal(topicsExpanded(collapsed, "erbareeq", true), false);
  const opened = toggledTopics(collapsed, "store", false);
  assert.equal(topicsExpanded(opened, "store", false), true);
  assert.equal(topicsExpanded(toggledTopics(opened, "erbareeq", true), "erbareeq", true), true);
});

test("a topic row shows its state, marks the open thread and opens on click", () => {
  const opened: BotTopicView[] = [];
  const archived: BotTopicView[] = [];
  const row = topic({ threadId: "thr_ask", state: "needs_you", title: "Approve the price list", statusLine: "Two prices changed" });
  const tree = TopicRow({ topic: row, now: NOW, current: true, local: null, onOpen: t => opened.push(t), onArchive: t => archived.push(t) });
  assert.equal(tree.props["data-current"], true);
  assert.equal(tree.props["data-tone"], "ask");
  const open = byClass(tree, "bot-topic-open")!;
  assert.equal(open.props["aria-current"], "page");
  assert.equal(open.props.title, "Approve the price list");
  assert.match(String(open.props["aria-label"]), /^Approve the price list\. Needs you\. Two prices changed\. updated 1h ago\. Open its chat$/);
  assert.equal(byClass(tree, "bot-topic-archive"), undefined);
  click(open);
  assert.deepEqual(opened, [row]);
  assert.deepEqual(archived, []);
});

test("done and waiting topics offer Archive, which does not open the topic", () => {
  for (const state of ["done", "waiting"] as const) {
    const opened: BotTopicView[] = [];
    const archived: BotTopicView[] = [];
    const row = topic({ threadId: `thr_${state}`, state, waitReason: "Waiting for Ahmed" });
    const tree = TopicRow({ topic: row, now: NOW, current: false, local: null, onOpen: t => opened.push(t), onArchive: t => archived.push(t) });
    const archive = byClass(tree, "bot-topic-archive");
    assert.equal(archive?.props["aria-label"], `Archive thr_${state}`);
    assert.equal(click(archive), true);
    assert.deepEqual(archived, [row]);
    assert.deepEqual(opened, []);
  }
  const pending = TopicRow({ topic: topic({ threadId: "thr_p", state: "done" }), now: NOW, current: false, local: { action: "archive", status: "pending", at: NOW }, onOpen: () => {}, onArchive: () => {} });
  assert.equal(byClass(pending, "bot-topic-archive")?.props.disabled, true);
  assert.equal(pending.props["data-busy"], true);
  const failed = TopicRow({ topic: topic({ threadId: "thr_f", state: "done", statusLine: "Shipped" }), now: NOW, current: false, local: { action: "archive", status: "failed", at: NOW }, onOpen: () => {}, onArchive: () => {} });
  assert.equal(failed.props["data-failed"], true);
  assert.match(renderToStaticMarkup(failed), /Couldn&#x27;t archive\. Try again\./);
});

test("an archived topic offers Reopen and still opens its thread", () => {
  const reopened: BotTopicView[] = [];
  const opened: BotTopicView[] = [];
  const row = topic({ threadId: "thr_old", state: "archived", archivedAt: NOW - 2 * 86_400_000 });
  const tree = ArchivedRow({ topic: row, now: NOW, current: false, local: null, onOpen: t => opened.push(t), onReopen: t => reopened.push(t) });
  assert.match(renderToStaticMarkup(tree), /Archived 2d ago/);
  assert.equal(click(byClass(tree, "bot-topic-reopen")), true);
  click(byClass(tree, "bot-topic-open"));
  assert.deepEqual(reopened, [row]);
  assert.deepEqual(opened, [row]);
  const busy = ArchivedRow({ topic: row, now: NOW, current: false, local: { action: "reopen", status: "pending", at: NOW }, onOpen: () => {}, onReopen: () => {} });
  assert.equal(byClass(busy, "bot-topic-reopen")?.props.children, "Reopening…");
});

test("BotTopicList renders sorted rows, RTL-safe titles and a History footer", () => {
  const html = renderToStaticMarkup(createElement(BotTopicList, {
    bot: { key: "erbareeq", name: "ERBareeq Bot", archivedTopicsCount: 2 },
    topics: [topic({ threadId: "thr_done", state: "done", title: "Shipped" }), topic({ threadId: "thr_ask", state: "needs_you", title: "تحديث الضمان" })],
    id: "radar-topics-erbareeq",
    activeThreadId: "thr_done",
    now: NOW,
    actions: actions(),
    onOpenTopic: () => {},
  }));
  assert.match(html, /^<div class="bot-topics" id="radar-topics-erbareeq" role="group" aria-label="ERBareeq Bot topics"/);
  assert.ok(html.indexOf("thr_ask") < html.indexOf("thr_done"));
  assert.match(html, /<bdi dir="auto">تحديث الضمان<\/bdi>/);
  assert.match(html, /data-rove="topic:thr_done" aria-current="page"/);
  assert.match(html, /class="bot-topics-history"[^>]*aria-expanded="false"[^>]*>.*History \(2\)/);
});

test("BotTopicList renders nothing without open or archived topics, and only History when nothing is open", () => {
  const none = renderToStaticMarkup(createElement(BotTopicList, { bot: { key: "b", name: "B" }, topics: [], activeThreadId: null, now: NOW, actions: actions(), onOpenTopic: () => {} }));
  assert.equal(none, "");
  const onlyHistory = renderToStaticMarkup(createElement(BotTopicList, { bot: { key: "b", name: "B", archivedTopicsCount: 1 }, topics: [], activeThreadId: null, now: NOW, actions: actions(), onOpenTopic: () => {} }));
  assert.doesNotMatch(onlyHistory, /bot-topics-list/);
  assert.match(onlyHistory, /History \(1\)/);
});

test("a topic thread, or a thread under it, belongs to its bot", () => {
  const data = botTasksSchema.parse({ bots: [bot({ key: "lab", coordinatorThreadId: "thr_lab" }), bot({ topics: [topic({ threadId: "thr_topic" })] })] });
  const snapshot = { byTask: {}, byBot: {} };
  const threads = new Map([["thr_child", { parentThreadId: "thr_topic", lifecycleOwnerThreadId: null }]]);
  assert.equal(ownerOf("thr_topic", data, snapshot, threads), "erbareeq");
  assert.equal(ownerOf("thr_child", data, snapshot, threads), "erbareeq");
  assert.equal(ownerOf("thr_elsewhere", data, snapshot, threads), null);
  assert.equal(topicOwner("thr_topic", data), "erbareeq");
  assert.equal(topicOwner("thr_lab", data), null);
});
