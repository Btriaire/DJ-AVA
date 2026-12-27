// Listening to very calm music (pure): the level of a piece read in advance so the gain can be lowered before a sudden peak and kept even,
// the breathing guide, the descent into sleep, and the presets. Numbers follow the review (Chinoix) and are checked in calmLevelTest.ts.

const db = (x: number) => 20 * Math.log10(Math.max(x, 1e-6));
const lin = (d: number) => Math.pow(10, d / 20);
const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };

// the RMS of a piece in windows of `hop` seconds
export function rmsEnvelope(x: Float32Array, sr: number, hop = 0.5): number[] {
  const n = Math.max(1, Math.round(hop * sr));
  const out: number[] = [];
  for (let a = 0; a + n <= x.length; a += n) { let s = 0; for (let i = a; i < a + n; i += 2) s += x[i] * x[i]; out.push(Math.sqrt(s / (n / 2))); }
  return out;
}

export interface LevelOpts { maxCutDb: number; maxBoostDb: number; lookahead: number; attack: number; release: number; deadbandDb: number; maxRampDbPerSec: number; maxFallDbPerSec: number; offsetDb: number }
// The gain must already be down at the instant of a peak, not before: a gain lowered earlier would lower the calm passage before it too and the surprise would stay as big. So it looks only 0.5 s ahead and falls fast (up to 40 dB a second), then comes back slowly (6 s, at most 1.5 dB a second).
export const LEVEL_DEFAULTS: LevelOpts = { maxCutDb: 18, maxBoostDb: 6, lookahead: 0.5, attack: 0.15, release: 6, deadbandDb: 1.5, maxRampDbPerSec: 1.5, maxFallDbPerSec: 40, offsetDb: 0 };

// The gain (linear) for every window: it keeps the piece near the middle of its own level (the median of what is playing), only moves when the level is more than the deadband away,
// goes down just BEFORE a loud passage (it looks `lookahead` seconds ahead), comes back slowly (a rise never faster than maxRampDbPerSec, a fall never faster than maxFallDbPerSec).
export function levelCurve(rms: number[], hop: number, o: Partial<LevelOpts> = {}): number[] {
  const p = { ...LEVEL_DEFAULTS, ...o };
  const d = rms.map(db);
  const playing = d.filter((v) => v > -70);
  if (playing.length === 0) return rms.map(() => 1);
  const target = median(playing) + p.offsetDb;
  const dead = (x: number) => (Math.abs(x) <= p.deadbandDb ? 0 : x - Math.sign(x) * p.deadbandDb);
  const raw = d.map((v) => (v <= -70 ? 0 : Math.max(-p.maxCutDb, Math.min(p.maxBoostDb, dead(target - v)))));
  const ahead = Math.max(0, Math.round(p.lookahead / hop));
  // the gain wanted at i is the lowest wanted from i to i + lookahead: it is already down when the peak arrives
  const want = raw.map((_, i) => { let m = raw[i]; for (let j = i + 1; j <= i + ahead && j < raw.length; j++) m = Math.min(m, raw[j]); return m; });
  const out: number[] = [];
  let g = 0;
  for (let i = 0; i < want.length; i++) {
    const tau = want[i] < g ? p.attack : p.release; // down quickly, up slowly
    let next = g + (want[i] - g) * (1 - Math.exp(-hop / tau));
    next = Math.max(g - p.maxFallDbPerSec * hop, Math.min(g + p.maxRampDbPerSec * hop, next));
    g = next;
    out.push(lin(g));
  }
  return out;
}

// the sudden peaks of a piece: windows 6 dB over the median of the 10 seconds before them (what would wake a listener), merged when within 4 s
export function scanPeaks(rms: number[], hop: number, thresholdDb = 6): { t: number; jumpDb: number }[] {
  const d = rms.map(db);
  const w = Math.max(2, Math.round(10 / hop));
  const out: { t: number; jumpDb: number }[] = [];
  for (let i = 1; i < d.length; i++) {
    const ref = median(d.slice(Math.max(0, i - w), i));
    const jump = d[i] - ref;
    if (d[i] > -60 && jump >= thresholdDb) {
      const last = out[out.length - 1];
      if (last && i * hop - last.t < 4) last.jumpDb = Math.max(last.jumpDb, jump);
      else out.push({ t: i * hop, jumpDb: jump });
    }
  }
  return out;
}

// 0..100: how calm a piece is: steady level (little time more than 6 dB from the middle) and few peaks
export function calmScore(rms: number[], hop: number): number {
  const d = rms.map(db).filter((v) => v > -70);
  if (d.length < 4) return 100;
  const m = median(d);
  const off = d.filter((v) => Math.abs(v - m) > 6).length / d.length;
  const peaksPerTen = (scanPeaks(rms, hop).length / (rms.length * hop)) * 600;
  return Math.max(0, Math.min(100, Math.round(100 - 120 * off - 12 * peaksPerTen)));
}

// ---- breathing ----
export interface Breath { inhale: number; exhale: number } // seconds
export const BREATHS: { id: string; label: string; hint: string; b: Breath }[] = [
  { id: "calme", label: "4 / 6", hint: "Éveil calme : 4 s pour inspirer, 6 s pour expirer (6 respirations par minute)", b: { inhale: 4, exhale: 6 } },
  { id: "sommeil", label: "4 / 8", hint: "Avant le sommeil : 4 s pour inspirer, 8 s pour expirer (5 par minute)", b: { inhale: 4, exhale: 8 } },
  { id: "coherent", label: "5 / 5", hint: "Cohérence cardiaque : 5 s, 5 s (6 par minute)", b: { inhale: 5, exhale: 5 } },
];
// where the breath is at time t: 0 empty .. 1 full, smooth (a cosine) and periodic; phase and share of the phase
export function breathAt(t: number, b: Breath): { value: number; phase: "in" | "out"; k: number } {
  const period = b.inhale + b.exhale;
  const x = ((t % period) + period) % period;
  if (x < b.inhale) { const k = x / b.inhale; return { value: 0.5 - 0.5 * Math.cos(Math.PI * k), phase: "in", k }; }
  const k = (x - b.inhale) / b.exhale;
  return { value: 0.5 + 0.5 * Math.cos(Math.PI * k), phase: "out", k };
}
// the volume coupled to it: +- depth dB around the middle, in step with the breath (the peak depth is small: 0.3 dB by default, never heard as a swell)
export const breathGain = (t: number, b: Breath, depthDb: number): number => lin(depthDb * (2 * breathAt(t, b).value - 1));

// ---- descent into sleep ----
export interface Descent { levelDb: number; cutoffHz: number; done: boolean }
const smoothstep = (p: number) => p * p * (3 - 2 * p);
// after `t` seconds of a descent of `minutes`: the level falls 18 dB on a smooth curve (slow start, steady middle, slow end), the low-pass slides from 16 kHz to 3 kHz on the same curve
// (log frequency); the last 12 s are a cosine fade to nothing and the end waits 0.5 s before the stop
export function descentAt(minutes: number, t: number): Descent {
  const total = Math.max(1, minutes * 60);
  const body = Math.max(1, total - 12);
  const p = Math.max(0, Math.min(1, t / body));
  const s = smoothstep(p);
  const levelBody = -18 * s;
  const cutoffHz = 16000 * Math.pow(3000 / 16000, s);
  if (t <= body) return { levelDb: levelBody, cutoffHz, done: false };
  const q = Math.min(1, (t - body) / 12);
  return { levelDb: -18 + (-80 + 18) * (0.5 - 0.5 * Math.cos(Math.PI * q)), cutoffHz: 3000, done: t >= total + 0.5 };
}

// ---- presets ----
export interface SerenitySettings {
  leveler: boolean; amount: number; // the prepared leveler; how far it may go down (0..1 of 18 dB)
  comfort: number; depth: number; // 0..1: the highs eased (down to -8 dB over 5.5 kHz); the lows warmed (up to +4 dB under 140 Hz)
  veil: number; halo: number; // 0..1: the noise under the silence (-72 to -60 dBFS); the very long dark reverb (up to 15 % wet)
  breath: string; breathDepth: number; // a BREATHS id or "" ; the volume coupling in dB (0..0.5)
  minutes: number; // the descent into sleep
}
export const DEFAULT_SERENITY: SerenitySettings = { leveler: true, amount: 0.6, comfort: 0.3, depth: 0.2, veil: 0.2, halo: 0.2, breath: "", breathDepth: 0.3, minutes: 45 };
export const SERENITY_PRESETS: { id: string; label: string; hint: string; s: SerenitySettings }[] = [
  { id: "sommeil", label: "Sommeil", hint: "Aigus adoucis, voile de silence, halo, respiration 4 / 8, descente de 45 minutes", s: { leveler: true, amount: 0.8, comfort: 0.7, depth: 0.3, veil: 0.5, halo: 0.35, breath: "sommeil", breathDepth: 0.3, minutes: 45 } },
  { id: "meditation", label: "Méditation", hint: "Halo large, respiration cohérente 5 / 5, niveau très régulier", s: { leveler: true, amount: 0.7, comfort: 0.35, depth: 0.2, veil: 0.3, halo: 0.5, breath: "coherent", breathDepth: 0.3, minutes: 30 } },
  { id: "lecture", label: "Lecture", hint: "Un fond discret et régulier : aucun pic ne te sort du livre, sans effet audible", s: { leveler: true, amount: 0.6, comfort: 0.3, depth: 0.1, veil: 0.2, halo: 0.1, breath: "", breathDepth: 0.3, minutes: 60 } },
  { id: "piano", label: "Piano de nuit", hint: "Piano très doux : graves chauds, halo discret, niveau régulier", s: { leveler: true, amount: 0.5, comfort: 0.5, depth: 0.5, veil: 0.15, halo: 0.3, breath: "", breathDepth: 0.3, minutes: 40 } },
  { id: "drone", label: "Drone profond", hint: "Nappes et drones : profondeur, halo très long, respiration 4 / 6", s: { leveler: true, amount: 0.5, comfort: 0.4, depth: 0.7, veil: 0.25, halo: 0.6, breath: "calme", breathDepth: 0.3, minutes: 30 } },
];
export const SERENITY_KEY = "djsynth.serenity.v1";
