import assert from "node:assert/strict";
import { launch } from "./browser.mjs";
import { buildHarness } from "./build.mjs";
import { serve } from "./serve.mjs";
await buildHarness();
const server = await serve();
const browser = await launch();
try {
  for (const width of [1280, 390]) {
    const phone = width === 390;
    const page = await browser.newPage({ viewport: { width, height: 844 }, isMobile: phone, hasTouch: phone });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    const tap = async button => phone ? button.tap() : button.click();
    const button = name => page.getByRole("button", { name, exact: true });
    const shot = name => page.screenshot({path: process.argv[2] + "/" + name + "-" + width + ".png", clip: { x: 0, y: 0, width: phone ? width : 336, height: 844 }});
    await page.goto("http://127.0.0.1:" + server.address().port + "/?s=picture&view=" + (phone ? "phone" : "desktop"));
    await page.waitForSelector("html[data-harness-ready]");
    await shot("start");
    assert.equal(await page.locator("img[alt=Amber]").count(), 0);
    await tap(button("View picture").first());
    await tap(button("View picture").first());
    await tap(button("Blue"));
    await tap(button("Enlarge Blue"));
    await tap(button("Shrink Blue"));
    await button("Confirm Blue").waitFor();
    assert.equal(await page.evaluate(() => window.harnessCalls().some(c => c.method === "item.answer")), false);
    await shot("picture");
    await tap(button("Confirm Blue"));
    await page.waitForFunction(() => window.harnessCalls().some(c => c.method === "item.answer"));
    const [answer] = await page.evaluate(() => window.harnessCalls().filter(c => c.method === "item.answer"));
    assert.equal(answer.input.optionId, "cool");
    assert.equal(answer.input.answer, "Blue");
    assert.equal(answer.input.expected.contentRevision, "rev1");
    assert.deepEqual(errors, []);
    console.log("Passed", width, "preview, selection, zoom, confirm, option ID, revision");
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
