import assert from "node:assert/strict";

export async function checkParked({ page, width, show, shot, tap, button, refetch, writes, query, check }) {
  const drawer = width === 320 ? 214 : width === 390 ? 275 : 271;
  const settings = encodeURIComponent(JSON.stringify({ botsSwitch: true }));
  await show("quiet&surface=switched&width=" + drawer + "&settings=" + settings);
  const thread = await page.evaluate(() => {
    const { overview, now } = window.harnessWorld();
    const store = overview.bots.find(b => b.key === "store");
    const personal = overview.bots.find(b => b.key === "personal");
    personal.private = true;
    const question = (id, body, bot = store) => ({
      id, asker: bot.chat, bot: bot.key, waitsOn: "salem", kind: "question", state: "later", laterUntil: null,
      openedAt: now - 50000, body: { question: body, options: ["Approve", "Wait"] },
    });
    store.later = [
      question("print", "Print the catalogue?"),
      question("link", "Which catalogue link?"),
      question("refund", "Have both refunds landed?"),
      question("banner", "Swap the banner?"),
      { ...question("time", "Check the invoice?"), laterUntil: now + 3600000 },
    ];
    personal.later = [question("hidden", "Private purchase", personal)];
    const review = (id, kind, title, detail, seq, bot = store) => ({
      id, kind, title, detail, seq, bot: bot.key, thread: bot.chat, openedAt: now - 50000, at: now - 500,
    });
    overview.parked = [
      review("print", "focus", "Printer deadline", "The printer needs the quantity today.", 1),
      review("link", "decision", "Homepage link", "Use the footer.", 2),
      review("refund", "update", "Refunds", "Only the first is confirmed.", 3),
      review("hidden", "focus", "Private heading", "Private description", 4, personal),
      review("time", "done", "Outdated review", "Scheduled cards stay visible.", 5),
    ];
    overview.version++;
    return store.chat;
  });
  await refetch();
  const saved = page.locator(".home-saved");
  const overview = saved.locator(":scope > .home-later");
  const line = id => saved.locator('[data-review="' + id + '"] .home-line');
  const group = name => saved.getByRole("region", { name }).locator("h2 button");
  await overview.filter({ hasText: "Later" }).waitFor();
  await tap(overview);
  await line("print").waitFor();
  assert.deepEqual(await saved.locator("[data-review]").evaluateAll(rows => rows.map(row => row.dataset.review)), ["time", "print"]);
  await shot("parked");
  await tap(group("Other parked"));
  await tap(group("Decided or done"));
  await line("hidden").waitFor();
  assert.doesNotMatch(await saved.innerText(), /Private (purchase|description|heading)|Outdated/);
  assert.equal(await saved.locator("[data-review]").count(), 6);
  await line("link").press("Enter");
  await button("Show original question").waitFor();
  assert.equal(await saved.locator(".rw-option").count(), 0);
  assert.ok(await saved.locator(".home-back").evaluate(el => el === document.activeElement));
  await page.keyboard.press("Enter");
  await line("link").waitFor();
  assert.ok(await line("link").evaluate(el => el === document.activeElement));
  await page.keyboard.press("Enter");
  await tap(button("View message"));
  await page.waitForFunction(msg => window.actions.includes(msg), "open " + thread + " at message 2");
  await tap(button("Show original question"));
  await button("Approve").waitFor();
  await shot("parked-question");
  await tap(saved.locator(".home-back"));
  await line("link").waitFor();
  await tap(line("refund"));
  await button("Show original question").waitFor();
  assert.equal(await saved.locator(".rw-option").count(), 0);
  await tap(button("Show original question"));
  await button("Bring back").waitFor();
  await tap(saved.locator(".home-back"));
  await tap(overview);
  await query.fill("private description");
  await page.getByText("No matches here.").waitFor();
  await query.fill("footer");
  await tap(page.locator(".home-results .home-line"));
  await button("Show original question").waitFor();
  await tap(button("Show less"));
  await query.fill("catalogue link");
  await page.locator(".home-results .home-line").waitFor();
  assert.deepEqual(await writes(), []);
  check(width, "Parked group order, scheduled and private cards, sources, search, keyboard and safe original reveal");
  await query.fill("");
  await tap(overview);
  await tap(line("print"));
  await tap(button("Bring back"));
  await page.locator(".stage-waits [data-review=print] .rw-card").waitFor();
  assert.equal(await page.locator(".stage-waits .home-evidence").count(), 0);
  assert.deepEqual((await writes()).map(call => [call.method, call.input.id]), [["item.reopen", "print"]]);
  check(width, "Restoring a reviewed question selects only that question in Needs you");
  await shot("dismiss-open");
  await tap(page.locator(".stage-waits").getByRole("button", { name: "Dismiss", exact: true }));
  await page.locator(".stage-waits [data-review=print] .rw-card").waitFor({ state: "hidden" });
  if (!await line("link").isVisible()) {
    if (!await line("time").isVisible()) await tap(overview);
    if (!await line("link").isVisible()) await tap(group("Decided or done"));
  }
  await tap(line("link"));
  await button("Show original question").waitFor();
  await shot("dismiss-parked");
  await tap(saved.getByRole("button", { name: "Dismiss", exact: true }));
  await button("Show original question").waitFor({ state: "hidden" });
  assert.deepEqual((await writes()).slice(1).map(({ method, input }) => [method, input.id, input.expected.state, input.answer]), [
    ["item.dismiss", "print", "open", undefined], ["item.dismiss", "link", "later", undefined],
  ]);
  const receipt = page.locator(".home-receipts .rw-row").filter({ hasText: "Which catalogue link?" });
  await tap(receipt.getByRole("button", { name: "Reopen" }));
  await page.waitForFunction(() => window.harnessWorld().overview.bots.some(bot => bot.open.some(item => item.id === "link")));
  assert.equal((await writes()).at(-1).method, "item.reopen");
  check(width, "Dismiss open and folded parked questions without answering, then reopen from the receipt");
}
