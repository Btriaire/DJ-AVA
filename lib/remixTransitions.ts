import type { Role } from "./remixStyles";

export type TransitionKind = "cut" | "short" | "long" | "gapdrop";

export interface Transition {
  kind: TransitionKind;
  fade: number;
  lead: number;
}

export function transitionFor(from: Role | null, to: Role, bpm: number, gap: boolean): Transition {
  const beat = bpm > 0 && Number.isFinite(bpm) ? 60 / bpm : 0.5;

  if (to === "drop") {
    return {
      kind: gap ? "gapdrop" : "cut",
      fade: 0.06,
      lead: 0,
    };
  } else if (from === null || from === to) {
    const fade = Math.max(0.3, Math.min(beat, 1.25));
    return {
      kind: "short",
      fade,
      lead: fade / 2,
    };
  } else {
    const fade = Math.max(0.5, Math.min(2 * beat, 2.5));
    return {
      kind: "long",
      fade,
      lead: fade / 2,
    };
  }
}

export function stemTiming(kind: TransitionKind, stem: string, rising: boolean, fade: number): { delay: number; ramp: number } {
  if (kind === "cut") {
    return {
      delay: 0,
      ramp: stem === "vocals" ? 0.3 : 0.06, // a voice never changes level in 60 ms: a word in the middle of it would be heard as cut
    };
  } else if (kind === "gapdrop") {
    let ramp: number;
    switch (stem) {
      case "drums":
        ramp = 0.02;
        break;
      case "bass":
        ramp = 0.045;
        break;
      case "vocals":
        ramp = 0.3;
        break;
      default:
        ramp = 0.06;
    }
    return {
      delay: 0,
      ramp,
    };
  } else {
    let delay: number;
    if (rising) {
      switch (stem) {
        case "drums":
          delay = 0;
          break;
        case "bass":
          delay = 0.018;
          break;
        case "vocals":
          delay = 0.054;
          break;
        default:
          delay = 0.036;
      }
    } else {
      switch (stem) {
        case "vocals":
          delay = 0;
          break;
        case "bass":
          delay = 0.036;
          break;
        case "drums":
          delay = 0.054;
          break;
        default:
          delay = 0.018;
      }
    }
    return {
      delay,
      ramp: fade,
    };
  }
}

// the held breath before a drop: half a beat at any tempo (a whole beat of silence at 105 BPM was heard as the music stopping)
export function gapSeconds(bpm: number): number {
  return bpm > 0 && Number.isFinite(bpm) ? 0.5 * (60 / bpm) : 0.25;
}

export function equalPower(g0: number, g1: number, s: number): number {
  const clampedS = Math.max(0, Math.min(s, 1));
  const g0Val = Number.isNaN(g0) ? 0 : g0;
  const g1Val = Number.isNaN(g1) ? 0 : g1;
  return Math.sqrt((1 - clampedS) * g0Val * g0Val + clampedS * g1Val * g1Val);
}

export function dbDelta(a: number, b: number): number {
  if (a === 0 && b === 0) {
    return 0;
  }
  const aVal = a + 1e-4;
  const bVal = b + 1e-4;
  return 20 * Math.log10(bVal / aVal);
}

export function worthMoving(from: number, to: number): boolean {
  return Math.abs(dbDelta(from, to)) >= 0.5;
}

export function filterStep(cur: number, target: number, dt: number, rising: boolean): number {
  if (dt <= 0) {
    return Number.isNaN(cur) ? 0 : cur;
  }
  const speed = rising ? 0.9 : 4;
  const maxStep = speed * dt;
  const curVal = Number.isNaN(cur) ? 0 : cur;
  if (curVal < target) {
    return Math.min(curVal + maxStep, target);
  } else {
    return Math.max(curVal - maxStep, target);
  }
}

// how long the audio of the old place and the new one overlap when the playhead jumps: a hit lands crisp (a few ms), a blend takes a third of its fade
export function jumpFade(kind: TransitionKind, fade: number): number {
  if (kind === "cut" || kind === "gapdrop") return 0.012;
  return Math.max(0.08, Math.min(0.3, (Number.isFinite(fade) ? fade : 0.5) * 0.35));
}

// what a voice does when the playhead jumps while it sings: the old one plays on and fades out over 0.35 s, the new one fades in over 0.15 s
export const VOICE_TAIL = { out: 0.35, inn: 0.15 };
