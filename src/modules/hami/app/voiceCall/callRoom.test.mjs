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

test("a reset to idle drops the last call's timer and speaker", async () => {
  const { applyPatch } = await import("./callRoom.js");
  const IDLE = { phase: "idle" };
  const ended = { phase: "ended", startedAt: 1000, speaker: true, call: { id: 135 } };
  const next = applyPatch(ended, IDLE, IDLE);
  assert.equal(next.startedAt, undefined);
  assert.equal(next.speaker, undefined);
  assert.equal(next.phase, "idle");
  // a normal patch still merges
  assert.deepEqual(applyPatch({ a: 1, b: 2 }, { b: 3 }, IDLE), { a: 1, b: 3 });
  assert.deepEqual(applyPatch({ a: 1 }, (p) => ({ ...p, c: 4 }), IDLE), { a: 1, c: 4 });
});

test("a new call starts clean, the same call keeps its own state", async () => {
  const { stateForCall } = await import("./callRoom.js");
  const IDLE = { phase: "idle" };
  const prev = { phase: "ended", startedAt: 1000, speaker: true, call: { id: 135 } };
  assert.equal(stateForCall(prev, { id: 137 }, IDLE), IDLE);
  assert.equal(stateForCall(prev, { id: "135" }, IDLE), prev);
  assert.equal(stateForCall({ phase: "idle" }, { id: 1 }, IDLE), IDLE);
});

test("the app's call tag only counts for its own call", async () => {
  const { tagMatchesCall } = await import("./callRoom.js");
  assert.equal(tagMatchesCall("call:hami-161", 161), true);
  assert.equal(tagMatchesCall("call:hami-161", "161"), true);
  assert.equal(tagMatchesCall("call:hami-161", 166), false);
  assert.equal(tagMatchesCall("call:hami-161", null), true);
  assert.equal(tagMatchesCall("", 161), false);
  assert.equal(tagMatchesCall("legacy", 161), true);
});
