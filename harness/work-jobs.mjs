import assert from "node:assert/strict";

export async function checkJobs({ page, width, show, shot, count, tap, button, refetch, writes, query, check }) {
  const drawer = width === 320 ? 214 : width === 390 ? 275 : 271;
  const settings = encodeURIComponent(JSON.stringify({ botsSwitch: true }));
  await show("quiet&surface=switched&width=" + drawer + "&settings=" + settings);
  await page.evaluate(() => {
    const world = window.harnessWorld();
    const owner = world.overview.bots.find(b => b.key === "store");
    const partner = world.overview.bots.find(b => b.key === "erbareeq");
    const item = {
      id: "stock", asker: owner.chat, bot: owner.key, waitsOn: "salem", kind: "question", state: "open", laterUntil: null,
      openedAt: world.now - 20000, body: { question: "Keep listed?", options: ["Keep listed", "Hide for now"], recommend: "Keep listed", why: "Three left." },
      replyWait: { handoff: "delivery", name: partner.name, revision: 1, status: "offered", excerpt: null },
    };
    owner.open = [item];
    partner.owes = [{ ...item, id: "delivery", kind: "handoff", waitsOn: partner.key, replyWait: undefined, body: { request: "Any restock?" } }];
    const job = {
      id: "report", thread: owner.chat, source: owner.chat + ":12", bot: owner.key, title: "Catalog", note: "Checking delivery",
      at: item.openedAt, phase: "waiting", revision: 3, dependency: item.id, handoffId: "delivery", due: null, evidence: null,
    };
    const earlier = { id: "prior", responder: partner.name, responderKey: partner.key, at: item.openedAt - 60000,
      thread: owner.chat, request: "Previous count?", answer: "Ten at the last audit" };
    world.board = { work: [job], results: [], receipts: [] };
    world.revisions = [{ ...job, revision: 1, note: "Counted stock", replies: [earlier] }, { ...job, revision: 2 }, job];
    world.overview.version++;
  });
  await refetch();
  await count(1);
  await button("Job history").waitFor();
  assert.equal(await page.locator("[data-id=report], [data-id=delivery]").count(), 0);
  assert.equal(await page.evaluate(() => window.harnessCalls().filter(c => c.method === "work.revisions").length), 0);
  await page.evaluate(() => { window.harnessFault = "bots.work.revisions"; });
  await tap(button("Job history"));
  await button("Retry earlier updates").waitFor();
  await page.evaluate(() => { window.harnessFault = null; });
  await tap(button("Retry earlier updates"));
  await page.getByText("Counted stock").waitFor();
  await page.getByText("Ten at the last audit").waitFor();
  const shell = page.locator(".radar-bots-list .radar-list-body");
  assert.equal(await page.locator(".harness-sidebar").evaluate(node => node.offsetWidth), drawer);
  assert.equal(await shell.evaluate(node => node.scrollWidth - node.clientWidth), 0);
  await shot("job-history");
  await page.evaluate(() => {
    const world = window.harnessWorld();
    world.overview.bots.find(b => b.key === "erbareeq").private = true;
    world.overview.bots.find(b => b.key === "store").open[0].replyWait = undefined;
    world.overview.version++;
  });
  await refetch();
  await page.getByText("Ten at the last audit").waitFor({ state: "detached" });
  assert.equal(await page.getByText("Any restock?").count(), 0);
  await tap(button("Job history"));
  await page.evaluate(() => {
    const world = window.harnessWorld();
    const partner = world.overview.bots.find(b => b.key === "erbareeq");
    partner.private = false;
    world.overview.bots.find(b => b.key === "store").open[0].replyWait =
      { handoff: "delivery", name: partner.name, revision: 1, status: "offered", excerpt: null };
    world.overview.version++;
  });
  await refetch();
  await page.waitForFunction(() => !document.querySelector("[data-id=report], [data-id=delivery]"));
  await query.fill("catalog");
  await page.locator(".home-results [data-review=stock]").waitFor();
  assert.equal(await page.locator(".home-results [data-id=report]").count(), 0);
  await query.press("Escape");
  check(width, "Linked job stays on one card, retries history on demand and drops newly private replies");

  await tap(button("Later"));
  await shot("job-schedule");
  await tap(page.getByRole("button", { name: /^When ERBareeq replies/ }));
  await button("Undo").waitFor();
  const [write] = await writes();
  assert.equal(write.input.onReply, "delivery");
  assert.equal(write.input.expected.replyRevision, 1);
  assert.ok(!("until" in write.input));
  assert.equal(await page.locator("[data-id=report], [data-id=delivery]").count(), 0);
  await tap(button("Undo"));
  await count(1);
  await page.evaluate(() => {
    const world = window.harnessWorld();
    const item = world.overview.bots.find(b => b.key === "store").open[0];
    item.replyWait = { ...item.replyWait, status: "answered", excerpt: "12 more on Monday.", revision: 4 };
    world.overview.bots.find(b => b.key === "erbareeq").owes = [];
    world.overview.version++;
  });
  await refetch();
  await page.getByText("12 more on Monday.").waitFor();
  assert.equal(await page.locator(".rw-option[data-suggested]").count(), 0);
  await tap(page.locator(".rw-why summary"));
  await page.locator(".rw-why b").filter({ hasText: "Keep listed" }).waitFor();
  await shot("job-reply");
  await tap(button("Later"));
  assert.equal(await page.getByRole("button", { name: /^When ERBareeq replies/ }).count(), 0);
  assert.deepEqual((await writes()).map(call => call.method), ["item.later", "item.reopen"]);
  check(width, "Later arms the precise reply, Undo restores it, and new information retires an earlier suggestion");
}
