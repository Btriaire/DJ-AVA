import type { StemProfile } from "./stemProfile";
import type { RecipeId } from "./remixStyles";
import { calmFromPrep } from "./prepCalm";

export type StyleFit = Record<RecipeId, number>;
export const STYLE_IDS: RecipeId[] = ["club", "house", "techno", "trance", "dnb", "dub", "hiphop", "trap", "lofi", "ambient"];

function clamp(v: number, lo: number, hi: number): number {
  return typeof v === "number" && Number.isFinite(v) ? Math.max(lo, Math.min(v, hi)) : lo;
}

function tempo(bpm: number | undefined, lo: number, hi: number, soft: number): number {
  if (typeof bpm !== "number" || !Number.isFinite(bpm) || bpm <= 0) {
    return 0.4;
  }
  if (bpm >= lo && bpm <= hi) {
    return 1;
  }
  const distance = bpm < lo ? lo - bpm : bpm - hi;
  return 1 - clamp(distance / soft, 0, 1);
}

export function styleFit(d: { profiles: Record<string, StemProfile>; strips: Record<string, number[]> }, bpm?: number): StyleFit | null {
  if (Object.keys(d.profiles).length === 0) {
    return null;
  }

  const drums = d.profiles["drums"];
  const vocals = d.profiles["vocals"];
  const bass = d.profiles["bass"];

  const drumRate = drums?.onsetRate ?? 0;
  const drumCov = drums?.coverage ?? 0;
  const vocalsCov = vocals?.coverage ?? 0;
  const bassCov = bass?.coverage ?? 0;

  const steadyList = Object.entries(d.profiles).filter(([name, p]) => name !== "drums" && p.coverage > 0.1).map(([, p]) => p.steadiness);
  const steady = steadyList.length > 0 ? clamp(steadyList.reduce((sum, s) => sum + s, 0) / steadyList.length, 0, 1) : 0.5;

  const calm = (calmFromPrep(d) ?? 0) / 100;
  const drumsAbsent = 1 - clamp(drumCov / 0.2, 0, 1);

  const club = 0.45 * tempo(bpm, 118, 130, 20) + 0.35 * clamp(drumRate / 3, 0, 1) + 0.20 * clamp(bassCov, 0, 1);
  const house = 0.45 * tempo(bpm, 118, 128, 15) + 0.30 * clamp(drumRate / 3, 0, 1) + 0.25 * clamp(vocalsCov / 0.5, 0, 1);
  const techno = 0.45 * tempo(bpm, 125, 145, 15) + 0.35 * clamp(drumRate / 3.5, 0, 1) + 0.20 * (1 - clamp(vocalsCov / 0.5, 0, 1));
  const trance = 0.50 * tempo(bpm, 130, 145, 12) + 0.25 * clamp(drumRate / 3, 0, 1) + 0.25 * steady;
  const dnb = 0.60 * tempo(bpm, 160, 180, 15) + 0.40 * clamp(drumRate / 5, 0, 1);
  const dub = 0.40 * tempo(bpm, 60, 90, 15) + 0.30 * clamp(bassCov, 0, 1) + 0.30 * clamp(drumRate / 2, 0, 1);
  const hiphop = 0.50 * tempo(bpm, 80, 100, 15) + 0.25 * clamp(vocalsCov / 0.5, 0, 1) + 0.25 * clamp(drumRate / 2.5, 0, 1);
  const trap = 0.45 * Math.max(tempo(bpm, 65, 85, 12), tempo(bpm, 130, 170, 12)) + 0.30 * clamp(bassCov, 0, 1) + 0.25 * clamp(vocalsCov / 0.5, 0, 1);
  const lofi = 0.40 * tempo(bpm, 60, 95, 15) + 0.40 * calm + 0.20 * (1 - clamp(drumRate / 3, 0, 1));
  const ambient = 0.60 * calm + 0.40 * drumsAbsent;

  return {
    club: Math.round(100 * club),
    house: Math.round(100 * house),
    techno: Math.round(100 * techno),
    trance: Math.round(100 * trance),
    dnb: Math.round(100 * dnb),
    dub: Math.round(100 * dub),
    hiphop: Math.round(100 * hiphop),
    trap: Math.round(100 * trap),
    lofi: Math.round(100 * lofi),
    ambient: Math.round(100 * ambient),
  };
}

export function bestStyles(fit: StyleFit, n = 2, min = 55): { id: RecipeId; score: number }[] {
  return Object.entries(fit)
    .filter(([, score]) => score >= min)
    .sort((a, b) => b[1] - a[1] || STYLE_IDS.indexOf(a[0] as RecipeId) - STYLE_IDS.indexOf(b[0] as RecipeId))
    .slice(0, n)
    .map(([id, score]) => ({ id: id as RecipeId, score }));
}

export function matchesStyle(filter: "all" | RecipeId, fit: StyleFit | null, min = 60): boolean {
  if (filter === "all") {
    return true;
  }
  if (fit === null) {
    return false;
  }
  return fit[filter] >= min;
}
