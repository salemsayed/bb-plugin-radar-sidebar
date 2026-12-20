import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { crewMotionEnabled, setCrewMotionEnabled, subscribeCrewMotion } from "../components/radar/crew/motion";

test("the rail hears Radar's Motion setting change", (t) => {
  t.mock.method(globalThis, "queueMicrotask", () => {});
  const seen: boolean[] = [];
  const leave = subscribeCrewMotion(() => seen.push(crewMotionEnabled()));
  setCrewMotionEnabled(true);
  assert.deepEqual(seen, [], "no change, no news");
  setCrewMotionEnabled(false);
  setCrewMotionEnabled(true);
  leave();
  setCrewMotionEnabled(false);
  assert.deepEqual(seen, [false, true], "listeners hear each change until they leave");
  setCrewMotionEnabled(true);
});

test("thinking dots and the question nudge move only with motion allowed", () => {
  const css = readFileSync(new URL("../styles/stage.css", import.meta.url), "utf8") + readFileSync(new URL("../styles/bots.css", import.meta.url), "utf8");
  const blocks = [...css.matchAll(/@media \(prefers-reduced-motion: no-preference\) \{([\s\S]*?)\n\}/g)].map(match => match[1]).join("\n");
  for (const name of ["radar-think", "radar-nudge"]) {
    const uses = css.split("\n").filter(line => line.includes(`animation: ${name}`));
    assert.ok(uses.length > 0, `${name} is used`);
    for (const line of uses) assert.ok(blocks.includes(line), `${name} runs only without Reduce Motion: ${line.trim()}`);
    assert.match(css, new RegExp(`@keyframes ${name} \\{`));
  }
  for (const line of css.split("\n").filter(line => line.includes(".radar-rail-") && line.includes("animation:")))
    assert.ok(line.includes(':not([data-motion="off"])'), `Radar's Motion setting stops ${line.trim()}`);
  assert.match(css, /radar-bot-attention-badge\[data-badge="\?"\] \{ animation: radar-nudge/, "only a question badge nudges");
});
