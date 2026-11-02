import test from "node:test";
import assert from "node:assert/strict";
import { answerAutoCall } from "./answerFlow.js";

test("accept is sent before the microphone prompt resolves", async () => {
  const log = [];
  let allowMic;
  const micPrompt = new Promise((r) => (allowMic = r));
  const run = answerAutoCall({
    accept: async () => (log.push("accept"), { id: 1 }),
    preflight: async () => (log.push("mic-prompt"), micPrompt, await micPrompt, log.push("mic-ok")),
    connect: async () => log.push("connect"),
  });
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(log, ["accept", "mic-prompt"]);
  allowMic();
  const res = await run;
  assert.equal(res.ok, true);
  assert.deepEqual(log, ["accept", "mic-prompt", "mic-ok", "connect"]);
});

test("denied microphone returns an error and never connects", async () => {
  let connected = false;
  const res = await answerAutoCall({
    accept: async () => ({ id: 2 }),
    preflight: async () => {
      throw new Error("denied");
    },
    connect: async () => {
      connected = true;
    },
  });
  assert.equal(res.ok, false);
  assert.equal(res.micError.message, "denied");
  assert.equal(connected, false);
});
