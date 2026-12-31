import { cleanInserts, type Insert } from "./fxPlugs";

export interface AutoPoint {
  t: number;
  v: number;
}

export interface ChannelStrip {
  pan: number;
  phase: boolean;
  hpf: number;
  low: number;
  mid: number;
  midFreq: number;
  high: number;
  comp: number;
  reverb: number;
  delay: number;
  auto?: AutoPoint[];
  preset?: string;
  inserts?: Insert[]; // the effect plug-ins, in the order the sound goes through them
}

export const DEFAULT_STRIP: ChannelStrip = {
  pan: 0,
  phase: false,
  hpf: 20,
  low: 0,
  mid: 0,
  midFreq: 1000,
  high: 0,
  comp: 0,
  reverb: 0,
  delay: 0
};

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export function stripOf(s?: Partial<ChannelStrip>): ChannelStrip {
  const base = { ...DEFAULT_STRIP };
  if (s) {
    if (s.pan !== undefined) base.pan = clamp(s.pan, -1, 1);
    if (s.phase !== undefined) base.phase = s.phase;
    if (s.hpf !== undefined) base.hpf = clamp(s.hpf, 20, 400);
    if (s.low !== undefined) base.low = clamp(s.low, -12, 12);
    if (s.mid !== undefined) base.mid = clamp(s.mid, -12, 12);
    if (s.midFreq !== undefined) base.midFreq = clamp(s.midFreq, 250, 4000);
    if (s.high !== undefined) base.high = clamp(s.high, -12, 12);
    if (s.comp !== undefined) base.comp = clamp(s.comp, 0, 1);
    if (s.reverb !== undefined) base.reverb = clamp(s.reverb, 0, 1);
    if (s.delay !== undefined) base.delay = clamp(s.delay, 0, 1);
    if (s.auto !== undefined) base.auto = s.auto;
    if (s.preset !== undefined) base.preset = s.preset;
    if (s.inserts?.length) base.inserts = cleanInserts(s.inserts);
  }
  return base;
}

export function isStripActive(s?: ChannelStrip): boolean {
  if (!s) return false;
  const d = DEFAULT_STRIP;
  if (s.pan !== d.pan) return true;
  if (s.phase !== d.phase) return true;
  if (s.hpf !== d.hpf) return true;
  if (s.low !== d.low) return true;
  if (s.mid !== d.mid) return true;
  if (s.midFreq !== d.midFreq) return true;
  if (s.high !== d.high) return true;
  if (s.comp !== d.comp) return true;
  if (s.reverb !== d.reverb) return true;
  if (s.delay !== d.delay) return true;
  if (s.auto && s.auto.length > 0) return true;
  if (s.inserts?.some((x) => x.on)) return true;
  return false;
}

export interface StripPreset {
  id: string;
  label: string;
  hint: string;
  patch: Partial<ChannelStrip>;
}

export const STRIP_PRESETS: readonly StripPreset[] = [
  {
    id: 'flat',
    label: 'Neutre',
    hint: 'Reset complet',
    patch: {
      pan: 0,
      phase: false,
      hpf: 20,
      low: 0,
      mid: 0,
      midFreq: 1000,
      high: 0,
      comp: 0,
      reverb: 0,
      delay: 0
    }
  },
  {
    id: 'vocal',
    label: 'Voix Studio Pop',
    hint: 'Voix claire et présente',
    patch: {
      hpf: 100,
      low: -2,
      mid: 1.5,
      midFreq: 2600,
      high: 3,
      comp: 0.48,
      reverb: 0.22,
      delay: 0.12
    }
  },
  {
    id: 'drums',
    label: 'Batterie Punch',
    hint: 'Attaque et corps',
    patch: {
      hpf: 30,
      low: 3,
      mid: -2,
      midFreq: 420,
      high: 2.5,
      comp: 0.55,
      reverb: 0.08,
      delay: 0
    }
  },
  {
    id: 'bass',
    label: 'Basse Sub',
    hint: 'Grave profond et propre',
    patch: {
      hpf: 24,
      low: 4,
      mid: -1.5,
      midFreq: 600,
      high: -4,
      comp: 0.5,
      reverb: 0,
      delay: 0,
      pan: 0
    }
  },
  {
    id: 'synth',
    label: 'Synthé Large',
    hint: 'Largeur et brillance',
    patch: {
      hpf: 80,
      low: -1,
      mid: 1,
      midFreq: 1400,
      high: 2.5,
      comp: 0.25,
      reverb: 0.28,
      delay: 0.2
    }
  },
  {
    id: 'lofi',
    label: 'Radio / Lo-Fi',
    hint: 'Son vintage et saturé',
    patch: {
      hpf: 320,
      low: -6,
      mid: 5,
      midFreq: 1400,
      high: -8,
      comp: 0.65,
      reverb: 0.14,
      delay: 0.24
    }
  },
  {
    id: 'space',
    label: 'Cathédrale / Pad',
    hint: 'Espace et réverbération',
    patch: {
      hpf: 140,
      low: 0,
      mid: -1,
      midFreq: 800,
      high: 2,
      comp: 0.2,
      reverb: 0.58,
      delay: 0.32
    }
  },
  {
    id: 'bright',
    label: 'Air & Présence',
    hint: 'Brillance studio moderne',
    patch: {
      hpf: 60,
      low: 0.5,
      mid: 1,
      midFreq: 3000,
      high: 4.5,
      comp: 0.3,
      reverb: 0.1,
      delay: 0
    }
  }
];

export function evalAutomation(points: readonly AutoPoint[] | undefined, t: number): number {
  if (!points || points.length === 0) return 1;
  if (t <= points[0].t) return clamp(points[0].v, 0, 1.25);
  const last = points[points.length - 1];
  if (t >= last.t) return clamp(last.v, 0, 1.25);
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    if (t >= a.t && t <= b.t) {
      const span = b.t - a.t;
      if (span <= 1e-6) return clamp(b.v, 0, 1.25);
      const k = (t - a.t) / span;
      return clamp(a.v + (b.v - a.v) * k, 0, 1.25);
    }
  }
  return 1;
}

export type AutoPreset = "flat" | "fadeIn" | "fadeOut" | "buildup" | "duck" | "pump";

export function buildAutoPreset(
  kind: AutoPreset,
  start: number,
  duration: number,
  beatSec = 0.5,
  passage?: { a: number; b: number } | null
): AutoPoint[] {
  const end = start + Math.max(0.2, duration);
  if (kind === "flat") return [];
  if (kind === "fadeIn") {
    const len = Math.min(4, duration * 0.25);
    return [{ t: start, v: 0.02 }, { t: start + len, v: 1 }, { t: end, v: 1 }];
  }
  if (kind === "fadeOut") {
    const len = Math.min(4, duration * 0.25);
    return [{ t: start, v: 1 }, { t: end - len, v: 1 }, { t: end, v: 0.02 }];
  }
  const a = passage ? Math.max(start, passage.a) : start;
  const b = passage ? Math.min(end, passage.b) : end;
  if (kind === "buildup") {
    const pts: AutoPoint[] = [];
    if (a > start + 0.05) pts.push({ t: start, v: 1 }, { t: Math.max(start, a - 0.1), v: 1 });
    pts.push({ t: a, v: 0.45 }, { t: b, v: 1.15 });
    if (b < end - 0.05) pts.push({ t: Math.min(end, b + 0.15), v: 1 }, { t: end, v: 1 });
    return pts;
  }
  if (kind === "duck") {
    const da = passage ? a : start + duration * 0.33;
    const db = passage ? b : start + duration * 0.67;
    const ramp = Math.min(0.4, (db - da) * 0.2);
    return [
      { t: start, v: 1 },
      { t: Math.max(start, da - ramp), v: 1 },
      { t: da, v: 0.35 },
      { t: db, v: 0.35 },
      { t: Math.min(end, db + ramp), v: 1 },
      { t: end, v: 1 },
    ];
  }
  // pump: rhythmic sidechain curve across passage (or 4 bars), capped at 32 points
  const beat = Math.max(0.25, Math.min(1.2, beatSec));
  const pEnd = passage ? b : Math.min(end, a + beat * 16);
  const beats = Math.min(12, Math.max(2, Math.floor((pEnd - a) / beat)));
  const pts: AutoPoint[] = [];
  if (a > start + 0.05) pts.push({ t: start, v: 1 });
  for (let i = 0; i < beats; i++) {
    const t0 = a + i * beat;
    pts.push({ t: t0, v: 0.22 }, { t: t0 + beat * 0.65, v: 1 });
  }
  pts.push({ t: Math.min(end, a + beats * beat), v: 1 });
  if (end > a + beats * beat + 0.05) pts.push({ t: end, v: 1 });
  return pts.slice(0, 32);
}

export function eqResponseDb(strip: ChannelStrip, freqHz: number): number {
  const f = Math.max(15, freqHz);
  const hpfDb = strip.hpf > 22 ? -10 * Math.log10(1 + Math.pow(strip.hpf / f, 4)) : 0;
  const lowDb = strip.low / (1 + Math.pow(f / 120, 2));
  const midDb = strip.mid * Math.exp(-0.5 * Math.pow(Math.log2(f / strip.midFreq) / 0.75, 2));
  const highDb = strip.high / (1 + Math.pow(8000 / f, 2));
  return clamp(hpfDb + lowDb + midDb + highDb, -24, 18);
}

export function buildReverbImpulse(ctx: BaseAudioContext, seconds = 2.1, decay = 2.6): AudioBuffer {
  const rate = ctx.sampleRate;
  const len = Math.max(1, Math.round(seconds * rate));
  const buf = ctx.createBuffer(2, len, rate);
  const preDelay = Math.round(0.015 * rate);
  let seed = 0x51a7f319;
  const nextRand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  };
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    let lp = 0;
    for (let i = preDelay; i < len; i++) {
      const k = (i - preDelay) / Math.max(1, len - preDelay);
      const env = Math.pow(1 - k, decay) * Math.min(1, (i - preDelay) / (0.008 * rate));
      const raw = nextRand();
      lp = lp * 0.58 + raw * 0.42;
      data[i] = lp * env * 0.65;
    }
  }
  return buf;
}

export function selfTest(): void {
  const assert = (ok: boolean, msg: string) => {
    if (!ok) throw new Error(`studioStrip: ${msg}`);
  };
  const s = stripOf({ pan: 3, hpf: 120, low: 6, high: -20, comp: 0.5 });
  assert(s.pan === 1 && s.hpf === 120 && s.low === 6 && s.high === -12 && isStripActive(s), "stripOf clamp");
  assert(!isStripActive(DEFAULT_STRIP), "DEFAULT_STRIP inactive");
  assert(STRIP_PRESETS.length === 8, `expected 8 presets, got ${STRIP_PRESETS.length}`);
  for (const p of STRIP_PRESETS) {
    const applied = stripOf(p.patch);
    assert(applied.hpf >= 20 && applied.hpf <= 400 && applied.pan >= -1 && applied.pan <= 1, `preset ${p.id}`);
  }
  const auto = [{ t: 2, v: 0 }, { t: 6, v: 1 }];
  assert(evalAutomation(auto, 0) === 0 && Math.abs(evalAutomation(auto, 4) - 0.5) < 1e-6 && evalAutomation(auto, 10) === 1, "evalAutomation");
  for (const kind of ["flat", "fadeIn", "fadeOut", "buildup", "duck", "pump"] as const) {
    const pts = buildAutoPreset(kind, 0, 30, 0.5, { a: 8, b: 16 });
    assert(kind === "flat" ? pts.length === 0 : pts.length >= 2 && pts.length <= 32, `auto preset ${kind}`);
  }
  assert(eqResponseDb(stripOf({ hpf: 200 }), 40) < -12, "HPF cuts 40Hz");
  assert(eqResponseDb(stripOf({ low: 6 }), 60) > 4, "Low shelf boosts 60Hz");
  assert(eqResponseDb(stripOf({ high: 6 }), 14000) > 4, "High shelf boosts 14kHz");
}
