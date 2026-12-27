// Fixed contract of the pattern matching: a song that plays a preset finds it first, a close one still finds it near the top, nothing played finds nothing
import { SEQ_NAMES, SEQ_PRESETS, SEQ_ROWS, type SeqRow } from "./beatPresets";
import { rankPresets, similarity } from "./beatMatch";
import type { Rows } from "./microRhythm";

const asRows = (p: Record<SeqRow, number[]>): Rows => Object.fromEntries(SEQ_ROWS.map((r) => [r, Array.from({ length: 16 }, (_, i) => p[r].includes(i))])) as unknown as Rows;

export function beatMatchTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };
  for (const n of SEQ_NAMES) {
    const r = rankPresets(asRows(SEQ_PRESETS[n]), SEQ_NAMES.length);
    check(similarity(asRows(SEQ_PRESETS[n]), SEQ_PRESETS[n]) === 1, `${n}: a pattern is fully like itself`);
    check(r[0].score === 1, `${n}: the top match is a perfect one`);
  }
  check(rankPresets(asRows(SEQ_PRESETS.house), 3).some((m) => m.name === "house"), "house is among the top 3 for a house groove");
  // the song plays house with one hat missing and a ghost kick: house still comes first or second
  const near = asRows(SEQ_PRESETS.house); near.hat[8] = false; near.kick[15] = true;
  const rank = rankPresets(near, 6).map((m) => m.name);
  check(rank.slice(0, 2).includes("house"), `a near-house groove finds house in the top two: ${rank.join()}`);
  const sc = rankPresets(near, 40);
  check(sc.every((m, i, a) => i === 0 || a[i - 1].score >= m.score) && sc.every((m) => m.score >= 0 && m.score <= 1), "best first, scores between 0 and 1");
  const empty = asRows(SEQ_PRESETS.clear);
  check(rankPresets(empty, 40)[0].score < 0.5, "nothing played matches no pattern well");
  // the same off-beat sound named a snare in some steps and a hat in others still finds the pattern whose off-beats it is
  const confused = asRows(SEQ_PRESETS.moombahton); confused.hat = Array(16).fill(false); confused.snare = Array.from({ length: 16 }, (_, i) => i === 2 || i === 11 || i === 15); confused.perc = Array.from({ length: 16 }, (_, i) => i === 6);
  check(rankPresets(confused, 6).slice(0, 4).some((m) => m.name === "moombahton" || m.name === "minimal" || m.name === "synthpop"), "named differently, the same off-beats still find the family of patterns");
  check(rankPresets(asRows(SEQ_PRESETS.synthpop), 1)[0].name === "synthpop" && rankPresets(asRows(SEQ_PRESETS.moombahton), 1)[0].name === "moombahton", "the added genres are found by their own groove");
  return fails;
}
