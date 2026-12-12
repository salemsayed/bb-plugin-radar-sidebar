import assert from "node:assert/strict";

export async function checkHistory({ page, width, show, shot, count, tap, button, refetch, writes, query, check }) {
  await show("needs&surface=switched&settings=" + encodeURIComponent(JSON.stringify({ botsSwitch: true })));
  await page.evaluate(() => {
    const world = window.harnessWorld();
    const question = world.overview.bots.find(b => b.key === "erbareeq").open[0];
    const results = Array.from({ length: 14 }, (_, index) => ({
      ...question, id: "past-" + index, answer: "Thursday", body: { question: "Delivery window " + index + "?" },
      state: "answered", closedAt: world.now - 1000 * (index + 1),
    }));
    const receipts = results.map(row => ({ id: row.id, state: "finished", thread: row.asker, redirected: false, retries: 0 }));
    world.board = { work: [], results, receipts };
    world.reply = { thread: question.asker, seq: 301, kind: "reply", excerpt: "The carrier has confirmed delivery. It is scheduled for Thursday morning." };
    world.overview.version++;
    document.querySelector(".radar-bots-list .radar-list-body").style.maxHeight = "440px";
  });
  await refetch();
  await query.fill("delivery window");
  const entry = page.locator('.home-results [data-id="past-9"]');
  await entry.waitFor();
  await entry.evaluate(row => row.scrollIntoView({ block: "end" }));
  await tap(entry.locator(".home-line"));
  await entry.locator(".home-excerpt").waitFor();
  await page.waitForFunction(() => {
    const row = document.querySelector(".home-results [data-open]");
    const top = document.querySelector(".home-search").getBoundingClientRect().bottom;
    const bottom = row.closest(".radar-list-body").getBoundingClientRect().bottom;
    const box = row.getBoundingClientRect();
    return box.top >= top - 1 && box.bottom <= bottom + 1;
  });
  await shot("revealed");
  check(width, "Opening a decision at the bottom reveals the reply and link");
  await page.evaluate(() => {
    const world = window.harnessWorld();
    const older = world.board.results.find(r => r.id === "past-11");
    older.body.question = "Can we move Thursday’s delivery window to the afternoon? The carrier can arrive at either 2 or 4. We need a time that works for both warehouse teams. The details are in @thread:thr_times#msg=12.";
    older.answer = "Take the 2 pm slot and keep the west entrance open until both vans have unloaded. Check with the afternoon team before confirming the booking.";
    world.reply.excerpt = "Both teams confirmed 2 pm on Thursday. The carrier will send two vans, each with a separate delivery note. I added both references to the booking and shared the dock number with dispatch. The first team will meet the driver at the gate and the second will confirm the count after unloading.";
    world.overview.version++;
  });
  await refetch();
  await query.fill("west entrance");
  const long = page.locator('.home-results [data-id="past-11"]');
  await tap(long.locator(".home-line"));
  await long.locator(".home-excerpt").waitFor();
  const expand = long.locator(".home-expand");
  await expand.waitFor();
  const fits = () => long.evaluate(row => {
    const box = row.getBoundingClientRect();
    const top = row.closest(".home").querySelector(".home-search").getBoundingClientRect().bottom;
    const bottom = row.closest(".radar-list-body").getBoundingClientRect().bottom;
    return box.top >= top - 1 && box.bottom <= bottom + 1;
  });
  assert.ok(await fits(), "long exchange including its link fits");
  assert.equal(await long.locator(".rw-link").count(), 0);
  await shot("exchange");
  await tap(expand);
  await long.locator(".home-expand[aria-expanded=true]").waitFor();
  assert.equal(await long.locator(".rw-link").count(), 1);
  assert.ok(!(await fits()));
  await tap(expand);
  await long.locator(".home-expand[aria-expanded=false]").waitFor();
  assert.ok(await fits(), "returning from expanded exchange");
  await tap(long.getByRole("button", { name: "Open reply", exact: true }));
  await page.waitForFunction(() => window.actions.includes("open " + window.harnessWorld().reply.thread + " at message 301"));
  assert.equal((await writes()).length, 0);
  check(width, "A long exchange fits in the drawer and expands to reveal linked text");
  const changesAtLimit = await long.evaluate(async row => {
    const frame = row.closest(".radar-list-body");
    const detail = row.querySelector(".home-detail");
    const settle = async () => {
      for (let i = 0; i < 8; i++) await new Promise(resolve => requestAnimationFrame(resolve));
    };
    frame.style.maxHeight = "820px";
    await settle();
    if (detail.hasAttribute("data-summary")) throw Error("The tall drawer should fit the exchange");
    const header = row.closest(".home").querySelector(".home-search").offsetHeight;
    const matches = row.closest(".home-results").querySelector(".home-status").offsetHeight;
    const limit = row.offsetHeight + header + matches + 20;
    let changes = 0;
    const observer = new MutationObserver(entries => { changes += entries.length; });
    observer.observe(detail, { attributes: true, attributeFilter: ["data-summary"] });
    frame.style.maxHeight = limit - 1 + "px";
    await settle();
    observer.disconnect();
    return { changes, folded: detail.hasAttribute("data-summary") };
  });
  assert.deepEqual(changesAtLimit, { changes: 1, folded: true });
  assert.ok(await fits());
  check(width, "At the height boundary the exchange folds once and stays still");
  await show("shelf&surface=switched&settings=" + encodeURIComponent(JSON.stringify({ botsSwitch: true })));
  await page.locator(".radar-bots-list .radar-list-body").evaluate(el => { el.style.maxHeight = "245px"; });
  await tap(page.locator(".home-later"));
  await tap(page.locator(".home-saved .home-position"));
  const last = page.locator(".home-saved [data-review] .home-line").last();
  await last.scrollIntoViewIfNeeded();
  await last.focus();
  await last.press("Enter");
  await page.locator(".home-saved .home-position[aria-expanded=false]").waitFor();
  assert.ok(await page.locator(".home-saved .home-back").evaluate(el => el === document.activeElement));
  await page.waitForFunction(() => {
    const bottom = document.querySelector(".home-search").getBoundingClientRect().bottom;
    const back = document.querySelector(".home-back").getBoundingClientRect();
    const card = document.querySelector(".home-saved [data-review]").getBoundingClientRect();
    return back.top >= bottom - 1 && card.top > back.bottom;
  });
  await page.keyboard.press("Enter");
  await page.locator(".home-later[aria-expanded=false]").waitFor();
  assert.ok(await page.locator(".home-later[aria-expanded=false]").evaluate(el => el === document.activeElement));
  check(width, "Selecting a distant saved item keeps the way back in view and keyboard focus follows it");
  await show("history");
  assert.equal(await page.getByText("Warehouse opening checklist").count(), 0);
  await query.fill("warehouse");
  const matches = page.locator(".home-results .home-line");
  await matches.first().waitFor();
  assert.equal(await matches.count(), 1);
  assert.match(await matches.innerText(), /Warehouse opening checklist/);
  await query.press("ArrowDown");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.actions.some(action => action.startsWith("open thr_worker")));
  await query.press("Escape");
  assert.equal(await query.inputValue(), "");
  check(width, "Inactive workers stay searchable by keyboard and private and hidden titles stay out");
  await show("needs");
  const target = await page.evaluate(() => {
    const world = window.harnessWorld();
    const desk = world.desks[0];
    const clinic = world.overview.bots.find(b => b.key === "erbareeq").open[0];
    const reminder = world.overview.bots.find(b => b.key === "store").later[0];
    const work = { id: "shipment", bot: "work", thread: "thr_shipment", source: "thr_brief:91", revision: 3,
      title: "Shipping windows", note: "Waiting for a slot", phase: "waiting", at: world.now - 200000, due: null,
      evidence: null, dependency: reminder.id };
    world.revisions = [
      { ...work, revision: 1, note: "Confirmed the order" },
      { ...work, revision: 2, note: "Carrier requested a delivery slot" },
      { ...work, id: "different", revision: 1, note: "Unrelated work" },
      work,
    ];
    const previous = { ...clinic, id: "archived", answer: "Wednesday", body: { question: "Backup delivery window?" },
      state: "answered", closedAt: world.now - 800000 };
    world.older = [
      { ...desk, id: "archive", label: "closed", title: "Summer inventory report" },
      { ...desk, id: "private", bot: "personal", label: "closed", title: "Summer inventory private" },
    ];
    world.board = { work: [work], results: [], receipts: [], next: { id: "edge", at: world.now - 500000 } };
    world.olderBoard = { work: [], results: [previous], receipts: [], next: null };
    world.proposed = 1;
    world.desksVersion = 2;
    world.overview.version++;
    return { id: reminder.id, until: reminder.laterUntil, edge: world.board.next };
  });
  await refetch();
  await count(8);
  await query.fill("summer inventory");
  await page.getByText("Summer inventory report").waitFor();
  assert.equal(await page.getByText("Summer inventory private").count(), 0);
  assert.equal(await page.locator(".home-results .home-line").count(), 1);
  await query.fill("backup delivery window");
  await tap(button("Search older answers"));
  await page.getByText("Backup delivery window?").waitFor();
  const reads = await page.evaluate(() => window.harnessCalls().filter(c => c.method === "work.board"));
  assert.deepEqual(reads.map(read => read.input), [null, { before: target.edge }]);
  assert.equal(await button("Search older answers").count(), 0);
  await tap(page.locator(".home-results .home-entry button").first());
  await page.getByText("Wednesday").waitFor();
  await query.fill("shipping windows");
  await tap(page.locator(".home-results .home-entry button").first());
  await tap(button("Earlier updates"));
  await page.getByText("Carrier requested a delivery slot").waitFor();
  assert.equal(await page.getByText("Unrelated work").count(), 0);
  assert.equal(await page.locator(".home-log li").count(), 2);
  assert.match(await page.locator(".home-log li").first().innerText(), /Carrier requested/);
  await shot("shipment");
  await tap(button("Original request"));
  await page.waitForFunction(() => window.actions.includes("open thr_brief at message 91"));
  await tap(button("Show related item"));
  assert.equal(await query.inputValue(), "");
  const selected = page.locator(".home-saved [data-review]");
  await selected.waitFor();
  assert.equal(await selected.getAttribute("data-review"), target.id);
  assert.equal((await writes()).length, 0);
  check(width, "Desk archive, older answers, work revisions and linked reminder");

  await tap(button("Reschedule"));
  await tap(button("Park without reminder"));
  await tap(button("Undo"));
  await page.waitForFunction(() => window.harnessCalls().filter(c => c.method === "item.later" || c.method === "item.reopen").length === 2);
  const changes = await writes();
  assert.ok(target.until);
  assert.equal(changes[1].method, "item.later");
  assert.equal(changes[1].input.until, target.until);
  assert.equal(changes[1].input.expected.laterUntil, null);
  await page.waitForFunction(id => window.harnessWorld().overview.bots.some(bot => bot.later.some(i => i.id === id && !!i.laterUntil)), target.id);
  assert.equal(await page.locator(".stage-waits").isVisible(), false);
  await page.locator(".home-saved .home-position").first().waitFor();
  await tap(page.locator(".home-saved .home-position"));
  await tap(page.locator('.home-saved [data-review="' + target.id + '"] .home-line'));
  await tap(button("Bring back"));
  await page.locator('.stage-waits [data-review="' + target.id + '"] .rw-card').waitFor();
  assert.equal(await page.locator(".home-saved .rw-card").count(), 0);
  check(width, "Bring back focuses the same item and closes saved review");
  await query.fill("proposed rule");
  const link = page.locator(".home-results a.rw-desk");
  assert.equal(await link.getAttribute("href"), "/plugins/desks/desks/rules");
  await tap(link);
  assert.equal(new URL(page.url()).pathname, "/plugins/desks/desks/rules");
  check(width, "Undo restores the original time and a proposed rule opens its review");

  await show("needs");
  await page.evaluate(() => {
    const world = window.harnessWorld();
    const question = world.overview.bots.find(b => b.key === "erbareeq").open[0];
    const alert = world.overview.bots.find(b => b.key === "bricks").open[0];
    alert.body = { title: "Automatic reminder", closesItself: true };
    world.desks.push({ ...world.desks[0], id: "linked", thread: question.asker, bot: "erbareeq",
      questionOnly: true, ready: 0, openItems: 1, title: "Choose an opening date" });
    world.desksVersion = 2;
    world.overview.version++;
  });
  await refetch();
  await button("Open desk").waitFor();
  await count(7);
  await query.fill("automatic reminder");
  const results = page.locator(".home-results");
  await results.getByText("Automatic reminder").waitFor();
  assert.equal(await results.getByLabel(/^Done/).count(), 0);
  await tap(results.locator(".home-line"));
  assert.equal(await results.getByText("Done", { exact: true }).count(), 0);
  await tap(button("Clear search"));
  await tap(button("Open desk"));
  assert.equal(new URL(page.url()).pathname, "/plugins/desks/desks/linked");
  assert.equal((await writes()).length, 0);
  check(width, "One linked question per desk, automatic alerts and navigation without approvals");
}
