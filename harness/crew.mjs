import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { launch } from "./browser.mjs";
import { buildHarness } from "./build.mjs";
import { serve } from "./serve.mjs";

const DESKTOP = { viewport: { width: 900, height: 844 }, deviceScaleFactor: 2 };
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
const CASES = [
  { name: "desktop-default-320", view: "desktop", width: 320, device: DESKTOP },
  { name: "desktop-narrowest-240", view: "desktop", width: 240, device: DESKTOP },
  { name: "desktop-test-bb-262", view: "desktop", width: 262, device: DESKTOP },
  { name: "desktop-widest-460", view: "desktop", width: 460, device: DESKTOP },
  { name: "phone-390", view: "phone", width: null, device: PHONE },
  { name: "phone-drawer-275", view: "phone", width: 275, device: PHONE },
];

function parseArgs(argv) {
  const args = { out: "shots", label: "", themes: ["light", "dark"], query: "" };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--out") args.out = argv[++i];
    else if (argv[i] === "--label") args.label = argv[++i];
    else if (argv[i] === "--themes") args.themes = argv[++i].split(",");
    else if (argv[i] === "--query") args.query = argv[++i];
    else throw new Error(`Unknown option ${argv[i]}. Options: --out <dir> --label <prefix> --themes light,dark --query <extra query>`);
  }
  return args;
}

function measure() {
  const sidebar = document.querySelector(".harness-sidebar");
  const edge = sidebar.getBoundingClientRect();
  const box = node => {
    const rect = node.getBoundingClientRect();
    return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width };
  };
  const crosses = (a, b) => a.width > 0 && b.width > 0 && a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
  const pen = document.createElement("canvas").getContext("2d");
  const rows = [...document.querySelectorAll(".radar-row")].filter(row => row.querySelector(".radar-thread-title > :last-child")).map(row => {
    const text = row.querySelector(".radar-thread-title > :last-child");
    const style = getComputedStyle(text);
    pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const title = text.textContent;
    let shown = title.length;
    if (text.scrollWidth > text.clientWidth) {
      shown = 0;
      while (shown < title.length && pen.measureText(`${title.slice(0, shown + 1)}…`).width <= text.clientWidth) shown += 1;
    }
    const parts = [".radar-row-title-text", ".radar-kids-pill", ".radar-row-project", ".radar-row-time", ".radar-row-badges", ".radar-row-actions"]
      .flatMap(selector => [...row.querySelectorAll(selector)].map(node => ({ selector, box: box(node), hidden: getComputedStyle(node).opacity === "0" })))
      .filter(part => !part.hidden);
    const overlaps = [];
    for (let a = 0; a < parts.length; a++) for (let b = a + 1; b < parts.length; b++) {
      if (crosses(parts[a].box, parts[b].box)) overlaps.push(`${parts[a].selector} over ${parts[b].selector}`);
    }
    const project = row.querySelector(".radar-row-project");
    const time = row.querySelector(".radar-row-time");
    return {
      title,
      shownChars: shown,
      titleAttribute: row.querySelector(".radar-row-main").getAttribute("title"),
      tag: project ? { text: project.textContent, cut: project.scrollWidth > project.clientWidth } : null,
      time: time ? { text: time.textContent, cut: time.scrollWidth > time.clientWidth } : null,
      height: Math.round(box(row).bottom - box(row).top),
      places: parts.map(part => `${part.selector} ${[part.box.left - box(row).left, part.box.top - box(row).top, part.box.width, part.box.bottom - part.box.top].map(value => value.toFixed(1)).join(" ")}`),
      pastSidebar: box(row).right > edge.right + 0.5 || parts.some(part => part.box.right > edge.right + 0.5),
      overlaps,
    };
  });
  const scroller = document.querySelector(".radar-list-body");
  return {
    sidebarWidth: Math.round(edge.width),
    horizontalScroll: [document.documentElement, sidebar, scroller].some(node => node && node.scrollWidth > node.clientWidth && !["hidden", "clip"].includes(getComputedStyle(node).overflowX)),
    clippedPastSidebar: [...sidebar.querySelectorAll("*")].filter(node => !node.closest(".radar-row") && box(node).width > 0 && box(node).right > edge.right + 0.5).map(node => `${node.className}: ${node.textContent.trim().slice(0, 40)}`),
    hyphens: [...document.querySelectorAll(".radar-row *")].some(node => getComputedStyle(node).hyphens === "auto"),
    rows,
  };
}

const args = parseArgs(process.argv.slice(2));
const out = resolve(args.out);
await buildHarness();
await mkdir(out, { recursive: true });
const server = await serve();
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await launch();
const problems = [];
const facts = {};
try {
  for (const theme of args.themes) for (const shot of CASES) {
    const context = await browser.newContext({ ...shot.device, colorScheme: theme, locale: "en-GB", timezoneId: "Africa/Cairo", reducedMotion: "reduce" });
    const page = await context.newPage();
    const name = `${args.label ? `${args.label}-` : ""}crew-${shot.name}-${theme}`;
    page.on("pageerror", error => problems.push(`${name}: ${error.message}`));
    await page.goto(`${origin}/?s=crew&surface=crew&view=${shot.view}${shot.width ? `&width=${shot.width}` : ""}${theme === "dark" ? "&theme=dark" : ""}${args.query ? `&${args.query}` : ""}`);
    await page.waitForSelector("html[data-harness-ready]", { timeout: 15_000 });
    await page.waitForSelector(".radar-row-time");
    await page.evaluate(() => document.querySelector(".radar-row")?.closest(".radar-bot-group")?.scrollIntoView({ block: "start" }));
    await page.waitForTimeout(400);
    facts[name] = await page.evaluate(measure);
    const sidebar = page.locator(".harness-sidebar");
    await sidebar.screenshot({ path: join(out, `${name}.png`) });
    await context.close();
  }
} finally {
  await browser.close();
  server.close();
}
await writeFile(join(out, `${args.label ? `${args.label}-` : ""}crew-facts.json`), `${JSON.stringify(facts, null, 1)}\n`);
const bad = Object.entries(facts).flatMap(([name, fact]) => [
  ...(fact.horizontalScroll ? [`${name}: horizontal scroll`] : []),
  ...(fact.hyphens ? [`${name}: automatic hyphenation`] : []),
  ...fact.rows.flatMap(row => [...(row.pastSidebar ? [`${name}: "${row.title}" is wider than the sidebar`] : []), ...row.overlaps.map(overlap => `${name}: "${row.title}" ${overlap}`)]),
]);
for (const [name, fact] of Object.entries(facts)) {
  console.log(`${name} (${fact.sidebarWidth}px)`);
  for (const row of fact.rows) console.log(`  ${String(row.shownChars).padStart(3)}/${String(row.title.length).padEnd(3)} ${row.height}px  tag ${row.tag ? `${row.tag.text}${row.tag.cut ? " (cut)" : ""}` : "none"}  time ${row.time ? `${row.time.text}${row.time.cut ? " (cut)" : ""}` : "none"}  ${row.title}`);
}
for (const [name, fact] of Object.entries(facts)) for (const clipped of fact.clippedPastSidebar) console.log(`note, outside the rows: ${name}: ${clipped} runs past the sidebar edge and is clipped`);
console.log(`${Object.keys(facts).length} screenshots in ${out}`);
if (bad.length || problems.length) {
  console.error([...bad, ...new Set(problems)].join("\n"));
  process.exitCode = 1;
}
