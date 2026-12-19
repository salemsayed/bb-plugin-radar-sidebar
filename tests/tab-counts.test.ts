import assert from "node:assert/strict";
import { test } from "node:test";
import { tabSummary } from "../components/radar/TabCounts";
import { rosterOf } from "../lib/bots/roster";
import { overview } from "../lib/bots/shapes";

const counts = { salem: 5, person: 1, bot: 2 };
const chief = { key: "chief", name: "Chief", chat: "thr_chief" };

function roster(tabCounts?: unknown, hidden = false) {
  const bots = [{ ...chief, tabCounts, private: hidden }, { key: "lab", name: "Lab", chat: "thr_lab" }];
  return rosterOf(null, overview.parse({ version: 3, bots }), null);
}

test("tab counts have independent labels and leave chat and ask totals untouched", () => {
  const [bot, lab] = roster(counts);
  assert.deepEqual(bot.tabCounts, counts);
  assert.equal(tabSummary(counts), "5 yours · 1 person · 2 bots");
  assert.equal(tabSummary({ salem: 0, person: 0, bot: 1 }), "0 yours · 0 people · 1 bot");
  assert.equal(bot.actionableNeeds, 0);
  assert.equal(bot.current, chief.chat);
  assert.equal(lab.tabCounts, undefined);
});

test("old, malformed or private data leaves the row alone", () => {
  assert.equal(roster(counts, true)[0].tabCounts, undefined);
  for (const bad of [undefined, null, {}, { ...counts, bot: -1 }, { ...counts, person: 2.5 }]) {
    const [bot] = roster(bad);
    assert.equal(bot.name, "Chief");
    assert.equal(bot.tabCounts, undefined);
  }
});
