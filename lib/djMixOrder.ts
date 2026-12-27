// The order of a set as a journey: calm start, a first wave, a dip, a higher second wave, a short cool-down, while every
// change stays on the Camelot wheel and two versions of a song never sit side by side.
// Port to TypeScript of src/core.js of DJ Mix, https://github.com/smixs/dj-mix
// MIT License, Copyright (c) 2026 Sergey Shima (full text in THIRD_PARTY_NOTICES.md)
import { parseCamelot } from "./camelot";
import { normalizeText } from "./trackSearch";
import { splitTitle } from "./trackTitle";

export interface MixTrack { bpm: number; camelot: string; energy: number | null; name?: string }

// cost of a change of key: 0 is perfect, 2 is off the wheel
export function keyCost(from: string | undefined, to: string | undefined): number {
  const a = parseCamelot(from), b = parseCamelot(to);
  if (!a && !b) return 1;
  if (!a || !b) return 0.5;
  const d = Math.min((a.n - b.n + 12) % 12, (b.n - a.n + 12) % 12);
  if (d === 0) return a.l === b.l ? 0 : 0.1; // same key, relative major or minor
  if (d === 1) return a.l === b.l ? 0.1 : 0.4; // one step around the wheel, diagonal
  if ((b.n - a.n + 12) % 12 === 2 && a.l === b.l) return 0.35; // two steps up: a lift
  return 2;
}

export const journeyTarget = (x: number): number => 0.15 + 0.7 * x + 0.15 * Math.sin(x * 4 * Math.PI - Math.PI / 2);

// 0..1: the rank of each song's energy inside the set, so that the shape works for any style
function energyRank(tracks: MixTrack[]): number[] {
  const known = tracks.map((t, i) => [t.energy, i] as const).filter((p): p is readonly [number, number] => p[0] !== null).sort((p, q) => p[0] - q[0]);
  const rank = new Array<number>(tracks.length).fill(0.5);
  known.forEach(([, i], k) => (rank[i] = known.length > 1 ? k / (known.length - 1) : 0.5));
  return rank;
}

// "Artist - Title (Radio Edit)" -> the song and its artist, without the version
export function songOf(name: string | undefined): { title: string; artist: string } {
  const s = splitTitle(name ?? "");
  return { title: normalizeText(s.title.replace(/\s*[([].*$/, "")), artist: normalizeText(s.artist) };
}

// Simulated annealing over the keys, the shape, the tempo steps and the repeats. Same input, same answer.
// Returns indexes into `tracks`; the song at `first` (when given) opens the set.
export function journeyOrder(tracks: MixTrack[], first?: number, steps = 60000): number[] {
  const n = tracks.length;
  if (n < 3) return tracks.map((_, i) => i).sort((a, b) => Number(b === first) - Number(a === first));
  const energy = energyRank(tracks);
  const songs = tracks.map((t) => songOf(t.name));
  const order = tracks.map((_, i) => i).sort((p, q) => energy[p] - energy[q]);
  const low = first === undefined ? 0 : 1; // the first place does not move
  if (first !== undefined) order.unshift(...order.splice(order.indexOf(first), 1));
  const local = (i: number): number => {
    const cur = order[i];
    let c = 1.5 * Math.abs(energy[cur] - journeyTarget(i / (n - 1)));
    if (i > 0) {
      const prev = order[i - 1], a = tracks[prev], b = tracks[cur];
      c += keyCost(a.camelot, b.camelot);
      if (a.bpm > 0 && b.bpm > 0) c += 0.15 * Math.max(0, Math.abs(b.bpm - a.bpm) - 2);
      if (songs[prev].title && songs[prev].title === songs[cur].title) c += 1.5;
      else if (songs[prev].artist && songs[prev].artist === songs[cur].artist) c += 0.5;
    }
    return c;
  };
  let seed = 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let s = 0; s < steps; s++) {
    const temp = Math.pow(0.003, s / steps);
    const i = low + Math.floor(rnd() * (n - low)), j = low + Math.floor(rnd() * (n - low));
    if (i === j) continue;
    const at = [...new Set([i, i + 1, j, j + 1].filter((k) => k < n))];
    const before = at.reduce((sum, k) => sum + local(k), 0);
    [order[i], order[j]] = [order[j], order[i]];
    const d = at.reduce((sum, k) => sum + local(k), 0) - before;
    if (d > 0 && rnd() > Math.exp(-d / temp)) [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

export function selfTest(): void {
  const must = (ok: boolean, what: string) => { if (!ok) throw new Error(`djMixOrder: ${what}`); };
  must(keyCost("8A", "8A") === 0 && keyCost("8A", "9A") === 0.1 && keyCost("12B", "1B") === 0.1 && keyCost("8A", "2B") === 2, "key costs");
  const set = Array.from({ length: 24 }, (_, i) => ({ bpm: 120 + (i % 6), camelot: `${(i % 4) + 6}A`, energy: i / 23, name: `Artiste ${i % 5} - Titre ${i}` }));
  const o = journeyOrder(set);
  must(o.length === 24 && new Set(o).size === 24, "a permutation");
  must(JSON.stringify(o) === JSON.stringify(journeyOrder(set)), "same input, same order");
  const mean = (a: number, b: number) => o.slice(a, b).reduce((s, i) => s + set[i].energy, 0) / (b - a);
  must(mean(0, 4) < 0.35 && mean(15, 21) > mean(4, 9), "calm start, second wave higher than the first");
  must(o.slice(1).filter((x, k) => keyCost(set[o[k]].camelot, set[x].camelot) >= 2).length === 0, "stays on the wheel");
  must(journeyOrder(set, 20)[0] === 20 && journeyOrder(set.slice(0, 2), 1)[0] === 1, "keeps the chosen opening");
}
