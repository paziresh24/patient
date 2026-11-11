import test from "node:test";
import assert from "node:assert/strict";
import { chatPathAfterCall } from "./callRoom.js";

test("goes back to the chat the call belongs to", () => {
  assert.equal(chatPathAfterCall("7"), "/chats/7");
  assert.equal(chatPathAfterCall(7), "/chats/7");
});

test("falls back to the chat list for a missing or unsafe ticket", () => {
  assert.equal(chatPathAfterCall(null), "/chats");
  assert.equal(chatPathAfterCall("../x"), "/chats");
});

test("the room does not leave on beforeunload (the speaker's app link fires it)", async () => {
  const { callRoomOptions } = await import("./callRoom.js");
  const opts = callRoomOptions({ echoCancellation: true });
  assert.equal(opts.disconnectOnPageLeave, false);
  assert.deepEqual(opts.audioCaptureDefaults, { echoCancellation: true });
});

test("in the app the speaker survives a reconnect, so the button toggles back off", async () => {
  const { speakerAfterJoin } = await import("./callRoom.js");
  assert.equal(speakerAfterJoin(true, true), true);
  assert.equal(speakerAfterJoin(false, true), false);
  assert.equal(speakerAfterJoin(true, false), false);
  assert.equal(speakerAfterJoin(undefined, true), false);
});
