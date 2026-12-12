import assert from "node:assert/strict";
import { test } from "node:test";
import { reviewTitle, reviewWords } from "../lib/bots/home";
import { groupParked, withReviews } from "../lib/bots/parked";
import { item, overview, type ParkedReview } from "../lib/bots/shapes";
import type { ItemRow } from "../lib/bots/waits";
import { overviewWire, T, wire } from "./fixtures/botsWire";

const bot = { key: "work", chat: "thr_work", name: "Work", private: false };

function row(id: string, extra = {}): ItemRow {
  const question = item.parse(wire.question(id, bot.key, "Should the original menu move?", { state: "later", ...extra }));
  return { kind: "item", id, bot, hold: null, item: question };
}

function note(id: string, kind: ParkedReview["kind"] = "focus", at = T): ParkedReview {
  return { id, bot: bot.key, kind, openedAt: row(id).item.openedAt, at, title: "Brochure rollout", detail: "The footer moved.", thread: bot.chat, seq: 12 };
}

test("unavailable or malformed review data never breaks a compatible sidebar", () => {
  const data = overviewWire(3);
  assert.deepEqual(overview.parse(data).parked, []);
  const review = note("a");
  for (const parked of [null, true, {}, [null], [{ ...review, kind: "expired" }], [{ ...review, seq: -3 }]]) {
    assert.deepEqual(overview.parse({ ...data, parked }).parked, []);
  }
  assert.deepEqual(overview.parse({ ...data, parked: [null, review] }).parked, [review]);
  const rows = [row("a")];
  assert.equal(withReviews(rows), rows);
  assert.equal(groupParked(rows), null);
});

test("reviews require a unique, public, indefinitely parked question of the same identity", () => {
  const source = row("a");
  const record = note("a");
  for (const invalid of [row("b"), row("a", { state: "open" }), row("a", { laterUntil: T + 30 }),
    row("a", { openedAt: T - 10 }), row("a", { waitsOn: "other" }), row("a", { bot: "other" }),
    { ...source, bot: { ...bot, private: true } }, { ...source, bot: { ...bot, key: "other" } },
    { ...source, item: item.parse(wire.alert("a", bot.key, "Ready", { openedAt: record.openedAt, state: "later" })) }]) {
    assert.equal(withReviews([invalid], [record])[0], invalid);
  }
  for (const records of [[record, record], [{ ...record, at: record.openedAt }], [{ ...record, bot: "other" }]]) {
    assert.equal(withReviews([source], records)[0], source);
  }
});

test("every group stays reachable, scheduled replies keep priority and a pending job takes precedence over a stale decision", () => {
  const linked: ItemRow = { ...row("job"), job: { id: "job1", thread: bot.chat, title: "Print", text: "Check", owner: bot.name,
    state: "waiting", bot: bot.key, kind: "work", at: T, result: false } };
  const rows = [row("scheduled", { laterUntil: T + 1000 }), row("old"), row("first"), row("unknown"), row("done"),
    row("newer"), linked, row("second"), row("update")];
  const reviewed = withReviews(rows, [note("old", "decision", T - 500), note("first"), note("newer", "decision", T + 1),
    note("second", "focus", T + 1), note("job", "done"), note("done", "done", T), note("update", "update")]);
  assert.equal(reviewed.find(r => r.id === "job")!.review, undefined);
  const grouped = groupParked(reviewed)!;
  assert.equal(grouped.hint, "3 worth a look");
  assert.deepEqual(grouped.groups.map(g => [g.key, g.folded, g.rows.map(r => r.id)]), [
    ["scheduled", false, ["scheduled"]], ["focus", false, ["job", "second", "first"]],
    ["other", true, ["update", "unknown"]], ["covered", true, ["newer", "done", "old"]],
  ]);
  assert.equal(grouped.groups[2]!.note, "1 update");
  assert.ok(rows.every(r => !r.review));
});

test("one follow-up in an otherwise quiet queue never expands weeks of unrelated questions", () => {
  const rows = Array.from({ length: 32 }, (_, i) => row(String(i)));
  const reviews = [note("12", "update"), note("30", "decision"), note("31", "done")];
  const grouped = groupParked(withReviews(rows, reviews))!;
  assert.equal(grouped.hint, "1 update");
  assert.deepEqual(grouped.groups.map(g => [g.key, g.folded, g.rows.length]), [
    ["updates", false, 1], ["other", true, 29], ["covered", true, 2],
  ]);
  const settled = groupParked(withReviews(rows.slice(-2), reviews))!;
  assert.equal(settled.hint, "2 decided or done");
  assert.deepEqual(settled.groups.map(g => [g.key, g.folded]), [["covered", false]]);
});

test("search finds the original, the reason and the short title without disclosing a private review", () => {
  const [entry] = withReviews([row("a")], [note("a")]);
  assert.equal(reviewTitle(entry!), "Brochure rollout");
  const publicWords = reviewWords(entry!);
  for (const term of ["original", "brochure", "footer"]) assert.ok(publicWords.includes(term));
  const hidden = { ...entry!, bot: { ...bot, private: true } };
  assert.equal(reviewTitle(hidden), "Private question");
  assert.doesNotMatch(reviewWords(hidden), /original|brochure|footer/);
});
