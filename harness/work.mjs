import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { webkit } from "playwright-core";
import { launch } from "./browser.mjs";
import { buildHarness } from "./build.mjs";
import { checkDrawers, checkRepeatTap } from "./work-drawer.mjs";
import { checkHistory } from "./work-history.mjs";
import { serve } from "./serve.mjs";

const out = resolve(process.argv[2] ?? "shots");
await mkdir(out, { recursive: true });
if (!process.env.HARNESS_SKIP_BUILD) await buildHarness();
const server = await serve();
const browser = process.env.HARNESS_WEBKIT ? await webkit.launch({ executablePath: process.env.HARNESS_WEBKIT }) : await launch();
const errors = [];
const checks = [];
const origin = "http://127.0.0.1:" + server.address().port;
const label = process.env.HARNESS_WEBKIT ? "WebKit" : "Chrome";
const check = (width, name) => {
  checks.push({ name: label + " " + width + " · " + name, status: "passed" });
  console.log("passed", width, name);
};

try {
  for (const width of [390, 320, 1280]) {
    const phone = width < 600;
    const page = await browser.newPage({ viewport: { width, height: 844 }, isMobile: phone, hasTouch: phone, reducedMotion: "reduce", timezoneId: "Africa/Cairo" });
    page.setDefaultTimeout(5000);
    page.on("pageerror", e => errors.push(e.message));
    await page.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.addInitScript(() => {
      window.actions = [];
      window.addEventListener("harness:action", event => window.actions.push(event.detail));
    });
    const show = async scenario => {
      await page.goto(origin + "/?s=" + scenario + "&view=" + (phone ? "phone" : "desktop") + "&theme=" + (width === 390 ? "dark" : "light"));
      if (!scenario.includes("hold")) await page.waitForSelector("html[data-harness-ready]");
    };
    const shot = async name => {
      const area = page.locator(".harness-sidebar");
      assert.ok(await area.evaluate(node => node.scrollWidth <= node.clientWidth + 1), name);
      assert.ok(await page.locator(".home").evaluateAll(nodes => nodes.length && nodes.every(node => node.scrollWidth <= node.clientWidth + 1)), name);
      await page.screenshot({path: resolve(out, name + "-" + width + ".png"), clip: { x: 0, y: 0, width: phone ? width : 336, height: 844 }});
    };
    const button = name => page.getByRole("button", { name, exact: true });
    const query = page.getByRole("searchbox");
    const tap = async locator => phone ? locator.tap() : locator.click();
    const next = () => tap(button("Next").first());
    const previous = () => tap(button("Previous").first());
    const count = async value => page.waitForFunction(n => document.querySelector(".stage-waits")?.getAttribute("data-count") === String(n), value);
    const writes = () => page.evaluate(() => window.harnessCalls().filter(c => ["item.later", "item.reopen", "item.answer", "item.seen"].includes(c.method)));
    const refetch = () => page.evaluate(() => window.dispatchEvent(new Event("focus")));
    for (const phase of ["hold", "error"]) {
      await show("needs&botsRead=" + phase);
      if (phase === "hold") await page.waitForSelector("html[data-bots-held]");
      else await button("Retry").waitFor();
      await button("All threads").waitFor();
      await query.fill("booking hours");
      assert.equal(await page.locator(".home-clear, [data-review], .home-results .home-line").count(), 0);
      if (phase === "hold") await page.evaluate(() => window.dispatchEvent(new Event("releaseBots")));
      else {
        await page.evaluate(() => history.replaceState(null, "", location.href.replace("botsRead=error", "botsRead=ok")));
        await button("Retry").press("Enter");
      }
      await page.locator(".home-results .home-line").waitFor();
      assert.equal(await query.inputValue(), "booking hours");
      assert.ok(await query.evaluate(input => document.activeElement === input));
      await page.keyboard.press("ArrowDown");
      assert.ok(await page.evaluate(() => document.activeElement?.classList.contains("home-line")));
      assert.equal((await writes()).length, 0);
      check(width, "Search works before a " + (phase === "hold" ? "delayed first read" : "failed first read and keyboard retry"));
    }
    await show("desk-only&deskRead=hold");
    await page.getByText("Checking desks…").waitFor();
    assert.equal(await page.locator(".home-clear").count(), 0);
    await shot("pending");
    await page.evaluate(() => window.dispatchEvent(new Event("releaseDesk")));
    await page.locator(".rw-desk").waitFor();
    await shot("ready");
    await show("desk-only&deskRead=error");
    await page.getByText("Couldn't check desks.", {exact:false}).waitFor();
    assert.equal(await page.locator(".home-clear").count(), 0);
    await show("no-desks");
    assert.equal(await page.getByText("Couldn't check desks.", {exact:false}).count(), 0);
    await show("needs&legacy=1");
    await count(7);
    await page.locator(".rw-card").waitFor();
    check(width, "Delayed, failing, absent and previous plugin versions");

    for (const scenario of ["quiet", "pile", "needs", "shelf", "rtl"]) {
      await show(scenario);
      assert.equal(await page.locator(".work-switch").count(), 0);
      assert.equal(await page.locator(".stage-row").count(), 10);
      await shot(scenario);
    }
    await page.getByLabel("Address", { exact: true }).fill("8 Example Road");
    await next();
    await page.locator('.rw-options[dir="rtl"]').waitFor();
    assert.equal(await page.locator(".rw-question").evaluate(el => getComputedStyle(el).direction), "rtl");
    await shot("arabic");
    await previous();
    assert.equal(await page.getByLabel("Address", { exact: true }).inputValue(), "8 Example Road");
    await page.getByLabel("Phone", { exact: true }).fill("12345");
    await tap(button("Send answers"));
    await count(4);
    assert.equal((await writes())[0].input.answer, "Address: 8 Example Road\nPhone: 12345");
    check(width, "Form survives navigation and sends exactly once");

    await show("needs&work=demo");
    assert.deepEqual(await page.evaluate(() => window.harnessCalls().map(c => c.plugin + "." + c.method).sort()), ["bots.sidebar", "desks.sidebar"]);
    await count(7);
    await shot("busy");
    const reply = page.getByLabel("Your answer", { exact: true });
    await reply.fill("Thursday");
    await query.fill("booking hours");
    await tap(page.locator(".home-results .home-line").first());
    const same = page.locator(".home-results textarea");
    assert.equal(await same.inputValue(), "Thursday");
    await same.fill("Friday");
    await same.press("Shift+Enter");
    await same.pressSequentially("after 3pm");
    await tap(button("Clear search"));
    assert.equal(await reply.inputValue(), "Friday\nafter 3pm");
    await reply.fill("x".repeat(4001));
    assert.equal(await button("Send").isDisabled(), true);
    await reply.fill("Friday");
    check(width, "Search and the queue share edits, multiline and over-limit answers");
    await next();
    assert.equal(await page.getByText(/gym membership/).count(), 0);
    await query.fill("gym membership");
    await page.getByText("No matches here.").waitFor();
    await tap(button("Clear search"));
    await tap(button("Show"));
    await page.getByText(/gym membership/).waitFor();
    await previous();
    assert.equal(await reply.inputValue(), "Friday");
    await page.evaluate(() => {
      const world = window.harnessWorld();
      const bot = world.overview.bots.find(b => b.key === "work");
      bot.open.unshift({ ...bot.open[0], id: "fresh", openedAt: world.now - 100000000, body: { question: "New arrival?" } });
      world.overview.version++;
    });
    await refetch();
    await count(8);
    assert.equal(await reply.inputValue(), "Friday");
    await tap(button("Show all 8"));
    await shot("all");
    await tap(page.getByText(/What should the follow-up message/));
    assert.equal(await reply.inputValue(), "Friday");
    await query.fill("office installation");
    await tap(page.locator(".home-results .home-entry button").first());
    await page.getByText("Waiting for a date from the supplier").waitFor();
    await query.fill("carrier receipts");
    await page.locator(".home-results").getByText("Reconcile returns").waitFor();
    await tap(button("Clear search"));
    assert.equal(await reply.inputValue(), "Friday");
    assert.equal((await writes()).length, 0);
    check(width, "Cold reads, private search, arrivals, draft recovery and evidence");

    await page.evaluate(() => {
      const world = window.harnessWorld();
      const current = world.overview.bots.find(b => b.key === "erbareeq").open[0];
      current.state = "later";
      current.laterUntil = world.now + 600000;
      world.overview.version++;
    });
    await tap(button("Send"));
    await page.getByText("Changed elsewhere.", {exact:false}).waitFor();
    assert.equal((await writes()).length, 1);
    check(width, "Stale action shows a conflict");

    await show("shelf");
    await tap(page.locator(".home-later"));
    await next();
    await page.getByText("2 of 6").waitFor();
    await tap(button("Show all 6"));
    assert.equal(await page.locator("[data-review]").count(), 6);
    await tap(button("One at a time"));
    await query.fill("packing");
    await tap(page.locator(".home-results .home-line").first());
    await page.getByText("Switch off line 3", {exact:true}).waitFor();
    await tap(button("Clear search"));
    await query.focus();
    await query.evaluate(el => {
      const data = new DataTransfer();
      data.setData("text/plain", "Label\nprinters");
      el.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: data }));
    });
    assert.equal(await query.inputValue(), "Label printers");
    assert.equal(await page.locator(".home-results [data-review]").count(), 1);
    await query.fill("stock export");
    assert.equal(await query.inputValue(), "stock export");
    await tap(page.locator(".home-results .home-line").first());
    await shot("review");
    await tap(button("Open chat"));
    await page.waitForFunction(() => window.actions.includes("open thr_former_erbareeq at message 42"));
    assert.equal((await writes()).length, 0);
    check(width, "Parked, scheduled, multiline paste and original chat");

    await show("needs");
    await tap(button("Later").first());
    await tap(button("Park without reminder"));
    await page.getByText("Undo", { exact: true }).waitFor();
    await tap(button("Undo"));
    await count(7);
    const changes = await writes();
    assert.deepEqual(changes.map(c => c.method), ["item.later", "item.reopen"]);
    assert.equal(changes[0].input.until, null);
    assert.equal(changes[1].input.expected.state, "later");
    check(width, "Undo parking without a second write");

    await show("needs");
    await page.evaluate(() => { window.harnessFault = "bots.item.answer"; });
    await reply.fill("Thursday morning");
    await tap(button("Send"));
    await page.getByRole("alert").waitFor();
    assert.equal(await reply.inputValue(), "Thursday morning");
    await page.evaluate(() => {
      window.harnessFault = null;
      window.harnessWorld().reply = { thread: "thr_erbareeq", seq: 731, kind: "reply", excerpt: "I moved the appointment to Thursday morning." };
    });
    await tap(button("Send"));
    await count(6);
    await query.fill("Thursday morning");
    const answered = page.locator(".home-results .home-entry");
    await answered.waitFor();
    await tap(answered.locator(".home-line"));
    await page.getByText("I moved the appointment to Thursday morning.").waitFor();
    await shot("reply");
    await tap(button("Open reply"));
    await page.waitForFunction(() => window.actions.includes("open thr_erbareeq at message 731"));
    assert.equal((await writes()).length, 1);
    check(width, "Write failure, retry, reply preview and precise message");

    await show("needs&surface=switched&settings=" + encodeURIComponent(JSON.stringify({ botsSwitch: true })));
    await count(7);
    await reply.fill("Kept in Bots");
    await page.evaluate(() => window.dispatchEvent(new Event("radar:show-all-threads")));
    await tap(page.locator(".radar-back-to-bots"));
    assert.equal(await reply.inputValue(), "Kept in Bots");
    assert.equal((await writes()).length, 0);
    const scroller = page.locator(".radar-bots-list .radar-list-body");
    await scroller.evaluate(el => { el.style.height = "310px"; el.style.maxHeight = "310px"; el.scrollTop = el.scrollHeight; });
    await page.waitForFunction(() => document.querySelector(".radar-bots-list .radar-list-body")?.scrollTop > 100);
    const sticky = await page.locator(".home-search").boundingBox();
    assert.ok(sticky && sticky.y >= 0 && sticky.y < 24, "Can search while scrolled");
    await query.fill("booking hours");
    await page.locator(".home-results .home-line").first().waitFor();
    assert.ok(await scroller.evaluate(el => el.scrollTop < 24));
    await query.press("ArrowDown");
    assert.ok(await page.evaluate(() => document.activeElement.getBoundingClientRect().top >= document.querySelector(".home-search").getBoundingClientRect().bottom));
    await page.keyboard.press("Escape");
    await scroller.evaluate(el => { el.style.height = ""; el.style.maxHeight = ""; });
    check(width, "Draft survives All threads and search stays within reach");
    const firstBot = page.locator(".stage-chat").first();
    await firstBot.focus();
    await firstBot.press("ArrowRight");
    assert.ok(await page.locator(".stage-chat").nth(1).evaluate(el => el === document.activeElement));
    await page.keyboard.press("ArrowDown");
    const columns = await page.locator(".stage-bots").evaluate(el => getComputedStyle(el).gridTemplateColumns.split(" ").length);
    assert.ok(await page.locator(".stage-chat").nth(1 + columns).evaluate(el => el === document.activeElement));
    await page.keyboard.press("Shift+F10");
    await page.locator(".dispatch-panel").first().waitFor();
    await page.keyboard.press("Escape");
    await page.locator(".dispatch-panel").first().waitFor({ state: "hidden" });
    await tap(button("Show bot details and settings"));
    await tap(page.locator('.stage-row[data-bot="work"] .stage-more'));
    await page.locator(".dispatch-panel").first().waitFor();
    await shot("panel");
    await page.keyboard.press("Escape");
    await page.locator(".dispatch-panel").first().waitFor({ state: "hidden" });
    await tap(button("Compact chats"));
    await tap(page.locator('.stage-row[data-bot="store"] .stage-chat'));
    await page.waitForFunction(() => window.actions.includes("navigate"));
    check(width, "Host switch, bot settings and direct chat");
    await checkRepeatTap({ page, width, show, refetch, button, writes, check });
    await checkHistory({ page, width, show, shot, count, tap, button, refetch, writes, query, check });
    if (width === 390) await checkDrawers({ page, origin, out, check });
    await page.close();
  }
  assert.deepEqual(errors, []);
} finally {
  if (errors.length) console.log(errors);
  await writeFile(resolve(out, "checks.json"), JSON.stringify(checks));
  await browser.close();
  server.close();
}
