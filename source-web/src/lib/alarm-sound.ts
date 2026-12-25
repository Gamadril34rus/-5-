let ctx: AudioContext | null = null;
let timer: number | null = null;
let buzzTimer: number | null = null;
let step = 0;

const TONES = [494, 587, 740, 988];

function audioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!ctx) ctx = new Ctor();
  return ctx;
}

export function unlockAudio(): void {
  const c = audioContext();
  if (c && c.state === "suspended") void c.resume();
}

function beep(c: AudioContext) {
  const osc = c.createOscillator();
  const gain = c.createGain();
  const filter = c.createBiquadFilter();
  osc.type = "square";
  osc.frequency.value = TONES[step % TONES.length] ?? 740;
  step += 1;
  filter.type = "lowpass";
  filter.frequency.value = 2200;
  const t = c.currentTime;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.2, t + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
  osc.connect(filter);
  filter.connect(gain);
  gain.connect(c.destination);
  osc.start(t);
  osc.stop(t + 0.34);
}

export function startRing(): void {
  if ((window as Window & { Budi5ka?: { getPlatform?: () => string } }).Budi5ka?.getPlatform?.() === "android") return;
  const c = audioContext();
  if (!c) return;
  if (c.state === "suspended") void c.resume();
  stopRing();
  beep(c);
  timer = window.setInterval(() => {
    if (ctx) beep(ctx);
  }, 420);
}

export function stopRing(): void {
  if (timer !== null) {
    window.clearInterval(timer);
    timer = null;
  }
}

export function startBuzz(): void {
  if ((window as Window & { Budi5ka?: { getPlatform?: () => string } }).Budi5ka?.getPlatform?.() === "android") return;
  stopBuzz();
  const pulse = () => {
    if (typeof navigator.vibrate === "function") navigator.vibrate([180, 90, 180, 90, 320]);
  };
  pulse();
  buzzTimer = window.setInterval(pulse, 1100);
}

export function stopBuzz(): void {
  if (buzzTimer !== null) {
    window.clearInterval(buzzTimer);
    buzzTimer = null;
  }
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    navigator.vibrate(0);
  }
}
