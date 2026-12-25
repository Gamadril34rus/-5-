import React from "react";
import { createRoot } from "react-dom/client";
import { ShiftApp } from "@/components/shift-app";
import { useShift } from "@/lib/shift-store";
import "./styles.css";

declare global {
  interface Window {
    Budi5ka?: { getPlatform: () => string; getDismissedKeys: () => string; syncAlarms: (json: string) => void; requestExactAlarmPermission: () => void; requestFullScreenIntentPermission: () => void; openAlarmSettings: () => void; stopAlarm: () => void; testAlarm: () => void; snoozeAlarm: (label: string) => void; platform: string };
    Budi5kaSyncDismissed?: () => void;
  }
}

function syncDismissedFromAndroid() {
  try {
    const raw = window.Budi5ka?.getDismissedKeys?.() ?? "[]";
    const keys = JSON.parse(raw) as unknown;
    if (Array.isArray(keys)) {
      for (const key of keys) {
        if (typeof key === "string" && key && !useShift.getState().dismissed.includes(key)) {
          useShift.getState().dismissKey(key);
        }
      }
    }
  } catch (e) {
    console.error("Native dismissed-alarm sync failed", e);
  }
}

function NativeAlarmSync() {
  React.useEffect(() => {
    window.Budi5kaSyncDismissed = syncDismissedFromAndroid;
    syncDismissedFromAndroid();
    let lastPayload = "";
    const sync = () => {
      const s = useShift.getState();
      const payload = {
        anchorISO: s.anchorISO, workDays: s.workDays, offDays: s.offDays,
        alarms: s.alarms.map(a => ({ id:a.id, label:a.label, hour:a.hour, minute:a.minute, enabled:a.enabled, workOnly:a.workDaysOnly })),
        sound:s.sound, vibrate:s.vibrate, snoozeMin:s.snoozeMin
      };
      const serialized = JSON.stringify(payload);
      if (serialized === lastPayload) return;
      lastPayload = serialized;
      try { window.Budi5ka?.syncAlarms(serialized); } catch (e) { console.error("Native alarm sync failed", e); }
    };
    sync();
    const unsubscribe = useShift.subscribe(sync);
    return () => {
      delete window.Budi5kaSyncDismissed;
      unsubscribe();
    };
  }, []);
  return null;
}

function App() { return <><NativeAlarmSync/><ShiftApp/></>; }

createRoot(document.getElementById("root")!).render(<React.StrictMode><App/></React.StrictMode>);
