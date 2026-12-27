export type SourceMode = "real" | "synth" | "mix" | "stems";
export type RoomId = "dry" | "hall" | "church" | "cathedral";

export interface SoundOptions {
  source: SourceMode;
  room: RoomId;
  vary: number;
}

export const DEFAULT_OPTIONS: SoundOptions = {
  source: "mix",
  room: "hall",
  vary: 0.5,
};

export const SOURCE_CHOICES: { id: SourceMode; label: string; hint: string }[] = [
  {
    id: "real",
    label: "Enregistrements",
    hint: "Les vrais enregistrements quand ils existent, sinon la synthèse",
  },
  {
    id: "synth",
    label: "Synthèse",
    hint: "Toujours les sons synthétisés",
  },
  {
    id: "mix",
    label: "Mixte",
    hint: "Un coup sur deux environ, au hasard",
  },
];

export const ROOM_CHOICES: {
  id: RoomId;
  label: string;
  hint: string;
  seconds: number;
  wet: number;
}[] = [
  {
    id: "dry",
    label: "Sèche",
    hint: "Le son est proche, sans écho de pièce",
    seconds: 0,
    wet: 0,
  },
  {
    id: "hall",
    label: "Salle",
    hint: "Une salle de concert",
    seconds: 2.6,
    wet: 0.22,
  },
  {
    id: "church",
    label: "Église",
    hint: "Pierre et nef, le son traîne",
    seconds: 4.5,
    wet: 0.35,
  },
  {
    id: "cathedral",
    label: "Cathédrale",
    hint: "Une très grande nef, presque une mer de réverbération",
    seconds: 7,
    wet: 0.45,
  },
];

const FALLBACK_SECONDS = 2.6;
const FALLBACK_WET = 0.22;
const FALLBACK_VARY = 0.5;
const MAX_BELOW_ONE = 1 - Number.EPSILON;
const RATE_FLOOR = 0.9;
const RATE_CEIL = 1.1;

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isSourceMode(value: unknown): value is SourceMode {
  return value === "real" || value === "synth" || value === "mix";
}

function isRoomId(value: unknown): value is RoomId {
  return value === "dry" || value === "hall" || value === "church" || value === "cathedral";
}

function clampUnit(value: number): number {
  if (!isFiniteNumber(value)) return FALLBACK_VARY;
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

function clampRand(rand: () => number): number {
  const roll = rand();
  if (!isFiniteNumber(roll)) return 0.5;
  if (roll < 0) return 0;
  if (roll > MAX_BELOW_ONE) return MAX_BELOW_ONE;
  return roll;
}

function findRoom(room: RoomId): { id: RoomId; label: string; hint: string; seconds: number; wet: number } | undefined {
  return ROOM_CHOICES.find((choice) => choice.id === room);
}

export function pickSource(mode: SourceMode, hasReal: boolean, rand: () => number): "real" | "synth" {
  if (mode === "synth" || !hasReal) return "synth";
  if (mode === "real") return "real";
  return clampRand(rand) < 0.5 ? "real" : "synth";
}

export function roomSeconds(room: RoomId): number {
  const found = findRoom(room);
  return found === undefined ? FALLBACK_SECONDS : found.seconds;
}

export function roomWet(room: RoomId): number {
  const found = findRoom(room);
  return found === undefined ? FALLBACK_WET : found.wet;
}

export function varyRate(vary: number, rand: () => number): number {
  const level = clampUnit(vary);
  const roll = clampRand(rand);
  const rate = 1 + (2 * roll - 1) * 0.1 * level;
  return Math.min(RATE_CEIL, Math.max(RATE_FLOOR, rate));
}

export function normalizeOptions(raw: unknown): SoundOptions {
  if (typeof raw !== "object" || raw === null) {
    return {
      source: DEFAULT_OPTIONS.source,
      room: DEFAULT_OPTIONS.room,
      vary: DEFAULT_OPTIONS.vary,
    };
  }
  const record = raw as Record<string, unknown>;
  const sourceValue = record.source;
  const roomValue = record.room;
  const varyValue = record.vary;
  return {
    source: isSourceMode(sourceValue) ? sourceValue : DEFAULT_OPTIONS.source,
    room: isRoomId(roomValue) ? roomValue : DEFAULT_OPTIONS.room,
    vary: isFiniteNumber(varyValue) ? clampUnit(varyValue) : DEFAULT_OPTIONS.vary,
  };
}
