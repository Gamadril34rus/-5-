import { create } from "zustand";
import { persist } from "zustand/middleware";
import { anchorForPosition, toISODate, type AlarmSpec, type SnoozeSpec } from "@/lib/shift";

export type Alarm = AlarmSpec;

type Data = {
  anchorISO: string;
  workDays: number;
  offDays: number;
  alarms: Alarm[];
  sound: boolean;
  vibrate: boolean;
  keepAwake: boolean;
  snoozeMin: number;
  dismissed: string[];
  snooze: SnoozeSpec;
};

type Actions = {
  setPattern: (work: number, off: number) => void;
  setAnchorISO: (iso: string) => void;
  setTodayAsPosition: (position: number) => void;
  bump: (id: string, field: "hour" | "minute", delta: number) => void;
  patchAlarm: (id: string, patch: Partial<Omit<Alarm, "id">>) => void;
  addAlarm: () => void;
  removeAlarm: (id: string) => void;
  setSnoozeMin: (n: number) => void;
  toggle: (key: "sound" | "vibrate" | "keepAwake") => void;
  dismissKey: (key: string) => void;
  snoozeKey: (key: string, label: string) => void;
};

const DEFAULT_ALARM: Alarm = {
  id: "main",
  label: "На смену",
  hour: 6,
  minute: 30,
  enabled: true,
  workDaysOnly: true,
};

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function cleanAlarm(raw: unknown, index: number): Alarm | null {
  if (!raw || typeof raw !== "object") return null;
  const a = raw as Partial<Alarm>;
  const id = typeof a.id === "string" && a.id.trim() ? a.id.slice(0, 24) : `a${index}`;
  return {
    id,
    label: typeof a.label === "string" ? a.label.slice(0, 32) : "Будильник",
    hour: clampInt(a.hour, 0, 23, 6),
    minute: clampInt(a.minute, 0, 59, 30),
    enabled: Boolean(a.enabled),
    workDaysOnly: a.workDaysOnly !== false,
  };
}

function fresh(): Data {
  return {
    anchorISO: toISODate(new Date()),
    workDays: 2,
    offDays: 2,
    alarms: [{ ...DEFAULT_ALARM }],
    sound: true,
    vibrate: true,
    keepAwake: false,
    snoozeMin: 5,
    dismissed: [],
    snooze: null,
  };
}

export const useShift = create<Data & Actions>()(
  persist(
    (set) => ({
      ...fresh(),
      setPattern: (work, off) =>
        set({ workDays: clampInt(work, 1, 14, 2), offDays: clampInt(off, 1, 14, 2) }),
      setAnchorISO: (iso) => set({ anchorISO: iso }),
      setTodayAsPosition: (position) =>
        set((s) => ({ anchorISO: anchorForPosition(new Date(), position, s.workDays, s.offDays) })),
      bump: (id, field, delta) =>
        set((s) => ({
          alarms: s.alarms.map((alarm) => {
            if (alarm.id !== id) return alarm;
            if (field === "hour") return { ...alarm, hour: (alarm.hour + delta + 24) % 24 };
            return { ...alarm, minute: (alarm.minute + delta + 60) % 60 };
          }),
        })),
      patchAlarm: (id, patch) =>
        set((s) => ({
          alarms: s.alarms.map((alarm) => (alarm.id === id ? { ...alarm, ...patch, id: alarm.id } : alarm)),
        })),
      addAlarm: () =>
        set((s) => {
          if (s.alarms.length >= 3) return s;
          return {
            alarms: [
              ...s.alarms,
              {
                id: `a${Date.now().toString(36)}`,
                label: "Ещё один",
                hour: 7,
                minute: 0,
                enabled: true,
                workDaysOnly: true,
              },
            ],
          };
        }),
      removeAlarm: (id) =>
        set((s) => (s.alarms.length <= 1 ? s : { alarms: s.alarms.filter((alarm) => alarm.id !== id) })),
      setSnoozeMin: (n) => set({ snoozeMin: clampInt(n, 1, 30, 5) }),
      toggle: (key) => set((s) => ({ [key]: !s[key] })),
      dismissKey: (key) =>
        set((s) => ({
          dismissed: [...s.dismissed, key].slice(-40),
          snooze: s.snooze?.key === key ? null : s.snooze,
        })),
      snoozeKey: (key, label) =>
        set((s) => {
          const until = Date.now() + s.snoozeMin * 60_000;
          return {
            snooze: { until, label, key: `snooze:${until}` },
            dismissed: [...s.dismissed, key].slice(-40),
          };
        }),
    }),
    {
      name: "dva-cherez-dva",
      version: 1,
      partialize: (s) => ({
        anchorISO: s.anchorISO,
        workDays: s.workDays,
        offDays: s.offDays,
        alarms: s.alarms,
        sound: s.sound,
        vibrate: s.vibrate,
        keepAwake: s.keepAwake,
        snoozeMin: s.snoozeMin,
        dismissed: s.dismissed,
        snooze: s.snooze,
      }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<Data>;
        const base = fresh();
        const alarms = Array.isArray(p.alarms)
          ? p.alarms.map(cleanAlarm).filter((a): a is Alarm => a !== null).slice(0, 3)
          : [];
        return {
          ...current,
          anchorISO: typeof p.anchorISO === "string" ? p.anchorISO : base.anchorISO,
          workDays: clampInt(p.workDays, 1, 14, base.workDays),
          offDays: clampInt(p.offDays, 1, 14, base.offDays),
          alarms: alarms.length ? alarms : base.alarms,
          sound: p.sound !== false,
          vibrate: p.vibrate !== false,
          keepAwake: Boolean(p.keepAwake),
          snoozeMin: clampInt(p.snoozeMin, 1, 30, base.snoozeMin),
          dismissed: Array.isArray(p.dismissed)
            ? p.dismissed.filter((k): k is string => typeof k === "string").slice(-40)
            : [],
          snooze:
            p.snooze &&
            typeof p.snooze === "object" &&
            typeof p.snooze.until === "number" &&
            typeof p.snooze.key === "string"
              ? {
                  until: p.snooze.until,
                  key: p.snooze.key,
                  label: typeof p.snooze.label === "string" ? p.snooze.label : "Будильник",
                }
              : null,
        };
      },
    },
  ),
);
