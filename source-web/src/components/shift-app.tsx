import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import {
  AlarmClock,
  Bell,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Moon,
  Plus,
  Trash2,
} from "lucide-react";
import { startBuzz, startRing, stopBuzz, stopRing, unlockAudio } from "@/lib/alarm-sound";
import {
  PATTERNS,
  findDue,
  formatAhead,
  formatToday,
  formatWhen,
  isWorkDay,
  pad2,
  positionOn,
  positionPhrase,
  toISODate,
  upcomingRings,
} from "@/lib/shift";
import { useShift } from "@/lib/shift-store";

const QUICK: readonly (readonly [number, number])[] = [
  [5, 0],
  [6, 0],
  [6, 30],
  [7, 0],
  [8, 0],
  [9, 0],
];

const WEEKDAYS = ["пн", "вт", "ср", "чт", "пт", "сб", "вс"] as const;

function buildMonth(year: number, month: number): (Date | null)[] {
  const first = new Date(year, month, 1);
  const offset = (first.getDay() + 6) % 7;
  const count = new Date(year, month + 1, 0).getDate();
  const cells: (Date | null)[] = [];
  for (let i = 0; i < offset; i++) cells.push(null);
  for (let day = 1; day <= count; day++) cells.push(new Date(year, month, day));
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

async function askNotify(): Promise<NotificationPermission | "unsupported"> {
  if (typeof Notification === "undefined") return "unsupported";
  if (Notification.permission !== "default") return Notification.permission;
  try {
    return await Notification.requestPermission();
  } catch {
    return "denied";
  }
}

function HoldButton({
  label,
  onFire,
  children,
}: {
  label: string;
  onFire: () => void;
  children: React.ReactNode;
}) {
  const fire = useRef(onFire);
  fire.current = onFire;
  const timers = useRef<number[]>([]);
  const fromPointer = useRef(false);

  const stop = () => {
    for (const id of timers.current) {
      window.clearTimeout(id);
      window.clearInterval(id);
    }
    timers.current = [];
  };

  useEffect(() => stop, []);

  const start = (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    fromPointer.current = true;
    stop();
    fire.current();
    const delay = window.setTimeout(() => {
      const interval = window.setInterval(() => fire.current(), 80);
      timers.current.push(interval);
    }, 320);
    timers.current.push(delay);
  };

  return (
    <button
      type="button"
      aria-label={label}
      className="grid size-12 touch-manipulation place-items-center rounded-full bg-surface-2 text-fg select-none"
      onPointerDown={start}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(event) => event.preventDefault()}
      onClick={() => {
        if (fromPointer.current) {
          fromPointer.current = false;
          return;
        }
        fire.current();
      }}
    >
      {children}
    </button>
  );
}

export function ShiftApp() {
  const [now, setNow] = useState(() => new Date());
  const [cursor, setCursor] = useState(() => new Date());
  const [testing, setTesting] = useState(false);
  const [night, setNight] = useState(false);
  const [perm, setPerm] = useState<NotificationPermission | "unknown" | "unsupported">("unknown");
  const [wakeNote, setWakeNote] = useState<string | null>(null);
  const notified = useRef<string | null>(null);

  const anchorISO = useShift((s) => s.anchorISO);
  const workDays = useShift((s) => s.workDays);
  const offDays = useShift((s) => s.offDays);
  const alarms = useShift((s) => s.alarms);
  const sound = useShift((s) => s.sound);
  const vibrate = useShift((s) => s.vibrate);
  const keepAwake = useShift((s) => s.keepAwake);
  const snoozeMin = useShift((s) => s.snoozeMin);
  const dismissed = useShift((s) => s.dismissed);
  const snooze = useShift((s) => s.snooze);
  const setPattern = useShift((s) => s.setPattern);
  const setAnchorISO = useShift((s) => s.setAnchorISO);
  const setTodayAsPosition = useShift((s) => s.setTodayAsPosition);
  const bump = useShift((s) => s.bump);
  const patchAlarm = useShift((s) => s.patchAlarm);
  const addAlarm = useShift((s) => s.addAlarm);
  const removeAlarm = useShift((s) => s.removeAlarm);
  const setSnoozeMin = useShift((s) => s.setSnoozeMin);
  const toggle = useShift((s) => s.toggle);
  const dismissKey = useShift((s) => s.dismissKey);
  const snoozeKey = useShift((s) => s.snoozeKey);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 500);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    useShift.getState().setAnchorISO(useShift.getState().anchorISO);
  }, []);

  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock);
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);

  useEffect(() => {
    if (typeof Notification === "undefined") setPerm("unsupported");
    else setPerm(Notification.permission);
  }, []);

  useEffect(() => {
    if (!keepAwake || typeof navigator === "undefined" || !("wakeLock" in navigator)) {
      if (keepAwake && typeof navigator !== "undefined" && !("wakeLock" in navigator)) {
        setWakeNote("Этот браузер не умеет держать экран. Не гасите его вручную.");
      }
      return;
    }
    let dead = false;
    let lock: { release: () => Promise<void> } | null = null;
    const request = () => {
      if (dead || document.visibilityState !== "visible") return;
      void navigator.wakeLock
        .request("screen")
        .then((sentinel) => {
          if (dead) {
            void sentinel.release();
            return;
          }
          lock = sentinel;
          setWakeNote(null);
        })
        .catch(() => {
          if (!dead) setWakeNote("Коснитесь экрана ещё раз — тогда он не погаснет.");
        });
    };
    request();
    const onVis = () => {
      if (document.visibilityState === "visible") request();
    };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pointerdown", request);
    return () => {
      dead = true;
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pointerdown", request);
      void lock?.release();
    };
  }, [keepAwake]);

  const due = findDue(now, anchorISO, workDays, offDays, alarms, dismissed, snooze);
  const active = due ?? (testing ? { key: "test", label: "Проверка звонка", at: now } : null);
  const activeKey = active?.key ?? "";

  useEffect(() => {
    if (!activeKey) return;
    const native = (window as Window & { Budi5ka?: { getPlatform?: () => string; testAlarm?: () => void; stopAlarm?: () => void } }).Budi5ka;
    if (native?.getPlatform?.() === "android") {
      if (activeKey === "test") native.testAlarm?.();
    } else {
      if (sound) startRing();
      if (vibrate) startBuzz();
    }
    return () => {
      stopRing();
      stopBuzz();
      if (activeKey === "test") native?.stopAlarm?.();
    };
  }, [activeKey, sound, vibrate]);

  useEffect(() => {
    if (!activeKey || activeKey === "test" || notified.current === activeKey) return;
    notified.current = activeKey;
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
    try {
      new Notification("Подъём", { body: active?.label || "Пора на смену" });
    } catch {
      /* notification may be blocked in an embedded preview */
    }
  }, [activeKey, active?.label]);

  const pos = positionOn(now, anchorISO, workDays, offDays);
  const working = isWorkDay(now, anchorISO, workDays, offDays);
  const phrase = positionPhrase(pos, workDays, offDays);
  const upcoming = upcomingRings(now, anchorISO, workDays, offDays, alarms, 4);
  const next = upcoming[0] ?? null;
  const anyEnabled = alarms.some((alarm) => alarm.enabled);
  const several = alarms.filter((alarm) => alarm.enabled).length > 1;
  const cycle = workDays + offDays;
  const pattern = PATTERNS.find((item) => item.work === workDays && item.off === offDays);
  const hh = pad2(now.getHours());
  const mm = pad2(now.getMinutes());
  const ss = pad2(now.getSeconds());

  const monthName = new Intl.DateTimeFormat("ru-RU", { month: "long" }).format(cursor);
  const monthLabel = `${monthName.charAt(0).toLocaleUpperCase("ru-RU")}${monthName.slice(1)} ${cursor.getFullYear()}`;
  const cells = buildMonth(cursor.getFullYear(), cursor.getMonth());
  const cols = cycle <= 2 ? "grid-cols-2" : cycle === 3 ? "grid-cols-3" : "grid-cols-4";

  const stopActive = () => {
    if (!active) return;
    try { (window as Window & { Budi5ka?: { stopAlarm: () => void } }).Budi5ka?.stopAlarm(); } catch { /* browser preview */ }
    if (active.key === "test") setTesting(false);
    else dismissKey(active.key);
  };

  const snoozeActive = () => {
    if (!active || active.key === "test") {
      setTesting(false);
      return;
    }
    try { (window as Window & { Budi5ka?: { snoozeAlarm: (label: string) => void } }).Budi5ka?.snoozeAlarm(active.label); } catch { /* browser preview */ }
    snoozeKey(active.key, active.label);
  };

  return (
    <>
      <main className="mx-auto grid w-full max-w-5xl gap-4 px-4 py-6 md:grid-cols-2 md:gap-5 md:px-8 md:py-10">
        <header className="flex items-end justify-between gap-4 md:col-span-2">
          <div>
            <p className="font-display text-xs tracking-widest text-brass uppercase">Смена</p>
            <h1 className="mt-1 font-display text-2xl leading-none md:text-4xl">Буди5ка</h1>
          </div>
          <AlarmClock className="size-8 shrink-0 text-brass" aria-hidden="true" />
        </header>

        <section className="rounded-card border border-line bg-surface px-5 py-6">
          <p className="text-sm text-muted">{formatToday(now)}</p>
          <p
            className="mt-3 flex items-end gap-2 font-display leading-none tabular-nums"
            aria-label={`Сейчас ${hh}:${mm}`}
          >
            <span className="text-6xl md:text-7xl">
              {hh}:{mm}
            </span>
            <span className="mb-1 text-2xl text-muted">{ss}</span>
          </p>
          <p
            className={`mt-5 inline-flex items-center rounded-full px-3 py-1 text-sm font-semibold ${
              working ? "bg-brass text-brass-ink" : "bg-surface-2 text-muted"
            }`}
          >
            {working ? "Рабочий" : "Выходной"} · {phrase}
          </p>
          <p className="mt-4 text-base">
            {!anyEnabled
              ? "Будильник выключен"
              : next
                ? `Подъём через ${formatAhead(now, next.at)}`
                : "Нет ближайших звонков"}
          </p>
          <p className="mt-1 text-sm text-muted">
            {!anyEnabled
              ? "Включите будильник — он будет звонить по графику."
              : !working
                ? alarms.some((alarm) => alarm.enabled && !alarm.workDaysOnly)
                  ? "Выходной, но есть звонок и на такие дни."
                  : "Выходной — будильник молчит."
                : upcoming.some((ring) => toISODate(ring.at) === toISODate(now))
                  ? "Сегодня смена, звонок ещё впереди."
                  : "Сегодня смена. Следующий звонок — в другой рабочий день."}
          </p>
          {upcoming.length > 0 ? (
            <ul className="mt-4 border-t border-line">
              {upcoming.map((ring) => (
                <li
                  key={`${ring.alarmId}-${ring.at.toISOString()}`}
                  className="flex items-baseline justify-between gap-3 border-b border-line py-3 text-sm last:border-b-0"
                >
                  <span className="text-muted">
                    {formatWhen(ring.at, now)}
                    {several ? ` · ${ring.label}` : ""}
                  </span>
                  <span className="font-semibold tabular-nums">
                    {pad2(ring.at.getHours())}:{pad2(ring.at.getMinutes())}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </section>

        <section className="rounded-card border border-line bg-surface px-5 py-5">
          <h2 className="font-display text-lg">Какой сегодня день</h2>
          <p className="mt-1 text-sm text-muted">
            {pattern ? pattern.hint : "Свой цикл"}. Нажмите, если смена уже идёт.
          </p>
          <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="График">
            {PATTERNS.map((item) => {
              const on = item.work === workDays && item.off === offDays;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={on}
                  aria-label={item.name}
                  onClick={() => setPattern(item.work, item.off)}
                  className={`min-h-11 min-w-14 rounded-full px-3 text-sm font-semibold touch-manipulation ${
                    on ? "bg-brass text-brass-ink" : "bg-surface-2 text-fg"
                  }`}
                >
                  {item.title}
                </button>
              );
            })}
          </div>
          <div className={`mt-4 grid gap-2 ${cols}`} role="group" aria-label="День цикла">
            {Array.from({ length: cycle }, (_, index) => {
              const on = pos === index;
              const isWork = index < workDays;
              const n = isWork ? index + 1 : index - workDays + 1;
              return (
                <button
                  key={index}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setTodayAsPosition(index)}
                  className={`flex min-h-16 flex-col items-center justify-center rounded-2xl px-1 touch-manipulation ${
                    on
                      ? "bg-brass text-brass-ink"
                      : isWork
                        ? "bg-surface-2 text-fg"
                        : "border border-line bg-bg text-muted"
                  }`}
                >
                  <span className="text-xs font-medium">{isWork ? "работа" : "выход"}</span>
                  <span className="font-display text-xl tabular-nums">{n}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="flex flex-col gap-3">
          {alarms.map((alarm, index) => (
            <article key={alarm.id} className="rounded-card border border-line bg-surface px-5 py-5">
              <div className="flex items-center gap-3">
                <input
                  aria-label="Название будильника"
                  value={alarm.label}
                  maxLength={32}
                  onChange={(event) => patchAlarm(alarm.id, { label: event.target.value })}
                  className="w-full bg-transparent text-base font-semibold text-fg outline-none placeholder:text-muted"
                  placeholder={index === 0 ? "На смену" : "Будильник"}
                />
                <button
                  type="button"
                  role="switch"
                  aria-checked={alarm.enabled}
                  aria-label={alarm.enabled ? "Выключить будильник" : "Включить будильник"}
                  onClick={() => {
                    const nextOn = !alarm.enabled;
                    patchAlarm(alarm.id, { enabled: nextOn });
                    if (nextOn) void askNotify().then(setPerm);
                  }}
                  className={`inline-flex h-11 shrink-0 items-center rounded-full px-4 text-sm font-semibold touch-manipulation ${
                    alarm.enabled ? "bg-brass text-brass-ink" : "bg-surface-2 text-muted"
                  }`}
                >
                  {alarm.enabled ? "Вкл" : "Выкл"}
                </button>
                {alarms.length > 1 ? (
                  <button
                    type="button"
                    aria-label="Удалить будильник"
                    onClick={() => removeAlarm(alarm.id)}
                    className="grid size-11 shrink-0 place-items-center rounded-full text-muted touch-manipulation"
                  >
                    <Trash2 className="size-5" />
                  </button>
                ) : null}
              </div>

              <div className="mt-4 flex items-center justify-center gap-3">
                <div className="flex flex-col items-center gap-2">
                  <HoldButton label="Час позже" onFire={() => bump(alarm.id, "hour", 1)}>
                    <ChevronUp className="size-5" />
                  </HoldButton>
                  <span className="font-display text-5xl tabular-nums">{pad2(alarm.hour)}</span>
                  <HoldButton label="Час раньше" onFire={() => bump(alarm.id, "hour", -1)}>
                    <ChevronDown className="size-5" />
                  </HoldButton>
                </div>
                <span className="font-display text-4xl text-muted" aria-hidden="true">
                  :
                </span>
                <div className="flex flex-col items-center gap-2">
                  <HoldButton label="Минута позже" onFire={() => bump(alarm.id, "minute", 1)}>
                    <ChevronUp className="size-5" />
                  </HoldButton>
                  <span className="font-display text-5xl tabular-nums">{pad2(alarm.minute)}</span>
                  <HoldButton label="Минута раньше" onFire={() => bump(alarm.id, "minute", -1)}>
                    <ChevronDown className="size-5" />
                  </HoldButton>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                {QUICK.map(([hour, minute]) => {
                  const on = alarm.hour === hour && alarm.minute === minute;
                  return (
                    <button
                      key={`${hour}:${minute}`}
                      type="button"
                      aria-pressed={on}
                      onClick={() => patchAlarm(alarm.id, { hour, minute })}
                      className={`min-h-11 rounded-full px-3 text-sm tabular-nums touch-manipulation ${
                        on ? "bg-brass text-brass-ink" : "bg-surface-2 text-fg"
                      }`}
                    >
                      {pad2(hour)}:{pad2(minute)}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={alarm.workDaysOnly}
                onClick={() => patchAlarm(alarm.id, { workDaysOnly: !alarm.workDaysOnly })}
                className="mt-4 flex w-full items-center justify-between gap-3 text-left text-sm touch-manipulation"
              >
                <span>Только в рабочие дни</span>
                <span
                  className={`relative h-7 w-12 shrink-0 rounded-full ${alarm.workDaysOnly ? "bg-brass" : "bg-surface-2"}`}
                >
                  <span
                    className={`switch-knob absolute top-0.5 left-0.5 size-6 rounded-full ${
                      alarm.workDaysOnly ? "translate-x-5 bg-brass-ink" : "bg-muted"
                    }`}
                  />
                </span>
              </button>
            </article>
          ))}

          {alarms.length < 3 ? (
            <button
              type="button"
              onClick={addAlarm}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-card border border-dashed border-line text-sm font-semibold text-muted touch-manipulation"
            >
              <Plus className="size-4" />
              Ещё будильник
            </button>
          ) : null}
        </section>

        <section className="rounded-card border border-line bg-surface px-5 py-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-lg">{monthLabel}</h2>
            <div className="flex gap-2">
              <button
                type="button"
                aria-label="Предыдущий месяц"
                onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}
                className="grid size-11 place-items-center rounded-full bg-surface-2 touch-manipulation"
              >
                <ChevronLeft className="size-5" />
              </button>
              <button
                type="button"
                aria-label="Следующий месяц"
                onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}
                className="grid size-11 place-items-center rounded-full bg-surface-2 touch-manipulation"
              >
                <ChevronRight className="size-5" />
              </button>
            </div>
          </div>
          <p className="mt-1 text-sm text-muted">Нажмите день — он станет первым рабочим.</p>
          <div className="mt-3 grid grid-cols-7 gap-1 text-center text-xs text-muted">
            {WEEKDAYS.map((name) => (
              <span key={name} className="py-1 uppercase">
                {name}
              </span>
            ))}
          </div>
          <div className="mt-1 grid grid-cols-7 gap-1">
            {cells.map((date, index) => {
              if (!date) return <span key={`e-${index}`} className="aspect-square w-full" />;
              const iso = toISODate(date);
              const work = isWorkDay(date, anchorISO, workDays, offDays);
              const today = iso === toISODate(now);
              const anchor = iso === anchorISO;
              return (
                <button
                  key={iso}
                  type="button"
                  aria-label={`${date.getDate()} ${work ? "рабочий" : "выходной"}${anchor ? ", первый день цикла" : ""}`}
                  aria-pressed={anchor}
                  onClick={() => setAnchorISO(iso)}
                  className={`grid aspect-square w-full place-items-center rounded-full text-sm tabular-nums touch-manipulation ${
                    work ? "bg-brass font-semibold text-brass-ink" : "text-muted"
                  } ${today ? "ring-2 ring-fg ring-offset-2 ring-offset-surface" : ""} ${
                    anchor && !work ? "ring-2 ring-brass" : ""
                  }`}
                >
                  {date.getDate()}
                </button>
              );
            })}
          </div>
          <p className="mt-4 flex items-center gap-3 text-xs text-muted">
            <span className="inline-flex items-center gap-1">
              <span className="size-3 rounded-full bg-brass" /> рабочий
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="size-3 rounded-full border border-line" /> выходной
            </span>
          </p>
        </section>

        <section className="overflow-hidden rounded-card border border-line bg-surface md:col-span-2">
          <SwitchRow
            label="Звук"
            hint="Короткий сигнал, пока не выключите"
            on={sound}
            onToggle={() => {
              unlockAudio();
              toggle("sound");
            }}
          />
          <SwitchRow label="Вибрация" hint="Если телефон её разрешает" on={vibrate} onToggle={() => toggle("vibrate")} />
          <SwitchRow
            label="Не гасить экран"
            hint={wakeNote ?? "Иначе сайт не сможет разбудить закрытый телефон"}
            on={keepAwake}
            onToggle={() => toggle("keepAwake")}
          />
          <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
            <span className="text-base font-semibold">Отложить на</span>
            <div className="grid grid-cols-3 gap-1" role="group" aria-label="Минуты отложения">
              {[5, 10, 15].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={snoozeMin === n}
                  onClick={() => setSnoozeMin(n)}
                  className={`h-11 min-w-12 rounded-full text-sm font-semibold tabular-nums touch-manipulation ${
                    snoozeMin === n ? "bg-brass text-brass-ink" : "bg-surface-2 text-fg"
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
          {(window as Window & { Budi5ka?: { getPlatform?: () => string; openAlarmSettings?: () => void; requestExactAlarmPermission?: () => void; requestFullScreenIntentPermission?: () => void } }).Budi5ka?.getPlatform?.() === "android" ? (
            <>
              <button
                type="button"
                onClick={() => (window as Window & { Budi5ka?: { requestExactAlarmPermission?: () => void } }).Budi5ka?.requestExactAlarmPermission?.()}
                className="flex min-h-14 w-full items-center gap-3 border-b border-line px-4 text-left text-base font-semibold touch-manipulation"
              >
                <Bell className="size-5 text-brass" />
                Разрешить точные будильники Android
              </button>
              <button
                type="button"
                onClick={() => (window as Window & { Budi5ka?: { requestFullScreenIntentPermission?: () => void } }).Budi5ka?.requestFullScreenIntentPermission?.()}
                className="flex min-h-14 w-full items-center gap-3 border-b border-line px-4 text-left text-base font-semibold touch-manipulation"
              >
                <Bell className="size-5 text-brass" />
                Разрешить экран будильника поверх блокировки
              </button>
              <button
                type="button"
                onClick={() => (window as Window & { Budi5ka?: { openAlarmSettings?: () => void } }).Budi5ka?.openAlarmSettings?.()}
                className="flex min-h-14 w-full items-center gap-3 px-4 text-left text-base font-semibold touch-manipulation"
              >
                <Bell className="size-5 text-brass" />
                Настройки уведомлений и батареи Android
              </button>
            </>
          ) : perm === "default" || perm === "unknown" ? (
            <button
              type="button"
              onClick={() => void askNotify().then(setPerm)}
              className="flex min-h-14 w-full items-center gap-3 px-4 text-left text-base font-semibold touch-manipulation"
            >
              <Bell className="size-5 text-brass" />
              Разрешить уведомления
            </button>
          ) : (
            <p className="px-4 py-4 text-sm text-muted">
              {perm === "granted"
                ? "Уведомления разрешены. Они придут вместе со звонком, если экран уже погас."
                : perm === "denied"
                  ? "Уведомления запрещены в настройках браузера."
                  : "Этот браузер не показывает уведомления."}
            </p>
          )}
        </section>

        <div className="flex flex-col gap-3 sm:flex-row md:col-span-2">
          <button
            type="button"
            onClick={() => {
              unlockAudio();
              setTesting(true);
            }}
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full bg-brass px-5 text-base font-semibold text-brass-ink touch-manipulation"
          >
            <Bell className="size-5" />
            Проверить звонок
          </button>
          <button
            type="button"
            onClick={() => setNight(true)}
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full border border-line bg-surface px-5 text-base font-semibold touch-manipulation"
          >
            <Moon className="size-5" />
            Ночной экран
          </button>
        </div>

        <p className="text-sm leading-relaxed text-muted md:col-span-2">
          {(window as Window & { Budi5ka?: { getPlatform?: () => string } }).Budi5ka?.getPlatform?.() === "android"
            ? "Будильники выполняются системной службой Android и продолжают работать после обычного смахивания приложения из списка последних. Для звонка поверх блокировки разрешите точные будильники, уведомления и полноэкранный экран будильника. Принудительная остановка приложения в настройках Android блокирует его будильники до следующего ручного запуска."
            : "На Android откройте меню браузера и выберите «На главный экран» — получится отдельное приложение. В браузере сигнал зависит от того, разрешено ли ему работать в фоне: сайт не может гарантированно разбудить телефон после выгрузки из памяти."}
        </p>
      </main>

      {night && !active ? (
        <button
          type="button"
          onClick={() => setNight(false)}
          className="fixed inset-0 z-40 flex flex-col items-center justify-center gap-4 bg-bg px-6 text-center"
        >
          <span className="text-sm tracking-widest text-muted uppercase">Дежурство</span>
          <span className="font-display text-6xl tabular-nums">
            {hh}:{mm}
          </span>
          <span className="text-lg text-brass">
            {next ? `Подъём в ${pad2(next.at.getHours())}:${pad2(next.at.getMinutes())}` : "Будильник молчит"}
          </span>
          <span className="text-sm text-muted">Коснитесь, чтобы открыть</span>
        </button>
      ) : null}

      {active ? (
        <div className="alarm-wash fixed inset-0 z-50 text-brass-ink" role="alertdialog" aria-label="Будильник">
          <div className="relative z-10 flex h-full flex-col items-center justify-between px-6 py-10">
            <p className="font-display text-sm tracking-widest uppercase">Подъём</p>
            <div className="text-center">
              <p className="font-display text-7xl tabular-nums">
                {pad2(active.at.getHours())}:{pad2(active.at.getMinutes())}
              </p>
              <p className="mt-4 text-2xl font-semibold">{active.label || "На смену"}</p>
              <p className="mt-2 text-base">{working ? "Рабочий день" : "Вне графика"}</p>
            </div>
            <div className="flex w-full max-w-md flex-col gap-3">
              <button
                type="button"
                onClick={snoozeActive}
                className="min-h-14 rounded-full bg-brass-ink/15 text-lg font-semibold touch-manipulation"
              >
                Отложить на {snoozeMin} мин
              </button>
              <button
                type="button"
                autoFocus
                onClick={stopActive}
                className="min-h-14 rounded-full bg-brass-ink text-lg font-semibold text-brass touch-manipulation"
              >
                Я встал
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

function SwitchRow({
  label,
  hint,
  on,
  onToggle,
}: {
  label: string;
  hint?: string;
  on: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={onToggle}
      className="flex w-full items-center justify-between gap-4 border-b border-line px-4 py-3 text-left touch-manipulation"
    >
      <span>
        <span className="block text-base font-semibold">{label}</span>
        {hint ? <span className="mt-0.5 block text-sm text-muted">{hint}</span> : null}
      </span>
      <span className={`relative h-7 w-12 shrink-0 rounded-full ${on ? "bg-brass" : "bg-surface-2"}`}>
        <span
          className={`switch-knob absolute top-0.5 left-0.5 size-6 rounded-full ${
            on ? "translate-x-5 bg-brass-ink" : "bg-muted"
          }`}
        />
      </span>
    </button>
  );
}
