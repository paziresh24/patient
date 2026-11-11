import test from "node:test";
import assert from "node:assert/strict";

test("reads the call and the grant; nothing without both", async () => {
  const { readLockParams } = await import("./lockCall.js");
  assert.deepEqual(readLockParams("?call=41&ticket=7", "#g=abc.def"), { callId: 41, grant: "abc.def" });
  assert.equal(readLockParams("?call=41", ""), null);
  assert.equal(readLockParams("", "#g=abc"), null);
  assert.equal(readLockParams("?call=x", "#g=abc"), null);
});

test("every request carries the grant and never the cookies", async () => {
  const { joinInfo } = await import("./lockCall.js");
  const seen = [];
  const fake = async (url, init) => {
    seen.push({ url, init });
    const body = url.includes("/token") ? { status: "OK", data: { url: "wss://x", token: "t" } } : { status: "OK", data: {} };
    return { ok: true, status: 200, json: async () => body };
  };
  assert.deepEqual(await joinInfo({ url: (p) => `https://h${p}`, fetch: fake }, "G", 41, "lock-1"), { url: "wss://x", token: "t" });
  assert.equal(seen.length, 2);
  for (const r of seen) {
    assert.equal(r.init.headers["X-Call-Grant"], "G");
    assert.equal(r.init.credentials, "omit");
  }
  assert.match(seen[0].url, /\/voice-calls\/41\/accept/);
  assert.match(seen[1].url, /\/voice-calls\/41\/token\?device=lock-1/);
});

test("an already accepted call still joins; any other failure stops", async () => {
  const { joinInfo } = await import("./lockCall.js");
  const reply = (status, body) => ({ ok: status < 300, status, json: async () => body });
  const accepted = async (url) => (url.includes("/accept") ? reply(409, { status: "ERROR" }) : reply(200, { data: { url: "u", token: "t" } }));
  assert.deepEqual(await joinInfo({ url: (p) => p, fetch: accepted }, "G", 41, "d"), { url: "u", token: "t" });
  const gone = async () => reply(401, { status: "UNAUTHORIZED", message: "این تماس دیگر در دسترس نیست." });
  await assert.rejects(joinInfo({ url: (p) => p, fetch: gone }, "G", 41, "d"), /دیگر در دسترس نیست/);
});

test("clock", async () => {
  const { clock } = await import("./lockCall.js");
  assert.equal(clock(0), "00:00");
  assert.equal(clock(65000), "01:05");
});
