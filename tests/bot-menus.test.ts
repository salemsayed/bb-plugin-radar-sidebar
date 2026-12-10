import assert from "node:assert/strict";
import { test } from "node:test";

test("the bot chat's work action says what waits on you", async () => {
  const { botWorkLabel } = await import("../components/radar/BotWorkHeaderAction");
  assert.equal(botWorkLabel(2), "Bot work: 2 for you");
  assert.equal(botWorkLabel(0), "Bot work");
});
