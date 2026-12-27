// Logique pure du mode « Peur » : aucune dépendance audio ni React.

export const SCARE_KINDS = ["sursaut-souffle", "sursaut-cri", "sursaut-coup"] as const;
export type ScareKind = (typeof SCARE_KINDS)[number];

// Borne une valeur inconnue dans 0..1 ; hors domaine ou non finie : 0.
const clampUnit = (value: unknown): number => {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
};

// Interpolation exacte aux bornes (t = 0 et t = 1 rendent a et b tels quels).
const lerp = (a: number, b: number, t: number): number => a * (1 - t) + b * t;

// Tension d'ambiance normalisée ; une valeur invalide retombe sur 0.3.
export function clampTension(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0.3;
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

// Battements de cœur : 52 BPM au calme, 128 BPM à saturation.
export function heartBpm(tension: number): number {
  return Math.round(lerp(52, 128, clampTension(tension)));
}

// Infrason : 24 Hz au calme, 36 Hz à saturation.
export function infrasoundHz(tension: number): number {
  return lerp(24, 36, clampTension(tension));
}

// Ratio de dissonance : quinte juste avant 0.5, triton au-delà.
export function dissonanceRatio(tension: number): number {
  return clampTension(tension) < 0.5 ? 1.5 : 1.4142;
}

// Délai entre deux sursauts : 75 s au calme, 10 s à saturation, avec aléa.
export function scareGapSec(rand: () => number, tension: number): number {
  const base = lerp(75, 10, clampTension(tension));
  const r = clampUnit(rand());
  return base * (0.6 + 0.8 * r);
}

// Silence qui précède un sursaut : 1.8 s au calme, 0.2 s à saturation.
export function silenceBeforeSec(tension: number): number {
  return lerp(1.8, 0.2, clampTension(tension));
}

// Période des cloches : 40 s au calme, 12 s à saturation.
export function bellPeriodSec(tension: number): number {
  return lerp(40, 12, clampTension(tension));
}

// Choix du sursaut : répartition égale entre les trois types.
export function scareKind(rand: () => number): ScareKind {
  const r = clampUnit(rand());
  const index = Math.min(SCARE_KINDS.length - 1, Math.floor(r * SCARE_KINDS.length));
  return SCARE_KINDS[index] ?? "sursaut-souffle";
}
