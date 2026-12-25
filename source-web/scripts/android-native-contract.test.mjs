import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import test from "node:test";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../..");
const read = (path) => readFile(resolve(root, path), "utf8");

const manifest = await read("android/app/src/main/AndroidManifest.xml");
const main = await read("android/app/src/main/java/ru/shiftdva/app/MainActivity.java");
const scheduler = await read("android/app/src/main/java/ru/shiftdva/app/AlarmScheduler.java");
const prefs = await read("android/app/src/main/java/ru/shiftdva/app/ShiftPrefs.java");
const receiver = await read("android/app/src/main/java/ru/shiftdva/app/AlarmReceiver.java");
const service = await read("android/app/src/main/java/ru/shiftdva/app/RingService.java");
const boot = await read("android/app/src/main/java/ru/shiftdva/app/BootReceiver.java");
const mobile = await read("source-web/src/mobile-main.tsx");

test("Android manifest declares alarm, notification, boot and full-screen capabilities", () => {
  for (const permission of [
    "SCHEDULE_EXACT_ALARM",
    "POST_NOTIFICATIONS",
    "RECEIVE_BOOT_COMPLETED",
    "USE_FULL_SCREEN_INTENT",
    "FOREGROUND_SERVICE",
    "VIBRATE",
  ]) assert.match(manifest, new RegExp(`android.permission.${permission}`));
  for (const component of [".MainActivity", ".AlarmActivity", ".AlarmReceiver", ".BootReceiver", ".RingService"])
    assert.ok(manifest.includes(`android:name="${component}"`), `missing ${component}`);
});

test("native bridge synchronizes web settings and exposes Android permission screens", () => {
  for (const method of ["syncAlarms", "getDismissedKeys", "requestExactAlarmPermission", "requestFullScreenIntentPermission", "openAlarmSettings"])
    assert.ok(main.includes(method), `missing bridge method ${method}`);
  assert.match(mobile, /workOnly:\s*a\.workDaysOnly/);
  assert.match(mobile, /useShift\.subscribe\(sync\)/);
  assert.match(mobile, /Budi5kaSyncDismissed/);
});

test("system scheduler uses exact wake-up alarms and a rolling future window", () => {
  assert.match(scheduler, /RTC_WAKEUP/);
  assert.match(scheduler, /setExactAndAllowWhileIdle/);
  assert.match(scheduler, /d<62/);
  assert.match(scheduler, /workOnly/);
  assert.match(prefs, /Math\.floorMod/);
});

test("alarm events start the foreground ring service and reschedule future alarms", () => {
  assert.match(receiver, /startForegroundService/);
  assert.match(receiver, /AlarmScheduler\.scheduleAll/);
  assert.match(service, /setFullScreenIntent\(full,true\)/);
  assert.match(service, /RingtoneManager\.TYPE_ALARM/);
  assert.match(service, /VIBRATION/);
  assert.match(service, /PARTIAL_WAKE_LOCK/);
  assert.match(service, /releaseWakeLock\(\)/);
  assert.match(boot, /scheduleAll/);
});

test("native dismissal is persisted and can be imported into the web UI", () => {
  assert.match(prefs, /static void dismiss\(/);
  assert.match(prefs, /putString\("dismissed"/);
  assert.match(main, /getDismissedKeys/);
  assert.match(mobile, /dismissKey\(key\)/);
});
