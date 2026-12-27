import { bestShift, keyCompat, transposeKey, type KeyCompat, type KeyResult } from "./audio/key";

export interface MashupSide { bpm: number; key: KeyResult | null }
export interface MashupCompat { tempoPct: number; shift: number; compat: KeyCompat | null; warnings: string[] }

export function mashupCompat(voice: MashupSide, instr: MashupSide): MashupCompat {
  let tempoPct = 0;
  if (voice.bpm > 0 && instr.bpm > 0) {
    tempoPct = Math.round(((instr.bpm / voice.bpm - 1) * 100) * 10) / 10;
    tempoPct = Math.max(-50, Math.min(50, tempoPct));
  }

  let shift = 0;
  let compat: KeyCompat | null = null;
  if (voice.key && instr.key) {
    shift = bestShift(voice.key, instr.key);
    const transposed = shift === 0 ? voice.key : transposeKey(voice.key, shift);
    compat = keyCompat(transposed, instr.key);
  }

  const warnings: string[] = [];
  if (voice.bpm <= 0 || instr.bpm <= 0) {
    warnings.push("Tempo inconnu sur une platine : pas de synchronisation.");
  } else if (Math.abs(tempoPct) > 8) {
    warnings.push("Tempos très différents (" + Math.abs(tempoPct).toFixed(0) + " %) : la voix sera déformée.");
  }

  if (!voice.key || !instr.key) {
    warnings.push("Tonalité inconnue sur une platine : pas de transposition.");
  } else if (Math.abs(shift) > 2) {
    warnings.push("Transposition forte (" + (shift > 0 ? "+" : "") + shift + " demi-tons) : la voix sonnera artificielle.");
  } else if (compat && compat.level === 0) {
    warnings.push("Tonalités incompatibles même transposées.");
  }

  return { tempoPct, shift, compat, warnings };
}

export function barPhase(pos: number, offset: number, bpm: number): number {
  const beat = bpm > 0 ? 60 / bpm : 0.5;
  const b = (pos - offset) / beat;
  return ((b % 4) + 4) % 4;
}

export function phaseDelta(instrPhase: number, voicePhase: number): number {
  let d = (((instrPhase - voicePhase) % 4) + 4) % 4;
  if (d >= 2) d -= 4;
  return d;
}

export function voiceSeek(voice: { pos: number; offset: number; bpm: number }, instr: { pos: number; offset: number; bpm: number }): number {
  const beatV = voice.bpm > 0 ? 60 / voice.bpm : 0.5;
  const d = phaseDelta(barPhase(instr.pos, instr.offset, instr.bpm), barPhase(voice.pos, voice.offset, voice.bpm));
  return Math.max(0, voice.pos + d * beatV);
}
