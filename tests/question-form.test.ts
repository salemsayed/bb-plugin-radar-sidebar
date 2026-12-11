import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ItemCard, type CardActions } from "../components/radar/needs/ItemCard";
import { item as itemShape } from "../lib/bots/shapes";
import type { ItemRow } from "../lib/bots/waits";
import { formAnswer } from "../lib/bots/words";
import { T, wire } from "./fixtures/botsWire";

const BOT = { key: "work", name: "Work Bot", chat: "thr_chat_work", private: false };
const FIELDS = [
  { key: "f1", label: "Who confirms a late delivery", options: ["The branch manager", "The driver", "Automatic after 3 days"] },
  { key: "f2", label: "How long it counts", options: ["6 months", "Forever"] },
  { key: "f3", label: "Note for the driver", options: [] },
];

function card(busy: CardActions["busy"] = undefined, question = "How should a late delivery be marked?", fields = FIELDS): string {
  const item = itemShape.parse(wire.question("q1", "work", question, {}, { fields }));
  const row: ItemRow = { kind: "item", id: item.id, bot: BOT, item, hold: null };
  const actions: CardActions = { busy, error: undefined, run: () => undefined, openThread: () => undefined, openAsked: () => undefined };
  return renderToStaticMarkup(createElement(ItemCard, { row, now: T, hidden: false, fold: null, onReveal: () => undefined, actions }));
}

test("a form's answer is one line for each field, and nothing until every field has one", () => {
  assert.equal(formAnswer(FIELDS, {}), null);
  assert.equal(formAnswer(FIELDS, { f1: "The driver", f2: "Forever" }), null);
  assert.equal(formAnswer(FIELDS, { f1: "The driver", f2: "Forever", f3: "   " }), null);
  assert.equal(
    formAnswer(FIELDS, { f1: "The driver", f2: "Forever", f3: " Call first " }),
    "Who confirms a late delivery: The driver\nHow long it counts: Forever\nNote for the driver: Call first",
  );
  assert.equal(formAnswer([], {}), null);
});

test("a question with a form shows each field on the card: choices to tap, a box to type in, and Send answers", () => {
  const markup = card();
  assert.equal(markup.match(/<fieldset class="rw-field"/g)?.length, 3);
  assert.equal(markup.match(/class="rw-pick" aria-pressed="false"/g)?.length, 5);
  assert.match(markup, /<div class="rw-fields" dir="ltr">/);
  assert.match(markup, /<legend>Who confirms a late delivery<\/legend><div class="rw-picks" data-stacked="true">/);
  assert.match(markup, /<legend>How long it counts<\/legend><div class="rw-picks">/);
  assert.match(markup, /<input class="rw-input" dir="auto" aria-label="Note for the driver" value=""\/>/);
  assert.match(markup, /<button type="button" class="rw-option" data-suggested="true" disabled="">Send answers<\/button><span class="rw-fields-left" aria-live="polite">0 of 3 answered<\/span>/);
  assert.match(markup, /placeholder="Or type an answer" aria-label="Your answer"/);
  assert.doesNotMatch(markup, /Open the chat to fill it in/);
  assert.match(markup, />Later<\/button>/);
});

test("while an answer is being sent the whole form is held", () => {
  const markup = card("answer");
  assert.equal(markup.match(/<fieldset class="rw-field" disabled=""/g)?.length, 3);
  assert.match(markup, /class="rw-option" data-suggested="true" disabled="" aria-busy="true">Send answers/);
});

test("a form runs in the direction of its question, whatever a field's label starts with", () => {
  const mixed = [{ key: "f1", label: "«غرامة التأخير» counts for", options: ["6 months", "Until the next order"] }];
  assert.match(card(undefined, "How should a late delivery be marked?", mixed), /<div class="rw-fields" dir="ltr"><fieldset class="rw-field"><legend>«غرامة التأخير» counts for<\/legend><div class="rw-picks">/);
  assert.match(card(undefined, "كيف نسجل التأخير؟", mixed), /<div class="rw-fields" dir="rtl">/);
});
