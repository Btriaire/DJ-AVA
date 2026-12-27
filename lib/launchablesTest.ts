// Fixed contract of the launchable things: an impact, the riser that climbs to it, the fill before it, whole phrases between rests, solo moments, and the beat grid from the kicks
import { launchablesOf, offsetFromKicks, SOLO_LABEL } from "./launchables";
import type { LiteHit } from "./stemPrepRemix";

export function launchablesTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };
  // 120 BPM: a bar is 2 s. 24 bars: 0-7 quiet verse, 8-11 a riser (the mix climbs), 12 an impact, 13-15 loud, 16-19 the voice alone, 20-23 drums alone
  const n = 24;
  const mk = (f: (b: number) => number) => Array.from({ length: n }, (_, b) => f(b));
  const strips = {
    drums: mk((b) => (b >= 16 && b < 20 ? -60 : b < 8 ? -14 : b < 12 ? -20 + (b - 8) * 3 : -2)),
    bass: mk((b) => (b >= 16 ? -60 : b < 8 ? -14 : b < 12 ? -20 + (b - 8) * 3 : -2)),
    other: mk((b) => (b >= 20 ? -60 : b < 8 ? -16 : b < 12 ? -22 + (b - 8) * 3.5 : -3)),
    vocals: mk((b) => (b >= 16 && b < 20 ? -2 : b >= 20 ? -60 : b < 8 ? -8 : b < 12 ? -12 : -3)),
  };
  // hits: sixteenths, with a dense second half in bar 11 (a fill before the impact), sparse elsewhere
  const hits: LiteHit[] = [];
  for (let b = 0; b < n; b++) for (const s of [0, 4, 8, 12]) hits.push({ s: b * 2 + (s / 16) * 2, e: b * 2 + (s / 16) * 2 + 0.1, k: s % 8 === 0 ? 0 : 1, c: 0.8 });
  for (let s = 8; s < 16; s++) if (s % 4 !== 0) hits.push({ s: 11 * 2 + (s / 16) * 2, e: 11 * 2 + (s / 16) * 2 + 0.05, k: 2, c: 0.6 });
  const rests = [{ start: 0.0, end: 0.3 }, { start: 3.0, end: 3.5 }, { start: 5.5, end: 6.0 }, { start: 6.3, end: 6.6 }, { start: 30, end: 31 }, { start: 40, end: 40.5 }];
  const all = launchablesOf({ bpm: 120, offset: 0, strips, hits, rests, duration: 48 });
  const of = (k: string) => all.filter((l) => l.kind === k);
  check(of("impact").length >= 1 && Math.abs(of("impact")[0].start - 24) < 1e-9 && of("impact")[0].end - of("impact")[0].start === 2 && of("impact")[0].beats === 4, `an impact on bar 13 (${of("impact").map((l) => l.start).join()})`);
  const ri = of("riser");
  check(ri.length === 1 && Math.abs(ri[0].end - 24) < 1e-9 && ri[0].end - ri[0].start >= 4 && ri[0].end - ri[0].start <= 16 && !ri[0].stems.includes("bass"), `the riser ends on the impact, 2 to 8 bars, without the bass (${ri.map((l) => l.start + "-" + l.end).join()})`);
  check(of("fill").length === 1 && Math.abs(of("fill")[0].start - 22) < 1e-9 && of("fill")[0].stems.join() === "drums", `one fill, on bar 12 (${of("fill").map((l) => l.start).join()})`);
  const ph = of("phrase");
  check(ph.length === 2 && ph.every((p) => p.stems.join() === "vocals" && p.end - p.start >= 0.8 && p.end - p.start <= 6 && p.beats === 1) && Math.abs(ph[0].start - 0.28) < 0.01 && Math.abs(ph[1].start - 3.48) < 0.01 && Math.abs(ph[1].end - 5.52) < 0.01, `phrases cut at the rests, not too short (${ph.map((p) => p.start.toFixed(2) + "-" + p.end.toFixed(2)).join(" ")})`);
  const so = of("solo");
  check(so.some((s) => s.solo === "voice" && Math.abs(s.start - 32) < 1e-9 && s.end - s.start === 8) && so.some((s) => s.solo === "drums" && Math.abs(s.start - 40) < 1e-9) && so.every((s) => SOLO_LABEL[s.solo!] && s.label.includes("mesures")), `a voice alone from bar 17 and drums alone from bar 21 (${so.map((s) => s.solo + "@" + s.start).join(" ")})`);
  check(all.every((l, i, a) => i === 0 || a[i - 1].start <= l.start) && new Set(all.map((l) => l.id)).size === all.length && all.every((l) => l.end > l.start && l.score >= 0 && l.score <= 1 && l.stems.length > 0), "in song order, unique ids, valid spans and scores");
  // a flat song offers no impact, riser or fill; no tempo, nothing
  const flat = launchablesOf({ bpm: 120, offset: 0, strips: { drums: mk(() => -6), bass: mk(() => -6) }, hits: hits.slice(0, 40).filter((h) => h.s < 1), rests: [], duration: 48 });
  check(flat.filter((l) => l.kind === "impact" || l.kind === "riser" || l.kind === "fill").length === 0 && launchablesOf({ bpm: 0, offset: 0, strips, hits, rests, duration: 48 }).length === 0, "a flat song has nothing to launch of those kinds; no tempo, no result");
  // the grid from the kicks: kicks 37 ms after the beat line
  const kicks: LiteHit[] = Array.from({ length: 40 }, (_, i) => ({ s: i * 0.5 + 0.037, e: i * 0.5 + 0.2, k: 0, c: 0.9 }));
  check(Math.abs(offsetFromKicks(kicks, 120) - 0.037) < 0.005 && offsetFromKicks([], 120) === 0 && offsetFromKicks(kicks, 0) === 0, "the beat grid phase is read from the kicks");
  return fails;
}
