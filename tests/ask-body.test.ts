import assert from "node:assert/strict";
import { test } from "node:test";
import { askBody, shortAsk, type AskBlock, type Span } from "../components/radar/askBody";

const AUDIT = "Ads audit 1 of 8, the factory (biggest money item). Today's runs passed 0 of 36, 4 of 54, 10 of 48. Two causes the audit got right: layout A passes 4 of about 160 tries, and one product gets hammered. My fix: drop layout A, max 6 tries per product a day. QA gates stay as they are.";
const NAMES = "Item 15 is live: the footer shows the policy links once.\n\nAudit item 16 of 17 (P2): company name. True, two names on the site:\n- Footer and privacy policy: «احمد وشريف مهدي وشركاهم (الربيع للأدوات الكهربائية)».\n- About page: «أحمد سيد عبدالجواد وشركاه للربيع للأدوات الكهربائية».\nMy recommendation: use the footer name on the About page too. Which is the legal company name?";

const marked = (spans: Span[]) => spans.map(span => span.strong ? `[${span.text}]` : span.text).join("");
const outline = (blocks: AskBlock[]) => blocks.map(block => block.kind === "text" ? `P ${marked(block.spans)}` : block.kind === "quote" ? `Q ${block.text}` : `${block.marker}@${block.start} ${block.items.map(marked).join(" | ")}`);

test("a short one-line ask stays a single headline, and anything longer gets the readable layout", () => {
  assert.equal(shortAsk("Send the draft to Sherif as written?"), true);
  assert.equal(shortAsk(AUDIT), false);
  assert.equal(shortAsk("Two lines\nhere?"), false);
});

test("lines become paragraphs and real lists, short lead-in labels are bold, and the closing question is held apart", () => {
  const body = askBody(NAMES);
  assert.deepEqual(outline(body.blocks), [
    "P [Item 15 is live:] the footer shows the policy links once.",
    "P [Audit item 16 of 17 (P2):] company name. True, two names on the site:",
    "bullet@1 [Footer and privacy policy:] «احمد وشريف مهدي وشركاهم (الربيع للأدوات الكهربائية)». | [About page:] «أحمد سيد عبدالجواد وشركاه للربيع للأدوات الكهربائية».",
    "P [My recommendation:] use the footer name on the About page too.",
  ]);
  assert.equal(body.asking, "Which is the legal company name?");
  assert.equal(body.requirement, null);
});

test("one long paragraph opens with its first sentence and lists the rest, and a closing lead-in introduces what follows", () => {
  assert.deepEqual(outline(askBody(AUDIT).blocks), [
    "P Ads audit 1 of 8, the factory (biggest money item).",
    "bullet@1 Today's runs passed 0 of 36, 4 of 54, 10 of 48. | [Two causes the audit got right:] layout A passes 4 of about 160 tries, and one product gets hammered. | [My fix:] drop layout A, max 6 tries per product a day. | QA gates stay as they are.",
  ]);
  const body = askBody("The other two columns are empty for two reasons. Attendance: the November run was calculated before the sheet import, so a recalculation gives 0 deductions. Overtime and tax: the sheet import only reads fingerprints and day codes, not those columns. Add to the approved fix: (4) create the standard attendance rule from 24 Oct, (5) bring each month's overtime from the sheet. Go?");
  assert.deepEqual(outline(body.blocks), [
    "P The other two columns are empty for two reasons.",
    "bullet@1 [Attendance:] the November run was calculated before the sheet import, so a recalculation gives 0 deductions. | [Overtime and tax:] the sheet import only reads fingerprints and day codes, not those columns.",
    "P [Add to the approved fix:]",
    "number@4 create the standard attendance rule from 24 Oct | bring each month's overtime from the sheet.",
  ]);
  assert.equal(body.asking, "Go?");
});

test("inline lettered and dash lists split out, markdown bold shows as bold, and a lone question in the body stands out", () => {
  assert.deepEqual(outline(askBody("Ads audit 7 of 8, the small items in one go. Apply: (a) add basket size to the report. (b) Fix the problem card's headline. (c) Add buyers' questions to the hook finder. Apply all three?").blocks), [
    "P Ads audit 7 of 8, the small items in one go. Apply:",
    "letter@1 add basket size to the report. | Fix the problem card's headline. | Add buyers' questions to the hook finder.",
  ]);
  assert.deepEqual(outline(askBody("**Payroll phase 1:** live, and the old tables are deleted. - **Sales deductions:** November went from 60,158.34 to 43,433.34. - **Old screens:** the old page is gone.").blocks), [
    "P [Payroll phase 1:] live, and the old tables are deleted.",
    "bullet@1 [Sales deductions:] November went from 60,158.34 to 43,433.34. | [Old screens:] the old page is gone.",
  ]);
  const middle = askBody("Entry form, the 12 chip: a factory day counts 8 hours per worker, and out-of-line hours only fill what is missing. The block also uses 8. So 12 hours out of line would always be refused. Should out-of-line be allowed past 8 hours? I recommend keeping 8 for now.");
  assert.equal(middle.asking, null);
  assert.ok(outline(middle.blocks)[1]!.includes("[Should out-of-line be allowed past 8 hours?]"));
});

test("a draft to approve shows as a quote, with the question that asks about it moved under it", () => {
  const draft = "«وعليكم السلام يا أستاذ أحمد، آسفين على المشكلة دي. هنبدّل لحضرتك اللمبة والموديول بقطع جديدة بلاش.»";
  const send = askBody(`BQ5607: buyer says the module is dead. Two items need a swap with your go. Send this reply offering a free exchange of both? ${draft}`);
  assert.deepEqual(outline(send.blocks), ["P [BQ5607:] buyer says the module is dead. Two items need a swap with your go.", `Q ${draft}`]);
  assert.equal(send.asking, "Send this reply offering a free exchange of both?");
  const sent = askBody("We already told the buyer by mail. Shall I re-create the order and ship it with Bosta? Reply already sent from sales@: «Sorry about that, the cancellation was a mistake on our side.»");
  assert.deepEqual(outline(sent.blocks), ["P We already told the buyer by mail. Reply already sent from sales@:", "Q «Sorry about that, the cancellation was a mistake on our side.»"]);
  assert.equal(sent.asking, "Shall I re-create the order and ship it with Bosta?");
});

test("the requirement bots core adds under a task question becomes a footnote, and the question above it is still held apart", () => {
  const body = askBody("Auto-cancel was tested on a copy of Bricks. One case wasn't tested. OK as is, or test that case too?\nRequirement: Closing a reopened inspection cancels its Bricks return");
  assert.equal(body.asking, "OK as is, or test that case too?");
  assert.equal(body.requirement, "Closing a reopened inspection cancels its Bricks return");
  assert.deepEqual(outline(body.blocks), ["P Auto-cancel was tested on a copy of Bricks. One case wasn't tested."]);
});

test("sentences never split inside a quote or a decimal, Arabic question marks count, and a question followed by its choices stays in place", () => {
  assert.equal(askBody("Totals are EGP 1,039.5 and 2.5 kg per box. Order 10 now?").asking, "Order 10 now?");
  assert.equal(askBody("Ship the lamp e.g. tomorrow?").asking, "Ship the lamp e.g. tomorrow?");
  assert.equal(askBody("المخزن جاهز. هل أطبع الملصقات؟").asking, "هل أطبع الملصقات؟");
  const quoted = askBody("Checked live: the audit is out of date. The lamp now shows 7 reviews from recent buyers. My recommendation: replace the reply with «النسخة دي قديمة. الحالية فيها بطارية.» and put the new review first. Small job, nothing deleted.");
  assert.ok(outline(quoted.blocks).some(line => line.includes("«النسخة دي قديمة. الحالية فيها بطارية.» and put the new review first.")));
  const listed = askBody("Which box?\n- Matte\n- Kraft");
  assert.equal(listed.asking, null);
  assert.deepEqual(outline(listed.blocks), ["P [Which box?]", "bullet@1 Matte | Kraft"]);
});

test("a title that only repeats the first line is dropped, a distinct one stays, numbered lines keep their numbers, and a dash without a space is not a list", () => {
  assert.equal(askBody(NAMES, "Item 15 is live: the footer shows the policy links once.").title, null);
  assert.equal(askBody(NAMES, "Item 15 is live: the footer…").title, null, "a cut title counts as a repeat too");
  const body = askBody("Two choices for the outer box:\n2. Matte black, 10 pcs\n3. Kraft, 10 pcs\nShould I order samples?\n- Matte is EGP 4 more\nWhich one do you want?", "Outer box stencil");
  assert.equal(body.title, "Outer box stencil");
  assert.deepEqual(outline(body.blocks), ["P [Two choices for the outer box:]", "number@2 Matte black, 10 pcs | Kraft, 10 pcs", "P [Should I order samples?]", "bullet@1 Matte is EGP 4 more"]);
  assert.equal(body.asking, "Which one do you want?");
  assert.deepEqual(askBody("Path: /home/x\n-5% is the cap\nOK to go ahead.").blocks.map(b => b.kind), ["text", "text", "text"]);
});
