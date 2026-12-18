import assert from "node:assert/strict";

export async function checkUpdates({ page, width, show, shot, tap, button, refetch, writes, query, check }) {
  const drawer = width === 320 ? 214 : width === 390 ? 275 : 300;
  await show("quiet&surface=switched&width=" + drawer + "&settings=" + encodeURIComponent(JSON.stringify({ botsSwitch: true })));
  await page.evaluate(() => {
    const world = window.harnessWorld();
    const at = world.now;
    world.timelines = { thr_chat_chief: { rows: [
      { kind: "conversation", role: "user", initiator: "user", text: "Check my calendar" },
      { kind: "conversation", role: "assistant", text: "Checking Friday’s meetings for conflicts" },
    ] } };
    const sample = {
      bot: "store", id: "latest", thread: "thr_stock", title: "Inventory count verified", note: "Counted 12 items.",
      phase: "completed", evidence: "All 12 matched.", at: at - 10000, due: null, dependency: null, revision: 1,
    };
    const work = [
      { ...sample, id: "late", bot: "erbareeq", title: "Payroll export", phase: "waiting", at: at - 7200000, due: at - 3600000 },
      { ...sample, id: "waiting", title: "Carrier pickup", phase: "waiting", at: at - 96000, due: at + 3600000 },
      { ...sample, id: "blocked", bot: "work", title: "New office key", phase: "blocked", at: at - 3600000 },
      sample,
    ];
    const replied = {
      id: "reply", asker: "thr_reply", bot: "lab", waitsOn: "salem", kind: "question", state: "answered", answer: "Yes",
      laterUntil: null, closedAt: at - 65000, openedAt: at - 600000, body: { question: "Keep both test runs?" },
    };
    const missing = { ...replied, id: "gap", closedAt: at - 5400000, body: { question: "Book the room?" } };
    const receipt = { id: replied.id, state: "finished", thread: replied.asker, redirected: false, retries: 0 };
    const gap = { ...receipt, id: missing.id, state: "sent", unconfirmed: true };
    const old = { ...replied, id: "old", closedAt: at - 86400000, body: { question: "Previous roster?" } };
    const labChat = world.overview.bots.find(bot => bot.key === "lab")?.chat ?? "thr_chat_lab";
    const worker = world.sidebarThreads.find(row => row.displayTitle.startsWith("Draft release notes"));
    Object.assign(worker, { displayTitle: "Check the mobile release", parentThreadId: labChat, lifecycleOwnerThreadId: labChat, projectId: "proj_lab" });
    world.overview.workerRequests = [{ thread: worker.id, at: at - 240000, text: "Open since 13:36 (4m) · Poll the iOS build queue" }];
    world.sidebarThreads = [...world.sidebarThreads, {
      id: "thr_failed_worker",
      displayTitle: "Failed build check",
      parentThreadId: labChat,
      status: "idle",
      indicator: "unread-error",
      isUnread: true,
      hasPendingInteraction: false,
      isArchived: false,
      isHidden: false,
      createdAt: at - 900000,
      updatedAt: at - 600000,
      latestAttentionAt: at - 600000,
      experimental_statusChangedAt: at - 600000,
      activity: { workflows: 0, backgroundAgents: 0, backgroundCommands: 0, planMode: 0 },
    }];
    const version = ++world.overview.version;
    world.highlights = { version, work, results: [replied, missing], receipts: [receipt, gap] };
    world.board = { work, results: [replied, missing, old], receipts: [receipt, gap, { ...receipt, id: "old", state: "removed" }] };
  });
  const entries = scope => page.locator(scope + " .home-entry").evaluateAll(rows => rows.map(row => row.dataset.id));
  const updates = () => entries(".home-activity");
  const warnings = () => entries(".home-warnings");
  const expected = ["latest", "reply", "waiting"];
  await refetch();
  await page.locator(".home-warnings [data-id=thr_failed_worker]").waitFor();
  await page.locator(".home-running-toggle").waitFor();
  assert.equal(await page.locator(".home-running-count").innerText(), "3 running");
  assert.equal(await page.locator(".home-running .home-entry").count(), 0);
  assert.deepEqual(await updates(), expected);
  assert.deepEqual(await warnings(), ["thr_failed_worker", "blocked"]);
  assert.equal(await page.locator(".home-warnings h2 span").innerText(), "4");
  assert.ok(await button("Show all warnings").evaluate(node => node.scrollWidth <= node.clientWidth));
  const reads = () => page.evaluate(() => window.harnessCalls().filter(c => c.method === "working_digest").map(c => c.input.threadIds));
  assert.deepEqual(await reads(), []);
  await shot("updates");
  await tap(page.locator(".home-running-toggle"));
  assert.equal((await entries(".home-running")).length, 3);
  const chat = page.locator(".home-running [data-id=thr_chat_chief] bdi");
  await chat.filter({ hasText: "Checking Friday’s meetings for conflicts" }).waitFor();
  assert.deepEqual(await reads(), [["thr_chat_chief"]]);
  assert.ok(await chat.evaluate(node => node.scrollHeight <= node.clientHeight + 1));
  const request = page.locator(".home-running .home-request");
  await request.scrollIntoViewIfNeeded();
  assert.equal(await request.innerText(), "Open since 13:36 (4m) · Poll the iOS build queue");
  assert.ok(await request.evaluate(n => n.scrollWidth <= n.clientWidth + 1 && n.scrollHeight <= n.clientHeight + 1));
  await shot("updates-running-open");
  await page.evaluate(() => {
    const world = window.harnessWorld();
    world.sidebarThreads = world.sidebarThreads.map(row => row.id === "thr_chat_chief"
      ? { ...row, experimental_statusChangedAt: world.now + 1 } : row);
    ++world.overview.version;
  });
  await refetch();
  await chat.filter({ hasText: "Chat in progress" }).waitFor();
  await tap(page.locator(".home-running-toggle"));
  await tap(button("Show all warnings"));
  assert.deepEqual(await warnings(), ["thr_failed_worker", "blocked", "gap", "late"]);
  await tap(page.locator(".home-warnings [data-id=blocked] .home-line"));
  await page.locator(".home-warnings .home-warn-btn").first().waitFor();
  await shot("updates-warning-open");
  await tap(page.locator(".home-warnings [data-id=blocked] .home-line"));
  await tap(page.locator(".home-warnings [data-id=gap] .home-line"));
  await page.locator(".home-warnings .home-answer").waitFor();
  await tap(page.locator(".home-warnings [data-id=gap] .home-line"));
  await tap(button("View all activity"));
  await page.locator(".home-activity [data-id=old]").waitFor();
  assert.deepEqual(await warnings(), ["thr_failed_worker", "blocked", "gap", "late"]);
  assert.equal(await page.locator(".home-activity [data-risk]").count(), 0);
  const times = await page.locator(".home-activity time").evaluateAll(rows => rows.map(row => Date.parse(row.dateTime)));
  assert.deepEqual(times, [...times].sort((a, b) => b - a));
  await tap(button("Show fewer"));
  await query.fill("previous roster");
  await page.locator(".home-results [data-id=old]").waitFor();
  await query.press("Escape");
  assert.deepEqual(await updates(), expected);
  assert.deepEqual(await warnings(), ["thr_failed_worker", "blocked", "gap", "late"]);
  await tap(page.locator(".home-warnings [data-id=thr_failed_worker] .home-line"));
  await tap(page.locator(".home-warnings [data-id=thr_failed_worker] .home-warn-btn", { hasText: "Dismiss" }));
  await page.locator(".home-warnings [data-id=thr_failed_worker]").waitFor({ state: "detached" });
  await tap(page.locator(".home-warnings [data-id=late] .home-line"));
  await tap(page.locator(".home-warnings [data-id=late] .home-warn-btn", { hasText: "Clear deadline" }));
  await page.locator(".home-warnings [data-id=late]").waitFor({ state: "detached" });
  await tap(page.locator(".home-warnings [data-id=blocked] .home-line"));
  await tap(page.locator(".home-warnings [data-id=blocked] .home-warn-btn", { hasText: "Cancel job" }));
  await page.locator(".home-warnings [data-id=blocked]").waitFor({ state: "detached" });
  await tap(page.locator(".home-warnings [data-id=gap] .home-line"));
  await tap(page.locator(".home-warnings [data-id=gap] .home-warn-btn", { hasText: "Dismiss" }));
  await page.locator(".home-warnings").waitFor({ state: "detached" });
  assert.deepEqual(await updates(), ["blocked", "late", "latest"]);
  await shot("updates-cleared");
  check(width, "Running threads stay in a collapsible pill, updates stay calm, and every warning dismisses cleanly");
}
