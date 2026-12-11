import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { launch } from "./browser.mjs";
import { buildHarness } from "./build.mjs";
import { serve } from "./serve.mjs";

const out = resolve(process.argv[2] ?? "shots");
await mkdir(out, { recursive: true });
await buildHarness();
const server = await serve();
const browser = await launch();
const errors = [];
const origin = "http://127.0.0.1:" + server.address().port;
try {
  for (const width of [390, 320, 1280]) {
    const phone = width < 600;
    const page = await browser.newPage({ viewport: { width, height: 844 }, isMobile: phone, hasTouch: phone, reducedMotion: "reduce", timezoneId: "Africa/Cairo" });
    page.setDefaultTimeout(4500);
    page.on("pageerror", e => errors.push(e.message));
    const show = async scenario => {
      await page.goto(origin + "/?s=" + scenario + "&view=" + (phone ? "phone" : "desktop") + "&theme=" + (width === 390 ? "dark" : "light"));
      if (!scenario.includes("hold")) await page.waitForSelector("html[data-harness-ready]");
    };
    const shot = async name => {
      const area = page.locator(".harness-sidebar");
      assert.ok(await area.evaluate(node => node.scrollWidth <= node.clientWidth + 1), name);
      await page.screenshot({path: resolve(out, name + "-" + width + ".png"), clip: { x: 0, y: 0, width: phone ? width : 460, height: 844 }});
    };
    await show("desk-only&deskRead=hold");
    await page.getByText("Checking desks…").waitFor();
    assert.equal(await page.getByText(/Nothing waits on you|No decisions waiting/).count(), 0);
    await shot("pending");
    await page.evaluate(() => window.dispatchEvent(new Event("releaseDesk")));
    await page.locator(".rw-desk").waitFor();
    await shot("ready");
    await show("desk-only&deskRead=error");
    await page.getByText("Couldn't check desks.", {exact:false}).waitFor();
    assert.equal(await page.getByText(/Nothing waits on you|No decisions waiting/).count(), 0);
    await show("no-desks");
    assert.equal(await page.getByText("Couldn't check desks.", {exact:false}).count(), 0);
    for (const s of ["quiet","rtl","shelf","pile","needs"]) {
      await show(s);
      await shot(s);
      if (s === "shelf") {
        await page.getByText("Parked · no reminder", {exact:false}).click();
        assert.equal(await page.locator('[data-row="later"]').count(), 4);
        await page.getByText("One at a time").click();
        assert.equal(await page.locator('[data-row="later"]').count(), 1);
        await page.getByText("Next", {exact:true}).click();
        await page.getByText("2 of 4").waitFor();
        await page.getByRole("searchbox").fill("stock export");
        await page.getByText("1 of 1").waitFor();
        await shot("review");
      }
    }
    await show("needs&work=demo");
    const nav = page.locator(".work-switch");
    await page.locator(".work-attention").click();
    await page.getByText("Office installation").waitFor();
    await shot("live");
    await nav.getByText("Results").click();
    await page.getByText("Reconcile returns").waitFor();
    await shot("results");
    await page.getByRole("searchbox").fill("no matches here");
    await page.getByText("No matches.").waitFor();
    await nav.getByText("Team").click();
    await page.locator(".stage-row").first().waitFor();
    await nav.getByText("Inbox").click();
    await page.getByRole("button", {name:"Later",exact:true}).first().click();
    await page.getByText("Park without reminder").click();
    await page.waitForFunction(() => window.harnessCalls().some(c => c.method === "item.later" && c.input.until === null));
    await page.close();
    console.log("passed", width);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  server.close();
}
