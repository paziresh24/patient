import test from "node:test";
import assert from "node:assert/strict";
import { ringsNatively } from "./nativeRing.js";

const ANDROID = "Mozilla/5.0 (Linux; Android 14; SM-S911B) Chrome/130";
const DESKTOP = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130";

test("page stays silent on Android when the app rings natively", () => {
  assert.equal(ringsNatively({ nativeRing: true }, ANDROID), true);
});
test("desktop pages keep ringing", () => {
  assert.equal(ringsNatively({ nativeRing: true }, DESKTOP), false);
});
test("no native ring flag: the page rings", () => {
  assert.equal(ringsNatively({ nativeRing: false }, ANDROID), false);
  assert.equal(ringsNatively(null, ANDROID), false);
});
