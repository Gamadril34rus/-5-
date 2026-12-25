export type AlarmSpec = {
  id: string;
  label: string;
  hour: number;
  minute: number;
  enabled: boolean;
  workDaysOnly: boolean;
};

export type SnoozeSpec = { until: number; label: string; key: string } | null;

export type Due = { key: string; label: string; at: Date };

export type Ring = { at: Date; alarmId: string; label: string };

export const PATTERNS = [
  { id: "2-2", title: "2/2", name: "2 через 2", work: 2, off: 2, hint: "Два дня работа, два дома" },
  { id: "1-1", title: "1/1", name: "1 через 1", work: 1, off: 1, hint: "День через день" },
  { id: "3-3", title: "3/3", name: "3 через 3", work: 3, off: 3, hint: "Три рабочих, три выходных" },
  { id: "1-3", title: "1/3", name: "1 через 3", work: 1, off: 3, hint: "Одни сутки через трое" },
  { id: "5-2", title: "5/2", name: "5 через 2", work: 5, off: 2, hint: "Пять рабочих и два выходных" },
] as const;

const GRACE_MS = 10 * 60 * 1000;

export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function parseISODate(iso: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return new Date(2026, 0, 1);
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

/** Local calendar day index. DST-safe: uses the Y-M-D, not the instant. */
export function dayIndex(d: Date): number {
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
}

export function cycleLength(work: number, off: number): number {
  return Math.max(1, work) + Math.max(1, off);
}

export function positionOn(date: Date, anchorISO: string, work: number, off: number): number {
  const len = cycleLength(work, off);
  const delta = dayIndex(date) - dayIndex(parseISODate(anchorISO));
  return ((delta % len) + len) % len;
}

export function isWorkDay(date: Date, anchorISO: string, work: number, off: number): boolean {
  return positionOn(date, anchorISO, work, off) < Math.max(1, work);
}

export function anchorForPosition(today: Date, position: number, work: number, off: number): string {
  const len = cycleLength(work, off);
  const pos = ((position % len) + len) % len;
  const utc = new Date((dayIndex(today) - pos) * 86_400_000);
  return `${utc.getUTCFullYear()}-${pad2(utc.getUTCMonth() + 1)}-${pad2(utc.getUTCDate())}`;
}

export function positionPhrase(pos: number, work: number, off: number): string {
  const len = cycleLength(work, off);
  const p = ((pos % len) + len) % len;
  const workN = Math.max(1, work);
  if (p < workN) {
    return workN === 1 ? "рабочий день" : `${p + 1}-й рабочий день`;
  }
  const n = p - workN + 1;
  return off <= 1 ? "выходной" : `${n}-й выходной`;
}

export function formatAhead(now: Date, at: Date): string {
  const ms = at.getTime() - now.getTime();
  if (ms < 45_000) return "меньше минуты";
  const mins = Math.round(ms / 60_000);
  const days = Math.floor(mins / (60 * 24));
  const hours = Math.floor((mins - days * 60 * 24) / 60);
  const m = mins % 60;
  if (days > 0) return `${days} д ${hours} ч`;
  if (hours > 0) return `${hours} ч ${m} мин`;
  return `${m} мин`;
}

export function formatWhen(at: Date, now: Date): string {
  const atIso = toISODate(at);
  if (atIso === toISODate(now)) return "Сегодня";
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  if (atIso === toISODate(tomorrow)) return "Завтра";
  return new Intl.DateTimeFormat("ru-RU", {
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(at);
}

export function formatToday(d: Date): string {
  const value = new Intl.DateTimeFormat("ru-RU", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(d);
  return value.charAt(0).toLocaleUpperCase("ru-RU") + value.slice(1);
}

export function upcomingRings(
  now: Date,
  anchorISO: string,
  work: number,
  off: number,
  alarms: readonly AlarmSpec[],
  limit = 4,
): Ring[] {
  const out: Ring[] = [];
  for (let add = 0; add < 48 && out.length < limit; add++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + add);
    const workDay = isWorkDay(day, anchorISO, work, off);
    const dayRings: Ring[] = [];
    for (const alarm of alarms) {
      if (!alarm.enabled) continue;
      if (alarm.workDaysOnly && !workDay) continue;
      const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), alarm.hour, alarm.minute, 0, 0);
      if (at.getTime() <= now.getTime()) continue;
      dayRings.push({ at, alarmId: alarm.id, label: alarm.label || "Будильник" });
    }
    dayRings.sort((a, b) => a.at.getTime() - b.at.getTime());
    for (const ring of dayRings) {
      if (out.length < limit) out.push(ring);
    }
  }
  return out;
}

export function findDue(
  now: Date,
  anchorISO: string,
  work: number,
  off: number,
  alarms: readonly AlarmSpec[],
  dismissed: readonly string[],
  snooze: SnoozeSpec,
): Due | null {
  if (snooze && !dismissed.includes(snooze.key)) {
    const dt = now.getTime() - snooze.until;
    if (dt >= 0 && dt <= GRACE_MS) {
      return { key: snooze.key, label: snooze.label || "Будильник", at: new Date(snooze.until) };
    }
  }
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  for (let i = 0; i < 2; i++) {
    const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const workDay = isWorkDay(day, anchorISO, work, off);
    for (const alarm of alarms) {
      if (!alarm.enabled) continue;
      if (alarm.workDaysOnly && !workDay) continue;
      const at = new Date(
        day.getFullYear(),
        day.getMonth(),
        day.getDate(),
        alarm.hour,
        alarm.minute,
        0,
        0,
      );
      const key = `${toISODate(day)}|${alarm.id}`;
      if (dismissed.includes(key)) continue;
      const dt = now.getTime() - at.getTime();
      if (dt >= 0 && dt <= GRACE_MS) {
        return { key, label: alarm.label || "Будильник", at };
      }
    }
  }
  return null;
}
