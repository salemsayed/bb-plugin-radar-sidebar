import assert from "node:assert/strict";
import { resolve } from "node:path";

export const drawers = [
  [320, 621, 214],
  [375, 754, 262],
  [390, 786, 275],
  [430, 873, 299],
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
    if (width >= 390) assert.equal(metrics.visible, await page.locator(".stage-chat").count());
    const input = page.getByRole("searchbox");
    const answer = page.getByLabel("Your answer", { exact: true });
    const steps = () => page.evaluate(() => window.harnessCalls().filter(c => !c.method.endsWith("version")).length);
    await answer.fill("Ada at noon");
    const initial = await steps();
    await input.tap();
    await page.getByRole("button", { name: "Close search" }).waitFor();
    assert.equal((await page.evaluate(drawerMetrics)).visible, await page.locator(".stage-chat").count());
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

export async function checkRepeatTap({ page, width, show, refetch, button, writes, check }) {
  const drawer = width === 320 ? 214 : width === 390 ? 275 : 271;
  const settings = encodeURIComponent(JSON.stringify({ botsSwitch: true }));
  const scenario = "needs&surface=switched&width=" + drawer + "&settings=" + settings;
  const point = async (target, fraction = 0.5) => {
    const box = await target.boundingBox();
    const x = Math.round(box.x + box.width * fraction);
    const y = Math.round(box.y + box.height * 0.5);
    return {
      touch: () => width === 1280 ? page.mouse.click(x, y) : page.touchscreen.tap(x, y),
      hits: el => el.evaluate((node, at) => node.contains(document.elementFromPoint(at.x, at.y)), { x, y }),
    };
  };
  await show(scenario);
  await page.evaluate(() => {
    const world = window.harnessWorld();
    const owner = world.overview.bots.find(b => b.key === "erbareeq");
    const first = owner.open[0];
    owner.open = Array.from({ length: 10 }, (_, n) => ({
      ...first, id: "reveal-" + n, openedAt: first.openedAt - 1000 + n,
      body: { question: "Review this?", options: ["Yes", "No"] },
    }));
    world.overview.version++;
  });
  await refetch();
  await page.waitForFunction(() => +document.querySelector(".stage-waits").dataset.count >= 10);
  await page.locator(".home-position").click();
  const compact = page.locator('[data-review="reveal-1"] .home-line');
  await compact.waitFor();
  await page.evaluate(() => document.fonts.ready);
  const preview = await point(compact, 0.25);
  await preview.touch();
  await button("Yes").waitFor();
  assert.ok(await preview.hits(button("Yes")), "The answer must occupy the tapped position");
  await preview.touch();
  await page.waitForTimeout(80);
  assert.equal((await writes()).length, 0);
  check(width, "Opening a compact row twice cannot choose an answer");

  await show(scenario);
  await page.evaluate(lines => {
    const world = window.harnessWorld();
    const owner = world.overview.bots.find(b => b.key === "erbareeq");
    const first = owner.open[0];
    first.body = { question: Array(lines).fill("Review this?").join("\n"), options: ["First", "Second"] };
    owner.open.unshift({ ...first, id: "next-choice", openedAt: first.openedAt + 1,
      body: { question: "Next question?", options: ["Yes", "No"] } });
    world.overview.version++;
  }, width === 390 ? 4 : 5);
  await refetch();
  await button("First").waitFor();
  await page.evaluate(() => document.fonts.ready);
  const { touch, hits } = await point(button("First"));
  await touch();
  await button("Yes").waitFor();
  await page.waitForTimeout(70);
  assert.ok(await hits(button("Yes")), "The next choice must actually be under the first tap");
  await touch();
  await page.waitForTimeout(80);
  assert.deepEqual((await writes()).map(c => c.input.answer), ["First"]);
  await page.waitForTimeout(450);
  await touch();
  await page.waitForFunction(() => window.harnessCalls().filter(x => x.method === "item.answer").length === 2);
  assert.deepEqual((await writes()).map(c => c.input.answer), ["First", "Yes"]);
  check(width, "A repeat tap cannot answer the next card, a new tap can");
}
