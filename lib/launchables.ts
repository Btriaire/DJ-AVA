// The things a song offers to launch, found at preparation from what was read of its stems (pure): drum fills, whole sung phrases, impacts (the first bar of a drop), risers (the bars that climb to one),
// and the moments where one stem is alone or missing. Times are in seconds of the song; the bars follow the song's grid.
import type { LiteHit } from "./stemPrepRemix";
import type { Rest } from "./stemProfile";

export type LaunchKind = "fill" | "phrase" | "impact" | "riser" | "solo";
export interface Launchable {
  id: string;
  kind: LaunchKind;
  label: string;
  start: number;
  end: number;
  stems: string[]; // the stems the clip is made of
  beats: 1 | 4; // the grid line it waits for when launched
  score: number; // 0..1
  solo?: "voice" | "drums" | "nobass" | "nodrums"; // for a solo moment: what is alone or missing
}
export const LAUNCH_LABEL: Record<LaunchKind, string> = { fill: "Fills", phrase: "Phrases", impact: "Impacts", riser: "Montées", solo: "Passages" };
export const SOLO_LABEL: Record<NonNullable<Launchable["solo"]>, string> = { voice: "Voix seule", drums: "Batterie seule", nobass: "Sans basse", nodrums: "Sans batterie" };

interface Input { bpm: number; offset: number; strips: Record<string, number[]>; hits: LiteHit[]; rests: Rest[]; duration: number }
const lin = (db: number) => Math.pow(10, db / 20);
const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };

export function launchablesOf(p: Input): Launchable[] {
  if (!(p.bpm > 0)) return [];
  const barSec = 240 / p.bpm, beatSec = 60 / p.bpm;
  const names = Object.keys(p.strips);
  const n = Math.max(0, ...names.map((k) => p.strips[k].length));
  const at = (k: string, b: number) => p.strips[k]?.[b] ?? -60;
  const barStart = (b: number) => p.offset + b * barSec;
  const out: Launchable[] = [];
  const add = (l: Omit<Launchable, "id">) => out.push({ ...l, id: `${l.kind}${out.filter((o) => o.kind === l.kind).length + 1}` });
  // the whole song in one number a bar (the stems' loudness, each against its own loud level)
  const mix: number[] = [];
  for (let b = 0; b < n; b++) mix.push(20 * Math.log10(names.reduce((s, k) => s + lin(at(k, b)), 0) / Math.max(1, names.length) + 1e-6));

  // impacts: a bar that steps up at least 5 dB from the one before, is 6 dB over the median of the four before it (relative to the song, as the review says) and is loud itself; one a bar-run of 4 at most
  const impacts: number[] = [];
  for (let b = 4; b < n; b++) {
    const jump = mix[b] - median(mix.slice(b - 4, b));
    if (mix[b] - mix[b - 1] >= 5 && jump >= 6 && mix[b] > -8 && (impacts.length === 0 || b - impacts[impacts.length - 1] >= 4)) impacts.push(b);
  }
  for (const b of impacts) add({ kind: "impact", label: `Impact · mesure ${b + 1}`, start: barStart(b), end: barStart(b) + barSec, stems: names, beats: 4, score: Math.min(1, (mix[b] - median(mix.slice(b - 4, b))) / 14) });

  // risers: the longest run of 2 to 8 bars just before an impact in which the mix never falls by more than a dB and climbs by at least 3
  for (const b of impacts) {
    let best = 0;
    for (let r = 2; r <= 8 && b - r >= 0; r++) {
      const seg = mix.slice(b - r, b);
      const steady = seg.every((v, i) => i === 0 || v >= seg[i - 1] - 1);
      if (steady && seg[seg.length - 1] - seg[0] >= 3) best = r;
    }
    if (best >= 2) add({ kind: "riser", label: `Montée · ${best} mesures avant la ${b + 1}`, start: barStart(b - best), end: barStart(b), stems: names.filter((k) => k !== "bass"), beats: 4, score: Math.min(1, (mix[b - 1] - mix[b - best]) / 12) });
  }

  // fills: a drum bar (within 14 dB of the loud level) whose second half holds at least twice the attacks of the first and at least five, or the bar before an impact with a busy second half
  const dens: number[] = Array(n + 1).fill(0), late: number[] = Array(n + 1).fill(0);
  for (const h of p.hits) {
    const b = Math.floor((h.s - p.offset) / barSec);
    if (b < 0 || b >= n) continue;
    dens[b]++;
    if ((h.s - barStart(b)) / barSec >= 0.5) late[b]++;
  }
  for (let b = 0; b < n; b++) {
    const first = dens[b] - late[b];
    if (at("drums", b) > -14 && late[b] >= 5 && late[b] >= 2 * Math.max(1, first)) add({ kind: "fill", label: `Fill · mesure ${b + 1}`, start: barStart(b), end: barStart(b) + barSec, stems: ["drums"], beats: 4, score: Math.min(1, late[b] / 12) });
  }

  // phrases: what the voice sings between two rests, 0.8 to 6 s, cut at the rests (no word is cut); up to twelve, the longest first then in song order
  const phrases: { s: number; e: number }[] = [];
  for (let i = 0; i + 1 < p.rests.length; i++) {
    const s = p.rests[i].end - 0.02, e = p.rests[i + 1].start + 0.02;
    if (e - s >= 0.8 && e - s <= 6) phrases.push({ s, e });
  }
  phrases.sort((a, b) => (b.e - b.s) - (a.e - a.s));
  for (const ph of phrases.slice(0, 12).sort((a, b) => a.s - b.s)) add({ kind: "phrase", label: `Phrase · ${Math.floor(ph.s / 60)}:${String(Math.floor(ph.s % 60)).padStart(2, "0")} (${(ph.e - ph.s).toFixed(1)} s)`, start: ph.s, end: ph.e, stems: ["vocals"], beats: 1, score: Math.min(1, (ph.e - ph.s) / 4) });

  // solo moments: runs of at least 2 bars where the voice or the drums are alone, or the bass or the drums are missing
  const loud = (k: string, b: number) => at(k, b) > -12, gone = (k: string, b: number) => at(k, b) <= -30;
  const kinds: { solo: NonNullable<Launchable["solo"]>; stems: string[]; test: (b: number) => boolean }[] = [
    { solo: "voice", stems: ["vocals"], test: (b) => loud("vocals", b) && gone("drums", b) && gone("bass", b) },
    { solo: "drums", stems: ["drums"], test: (b) => loud("drums", b) && gone("bass", b) && gone("other", b) && gone("vocals", b) },
    { solo: "nobass", stems: names.filter((k) => k !== "bass"), test: (b) => gone("bass", b) && loud("drums", b) && (loud("other", b) || loud("vocals", b)) },
    { solo: "nodrums", stems: names.filter((k) => k !== "drums"), test: (b) => gone("drums", b) && (loud("other", b) || loud("vocals", b)) && loud("bass", b) },
  ];
  for (const k of kinds) {
    let b = 0, kept = 0;
    while (b < n && kept < 3) {
      if (!k.test(b)) { b++; continue; }
      let e = b;
      while (e < n && k.test(e) && e - b < 8) e++;
      if (e - b >= 2) { add({ kind: "solo", solo: k.solo, label: `${SOLO_LABEL[k.solo]} · ${e - b} mesures dès la ${b + 1}`, start: barStart(b), end: barStart(e), stems: k.stems, beats: 4, score: Math.min(1, (e - b) / 8) }); kept++; }
      b = e;
    }
  }
  void beatSec;
  return out.sort((a, b) => a.start - b.start);
}

// the beat grid's phase found from the kicks: the median of where they fall inside a beat (the grid line itself is a whole number of beats away)
export function offsetFromKicks(hits: LiteHit[], bpm: number): number {
  if (!(bpm > 0)) return 0;
  const beat = 60 / bpm;
  const ph = hits.filter((h) => h.k === 0).map((h) => h.s % beat);
  if (ph.length < 8) return 0;
  // circular median: the phase with the most kicks within 25 ms
  let best = 0, bestN = -1;
  for (const c of ph) { const nn = ph.filter((q) => { const d = Math.abs(q - c); return Math.min(d, beat - d) < 0.025; }).length; if (nn > bestN) { bestN = nn; best = c; } }
  return best;
}
