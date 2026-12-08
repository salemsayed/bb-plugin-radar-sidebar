import assert from "node:assert/strict";
import { test } from "node:test";
import { askBody, shortAsk } from "../components/radar/askBody";

const STORE = "Item 15 is live: the footer shows the policy links once.\n\nAudit item 16 of 17 (P2): company name. True, two names on the site:\n- Footer and privacy policy: «احمد وشريف مهدي وشركاهم (الربيع للأدوات الكهربائية)». It's also the legal name on our Meta business verification.\n- About page: «أحمد سيد عبدالجواد وشركاه للربيع للأدوات الكهربائية».\nMy recommendation: use the footer name on the About page too (only the name changes, twice). The audit's full About page rewrite with showroom photos is a separate, bigger job, so skip it unless you want it.\nWhich is the legal company name?";

test("a multi-line ask reads as paragraphs and a real list, with its closing question held apart and its title not repeated", () => {
  const body = askBody(STORE, "Item 15 is live: the footer shows the policy links once.");
  assert.equal(body.title, null, "a title that only repeats the first line is not shown twice");
  assert.deepEqual(body.blocks.map(b => b.kind), ["text", "text", "list", "text"]);
  assert.deepEqual(body.blocks[2], { kind: "list", start: null, items: [
    "Footer and privacy policy: «احمد وشريف مهدي وشركاهم (الربيع للأدوات الكهربائية)». It's also the legal name on our Meta business verification.",
    "About page: «أحمد سيد عبدالجواد وشركاه للربيع للأدوات الكهربائية».",
  ] });
  assert.equal(body.asking, "Which is the legal company name?");
  assert.equal(askBody(STORE, "Item 15 is live: the footer…").title, null, "a cut title counts as a repeat too");
});

test("a distinct title stays, numbered lists keep their numbers, and only a closing question is held apart", () => {
  const body = askBody("Two choices for the outer box:\n2. Matte black, 10 pcs\n3. Kraft, 10 pcs\nShould I order samples?\n- Matte is EGP 4 more\nWhich one do you want?", "Outer box stencil");
  assert.equal(body.title, "Outer box stencil");
  assert.deepEqual(body.blocks.map(b => b.kind), ["text", "list", "text", "list"]);
  assert.deepEqual(body.blocks[1], { kind: "list", start: 2, items: ["Matte black, 10 pcs", "Kraft, 10 pcs"] });
  assert.equal(body.asking, "Which one do you want?");
  assert.equal(askBody("الصندوق جاهز.\nهل أطبعه؟").asking, "هل أطبعه؟", "an Arabic question mark counts");
  const listed = askBody("Which box?\n- Matte\n- Kraft");
  assert.equal(listed.asking, null, "a question followed by its choices stays in place");
  assert.deepEqual(listed.blocks.map(b => b.kind), ["text", "list"]);
  assert.deepEqual(askBody("Path: /home/x\n-5% is the cap\nOK to go ahead.").blocks.map(b => b.kind), ["text", "text", "text"], "a dash without a space is not a list");
});

test("a long single paragraph gets the readable layout and its closing question sentence is held apart, while a short ask stays one line", () => {
  assert.equal(shortAsk("Send the draft to Sherif as written?"), true);
  const long = "Ads audit 1 of 8, the factory (biggest money item). Today's runs passed 0 of 36, 4 of 54, 10 of 48. My fix: drop layout A and cap tries at 6 per product a day. Apply it as recommended?";
  assert.equal(shortAsk(long), false);
  const body = askBody(long);
  assert.equal(body.asking, "Apply it as recommended?");
  assert.deepEqual(body.blocks, [{ kind: "text", text: "Ads audit 1 of 8, the factory (biggest money item). Today's runs passed 0 of 36, 4 of 54, 10 of 48. My fix: drop layout A and cap tries at 6 per product a day." }]);
  assert.equal(askBody("Totals are EGP 1,039.5 and 2.5 kg per box. Order 10 now?").asking, "Order 10 now?", "decimals do not split sentences");
  assert.equal(askBody("المخزن جاهز. هل أطبع الملصقات؟").asking, "هل أطبع الملصقات؟");
});
