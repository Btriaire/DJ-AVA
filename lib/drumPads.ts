// The drum machine's pad surface as plain functions: what each of the 16 pads plays, how fast a held pad repeats, how a repeat fades.
import type { DrumVoice } from "./audio/DrumMachine";

export const PAD_VOICES: DrumVoice[] = ["kick", "snare", "clap", "hatc", "hato", "tom", "rim", "perc"];
export type PadMode = "play" | "steps";
export const REPEAT_DIVISIONS: { label: string; beats: number }[] = [
  { label: "1/4", beats: 1 },
  { label: "1/8", beats: 0.5 },
  { label: "1/8T", beats: 1 / 3 },
  { label: "1/16", beats: 0.25 },
  { label: "1/16T", beats: 1 / 6 },
  { label: "1/32", beats: 0.125 },
];

// pad 0..15 in PLAY mode: the eight voices, then the same eight hit harder; with 16 LEVELS every pad is the selected voice at a rising velocity
export function padHit(pad: number, selected: DrumVoice, sixteenLevels: boolean): { voice: DrumVoice; vel: number } {
  const i = Math.max(0, Math.min(15, Math.round(Number.isFinite(pad) ? pad : 0)));
  if (sixteenLevels) return { voice: selected, vel: Math.pow((i + 1) / 16, 1.4) };
  return { voice: PAD_VOICES[i % 8], vel: i < 8 ? 0.65 : 1 };
}

export function repeatSeconds(bpm: number, division: number): number {
  const b = Number.isFinite(bpm) && bpm > 0 ? bpm : 120;
  const d = REPEAT_DIVISIONS[Math.max(0, Math.min(REPEAT_DIVISIONS.length - 1, Math.round(Number.isFinite(division) ? division : 3)))];
  return (60 / b) * d.beats;
}

// a held pad repeats softer and softer, down to 40 % of the first hit after two seconds
export function repeatVel(first: number, heldSec: number): number {
  const f = Math.max(0, Math.min(1, Number.isFinite(first) ? first : 0.8));
  const t = Math.max(0, Math.min(1, (Number.isFinite(heldSec) ? heldSec : 0) / 2));
  return f * (1 - 0.6 * t);
}

// the three states of a step in a pattern string ('.', 'x', 'X')
export function stepKind(ch: string | undefined): "off" | "hit" | "accent" {
  return ch === "X" ? "accent" : ch === "x" ? "hit" : "off";
}

// Note repeat: calls `play` with a fading velocity every `intervalSec` until the returned function is called.
export function startRepeat(play: (vel: number) => void, intervalSec: number, first: number): () => void {
  const t0 = performance.now();
  const id = setInterval(() => play(repeatVel(first, (performance.now() - t0) / 1000)), Math.max(30, intervalSec * 1000));
  return () => clearInterval(id);
}
