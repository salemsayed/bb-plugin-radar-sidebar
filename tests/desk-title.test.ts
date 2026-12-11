import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DeskTitle } from "../components/radar/needs/DeskTitle";
import { twoWay } from "../lib/bots/deskTitle";

const title = (text: string) => renderToStaticMarkup(createElement(DeskTitle, { title: text }));

test("a title whose two parts run in different directions flows the way its last part reads", () => {
  assert.deepEqual(twoWay("منى عادل · Delivery date for the Maadi order"), { head: "منى عادل", rest: "Delivery date for the Maadi order", flow: "ltr" });
  assert.deepEqual(twoWay("Ticket 5511 · تحديث الضمان · العميل الجديد"), { head: "Ticket 5511", rest: "تحديث الضمان · العميل الجديد", flow: "rtl" });
});

test("a title in one direction, or with no break, stays whole", () => {
  assert.equal(twoWay("Ready for payment 147 · Mohamed Hassan"), null);
  assert.equal(twoWay("منى عادل · موعد التسليم"), null);
  assert.equal(twoWay("Hassan Trading"), null);
  assert.equal(twoWay(" · Hassan Trading"), null);
  assert.equal(twoWay("منى عادل · "), null);
});

test("a two-way title is one clamped line box in its last part's direction, each part kept in its own", () => {
  assert.equal(title("منى عادل · Delivery date for the Maadi order"), '<bdi dir="ltr" class="rw-desk-title"><bdi dir="auto">منى عادل</bdi> · <bdi dir="auto">Delivery date for the Maadi order</bdi></bdi>');
  assert.match(title("Ticket 5511 · تحديث الضمان"), /^<bdi dir="rtl" class="rw-desk-title"><bdi dir="auto">Ticket 5511<\/bdi> · <bdi dir="auto">/);
});

test("any other title is drawn as before", () => {
  assert.equal(title("Ready for payment 147 · Mohamed Hassan"), '<bdi dir="auto" class="rw-desk-title">Ready for payment 147 · Mohamed Hassan</bdi>');
});
