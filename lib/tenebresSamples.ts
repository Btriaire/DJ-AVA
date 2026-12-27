import type { ThunderKind } from "./tenebresBank";

export const MAX_SAMPLE_VARIANTS = 4;
export const RAIN_URL = "/tenebres/pluie.ogg";

export function sampleUrl(kind: ThunderKind, n: number): string {
  const rounded = Math.round(n);
  const bounded = Number.isFinite(rounded)
    ? Math.min(MAX_SAMPLE_VARIANTS, Math.max(1, rounded))
    : 1;
  return `/tenebres/orage/${kind}-${bounded}.ogg`;
}

export function rateJitter(rand: () => number): number {
  const value = rand();
  let r: number;
  if (typeof value === "number" && Number.isFinite(value)) {
    r = value < 0 ? 0 : value > 1 ? 1 : value;
  } else {
    r = 0.5;
  }
  return 0.9 + 0.2 * r;
}

function clampRandom(value: number): number {
  if (typeof value === "number" && Number.isFinite(value)) {
    if (value <= 0) return 0;
    if (value >= 1) return 1;
    return value;
  }
  return 0.5;
}

export function pickSample(count: number, last: number | null, rand: () => number): number {
  const total = Number.isFinite(count) ? Math.floor(count) : 1;
  if (total <= 1) return 0;

  const factor = clampRandom(rand());

  if (
    last === null ||
    typeof last !== "number" ||
    !Number.isFinite(last) ||
    last < 0 ||
    last > total - 1
  ) {
    const picked = Math.floor(factor * total);
    return Math.min(total - 1, Math.max(0, picked));
  }

  const raw = Math.floor(factor * (total - 1));
  const i = Math.min(total - 2, Math.max(0, raw));
  return i >= last ? i + 1 : i;
}
