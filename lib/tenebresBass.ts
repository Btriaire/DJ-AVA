export type BassWave = "sine" | "square" | "sawtooth" | "triangle";
export type BassId = "decadent" | "severe" | "abyss" | "cathedral" | "fanfare";

export interface BassVoice {
  id: BassId;
  label: string;
  hint: string;
  wave1: BassWave;
  wave2: BassWave | null;
  detuneCents: number;
  sub: number;
  drive: number;
  cutoffHz: number;
  attackSec: number;
  releaseSec: number;
  glideSec: number;
}

export const BASS_VOICES: BassVoice[] = [
  {
    id: "decadent",
    label: "Décadent",
    hint: "Désaccordée et vacillante, comme un orgue qui s'effondre",
    wave1: "sawtooth",
    wave2: "square",
    detuneCents: 14,
    sub: 0.6,
    drive: 0.35,
    cutoffHz: 900,
    attackSec: 0.02,
    releaseSec: 0.6,
    glideSec: 0.12
  },
  {
    id: "severe",
    label: "Sévère",
    hint: "Un carré sec et lourd, sans pitié",
    wave1: "square",
    wave2: null,
    detuneCents: 0,
    sub: 0.8,
    drive: 0.6,
    cutoffHz: 500,
    attackSec: 0.005,
    releaseSec: 0.12,
    glideSec: 0
  },
  {
    id: "abyss",
    label: "Abysse",
    hint: "Un fond d'océan : sinus profond et lent",
    wave1: "sine",
    wave2: "sawtooth",
    detuneCents: 6,
    sub: 1.0,
    drive: 0.2,
    cutoffHz: 300,
    attackSec: 0.05,
    releaseSec: 1.2,
    glideSec: 0.08
  },
  {
    id: "cathedral",
    label: "Cathédrale",
    hint: "Une pédale d'orgue de pierre",
    wave1: "triangle",
    wave2: "sine",
    detuneCents: 3,
    sub: 0.5,
    drive: 0.1,
    cutoffHz: 1400,
    attackSec: 0.08,
    releaseSec: 1.0,
    glideSec: 0
  },
  {
    id: "fanfare",
    label: "Fanfare grave",
    hint: "Un cuivre grave et menaçant",
    wave1: "sawtooth",
    wave2: "sawtooth",
    detuneCents: 7,
    sub: 0.4,
    drive: 0.5,
    cutoffHz: 1100,
    attackSec: 0.01,
    releaseSec: 0.25,
    glideSec: 0.04
  }
];

export interface BassSettings {
  voice: BassId;
  octave: number;
  roughness: number;
  glide: number;
  level: number;
}

export const DEFAULT_BASS: BassSettings = {
  voice: "decadent",
  octave: 0,
  roughness: 0.5,
  glide: 0.3,
  level: 0.8
};

export function foldMidi(midi: number): number {
  let m = Number.isFinite(midi) ? Math.round(midi) : 36;
  while (m > 55) {
    m -= 12;
  }
  while (m < 24) {
    m += 12;
  }
  return m;
}

export function bassFrequency(midi: number, octave: number): number {
  const o = Number.isFinite(octave) ? Math.min(0, Math.max(-2, Math.round(octave))) : 0;
  const f = 440 * Math.pow(2, (foldMidi(midi) + 12 * o - 69) / 12);
  return Math.max(16, f);
}

export function driveCurve(amount: number, size = 257): Float32Array<ArrayBuffer> {
  const a = Number.isFinite(amount) ? Math.min(1, Math.max(0, amount)) : 0;
  const k = 1 + 19 * a;
  const length = Number.isFinite(size) ? Math.max(2, Math.floor(size)) : 257;
  const curve = new Float32Array(length);
  const denom = Math.tanh(k);
  for (let i = 0; i < length; i += 1) {
    const x = (2 * i) / (length - 1) - 1;
    curve[i] = Math.tanh(k * x) / denom;
  }
  return curve;
}

export function bassEnvelope(durationSec: number, v: BassVoice): { attack: number; sustainUntil: number; release: number } {
  const d = Number.isFinite(durationSec) && durationSec >= 0 ? durationSec : 0;
  return {
    attack: v.attackSec,
    sustainUntil: Math.max(v.attackSec + 0.02, d),
    release: v.releaseSec
  };
}

export function glideSeconds(glide: number, v: BassVoice): number {
  const g = Number.isFinite(glide) ? Math.min(1, Math.max(0, glide)) : 0;
  return g * (0.05 + v.glideSec);
}
