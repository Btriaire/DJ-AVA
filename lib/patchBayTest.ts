// Fixed contract of the patch bay drawing helpers
import type { RhythmRoute } from "./audio/rhythmBus";
import { GRIDS, PATTERNS, SOURCES, TARGETS, anchorY, cablePath, cableStyle, canLink, patternIndex, sourceIndex, targetIndex } from "./patchBay";

export function patchBayTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };
  const near = (a: number, b: number, t = 1e-9) => Math.abs(a - b) <= t;
  check(SOURCES.length === 9 && new Set(SOURCES.map((s) => s.id)).size === 9 && SOURCES.every((s) => s.label.length > 0 && s.hint.length > 0), "nine sources, distinct, labelled");
  check(TARGETS.length === 8 && new Set(TARGETS.map((t) => t.id)).size === 8 && new Set(TARGETS.map((t) => t.hue)).size === 8, "eight targets with their own colour");
  check(near(anchorY(0, 4, 400), 50) && near(anchorY(3, 4, 400), 350) && near(anchorY(9, 4, 400), 350) && near(anchorY(-2, 4, 400), 50), "jacks are evenly spread, clamped");
  check(anchorY(0, 0, 100) === 0 && anchorY(1, 3, 0) === 0 && Number.isFinite(anchorY(Number.NaN, 3, 90)), "no jacks, no height");
  const p = cablePath(0, 10, 300, 90);
  check(p.startsWith("M 0 10 C") && p.endsWith("300 90") && p.includes(","), "a cubic curve from end to end");
  check(cablePath(0, 0, 10, 0).includes("C 40 0"), "a short cable still curves");
  const base = { amount: 0, grid: undefined, prob: undefined, on: true };
  check(near(cableStyle({ ...base, amount: 0 }).width, 1) && near(cableStyle({ ...base, amount: 1 }).width, 6) && near(cableStyle({ ...base, amount: 9 }).width, 6) && near(cableStyle({ ...base, amount: Number.NaN }).width, 1), "thickness 1 to 6 px by intensity");
  check(cableStyle({ ...base, grid: 1 }).dash === "" && cableStyle({ ...base, grid: 2 }).dash === "8 4" && cableStyle({ ...base, grid: 4 }).dash === "2 4" && cableStyle(base).dash === "", "the dash tells the grid");
  check(near(cableStyle({ ...base, prob: 1 }).opacity, 1) && near(cableStyle({ ...base, prob: 0 }).opacity, 0.35) && near(cableStyle(base).opacity, 1), "opacity follows the probability");
  check(cableStyle({ ...base, on: false }).muted && near(cableStyle({ ...base, on: false }).opacity, 0.25), "a muted cable is faint");
  check(GRIDS.length === 3, "three grids");
  const r = (source: RhythmRoute["source"], kind: RhythmRoute["kind"], on = true): RhythmRoute => ({ id: "x", source, kind, amount: 0.5, on });
  check(sourceIndex(r("bass", "synth")) === 1 && sourceIndex(r("phrase8", "synth")) === 8, "source index");
  check(targetIndex(r("bass", "synth")) === 0 && targetIndex(r("bass", "stemduck")) === 4 && targetIndex(r("bass", "pad")) === 2 && targetIndex(r("bass", "plugin")) === 0 && targetIndex(r("bass", "filter")) === 3, "target index, including the other kinds that belong to a jack");
  check(canLink([r("bass", "synth")], "bass", TARGETS[0]) === false && canLink([r("bass", "synth")], "kick", TARGETS[0]) && canLink([r("bass", "synth", false)], "bass", TARGETS[0]) && canLink([], "bass", TARGETS[1]), "no duplicate link, a muted one does not count");
  check(PATTERNS.length === 4 && patternIndex("x..") === 2 && patternIndex(undefined) === 0 && patternIndex("zzz") === 0, "the four motifs");
  return fails;
}
