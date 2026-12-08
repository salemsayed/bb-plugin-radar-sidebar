import assert from "node:assert/strict";
import { test } from "node:test";
import { rtlParts } from "../components/radar/rtlRuns";

const runs = (text: string) => (rtlParts(text) ?? []).flatMap(part => typeof part === "string" ? [] : [part.rtl]);

test("an Arabic name with a bracketed part stays one right-to-left run", () => {
  assert.deepEqual(runs("Footer and privacy policy: «احمد وشريف مهدي وشركاهم (الربيع للأدوات الكهربائية)». It's also the legal name."), ["احمد وشريف مهدي وشركاهم (الربيع للأدوات الكهربائية)"]);
  assert.deepEqual(runs("About page: «أحمد سيد عبدالجواد وشركاه للربيع للأدوات الكهربائية»."), ["أحمد سيد عبدالجواد وشركاه للربيع للأدوات الكهربائية"]);
});

test("digits and a Latin aside inside an Arabic phrase do not split it, and separate names stay separate", () => {
  assert.deepEqual(runs("Ship to شارع 9 المعادي today"), ["شارع 9 المعادي"]);
  assert.deepEqual(runs("Brand شركة (Meta) للتسويق wins"), ["شركة (Meta) للتسويق"]);
  assert.deepEqual(runs("Pick «أحمد» (recommended) or «محمد»"), ["أحمد", "محمد"]);
  assert.deepEqual(runs("Rename أحمد to see (the note)"), ["أحمد"]);
});

test("text with no Latin outside its Arabic is left whole", () => {
  assert.equal(rtlParts("الصندوق جاهز (الطباعة غدا)"), null);
  assert.equal(rtlParts("Nothing Arabic here"), null);
});
