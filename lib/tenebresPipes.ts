export interface PipeNote { midi: number; beats: number }
export interface PipeTune { id: string; label: string; hint: string; bpm: number; notes: PipeNote[] }

export const PIPE_TUNES: PipeTune[] = [
  {
    id: "lament",
    label: "Lament",
    hint: "Une plainte lente, pour un enterrement",
    bpm: 60,
    notes: [
      { midi: 62, beats: 2 },
      { midi: 69, beats: 1 },
      { midi: 67, beats: 1 },
      { midi: 66, beats: 2 },
      { midi: 64, beats: 1 },
      { midi: 62, beats: 1 },
      { midi: 64, beats: 2 },
      { midi: 66, beats: 1 },
      { midi: 67, beats: 1 },
      { midi: 66, beats: 2 },
      { midi: 64, beats: 1 },
      { midi: 62, beats: 1 },
      { midi: 61, beats: 2 },
      { midi: 62, beats: 1 },
      { midi: 64, beats: 1 },
      { midi: 62, beats: 2 }
    ]
  },
  {
    id: "march",
    label: "Marche des morts",
    hint: "Un pas lourd et lent, à deux temps",
    bpm: 84,
    notes: [
      { midi: 62, beats: 2 },
      { midi: 64, beats: 1 },
      { midi: 66, beats: 1 },
      { midi: 67, beats: 2 },
      { midi: 69, beats: 1 },
      { midi: 67, beats: 1 },
      { midi: 66, beats: 2 },
      { midi: 64, beats: 1 },
      { midi: 62, beats: 1 },
      { midi: 64, beats: 2 },
      { midi: 62, beats: 1 },
      { midi: 57, beats: 2 }
    ]
  },
  {
    id: "retreat",
    label: "Retraite",
    hint: "Une mélodie qui descend et s'éloigne",
    bpm: 96,
    notes: [
      { midi: 69, beats: 2 },
      { midi: 67, beats: 1 },
      { midi: 66, beats: 1 },
      { midi: 64, beats: 2 },
      { midi: 62, beats: 1 },
      { midi: 61, beats: 1 },
      { midi: 59, beats: 2 },
      { midi: 57, beats: 1 },
      { midi: 55, beats: 1 },
      { midi: 55, beats: 2 }
    ]
  }
];

export type PipeBank = "synth" | "full" | "small";
export function isPipeBank(value: string): value is PipeBank {
  return value === "synth" || value === "full" || value === "small";
}
export interface PipeSettings { tune: string; drone: boolean; root: number; level: number; breath: number; follow: boolean; bank: PipeBank }

export const DEFAULT_PIPES: PipeSettings = { tune: "lament", drone: true, root: 0, level: 0.7, breath: 0.3, follow: true, bank: "full" };

export function clampBpmPipes(bpm: number): number {
  if (typeof bpm !== "number" || !Number.isFinite(bpm)) {
    return 60;
  }
  return Math.min(160, Math.max(30, bpm));
}

export function pipeFrequency(midi: number): number {
  const rounded = typeof midi === "number" && Number.isFinite(midi) ? Math.round(midi) : 69;
  const m = Math.min(100, Math.max(30, rounded));
  return 440 * Math.pow(2, (m - 69) / 12);
}

export function noteSeconds(beats: number, bpm: number): number {
  const b = typeof beats === "number" && Number.isFinite(beats) ? Math.min(16, Math.max(0, beats)) : 1;
  return (b * 60) / clampBpmPipes(bpm);
}

export function tuneSeconds(tune: PipeTune): number {
  let total = 0;
  for (const note of tune.notes) {
    total += noteSeconds(note.beats, tune.bpm);
  }
  return total;
}

export function droneMidis(root: number): number[] {
  const rounded = typeof root === "number" && Number.isFinite(root) ? Math.round(root) : 0;
  const r = Math.min(11, Math.max(0, rounded));
  return [50 + r, 57 + r];
}

export function noteAt(tune: PipeTune, index: number): PipeNote | null {
  if (!Number.isInteger(index)) {
    return null;
  }
  if (index < 0 || index >= tune.notes.length) {
    return null;
  }
  const note = tune.notes[index];
  return note === undefined ? null : note;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function normalizePipes(raw: unknown): PipeSettings {
  if (!isPlainRecord(raw)) {
    return { ...DEFAULT_PIPES };
  }

  const rawTune = raw.tune;
  const tune = typeof rawTune === "string" && PIPE_TUNES.some((entry) => entry.id === rawTune)
    ? rawTune
    : DEFAULT_PIPES.tune;

  const rawDrone = raw.drone;
  const drone = typeof rawDrone === "boolean" ? rawDrone : DEFAULT_PIPES.drone;

  const rawRoot = raw.root;
  let root = DEFAULT_PIPES.root;
  if (typeof rawRoot === "number" && Number.isFinite(rawRoot)) {
    root = Math.min(11, Math.max(0, Math.round(rawRoot)));
  }

  const rawLevel = raw.level;
  let level = DEFAULT_PIPES.level;
  if (typeof rawLevel === "number" && Number.isFinite(rawLevel)) {
    level = Math.min(1, Math.max(0, rawLevel));
  }

  const rawBreath = raw.breath;
  let breath = DEFAULT_PIPES.breath;
  if (typeof rawBreath === "number" && Number.isFinite(rawBreath)) {
    breath = Math.min(1, Math.max(0, rawBreath));
  }

  const rawBank = (raw as { bank?: unknown }).bank;
  const bank: PipeBank = typeof rawBank === "string" && isPipeBank(rawBank) ? rawBank : DEFAULT_PIPES.bank;
  const rawFollow = raw.follow; const follow = typeof rawFollow === "boolean" ? rawFollow : DEFAULT_PIPES.follow;
  return { tune, drone, root, level, breath, bank, follow };
}
