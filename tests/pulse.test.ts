import assert from "node:assert/strict";
import { test } from "node:test";
import { parsePulse, pulsePreview } from "../components/radar/bots";
import { isChatDirective, withoutChatDirectives } from "../lib/chatDirectives";
import { oneLine } from "../lib/workingDigest";

const ASK = '::ask{id="itm_3274dd2a91bc"}';

test("a reply that ends with a card line shows its words, never the card line", () => {
  const reply = `I need one answer before I book the courier.\n\n${ASK}`;
  assert.equal(parsePulse(reply)?.subject, "I need one answer before I book the courier.");
  assert.equal(pulsePreview(reply), "I need one answer before I book the courier.");
});

test("a reply that is only a card line has no words to show", () => {
  assert.equal(parsePulse(ASK), null);
  assert.equal(pulsePreview(`  ${ASK}  \n`), null);
  assert.equal(parsePulse(`> ${ASK}`), null);
});

test("the sign-off after a card line is still read", () => {
  const pulse = parsePulse(`Report filed.\n::automation-report{ref="3"}\nNothing to do.`);
  assert.equal(pulse?.subject, "Report filed.");
  assert.equal(pulse?.quiet, true);
});

test("only a whole line in the card form counts as a card line", () => {
  assert.equal(isChatDirective(ASK), true);
  assert.equal(isChatDirective('::browser-preview{session="s1"}'), true);
  assert.equal(isChatDirective(`See ${ASK} above`), false);
  assert.equal(isChatDirective("::ask without braces"), false);
  assert.equal(isChatDirective("std::vector{1, 2}"), false);
  assert.equal(parsePulse(`Use ${ASK} to ask.`)?.subject, `Use ${ASK} to ask.`);
});

test("one-line text for the working peek drops card lines and keeps the rest", () => {
  assert.equal(oneLine(`Checking the order.\n${ASK}\nThen the invoice.`), "Checking the order. Then the invoice.");
  assert.equal(withoutChatDirectives(`a\r\n${ASK}\r\nb`), "a\nb");
});
