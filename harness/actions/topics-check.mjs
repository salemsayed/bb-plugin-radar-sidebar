import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { Iso, sleep } from "./lib/bb.mjs";
import { Bot } from "./lib/seed.mjs";
import { Setup, resolveBuilds } from "./lib/setup.mjs";
import { Driver } from "./lib/panel.mjs";

const { values } = parseArgs({
  options: {
    core: { type: "string" },
    radar: { type: "string" },
    out: { type: "string", default: "results/topics" },
    view: { type: "string", default: "desktop" },
  },
});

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

async function run() {
  await setup.fresh(0);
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
  check("2. Direct topic lifecycle", "Salem replying directly in topic transitions it back to active", row?.state === "active" && row.waitReason === null, `state=${row?.state}`);

  const mainTurnsBeforeDone = iso.messages(erbareeq.coordinator).filter(m => m.from !== "bot").length;
  iso.json(["saelmbot", "topics", "done", taskTopic.threadId, "--summary", "Deployed return 5454 fix and verified sync"]);
  await sleep(1500);
  row = iso.rpc("orchestrator-mode", "topic_list", { bot: "erbareeq" }).topics.find(t => t.threadId === taskTopic.threadId);
  const mainTurnsAfterDone = iso.messages(erbareeq.coordinator).filter(m => m.from !== "bot").length;
  const holds = iso.coreQuery("SELECT COUNT(*) AS n FROM task_completion_decisions WHERE thread_id=?", taskTopic.threadId)[0]?.n ?? 0;
  check("2. Direct topic lifecycle", "topic_done settles immediately with 0 completion holds and 0 main-chat receipts", row?.state === "done" && holds === 0 && mainTurnsAfterDone === mainTurnsBeforeDone, `state=${row?.state}, holds=${holds}, mainDelta=${mainTurnsAfterDone - mainTurnsBeforeDone}`);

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

  const mainTurnsTotal = iso.messages(oldCoordinator).filter(m => m.from !== "bot").length;
  check("1. Setup & quick chat", "Pre-rollover main chat stayed clean (only quick chat + rollover handoff)", mainTurnsTotal <= mainTurnsBeforeTopics + 2, `before=${mainTurnsBeforeTopics}, total=${mainTurnsTotal}`);
}

try {
  await run();
} catch (error) {
  check("fatal", "Harness execution error", false, String(error?.stack || error).slice(0, 600));
} finally {
  try { setup.stop(); } catch {}
  const passed = results.filter(r => r.ok).length;
  const failed = results.filter(r => !r.ok).length;
  const report = { passed, failed, total: results.length, results };
  writeFileSync(join(out, "topics-results.json"), JSON.stringify(report, null, 2));
  writeFileSync(join(out, "run.log"), lines.join("\n"));
  log(`DONE: ${passed}/${results.length} passed, ${failed} failed -> ${join(out, "topics-results.json")}`);
  process.exitCode = failed > 0 ? 1 : 0;
}
