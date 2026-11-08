import test from "node:test";
import assert from "node:assert/strict";
import { clipSlotsToWindow } from "./ovWelcomeWindow.js";

const TODAY = "2026-11-08";
const TOMORROW = "2026-11-09";
const today = { date: TODAY, slots: [{ from: "13:00", to: "23:00" }] };
const tomorrow = { date: TOMORROW, slots: [{ from: "07:30", to: "09:30" }, { from: "12:00", to: "17:30" }, { from: "20:00", to: "23:00" }] };
const visit = { date: TODAY, time: "13:30" };

test("بعد از نوبت و داخل شیفت: از الان", () => {
  assert.deepEqual(clipSlotsToWindow(today, TODAY, "14:44", visit), [{ from: "14:44", to: "23:00" }]);
});
test("قبل از نوبت و داخل شیفت: از زمان نوبت", () => {
  assert.deepEqual(clipSlotsToWindow(today, TODAY, "13:10", visit), [{ from: "13:30", to: "23:00" }]);
});
test("قبل از شروع شیفت و قبل از نوبت: از زمان نوبت", () => {
  assert.deepEqual(clipSlotsToWindow(today, TODAY, "12:36", visit), [{ from: "13:30", to: "23:00" }]);
});
test("بعد از پایان شیفت: روز امروز خالی", () => {
  assert.deepEqual(clipSlotsToWindow(today, TODAY, "23:30", visit), []);
});
test("روز بعد دست‌نخورده می‌ماند", () => {
  assert.deepEqual(clipSlotsToWindow(tomorrow, TODAY, "23:30", visit), tomorrow.slots);
});
test("نوبت فردا ۱۷:۰۰، بیمار امروز: روز نوبت از ساعت نوبت بریده می‌شود", () => {
  const v = { date: TOMORROW, time: "17:00" };
  assert.deepEqual(clipSlotsToWindow(tomorrow, TODAY, "20:00", v), [{ from: "17:00", to: "17:30" }, { from: "20:00", to: "23:00" }]);
});
test("روزِ قبل از نوبت: هیچ ساعتی", () => {
  assert.deepEqual(clipSlotsToWindow(today, TODAY, "20:00", { date: TOMORROW, time: "17:00" }), []);
});
test("نوبت فردا ۱۷:۰۰، بیمار فردا ۱۹:۲۰: از الان", () => {
  const v = { date: TOMORROW, time: "17:00" };
  assert.deepEqual(clipSlotsToWindow(tomorrow, TOMORROW, "19:20", v), [{ from: "20:00", to: "23:00" }]);
});
test("بدون نوبت: فقط الان روی امروز اثر دارد", () => {
  assert.deepEqual(clipSlotsToWindow(today, TODAY, "14:44", null), [{ from: "14:44", to: "23:00" }]);
  assert.deepEqual(clipSlotsToWindow(tomorrow, TODAY, "14:44", null), tomorrow.slots);
});
test("ساعت دقیقاً پایان شیفت: خالی", () => {
  assert.deepEqual(clipSlotsToWindow(today, TODAY, "23:00", visit), []);
});
test("شیفت تا نیمه‌شب (luthuli پایان را «00:00:00» می‌دهد) نباید حذف شود", () => {
  const night = { date: TODAY, slots: [{ from: "20:00", to: "00:00:00" }] };
  assert.deepEqual(clipSlotsToWindow(night, TODAY, "22:00", null), [{ from: "22:00", to: "00:00:00" }]);
  assert.deepEqual(clipSlotsToWindow(night, TODAY, "23:59", null), [{ from: "23:59", to: "00:00:00" }]);
});
