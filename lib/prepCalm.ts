import type { StemProfile } from "./stemProfile";

function clamp(v: number, lo: number, hi: number): number {
  if (typeof v !== "number" || !Number.isFinite(v)) return lo;
  return Math.min(hi, Math.max(lo, v));
}

export function calmFromPrep(d: { profiles: Record<string, StemProfile>; strips: Record<string, number[]> }): number | null {
  if (Object.keys(d.profiles).length === 0) return null;

  const drums = d.profiles["drums"];
  const drumTerm = 1 - clamp((drums?.onsetRate ?? 0) / 3, 0, 1);

  const steadyList = Object.entries(d.profiles).filter(([name, p]) => name !== "drums" && p.coverage > 0.1).map(([, p]) => p.steadiness);
  const steady = steadyList.length > 0 ? clamp(steadyList.reduce((a, b) => a + b, 0) / steadyList.length, 0, 1) : 0.5;

  let totalPairs = 0;
  let jumpPairs = 0;
  for (const list of Object.values(d.strips)) {
    for (let i = 0; i < list.length - 1; i++) {
      totalPairs++;
      if (Math.abs(list[i + 1] - list[i]) > 6) jumpPairs++;
    }
  }
  const jumpShare = totalPairs > 0 ? jumpPairs / totalPairs : 0;
  const jumpTerm = 1 - clamp(jumpShare / 0.3, 0, 1);

  const score = Math.round(100 * (0.45 * steady + 0.35 * drumTerm + 0.2 * jumpTerm));
  return clamp(score, 0, 100);
}

export type CalmFilter = "all" | "calm" | "mid" | "vif";
export const CALM_FILTER_OPTIONS = [["all", "Tous"], ["calm", "Calmes"], ["mid", "Moyens"], ["vif", "Vifs"]] as const;
export function matchesCalmFilter(filter: CalmFilter, score: number | null): boolean {
  if (filter === "all") return true;
  if (typeof score !== "number") return false;
  if (filter === "calm") return score >= 75;
  if (filter === "mid") return score >= 50 && score < 75;
  if (filter === "vif") return score < 50;
  return false;
}
