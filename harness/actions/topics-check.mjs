import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { Iso, sleep } from "./lib/bb.mjs";
import { holdRunLock } from "./lib/lock.mjs";
import { Bot } from "./lib/seed.mjs";
import { Setup, resolveBuilds } from "./lib/setup.mjs";
import { Driver } from "./lib/panel.mjs";

const { values } = parseArgs({
  options: {
    core: { type: "string" },
    radar: { type: "string" },
    out: { type: "string", default: "results/topics" },
    view: { type: "string", default: "desktop" },
    only: { type: "string", default: "1-10" },
    keep: { type: "boolean", default: false },
  },
});

const SCENARIOS = Array.from({ length: 10 }, (_, i) => i + 1);
const wanted = new Set(values.only.split(",").flatMap(part => {
  const [from, to = from] = part.trim().split("-").map(Number);
  return SCENARIOS.filter(n => n >= from && n <= to);
}));
const REAL_MODEL = "claude-sonnet-5-5";
const REAL_DEADLINE_MS = 180_000;
const STOPPED_LINE = "Stopped without a status";
const pooled = !!(process.env.BB_ACCOUNT_POOL_PARENT_URL && process.env.BB_ACCOUNT_POOL_PARENT_TOKEN);
if (wanted.has(7) && pooled) process.env.PANEL_POOL_PARENT = "1";

const out = resolve(values.out);
mkdirSync(out, { recursive: true });
const lines = [];
const log = line => {
  const stamped = `${new Date().toISOString().slice(11, 19)} ${line}`;
  lines.push(stamped);
  console.log(stamped);
};

const results = [];
const check = (scenario, name, ok, detail = "") => {
  results.push({ scenario, name, ok: !!ok, detail });
  log(`[${ok ? "PASS" : "FAIL"}] ${scenario} · ${name}${detail ? ` (${detail})` : ""}`);
};

const iso = new Iso();
const builds = resolveBuilds({ radar: values.radar, core: values.core });
log(`isolated bb: ${iso.url} (${iso.config.S}); core=${builds.core.label} radar=${builds.radar.label}`);
const setup = new Setup(iso, builds, log);

const topicsOf = bot => iso.rpc("orchestrator-mode", "topic_list", { bot, includeArchived: true }).topics;
const snapshotOf = bot => iso.rpc("orchestrator-mode", "bot_panel_snapshot", { bot }).bots.find(b => b.key === bot);
const botInfo = key => iso.json(["saelmbot", "bot", "list"])[key];

function toolCalls(threadId, afterSeq) {
  const seen = new Map();
  for (const row of iso.query("SELECT data FROM events WHERE thread_id=? AND sequence>? AND item_kind='toolCall'", threadId, afterSeq)) {
    const item = JSON.parse(row.data).item ?? {};
    if (item.id && item.tool) seen.set(item.id, item.tool);
  }
  return [...seen.values()];
}

function legacyWork(bot, coordinator, since) {
  const children = iso.query("SELECT id, origin_plugin_id AS origin FROM threads WHERE (parent_thread_id=? OR lifecycle_owner_thread_id=?) AND created_at>=?", coordinator, coordinator, since);
  const tasks = iso.coreQuery("SELECT id FROM tasks WHERE bot=? AND json_extract(ext_json,'$.createdAt')>=? AND request_key NOT LIKE 'desk:%'", bot, since);
  return { children: children.map(c => `${c.id}:${c.origin ?? "none"}`), tasks: tasks.map(t => t.id) };
}

async function rollTo(bot, key) {
  const old = bot.coordinator;
  const rolled = iso.run(["saelmbot", "rollover", "now", "--bot", key, "--force", "--json"], { allowFail: true });
  if (!rolled.ok) log(`rollover now output: ${rolled.err || rolled.out}`);
  await iso.until(`${bot.name} coordinator rollover`, () => {
    const info = botInfo(key);
    return info.current !== old && (!info.journal || info.journal.phase === "complete");
  }, 240_000, 2_000);
  bot.coordinator = botInfo(key).current;
  await iso.idle(bot.coordinator, 240_000);
  return bot.coordinator;
}

async function scenariosOneToSix() {
  const erbareeq = await Bot.register(iso, { key: "erbareeq", name: "ERBareeq Bot" });
  const store = await Bot.register(iso, { key: "store", name: "Store Bot" });

  iso.run(["saelmbot", "bot", "set", "--bot", "erbareeq", "--topics", "true"]);
  const erInfo = iso.json(["saelmbot", "bot", "list"]).erbareeq;
  const stInfo = iso.json(["saelmbot", "bot", "list"]).store;
  check("1. Setup & quick chat", "topicsEnabled set only on ERBareeq", erInfo.topicsEnabled === true && !stInfo.topicsEnabled, `erbareeq=${erInfo.topicsEnabled}, store=${stInfo.topicsEnabled}`);

  const beforeQuick = iso.lastSeq(erbareeq.coordinator, "client/turn/requested");
  await erbareeq.salem("What is the current ERP sync interval?");
  const quickTopics = iso.rpc("orchestrator-mode", "topic_list", { bot: "erbareeq", includeArchived: true }).topics;
  check("1. Setup & quick chat", "Quick chat stays in main chat with 0 topics", quickTopics.length === 0 && iso.lastSeq(erbareeq.coordinator, "client/turn/requested") > beforeQuick, `topics=${quickTopics.length}`);

  const mainTurnsBeforeTopics = iso.messages(erbareeq.coordinator).filter(m => m.from !== "bot").length;
  const opened = iso.json(["saelmbot", "topics", "open", "--bot", "erbareeq", "--title", "Fix return 5454 sync", "--task", "Investigate return 5454 and fix the sync bug", "--complexity", "Multi-step backend bug fix"]);
  const taskTopic = opened.topic;
  await iso.idle(taskTopic.threadId, 30_000);
  const spawnedThread = iso.thread(taskTopic.threadId);
  check("1. Setup & quick chat", "Topic thread spawns visible and decoupled from coordinator archive", spawnedThread.visibility === "visible" && spawnedThread.parentThreadId === null && spawnedThread.lifecycleOwnerThreadId === null, `id=${taskTopic.threadId}, vis=${spawnedThread.visibility}`);

  iso.json(["saelmbot", "topics", "update", taskTopic.threadId, "--status", "Running return-sync tests"]);
  let snap = iso.rpc("orchestrator-mode", "bot_panel_snapshot", { bot: "erbareeq" });
  let erSnap = snap.bots.find(b => b.key === "erbareeq");
  check("2. Direct topic lifecycle", "bot_panel_snapshot exposes topicsEnabled and active topic", erSnap.topicsEnabled === true && erSnap.topics.some(t => t.threadId === taskTopic.threadId && t.state === "active" && t.statusLine === "Running return-sync tests"), `topics=${erSnap.topics.length}`);

  const wakeFuture = new Date(Date.now() + 3600_000).toISOString();
  iso.json(["saelmbot", "topics", "wait", taskTopic.threadId, "--reason", "Waiting on Sherif confirmation", "--wake-at", wakeFuture]);
  let row = iso.rpc("orchestrator-mode", "topic_list", { bot: "erbareeq" }).topics.find(t => t.threadId === taskTopic.threadId);
  check("2. Direct topic lifecycle", "topic_wait moves topic to waiting with reason", row?.state === "waiting" && row.waitReason === "Waiting on Sherif confirmation", `state=${row?.state}`);

  const beforeTopicReply = iso.lastSeq(taskTopic.threadId, "client/turn/requested");
  iso.run(["thread", "tell", taskTopic.threadId, "--mode", "auto", "Sherif confirmed, go ahead and deploy"]);
  await iso.until("Salem reply in topic", () => iso.requested(taskTopic.threadId, beforeTopicReply, "Sherif confirmed"));
  await iso.idle(taskTopic.threadId, 30_000);
  row = iso.rpc("orchestrator-mode", "topic_list", { bot: "erbareeq" }).topics.find(t => t.threadId === taskTopic.threadId);
  const reopened = row?.waitReason !== "Waiting on Sherif confirmation" && (row?.state === "active" && row.waitReason === null || row?.state === "waiting" && row.statusLine === STOPPED_LINE);
  check("2. Direct topic lifecycle", "Salem replying directly in topic transitions it back to active", reopened, `state=${row?.state}, status=${row?.statusLine}`);

  const beforeDone = iso.lastSeq(erbareeq.coordinator, "client/turn/requested");
  iso.json(["saelmbot", "topics", "done", taskTopic.threadId, "--summary", "Deployed return 5454 fix and verified sync"]);
  const reported = await iso.until("topic report in the bot chat", () => iso.requested(erbareeq.coordinator, beforeDone, "Fix return 5454 sync · topic finished"), 45_000).catch(() => 0);
  await sleep(1500);
  row = iso.rpc("orchestrator-mode", "topic_list", { bot: "erbareeq" }).topics.find(t => t.threadId === taskTopic.threadId);
  const doneNotes = iso.messages(erbareeq.coordinator, beforeDone).filter(m => m.from !== "bot");
  const holds = iso.coreQuery("SELECT COUNT(*) AS n FROM task_completion_decisions WHERE thread_id=?", taskTopic.threadId)[0]?.n ?? 0;
  check("2. Direct topic lifecycle", "topic_done settles at once with 0 completion holds and exactly one topic report to the bot", row?.state === "done" && holds === 0 && !!reported && doneNotes.length === 1 && doneNotes[0].hidden,
    `state=${row?.state}, holds=${holds}, notes=${doneNotes.length}, label="${doneNotes[0]?.text ?? ""}"`);

  const mainTurnsBeforeAuto = iso.messages(erbareeq.coordinator).filter(m => m.from !== "bot").length;
  iso.rpc("saelmbot-automations", "harness_automation_notice", {
    bot: "erbareeq",
    projectId: erbareeq.project,
    automationId: "auto_sync_gate",
    automationName: "ERBareeq sync gate",
    key: "sync-alert-1",
    text: "Sync lag crossed 20 minutes on erbareeq-prod.",
    result: { version: 1, kind: "failure", summary: "Sync lag crossed 20 minutes", action: null, attention: "important" },
  });
  await sleep(1500);
  const afterFirstAlert = iso.rpc("orchestrator-mode", "topic_list", { bot: "erbareeq" }).topics.filter(t => t.automationId === "auto_sync_gate");
  const alertTopic = afterFirstAlert[0];
  if (alertTopic) await iso.idle(alertTopic.threadId, 30_000);
  const alertNeeds = iso.needs().filter(n => n.bot === "erbareeq" && n.source?.automationId === "auto_sync_gate");
  const mainTurnsAfterAlert1 = iso.messages(erbareeq.coordinator).filter(m => m.from !== "bot").length;
  check("3. Automations", "Important automation alert opens 1 alert topic with 0 main-chat turns", afterFirstAlert.length === 1 && alertTopic?.kind === "alert" && mainTurnsAfterAlert1 === mainTurnsBeforeAuto, `alertTopics=${afterFirstAlert.length}, mainDelta=${mainTurnsAfterAlert1 - mainTurnsBeforeAuto}`);
  check("3. Automations", "Automation Needs item targets the alert topic, not main chat", alertNeeds.length === 0 || alertNeeds.every(n => n.source?.threadId === alertTopic?.threadId), `needs=${alertNeeds.length}, target=${alertNeeds[0]?.source?.threadId ?? "none"}`);

  iso.rpc("saelmbot-automations", "harness_automation_notice", {
    bot: "erbareeq",
    projectId: erbareeq.project,
    automationId: "auto_sync_gate",
    automationName: "ERBareeq sync gate",
    key: "sync-alert-2",
    text: "Sync lag still above 20 minutes on erbareeq-prod.",
    result: { version: 1, kind: "failure", summary: "Sync lag still above 20 minutes", action: null, attention: "important" },
  });
  await sleep(1500);
  if (alertTopic) await iso.idle(alertTopic.threadId, 30_000);
  const afterSecondAlert = iso.rpc("orchestrator-mode", "topic_list", { bot: "erbareeq" }).topics.filter(t => t.automationId === "auto_sync_gate");
  check("3. Automations", "Repeat alert from same automation reuses existing alert topic", afterSecondAlert.length === 1 && afterSecondAlert[0].threadId === alertTopic?.threadId, `count=${afterSecondAlert.length}`);

  iso.rpc("saelmbot-automations", "harness_automation_notice", {
    bot: "erbareeq",
    projectId: erbareeq.project,
    automationId: "auto_backup_check",
    automationName: "Offsite backup freshness",
    key: "backup-handoff-1",
    handoff: true,
    text: "Backup upload stalled after 2 retries; needs manual check.",
  });
  await sleep(1500);
  const repairTopics = iso.rpc("orchestrator-mode", "topic_list", { bot: "erbareeq" }).topics.filter(t => t.kind === "repair");
  if (repairTopics[0]) await iso.idle(repairTopics[0].threadId, 30_000);
  const mainTurnsAfterAuto = iso.messages(erbareeq.coordinator).filter(m => m.from !== "bot").length;
  check("3. Automations", "Repair handoff opens repair topic with 0 main-chat turns", repairTopics.length === 1 && mainTurnsAfterAuto === mainTurnsBeforeAuto, `repairTopics=${repairTopics.length}, mainDelta=${mainTurnsAfterAuto - mainTurnsBeforeAuto}`);

  const beforeDigest = iso.lastSeq(erbareeq.coordinator, "client/turn/requested");
  iso.rpc("saelmbot-automations", "harness_automation_notice", {
    bot: "erbareeq",
    projectId: erbareeq.project,
    automationId: "auto_discord_digest",
    automationName: "Discord digest",
    key: "digest-1",
    text: "Discord digest: DroidDeck 0.8.0 shipped; one MT7925 Wi-Fi stall reported on 4.6.",
    result: { version: 1, kind: "finding", summary: "Discord digest: DroidDeck 0.8.0 shipped; one MT7925 Wi-Fi stall reported on 4.6.", action: null, attention: "important" },
  });
  const digestSeq = await iso.until("the digest reaching the bot chat", () => iso.query("SELECT sequence FROM events WHERE thread_id=? AND sequence>? AND type='client/turn/requested' AND data LIKE '%DroidDeck 0.8.0%' LIMIT 1", erbareeq.coordinator, beforeDigest)[0]?.sequence, 45_000).catch(() => 0);
  const digestTopics = topicsOf("erbareeq").filter(t => t.automationId === "auto_discord_digest");
  check("3. Automations", "An important report that only informs, like a digest, reaches the bot chat and opens no topic", !!digestSeq && digestTopics.length === 0, `inChat=${digestSeq ? "yes" : "no"}, topics=${digestTopics.length}`);
  await iso.idle(erbareeq.coordinator, 30_000).catch(() => null);

  const mainTurnsBeforeDesk = iso.messages(erbareeq.coordinator).filter(m => m.from !== "bot").length;
  const desk = await erbareeq.desk({ desk: "bricks", key: "ticket-901", title: "Return 5461 repair", prompt: "Customer asks whether return 5461 goes to repair" });
  erbareeq.deskAsk(desk.threadId, { question: "Send return 5461 to repair?", choices: ["Yes, repair", "Keep in stock"], recommend: "Yes, repair" });
  await sleep(1200);
  const deskTopic = iso.rpc("orchestrator-mode", "topic_list", { bot: "erbareeq" }).topics.find(t => t.threadId === desk.threadId);
  const mainTurnsAfterDesk = iso.messages(erbareeq.coordinator).filter(m => m.from !== "bot").length;
  check("4. Desks", "Desk mirrors into bot_topics as desk kind (needs_you) with 0 main-chat turns", deskTopic?.kind === "desk" && deskTopic?.state === "needs_you" && mainTurnsAfterDesk === mainTurnsBeforeDesk, `kind=${deskTopic?.kind}, state=${deskTopic?.state}, mainDelta=${mainTurnsAfterDesk - mainTurnsBeforeDesk}`);

  const driver = await Driver.open(iso, values.view, join(out, "shots"), log);
  try {
    await driver.sidebar("erbareeq");
    await sleep(1500);
    await driver.shot("01-erbareeq-topics-inline");
    const renderedTopics = await driver.page.locator('.bot-topics .bot-topic').count();
    check("2. Direct topic lifecycle", "Live Radar sidebar renders ERBareeq topics inline", renderedTopics >= 4, `rendered=${renderedTopics}`);

    const archiveBtn = driver.page.locator(`.bot-topic[data-state="done"] button.bot-topic-archive`).first();
    await driver.press(archiveBtn);
    await iso.until("topic archived via Radar button", () => iso.rpc("orchestrator-mode", "topic_list", { bot: "erbareeq", includeArchived: true }).topics.find(t => t.threadId === taskTopic.threadId)?.state === "archived", 15_000);
    await sleep(1200);
    await driver.shot("02-after-archive");
    const historyBtn = driver.page.locator('.bot-topics-history').first();
    await driver.press(historyBtn);
    await sleep(1000);
    await driver.shot("03-history-open");
    const reopenBtn = driver.page.locator('.bot-topic-reopen').first();
    await driver.press(reopenBtn);
    await iso.until("topic reopened via Radar button", () => iso.rpc("orchestrator-mode", "topic_list", { bot: "erbareeq" }).topics.find(t => t.threadId === taskTopic.threadId)?.state === "active", 15_000);
    await sleep(1000);
    await driver.shot("04-after-reopen");
    check("2. Direct topic lifecycle", "Radar Archive -> History -> Reopen round-trip works live with 0 page errors", driver.errors.length === 0, `pageErrors=${driver.errors.length}`);

    const archivedRow = driver.page.locator(`.bot-topics-archive [data-rove="archived:${taskTopic.threadId}"]`);
    const openRow = driver.page.locator(`.bot-topics-list [data-rove="topic:${taskTopic.threadId}"]`);
    iso.json(["saelmbot", "topics", "done", taskTopic.threadId, "--summary", "Deployed the return 5454 fix again"]);
    iso.json(["saelmbot", "topics", "archive", taskTopic.threadId]);
    const listedArchived = await archivedRow.waitFor({ state: "attached", timeout: 90_000 }).then(() => true, () => false);
    const beforeWrite = iso.lastSeq(taskTopic.threadId, "client/turn/requested");
    iso.run(["thread", "tell", taskTopic.threadId, "--mode", "auto", "The link opens something else"]);
    await iso.until("Salem's message reopens the archived topic", () => ["active", "waiting"].includes(iso.rpc("orchestrator-mode", "topic_list", { bot: "erbareeq" }).topics.find(t => t.threadId === taskTopic.threadId)?.state), 15_000);
    const reopenedOnce = await openRow.waitFor({ state: "attached", timeout: 15_000 }).then(() => true, () => false)
      && await archivedRow.waitFor({ state: "detached", timeout: 15_000 }).then(() => true, () => false);
    await driver.shot("04b-reopened-by-message");
    check("2. Direct topic lifecycle", "With History open, a topic archived elsewhere joins History, and Salem writing in it moves it back to the open list only", listedArchived && reopenedOnce && iso.requested(taskTopic.threadId, beforeWrite, "The link opens something else"),
      `listedArchived=${listedArchived}, reopenedOnce=${reopenedOnce}, open=${await openRow.count()}, history=${await archivedRow.count()}`);
    await iso.idle(taskTopic.threadId, 30_000);

    const deskRowBtn = driver.page.locator(`.bot-topic[data-kind="desk"] button.bot-topic-open`).first();
    await driver.press(deskRowBtn);
    await sleep(1200);
    const deskLoc = driver.location();
    check("4. Desks", "Clicking desk topic in Radar opens Desks route", !!deskLoc.desks || deskLoc.path.includes(desk.threadId), `path=${deskLoc.path}`);
  } finally {
    await driver.close();
  }

  erbareeq.deskClearAsk(desk.threadId);
  erbareeq.deskStatus(desk.threadId, "done");
  await sleep(800);

  const oldCoordinator = erbareeq.coordinator;
  const openBeforeRollover = iso.rpc("orchestrator-mode", "topic_list", { bot: "erbareeq" }).topics.filter(t => t.kind !== "desk").map(t => t.threadId);
  const rolled = iso.run(["saelmbot", "rollover", "now", "--bot", "erbareeq", "--force", "--json"], { allowFail: true });
  if (!rolled.ok) log(`rollover now output: ${rolled.err || rolled.out}`);
  await iso.until("ERBareeq coordinator rollover completes", () => {
    const info = iso.json(["saelmbot", "bot", "list"]).erbareeq;
    return info.current !== oldCoordinator && (!info.journal || info.journal.phase === "complete");
  }, 90_000, 1_500);
  const newInfo = iso.json(["saelmbot", "bot", "list"]).erbareeq;
  erbareeq.coordinator = newInfo.current;
  await iso.idle(erbareeq.coordinator, 30_000);
  await sleep(1500);
  const surviving = openBeforeRollover.map(id => ({ id, archivedAt: iso.thread(id).archivedAt, vis: iso.thread(id).visibility }));
  const allSurvived = surviving.every(t => t.archivedAt === null && t.vis === "visible");
  const openAfterRollover = iso.rpc("orchestrator-mode", "topic_list", { bot: "erbareeq" }).topics.map(t => t.threadId);
  const postRolloverOpened = iso.json(["saelmbot", "topics", "open", "--bot", "erbareeq", "--title", "Post-rollover check", "--task", "Verify topics work after coordinator rollover", "--complexity", "Simple post-rollover check"]);
  await iso.idle(postRolloverOpened.topic.threadId, 30_000);
  check("5. Coordinator rollover", "Rollover switches coordinator, keeps topicsEnabled, and preserves all open topics unarchived", newInfo.current !== oldCoordinator && newInfo.topicsEnabled === true && allSurvived && openBeforeRollover.every(id => openAfterRollover.includes(id)) && !!postRolloverOpened.topic.threadId, `old=${oldCoordinator}, new=${newInfo.current}, survived=${surviving.length}`);

  const beforeCrossMain = iso.messages(erbareeq.coordinator).filter(m => m.from !== "bot").length;
  iso.run(["thread", "tell", taskTopic.threadId, "--mode", "auto", "Store Bot answer: Shopify stock feed is healthy"], { thread: store.coordinator });
  await iso.until("Cross-bot reply reaches ERBareeq topic", () => iso.messages(taskTopic.threadId).some(m => m.text.includes("Shopify stock feed is healthy")), 30_000);
  await iso.idle(taskTopic.threadId, 30_000);
  const afterCrossTopicMain = iso.messages(erbareeq.coordinator).filter(m => m.from !== "bot").length;
  check("6. Cross-bot & isolation", "Cross-bot reply to ERBareeq topic stays in topic with 0 main-chat turns", afterCrossTopicMain === beforeCrossMain, `mainDelta=${afterCrossTopicMain - beforeCrossMain}`);

  iso.run(["thread", "tell", erbareeq.coordinator, "--mode", "auto", "Store Bot ping: check wholesale stock"], { thread: store.coordinator });
  await iso.until("Cross-bot message reaches ERBareeq main chat", () => iso.messages(erbareeq.coordinator).some(m => m.text.includes("check wholesale stock")), 30_000);
  await iso.idle(erbareeq.coordinator, 30_000);
  const stSnap = iso.rpc("orchestrator-mode", "bot_panel_snapshot", { bot: "store" }).bots.find(b => b.key === "store");
  check("6. Cross-bot & isolation", "Cross-bot message reaches new coordinator and non-topic Store Bot stays isolated", !stSnap.topicsEnabled && (stSnap.topics?.length ?? 0) === 0, `storeTopicsEnabled=${stSnap.topicsEnabled}`);

  const preRolloverTurns = iso.messages(oldCoordinator).filter(m => m.from !== "bot");
  const unexpectedTurns = preRolloverTurns.slice(mainTurnsBeforeTopics).filter(m => !(m.seq === digestSeq || m.text.includes("topic finished") || m.text.includes("Writing a handover note")));
  check("1. Setup & quick chat", "Pre-rollover main chat stayed clean (only quick chat, finished-topic reports, the digest and the rollover handoff)", unexpectedTurns.length === 0, `before=${mainTurnsBeforeTopics}, added=${preRolloverTurns.length - mainTurnsBeforeTopics}, unexpected=${unexpectedTurns.map(m => m.seq).join(",") || "none"}`);
}

async function realCoordinatorDelegates() {
  const S = "7. Real coordinator delegates";
  if (!pooled) {
    check(S, "A real Claude coordinator can run", false, "no parent pool: run from a bb thread that Account Pooler routes (BB_ACCOUNT_POOL_PARENT_URL and _TOKEN)");
    return;
  }
  const real = await Bot.register(iso, { key: "realbot", name: "Real Bot" });
  iso.run(["saelmbot", "bot", "set", "--bot", "realbot", "--topics", "on", "--provider", "claude-code", "--model", REAL_MODEL]);
  await rollTo(real, "realbot");
  const info = botInfo("realbot");
  const coordinator = iso.thread(real.coordinator);
  const ready = iso.messages(real.coordinator).filter(m => m.from === "bot").map(m => m.text).join(" ");
  check(S, `Coordinator is a real ${REAL_MODEL} on claude-code with topics on`, coordinator.providerId === "claude-code" && info.model === REAL_MODEL && info.topicsEnabled === true && ready.length > 0,
    `provider=${coordinator.providerId}, model=${info.model}, topics=${info.topicsEnabled}, first reply "${ready.slice(0, 60)}"`);

  const since = Date.now();
  const afterSeq = iso.lastSeq(real.coordinator);
  const ask = "Find why invoice 54980 did not sync to the ERP, fix it and prove it: check the sync log for that invoice, find the failing field, patch the mapping, re-run the sync and show the invoice arrived.";
  iso.run(["thread", "tell", real.coordinator, "--mode", "auto", ask]);
  const started = Date.now();
  const opened = await iso.until("open_topic from the real coordinator", () => topicsOf("realbot").find(t => t.originThreadId === real.coordinator && (t.kind === "task" || t.kind === "repair")), REAL_DEADLINE_MS, 2_000).catch(() => null);
  const seconds = Math.round((Date.now() - started) / 1000);
  check(S, "The real coordinator calls open_topic within 3 minutes", !!opened, opened ? `${opened.kind} topic ${opened.threadId} "${opened.title}" after ${seconds} s` : `no topic after ${seconds} s`);
  await iso.idle(real.coordinator, REAL_DEADLINE_MS).catch(error => log(`Real Bot coordinator still busy: ${error.message}`));
  const tools = toolCalls(real.coordinator, afterSeq);
  const legacy = legacyWork("realbot", real.coordinator, since);
  const banned = tools.filter(tool => tool === "task_start" || tool === "auto_effort_spawn");
  check(S, "No task_start, no auto_effort_spawn and no legacy worker or task", tools.includes("open_topic") && !banned.length && !legacy.children.length && !legacy.tasks.length,
    `tools=${tools.join(",") || "none"}, children=${legacy.children.join(",") || "none"}, tasks=${legacy.tasks.length}`);
  if (!opened) return;

  await iso.idle(opened.threadId, 60_000).catch(error => log(`Real Bot topic still busy: ${error.message}`));
  const beforeReport = iso.lastSeq(real.coordinator, "client/turn/requested");
  const topicCount = topicsOf("realbot").length;
  iso.json(["saelmbot", "topics", "done", opened.threadId, "--summary", "Invoice 54980 synced after fixing the tax-code mapping; ERP shows it"]);
  const noteSeq = await iso.until("the finished topic's report reaching the real coordinator", () => iso.requested(real.coordinator, beforeReport, "· topic finished"), 60_000, 1_000).catch(() => 0);
  await iso.idle(real.coordinator, REAL_DEADLINE_MS).catch(error => log(`Real Bot coordinator still busy after the report: ${error.message}`));
  const replies = iso.messages(real.coordinator, noteSeq).filter(m => m.from === "bot" && m.text.trim());
  const report = replies.map(m => m.text).join("\n");
  const quiet = /^Nothing new/i.test(report.trim());
  check(S, "When the topic finishes, the real coordinator writes Salem its own report in its chat", !!noteSeq && !!report && !quiet && /54980/.test(report) && report.includes(opened.threadId),
    `note=${noteSeq ? "yes" : "no"}, reply="${report.replace(/\s+/g, " ").slice(0, 160)}"`);
  const later = toolCalls(real.coordinator, noteSeq);
  check(S, "Reporting the finished topic starts no new topic or worker", topicsOf("realbot").length === topicCount && !later.some(tool => ["open_topic", "task_start", "auto_effort_spawn"].includes(tool)),
    `topics=${topicsOf("realbot").length - topicCount} new, tools=${later.join(",") || "none"}`);
}

async function deskBackfill() {
  const S = "8. Desk backfill on switch";
  const desky = await Bot.register(iso, { key: "desky", name: "Desk Bot" });
  const desk = await desky.desk({ desk: "bricks", key: "ticket-77", title: "Warranty reset 77", prompt: "Customer asks for a warranty reset on ticket 77" });
  const row = () => iso.bot("desky")?.desks.find(d => d.threadId === desk.threadId);
  if (row()?.status !== "working") desky.deskStatus(desk.threadId, "working");
  const before = row();
  check(S, "The bot has an open working desk with a thread before the switch", before?.status === "working" && !!before.threadId && !botInfo("desky").topicsEnabled, `status=${before?.status}, thread=${before?.threadId}`);
  const switched = Date.now();
  iso.run(["saelmbot", "bot", "set", "--bot", "desky", "--topics", "on"]);
  const mirrored = await iso.until("desk topic after the switch", () => topicsOf("desky").find(t => t.threadId === desk.threadId), 5_000, 250).catch(() => null);
  check(S, "The desk shows as a kind desk topic at once", mirrored?.kind === "desk" && mirrored.state === "active",
    mirrored ? `kind=${mirrored.kind}, state=${mirrored.state}, desk=${mirrored.deskId}, after ${Date.now() - switched} ms` : "no topic within 5 s");
}

async function silentStop() {
  const S = "9. Silent stop";
  const quiet = await Bot.register(iso, { key: "quietbot", name: "Quiet Bot" });
  iso.run(["saelmbot", "bot", "set", "--bot", "quietbot", "--topics", "on"]);
  const opened = iso.json(["saelmbot", "topics", "open", "--bot", "quietbot", "--title", "Check stock feed", "--task", "Check the stock feed and report", "--complexity", "Simple check"]).topic;
  await iso.idle(opened.threadId, 60_000);
  const calls = toolCalls(opened.threadId, 0).filter(tool => tool.startsWith("topic_"));
  const row = await iso.until("the topic to settle after its worker stopped", () => {
    const found = topicsOf("quietbot").find(t => t.threadId === opened.threadId);
    return found?.state === "waiting" ? found : false;
  }, 30_000, 1_000).catch(() => topicsOf("quietbot").find(t => t.threadId === opened.threadId));
  check(S, "A worker turn that ends with no topic_update, topic_wait or topic_done leaves the topic waiting", calls.length === 0 && row?.state === "waiting" && row.statusLine === STOPPED_LINE,
    `topicCalls=${calls.length}, state=${row?.state}, status=${row?.statusLine}`);

  await iso.idle(opened.threadId, 60_000);
  iso.json(["saelmbot", "topics", "done", opened.threadId, "--summary", "Stock feed checked: healthy"]);
  const finish = () => iso.coreQuery("SELECT done_at AS doneAt, reported_at AS reportedAt FROM bot_topics WHERE thread_id=?", opened.threadId)[0];
  const first = await iso.until("the first finish reported", () => { const f = finish(); return f?.doneAt && f.reportedAt === f.doneAt ? f : false; }, 60_000, 1_000).catch(() => finish());
  const beforeReply = iso.lastSeq(opened.threadId, "client/turn/requested");
  iso.run(["thread", "tell", opened.threadId, "--mode", "auto", "Did it include the wholesale feed?"]);
  await iso.until("Salem's reply reaching the topic", () => iso.requested(opened.threadId, beforeReply, "wholesale feed"), 15_000);
  await iso.idle(opened.threadId, 60_000);
  const back = await iso.until("the topic back to done", () => {
    const found = topicsOf("quietbot").find(t => t.threadId === opened.threadId);
    return found?.state === "done" ? found : false;
  }, 30_000, 1_000).catch(() => topicsOf("quietbot").find(t => t.threadId === opened.threadId));
  const after = finish();
  const nudges = iso.messages(opened.threadId, beforeReply).filter(m => m.from !== "bot" && m.text.includes("Status for Radar")).length;
  check(S, "An answer to Salem's reply on a done topic that sets no status puts it back to done with its summary, asks the worker nothing and reports nothing new",
    back?.state === "done" && back.statusLine === "Stock feed checked: healthy" && nudges === 0 && !!first?.doneAt && after?.doneAt === first.doneAt && after.reportedAt === first.doneAt,
    `state=${back?.state}, status=${back?.statusLine}, nudges=${nudges}, doneAt=${first?.doneAt}->${after?.doneAt}, reportedAt=${after?.reportedAt}`);
}

async function rollback() {
  const S = "10. Rollback keeps open topics";
  const roll = await Bot.register(iso, { key: "rollbot", name: "Rollback Bot" });
  iso.run(["saelmbot", "bot", "set", "--bot", "rollbot", "--topics", "on"]);
  const opened = iso.json(["saelmbot", "topics", "open", "--bot", "rollbot", "--title", "Rollback probe", "--task", "Hold this open across a rollback", "--complexity", "Simple"]).topic;
  await iso.idle(opened.threadId, 60_000);
  iso.json(["saelmbot", "topics", "update", opened.threadId, "--status", "Still open"]);
  iso.run(["saelmbot", "bot", "set", "--bot", "rollbot", "--topics", "off"]);
  const snap = snapshotOf("rollbot");
  const listed = (snap?.topics ?? []).some(t => t.threadId === opened.threadId);
  check(S, "With the flag off, core still returns the open topic for the bot", !botInfo("rollbot").topicsEnabled && listed, `topicsEnabled=${snap?.topicsEnabled}, topics=${snap?.topics?.length ?? "none"}`);
  const driver = await Driver.open(iso, values.view, join(out, "shots"), log);
  try {
    await driver.sidebar("rollbot");
    const row = driver.page.locator(`.bot-topic-open[data-rove="topic:${opened.threadId}"]`);
    const shown = await row.waitFor({ state: "attached", timeout: 15_000 }).then(() => true, () => false);
    await driver.shot("10-rollback-topics");
    check(S, "Radar still lists that topic under the bot", shown && driver.errors.length === 0, `shown=${shown}, pageErrors=${driver.errors.length}`);
  } finally {
    await driver.close();
  }
}

const RUNS = [
  { scenarios: [1, 2, 3, 4, 5, 6], run: scenariosOneToSix },
  { scenarios: [8], run: deskBackfill },
  { scenarios: [9], run: silentStop },
  { scenarios: [10], run: rollback },
  { scenarios: [7], run: realCoordinatorDelegates },
];

const lock = await holdRunLock({ port: Number(iso.config.LOCK_PORT), file: join(iso.config.S, "run-lock"), holder: `topics-check pid ${process.pid} started ${new Date().toISOString().slice(11, 19)}, out ${out}`, log });
try {
  log(`scenarios ${[...wanted].sort((a, b) => a - b).join(",")}${wanted.has(7) ? pooled ? `; scenario 7 runs a real ${REAL_MODEL} through the parent pool` : "; scenario 7 has no parent pool" : ""}`);
  await setup.fresh(0);
  for (const entry of RUNS.filter(entry => entry.scenarios.some(n => wanted.has(n)))) {
    try {
      await entry.run();
    } catch (error) {
      check(entry.scenarios.join("-"), "Harness execution error", false, String(error?.stack || error).slice(0, 600));
    }
  }
} catch (error) {
  check("fatal", "Harness execution error", false, String(error?.stack || error).slice(0, 600));
} finally {
  if (values.keep) log(`--keep: the isolated bb stays up at ${iso.url}; stop it with PANEL_ISO=${iso.config.S} ./stop.sh`);
  else try { setup.stop(); } catch {}
  lock.close();
  const passed = results.filter(r => r.ok).length;
  const failed = results.filter(r => !r.ok).length;
  const report = { passed, failed, total: results.length, results };
  writeFileSync(join(out, "topics-results.json"), JSON.stringify(report, null, 2));
  writeFileSync(join(out, "run.log"), lines.join("\n"));
  log(`DONE: ${passed}/${results.length} passed, ${failed} failed -> ${join(out, "topics-results.json")}`);
  process.exitCode = failed > 0 ? 1 : 0;
}
