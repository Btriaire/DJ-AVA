// The check of a set before playing it: a mark for every change, what is wrong with it, and what repairs it
// (move a song, put one of the library between the two). Pure.
import type { LibTrack } from "./library";
import { keyCompat } from "./camelot";
import { keyCost, songOf } from "./djMixOrder";
import { planMix, replanMix, tempoGap } from "./mixPlan";
import { trackEnergy } from "./setEnergy";

export interface Link { score: number; issues: string[] } // score 0..100
export const WEAK = 60;

// 0 = nobody hears the change; 3 and over = it hurts
export function linkCost(a: LibTrack, b: LibTrack): { cost: number; issues: string[] } {
  const issues: string[] = [];
  let cost = 0;
  if (a.bpm && b.bpm) {
    const gap = Math.abs(tempoGap(a.bpm, b.bpm).pct);
    cost += Math.min(2, Math.max(0, gap - 2) * 0.2);
    if (gap > 6) issues.push(`tempo : ${Math.round(a.bpm)} puis ${Math.round(b.bpm)} BPM`);
  } else {
    cost += 0.6;
    issues.push("tempo inconnu");
  }
  cost += keyCost(a.camelot, b.camelot) * 0.7;
  if (!a.camelot || !b.camelot) issues.push("tonalité inconnue");
  else if (keyCompat(a.camelot, b.camelot).level === "clash" && keyCost(a.camelot, b.camelot) >= 2) issues.push(`tonalités qui s'opposent : ${a.camelot} puis ${b.camelot}`);
  const ea = trackEnergy(a), eb = trackEnergy(b);
  if (ea !== null && eb !== null && Math.abs(eb - ea) > 0.3) {
    cost += 0.5;
    issues.push(eb > ea ? "l'énergie bondit" : "l'énergie chute");
  }
  const sa = songOf(a.name), sb = songOf(b.name);
  if (sa.title && sa.title === sb.title) {
    cost += 1.5;
    issues.push("deux versions du même morceau");
  } else if (sa.artist && sa.artist === sb.artist) {
    cost += 0.25;
    issues.push("même artiste deux fois de suite");
  }
  return { cost, issues };
}

const toScore = (cost: number) => Math.round(100 * (1 - Math.min(1, cost / 3)));

export function checkSet(list: LibTrack[]): { links: Link[]; score: number; weak: number } {
  const links = list.slice(1).map((b, i) => {
    const { cost, issues } = linkCost(list[i], b);
    return { score: toScore(cost), issues };
  });
  return { links, score: links.length ? Math.round(links.reduce((s, l) => s + l.score, 0) / links.length) : 100, weak: links.filter((l) => l.score < WEAK).length };
}

// Moves one song at a time, the most useful move first, until none helps. The first song keeps its place.
export function improveOrder(list: LibTrack[], maxMoves = 40): LibTrack[] {
  const cur = [...list];
  const n = cur.length;
  if (n < 3 || n > 250) return cur;
  const memo = new Map<string, number>();
  const c = (a: LibTrack | undefined, b: LibTrack | undefined): number => {
    if (!a || !b) return 0;
    const k = `${a.id}|${b.id}`;
    let v = memo.get(k);
    if (v === undefined) memo.set(k, (v = linkCost(a, b).cost));
    return v;
  };
  for (let m = 0; m < maxMoves; m++) {
    let best = { gain: 0.05, from: -1, to: -1 };
    for (let from = 1; from < n; from++) {
      const x = cur[from], before = cur[from - 1], after = cur[from + 1];
      const freed = c(before, x) + c(x, after) - c(before, after);
      for (let to = 1; to <= n; to++) {
        if (to === from || to === from + 1) continue; // put back where it was
        const gain = freed - (c(cur[to - 1], x) + c(x, cur[to]) - c(cur[to - 1], cur[to]));
        if (gain > best.gain) best = { gain, from, to };
      }
    }
    if (best.from < 0) break;
    const [x] = cur.splice(best.from, 1);
    cur.splice(best.to > best.from ? best.to - 1 : best.to, 0, x);
  }
  return cur;
}

// the song of the library that best links two songs which do not go together (null when none does clearly better)
export function bridgeFor(a: LibTrack, b: LibTrack, library: LibTrack[], used: ReadonlySet<string>): LibTrack | null {
  let limit = linkCost(a, b).cost * 0.7;
  let best: LibTrack | null = null;
  for (const t of library) {
    if (used.has(t.id) || !t.bpm || !t.camelot) continue;
    const worst = Math.max(linkCost(a, t).cost, linkCost(t, b).cost);
    if (worst < limit) { limit = worst; best = t; }
  }
  return best;
}

// what follows a song well, best first; the DJ's own marks settle the ties
export function nextIdeas(last: LibTrack, library: LibTrack[], used: ReadonlySet<string>, count = 5): { track: LibTrack; score: number }[] {
  return library
    .filter((t) => !used.has(t.id) && t.id !== last.id && !!t.bpm && !!t.camelot)
    .map((track) => { const cost = linkCost(last, track).cost; return { track, score: toScore(cost), rank: cost - (track.stars ?? 0) * 0.04 }; })
    .filter((x) => x.score >= WEAK)
    .sort((x, y) => x.rank - y.rank)
    .slice(0, count);
}

const clock = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}` : `${String(Math.floor(s / 60)).padStart(2, "0")}`) + `:${String(Math.floor(s % 60)).padStart(2, "0")}`;

// "00:00 Artist - Title" lines, ready for the description of a mix; each blend shortens the set by its length
export function tracklistText(list: LibTrack[], blendSec: number): string {
  let at = 0;
  return list.map((t) => { const line = `${clock(at)} ${t.name}`; at += Math.max(0, (t.durationSec ?? 240) - blendSec); return line; }).join("\n");
}
export function tracklistCsv(list: LibTrack[]): string {
  // a cell that starts with = + - @ would be run as a formula by a spreadsheet
  const cell = (v: string | number | undefined) => `"${String(v ?? "").replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  return ["Position,Titre,BPM,Tonalité,Durée (s),Note,Étiquettes", ...list.map((t, i) => [i + 1, t.name, t.bpm ? Math.round(t.bpm * 10) / 10 : "", t.camelot, t.durationSec, t.stars, t.tags?.join(" ")].map(cell).join(","))].join("\r\n");
}

export function selfTest(): void {
  const must = (ok: boolean, what: string) => { if (!ok) throw new Error(`setCheck: ${what}`); };
  const T = (id: string, bpm: number, camelot: string, name = `Artiste${id} - Titre${id}`): LibTrack => ({ id, name, source: "youtube", deck: null, addedAt: 0, bpm, camelot, durationSec: 200 });
  const a = T("a", 124, "8A"), b = T("b", 125, "9A"), c = T("c", 126, "10A"), d = T("d", 140, "3B");
  must(checkSet([a, b, c]).score > 90 && checkSet([a, b, c]).weak === 0, "a good set gets a good mark");
  const bad = checkSet([a, d]);
  must(bad.weak === 1 && bad.links[0].issues.length >= 2, "a bad change is seen and explained");
  must(checkSet([a, { ...a, id: "a2", name: "Artistea - Titrea (Radio Edit)" }]).links[0].issues.some((x) => x.includes("versions")), "two versions side by side");
  const fixed = improveOrder([a, d, b, c]);
  must(fixed[0] === a && fixed.map((t) => t.id).sort().join("") === "abcd" && checkSet(fixed).score > checkSet([a, d, b, c]).score, "a better order, nothing lost");
  must(bridgeFor(T("x", 120, "8A"), T("y", 130, "10A"), [d, T("m", 125, "9A")], new Set())?.id === "m", "the bridge between two songs");
  must(bridgeFor(a, b, [c], new Set()) === null, "no bridge where none is needed");
  must(nextIdeas(a, [a, b, c, d], new Set(["b"])).map((x) => x.track.id).join() === "c", "ideas skip the set and what clashes");
  const hand = { ...planMix([a, b, c], "flow")[1], manual: true, sec: 33 };
  const again = replanMix(["a", "b", "c"], [planMix([a, b], "flow")[0], hand], [b, c, a]);
  must(again.length === 2 && again[0].sec === 33 && !again[1].manual, "a change set by hand follows its pair of songs");
  must(tracklistText([a, b], 10) === "00:00 Artistea - Titrea\n03:10 Artisteb - Titreb", "tracklist times");
  must(tracklistCsv([{ ...a, name: '=1+1 "x"' }]).includes(`"'=1+1 ""x"""`), "csv cells are inert");
}
