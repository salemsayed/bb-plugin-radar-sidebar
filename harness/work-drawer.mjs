import assert from "node:assert/strict";
import { resolve } from "node:path";

export const drawers = [
  [320, 621, 214],
  [375, 754, 262],
  [390, 786, 275],
  [430, 874, 310],
];

export function drawerMetrics() {
  const box = el => el.getBoundingClientRect();
  const home = document.querySelector(".radar-bots-list .home");
  const shell = home.closest(".radar-list-body");
  const labels = [...home.querySelectorAll(".stage-head b")];
  const chats = [...home.querySelectorAll(".stage-chat")];
  const header = home.querySelector(".stage-waits .home-head");
  const clipped = el => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return box(range).width - box(el).width > 0.1;
  };
  return {
    height: shell.clientHeight,
    width: shell.clientWidth,
    clipped: labels.filter(clipped).map(el => el.innerText),
    visible: chats.filter(el => box(el).bottom <= box(shell).bottom).length,
    small: chats.filter(el => box(el).height < 44 || box(el).width < 44).length,
    overflow: Math.max(home.scrollWidth - home.clientWidth, shell.scrollWidth - shell.clientWidth),
    header: header ? box(header).height : null,
    split: header ? [...header.querySelectorAll("span")].some(el => box(el).height > 21) : null,
  };
}

export async function checkDrawers({ page, origin, out, check }) {
  for (const [width, height, drawer] of drawers) {
    await page.setViewportSize({ width, height });
    const settings = encodeURIComponent(JSON.stringify({ botsSwitch: true }));
    await page.goto(origin + "/?s=needs&surface=switched&view=phone&width=" + drawer + "&settings=" + settings);
    await page.waitForSelector(".home .rw-card");
    await page.evaluate(() => document.fonts.ready);
    const metrics = await page.evaluate(drawerMetrics);
    await page.screenshot({path: resolve(out, "drawer-" + width + ".png"), clip: { x: 0, y: 0, width: drawer, height }});
    assert.equal(metrics.width, drawer);
    assert.equal(metrics.overflow, 0);
    assert.deepEqual(metrics.clipped, []);
    assert.equal(metrics.small, 0);
    assert.equal(metrics.split, false);
    assert.ok(metrics.header <= 46);
    if (width >= 390) assert.equal(metrics.visible, 10);
    const input = page.getByRole("searchbox");
    const answer = page.getByLabel("Your answer", { exact: true });
    const steps = () => page.evaluate(() => window.harnessCalls().filter(c => !c.method.endsWith("version")).length);
    await answer.fill("Ada at noon");
    const initial = await steps();
    await input.tap();
    await page.getByRole("button", { name: "Close search" }).waitFor();
    assert.equal((await page.evaluate(drawerMetrics)).visible, 10);
    await page.screenshot({path: resolve(out, "quick-" + width + ".png"), clip: { x: 0, y: 0, width: drawer, height }});
    await input.press("ArrowDown");
    assert.ok(await page.evaluate(() => document.activeElement.matches(".stage-chat")));
    await page.keyboard.press("Escape");
    assert.equal(await answer.inputValue(), "Ada at noon");
    assert.equal(await steps(), initial);
    await page.locator(".home-position").press("/");
    await page.getByRole("button", { name: "Close search" }).tap();
    assert.equal(await answer.inputValue(), "Ada at noon");
    await page.locator(".home-position span").first().tap();
    await page.locator(".home-position[aria-expanded=true]").waitFor();
    assert.equal(await page.locator(".stage-waits [data-review]").count(), 7);
    await page.locator(".home-position").tap();
    await page.locator(".home-position[aria-expanded=false]").waitFor();
    await page.locator(".home-later").tap();
    await page.locator(".home-back").waitFor();
    await page.locator(".home-saved .home-position").tap();
    assert.equal(await page.locator(".home-saved [data-review]").count(), 2);
    assert.equal(await page.locator(".home").evaluate(e => e.scrollWidth - e.clientWidth), 0);
    await page.evaluate(() => {
      window.addEventListener("harness:action", event => { if (event.detail === "navigate") window.chosenChat = true; });
    });
    await input.tap();
    await page.locator('.stage-row[data-bot="store"] .stage-chat').tap();
    await page.waitForFunction(() => window.chosenChat);
    assert.equal(await page.locator(".home-main[data-picking]").count(), 0);
    check(width, "BB phone drawer at " + drawer + "px, title, labels and saved list");
  }
}
