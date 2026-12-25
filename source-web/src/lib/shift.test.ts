import assert from "node:assert/strict";
import test from "node:test";
import { findDue, isWorkDay, positionOn, upcomingRings, type AlarmSpec } from "./shift.ts";

const anchor = "2026-01-01";
const date = (offset: number) => new Date(2026, 0, 1 + offset, 12, 0, 0, 0);

test("predefined shift cycles preserve their expected positions", () => {
  assert.deepEqual(Array.from({ length: 8 }, (_, i) => positionOn(date(i), anchor, 2, 2)), [0, 1, 2, 3, 0, 1, 2, 3]);
  assert.deepEqual(Array.from({ length: 6 }, (_, i) => isWorkDay(date(i), anchor, 1, 1)), [true, false, true, false, true, false]);
  assert.deepEqual(Array.from({ length: 8 }, (_, i) => isWorkDay(date(i), anchor, 3, 3)), [true, true, true, false, false, false, true, true]);
  assert.deepEqual(Array.from({ length: 8 }, (_, i) => isWorkDay(date(i), anchor, 1, 3)), [true, false, false, false, true, false, false, false]);
  assert.deepEqual(Array.from({ length: 14 }, (_, i) => isWorkDay(date(i), anchor, 5, 2)), [true, true, true, true, true, false, false, true, true, true, true, true, false, false]);
});

test("custom cycles up to fourteen days use the full configured period", () => {
  assert.equal(positionOn(date(27), anchor, 14, 14), 27);
  assert.equal(isWorkDay(date(13), anchor, 14, 14), true);
  assert.equal(isWorkDay(date(14), anchor, 14, 14), false);
});

test("upcoming alarms respect work-only and all-days settings", () => {
  const alarms: AlarmSpec[] = [
    { id: "work", label: "Смена", hour: 6, minute: 30, enabled: true, workDaysOnly: true },
    { id: "daily", label: "Каждый день", hour: 8, minute: 0, enabled: true, workDaysOnly: false },
  ];
  const rings = upcomingRings(new Date(2026, 0, 1, 0, 0), anchor, 1, 1, alarms, 4);
  assert.deepEqual(rings.map((ring) => `${ring.alarmId}:${ring.at.getDate()}`), ["work:1", "daily:1", "daily:2", "work:3"]);
});

test("a fired alarm is due only during its grace window and can be dismissed", () => {
  const alarm: AlarmSpec = { id: "main", label: "На смену", hour: 6, minute: 30, enabled: true, workDaysOnly: true };
  const dueAt = new Date(2026, 0, 1, 6, 30);
  assert.equal(findDue(new Date(2026, 0, 1, 6, 35), anchor, 2, 2, [alarm], [], null)?.key, "2026-01-01|main");
  assert.equal(findDue(new Date(2026, 0, 1, 6, 35), anchor, 2, 2, [alarm], ["2026-01-01|main"], null), null);
  assert.equal(findDue(new Date(dueAt.getTime() + 11 * 60_000), anchor, 2, 2, [alarm], [], null), null);
});

test("snooze takes priority over the regular alarm schedule", () => {
  const snooze = { until: new Date(2026, 0, 1, 6, 40).getTime(), key: "snooze:1", label: "Отложенный" };
  const due = findDue(new Date(2026, 0, 1, 6, 41), anchor, 2, 2, [], [], snooze);
  assert.equal(due?.key, "snooze:1");
  assert.equal(due?.label, "Отложенный");
});
