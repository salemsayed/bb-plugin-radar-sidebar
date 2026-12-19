import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { launch } from "./browser.mjs";
import { buildHarness } from "./build.mjs";
import { serve } from "./serve.mjs";

const out = resolve(process.argv[2] ?? "shots");
await mkdir(out, { recursive: true });
await buildHarness();
const browser = await launch();
const server = await serve();
const errors = [];
try {
  const origin = "http://127.0.0.1:" + server.address().port;
  for (const width of [1280, 390, 320]) {
    const phone = width < 600;
    const page = await browser.newPage({ viewport: { width, height: 844 }, isMobile: phone, hasTouch: phone, reducedMotion: "reduce" });
    page.setDefaultTimeout(7500);
    page.on("pageerror", e => errors.push(e.message));
    await page.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.goto(origin + "/?s=quiet&view=" + (phone ? "phone" : "desktop") + "&theme=" + (width === 390 ? "dark" : "light"));
    await page.waitForSelector("html[data-harness-ready]");
    const tap = node => phone ? node.tap() : node.click();
    const counts = page.locator(".radar-tab-counts");
    const chief = page.locator('.stage-row[data-bot="chief"] .stage-chat');
    await chief.waitFor();
    assert.equal(await counts.count(), 0);
    const update = salem => page.evaluate(n => {
      const { overview } = window.harnessWorld();
      const bot = overview.bots.find(row => row.key === "chief");
      bot.tabCounts = { salem: n, person: 1, bot: 5 };
      overview.version++;
      window.dispatchEvent(new Event("focus"));
      return bot.chat;
    }, salem);
    const chat = await update(5);
    await counts.waitFor();
    assert.match(await chief.getAttribute("aria-label"), /5 yours · 1 person · 5 bots/);
    const shot = async name => {
      assert.equal(await counts.count(), 1);
      assert.ok(await counts.evaluate(node => node.scrollWidth <= node.clientWidth + 1));
      await chief.scrollIntoViewIfNeeded();
      await page.locator(".stage-row[data-bot=chief]").screenshot({ path: resolve(out, name + "-" + width + ".png") });
    };
    await shot("compact");
    await tap(page.getByRole("button", { name: "Show bot details and settings" }));
    await counts.getByText("1 person", { exact: true }).waitFor();
    await shot("row");
    await update(0);
    await counts.getByText("0 yours", { exact: true }).waitFor();
    assert.equal(await counts.locator("[data-mine]").count(), 0);
    await page.evaluate(() => window.addEventListener("harness:action", event => { window.action = event.detail; }));
    await tap(chief);
    await page.waitForFunction(id => window.action?.includes(id), chat);
    await page.close();
    console.log("Passed", width, "counts, details, refresh, open Chief");
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  server.close();
}
