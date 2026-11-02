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
