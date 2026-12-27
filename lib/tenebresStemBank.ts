
export type DarkCategory = "impact" | "basse" | "voix" | "nappe";

export const CATEGORIES: DarkCategory[] = ["impact", "basse", "voix", "nappe"];

export const STEM_TO_CATEGORY: Record<string, DarkCategory> = {
  drums: "impact",
  bass: "basse",
  vocals: "voix",
  other: "nappe",
  piano: "nappe",
  guitar: "nappe",
};

export interface CategoryTone {
  semitones: number;
  reverse: boolean;
  cutoffHz: number;
  wet: number;
  minSec: number;
  maxSec: number;
}

export const TONES: Record<DarkCategory, CategoryTone> = {
  impact: { semitones: -12, reverse: false, cutoffHz: 900, wet: 0.6, minSec: 0.25, maxSec: 1.2 },
  basse: { semitones: -12, reverse: false, cutoffHz: 300, wet: 0.3, minSec: 0.8, maxSec: 3 },
  voix: { semitones: -5, reverse: true, cutoffHz: 2200, wet: 0.7, minSec: 0.4, maxSec: 2.5 },
  nappe: { semitones: -7, reverse: true, cutoffHz: 1400, wet: 0.8, minSec: 1.5, maxSec: 6 },
};

export interface BankSlice {
  t: number;
  dur: number;
  score: number;
  centroidHz: number;
}

function clamp(x: number, lo: number, hi: number): number {
  if (!Number.isFinite(x)) return lo;
  return Math.min(hi, Math.max(lo, x));
}

export function stemCategory(stem: string): DarkCategory | null {
  if (typeof stem !== "string") return null;
  const cle = stem.trim().toLowerCase();
  const categorie = STEM_TO_CATEGORY[cle] as DarkCategory | undefined;
  return categorie ?? null;
}

export function darkness(slice: BankSlice): number {
  if (!slice) return 0;
  if (!Number.isFinite(slice.score) || !Number.isFinite(slice.centroidHz)) return 0;
  const gravite = 1 - clamp((slice.centroidHz - 80) / 3920, 0, 1);
  const force = clamp(slice.score, 0, 1);
  return clamp(0.6 * gravite + 0.4 * force, 0, 1);
}

export function pickSlice(
  slices: BankSlice[],
  category: DarkCategory,
  last: number | null,
  rand: () => number,
): number {
  if (!Array.isArray(slices) || slices.length === 0) return -1;
  const tone = TONES[category] as CategoryTone | undefined;
  if (!tone) return -1;

  const scoreAt = (i: number): number => {
    const s = slices[i];
    return s ? darkness(s) : 0;
  };

  let candidats: number[] = [];
  for (let i = 0; i < slices.length; i++) {
    const s = slices[i];
    if (!s) continue;
    if (Number.isFinite(s.dur) && s.dur >= tone.minSec && s.dur <= tone.maxSec) {
      candidats.push(i);
    }
  }
  if (candidats.length === 0) {
    candidats = slices.map((_, i) => i);
  }

  const meilleurs = candidats
    .slice()
    .sort((a, b) => scoreAt(b) - scoreAt(a))
    .slice(0, 3);

  let choix = meilleurs;
  if (last !== null && Number.isInteger(last) && choix.length > 1) {
    const sansLast = choix.filter((i) => i !== last);
    if (sansLast.length > 0) choix = sansLast;
  }
  if (choix.length === 0) choix = meilleurs;

  const poids = choix.map((i) => scoreAt(i) + 0.05);
  const total = poids.reduce((somme, p) => somme + p, 0);

  let r = typeof rand === "function" ? rand() : 0.5;
  if (!Number.isFinite(r)) r = 0.5;
  r = Math.min(0.999999999, Math.max(0, r));

  let seuil = r * total;
  for (let k = 0; k < choix.length; k++) {
    seuil -= poids[k] ?? 0;
    if (seuil < 0) return choix[k] ?? -1;
  }
  return choix[choix.length - 1] ?? -1;
}

export function playbackRate(semitones: number): number {
  if (!Number.isFinite(semitones)) return 1;
  const demiTons = Math.min(24, Math.max(-24, Math.round(semitones)));
  return 2 ** (demiTons / 12);
}

export function spectralCentroid(
  data: Float32Array,
  sampleRate: number,
  start: number,
  end: number,
): number {
  if (!data || data.length < 2) return 0;
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) return 0;
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 0;

  const a = Math.min(start, end);
  const b = Math.max(start, end);
  const debut = Math.max(0, Math.min(data.length, a));
  const fin = Math.max(0, Math.min(data.length, b));

  const s = Math.ceil(debut * sampleRate);
  const e = Math.floor(fin * sampleRate);
  if (e - s < 2) return 0;

  let precedent = data[s];
  if (typeof precedent !== "number" || !Number.isFinite(precedent)) return 0;

  let passages = 0;
  for (let i = s + 1; i < e; i++) {
    const courant = data[i];
    if (typeof courant !== "number" || !Number.isFinite(courant)) return 0;
    if ((precedent <= 0 && courant > 0) || (precedent >= 0 && courant < 0)) {
      passages += 1;
    }
    precedent = courant;
  }

  const duree = (e - s) / sampleRate;
  if (!Number.isFinite(duree) || duree <= 0) return 0;

  const hz = passages / (2 * duree);
  return Number.isFinite(hz) ? hz : 0;
}
