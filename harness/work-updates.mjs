import assert from "node:assert/strict";

export async function checkUpdates({ page, width, show, shot, tap, button, refetch, writes, query, check }) {
  const drawer = width === 320 ? 214 : width === 390 ? 275 : 300;
  await show("quiet&surface=switched&width=" + drawer + "&settings=" + encodeURIComponent(JSON.stringify({ botsSwitch: true })));
  await page.evaluate(() => {
    const world = window.harnessWorld();
    const at = world.now;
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
    const version = ++world.overview.version;
    world.highlights = { version, work, results: [replied, missing], receipts: [receipt, gap] };
    world.board = { work, results: [replied, missing, old], receipts: [receipt, gap, { ...receipt, id: "old", state: "removed" }] };
  });
  const entries = scope => page.locator(scope + " .home-entry").evaluateAll(rows => rows.map(row => row.dataset.id));
  const updates = () => entries(".home-activity");
  const warnings = () => entries(".home-warnings");
  const expected = ["latest", "reply", "waiting"];
  await refetch();
  await page.locator(".home-warnings [data-id=blocked]").waitFor();
  assert.deepEqual(await updates(), expected);
  assert.deepEqual(await warnings(), ["blocked", "gap"]);
  assert.equal(await page.locator(".home-warnings h2 span").innerText(), "3");
  assert.ok(await button("Show all warnings").evaluate(node => node.scrollWidth <= node.clientWidth));
  await shot("updates");
  await tap(button("Show all warnings"));
  assert.deepEqual(await warnings(), ["blocked", "gap", "late"]);
  await tap(page.locator(".home-warnings [data-id=gap] .home-line"));
  await page.locator(".home-warnings .home-answer").waitFor();
  await tap(page.locator(".home-warnings [data-id=gap] .home-line"));
  await tap(button("View all activity"));
  await page.locator(".home-activity [data-id=old]").waitFor();
  assert.deepEqual(await warnings(), ["blocked", "gap", "late"]);
  assert.equal(await page.locator(".home-activity [data-risk]").count(), 0);
  const times = await page.locator(".home-activity time").evaluateAll(rows => rows.map(row => Date.parse(row.dateTime)));
  assert.deepEqual(times, [...times].sort((a, b) => b - a));
  await tap(button("Show fewer"));
  await query.fill("previous roster");
  await page.locator(".home-results [data-id=old]").waitFor();
  await query.press("Escape");
  assert.deepEqual(await updates(), expected);
  assert.deepEqual(await warnings(), ["blocked", "gap", "late"]);
  await page.evaluate(() => {
    const world = window.harnessWorld();
    const board = world.highlights;
    board.version = ++world.overview.version;
    board.receipts[1] = { ...board.receipts[0], id: "gap" };
    board.work[0] = { ...board.work[0], phase: "completed", at: world.now - 2000 };
    board.work[2] = { ...board.work[2], phase: "active", at: world.now - 5000 };
  });
  await refetch();
  await page.locator(".home-warnings").waitFor({ state: "detached" });
  assert.deepEqual(await updates(), ["late", "blocked", "latest"]);
  assert.equal((await writes()).length, 0);
  await shot("updates-cleared");
  check(width, "Updates follow event time across bots, warnings survive history and search, and resolved warnings clear on refresh");
}
