// What each title of DM gives to a synthesizer. Two sorts, never mixed: patterns written in the manner of its album (lib/vstIdeal.ts),
// and, when the user owns the song and its stems are ready, its real lines and its real chords, read in its own notes.
import type { VstInstance } from "./audio/vstCore";
import { during, songRef, type Song } from "./audio/vstCuts";
import { loadLibrary } from "./library";
import { ALBUM_BPM, bare, DM_ALBUMS, SONG_BPM, type Role } from "./vstDepeche";
import { idealsFor, sequencesOf, type AcwSeq } from "./vstIdeal";
import { camelotToScale, presetsFor, type StepPresetCell, type VstKind } from "./vstPresets";
import { stemPart, toSteps, type Play, type Scale, type SongNotes } from "./vstSeq";

export interface Title { title: string; year: number; bpm: number; sure: boolean } // sure: its own tempo, not the usual one of its album
export const ACW_SONGS: readonly Title[] = DM_ALBUMS.flatMap((a) => [...a.songs, ...(a.more ?? [])].map((title) => ({ title, year: a.year, bpm: SONG_BPM[title] ?? ALBUM_BPM[a.year] ?? 113, sure: title in SONG_BPM })));

export interface Idea extends AcwSeq { own: boolean } // own: written around this title; the others share its album
// every role the album has, and not the same ones for two titles that follow each other
const made = new Map<string, Idea[]>();
export function ideasOf(vst: VstKind, t: Title): Idea[] {
  const k = `${vst}|${t.title}|${t.year}`, old = made.get(k); if (old) return old;
  const all = sequencesOf(vst), own = all.filter((q) => q.song === t.title), turn = ACW_SONGS.findIndex((x) => x.title === t.title && x.year === t.year), out: Idea[] = own.map((q) => ({ ...q, own: true }));
  for (const role of ["bass", "seq", "arp", "riff", "pad", "stab", "bell"] as Role[]) {
    const l = all.filter((q) => q.role === role && q.year === t.year && !own.includes(q)), near = l.length ? l : all.filter((q) => q.role === role && Math.abs(q.year - t.year) <= 4);
    for (let i = 0; i < Math.min(3, near.length); i++) out.push({ ...near[(turn + i) % near.length], bpm: t.bpm, own: false });
  }
  made.set(k, out); return out;
}

// ---------- the real ones ----------
export interface Real { bpm: number; camelot: string; suites: { degrees: number[]; times: number }[]; lines: { role: "bass" | "riff"; label: string; steps: StepPresetCell[]; times: number }[] }
// where the beats fall: the phase that has the most kicks on it
export function phaseOf(drums: readonly number[][], bpm: number): number {
  const beat = 60 / bpm, hits = drums.filter((h) => h[2] < 2).slice(0, 400); if (!hits.length) return 0;
  let best = 0, top = -1;
  for (let k = 0; k < 48; k++) { const p = (k / 48) * beat; let s = 0; for (const h of hits) { const x = Math.abs(((((h[0] - p) % beat) + beat * 1.5) % beat) - beat / 2) / beat; s += (h[2] === 0 ? 1.4 : 1) * h[1] * Math.exp(-((x / 0.05) ** 2)); } if (s > top) { top = s; best = p; } }
  // the first beat of the bar: kicks on 1 and 3, snares on 2 and 4
  let bar = 0; top = -1; for (let b = 0; b < 4; b++) { let s = 0; for (const h of hits) { const n = (((Math.round((h[0] - best) / beat) - b) % 4) + 4) % 4; s += h[2] === 0 ? (n === 0 ? 1.2 : n === 2 ? 1 : 0) : n % 2 ? 1 : 0; } if (s > top + 1e-6) { top = s; bar = b; } }
  return best + bar * beat;
}
// bar by bar, the triad of the key that holds the most of what is heard; the bass counts double
export function barChords(notes: SongNotes, sc: Scale, bpm: number, from: number): number[] {
  const bar = 240 / bpm, all = [...(notes.other ?? []).map((n) => [...n, 1]), ...(notes.bass ?? []).map((n) => [...n, 2])], end = all.reduce((s, n) => Math.max(s, n[1]), 0), bars = Math.max(0, Math.round((end - from) / bar)), pc = Array.from({ length: bars }, () => new Float32Array(12)), low = pc.map(() => new Float32Array(12));
  for (const [t0, t1, m, v, w] of all) for (let b = Math.max(0, Math.floor((t0 - from) / bar)); b < bars && from + b * bar < t1; b++) { const x = (Math.min(t1, from + (b + 1) * bar) - Math.max(t0, from + b * bar)) * v * w; if (x > 0) { pc[b][((Math.round(m) % 12) + 12) % 12] += x; if (w === 2) low[b][((Math.round(m) % 12) + 12) % 12] += x; } }
  return pc.map((p, b) => {
    const sum = p.reduce((s, x) => s + x, 0); if (sum < 0.15) return -1; let top = -1, at = 0;
    for (let d = 0; d < 7; d++) { const tone = (k: number) => (sc.rootMidi + sc.intervals[(d + k) % 7]) % 12, x = p[tone(0)] * 1.2 + p[tone(2)] * 0.8 + p[tone(4)] + low[b][tone(0)] * 0.8; if (x > top) { top = x; at = d; } }
    return at;
  });
}
const often = <T,>(list: T[], key: (x: T) => string): [T, number][] => { const m = new Map<string, [T, number]>(); for (const x of list) { const k = key(x), e = m.get(k); if (e) e[1]++; else m.set(k, [x, 1]); } return [...m.values()].sort((a, b) => b[1] - a[1]); };
export function realOf(notes: SongNotes, camelot: string, bpm: number): Real {
  const sc = camelotToScale(camelot), from = phaseOf(notes.drums ?? [], bpm), bar = 240 / bpm, lines: Real["lines"] = [], chords = barChords(notes, sc, bpm, from), fours: number[][] = [];
  for (let b = 0; b + 4 <= chords.length; b += 4) { const l = chords.slice(b, b + 4); if (l.every((d) => d >= 0)) fours.push(l); }
  for (const role of ["bass", "riff"] as const) {
    const part: Play[] = stemPart(role === "bass" ? "bass" : "melody", notes), bars: StepPresetCell[][] = [], end = part.at(-1)?.at ?? 0;
    // a melody has chords under it: the top note of each step is the line
    const top = role === "bass" ? part : part.filter((n, i) => !part.slice(Math.max(0, i - 8), i + 8).some((o) => o !== n && Math.abs(o.at - n.at) < 0.04 && o.m > n.m));
    for (let t = from; t < end; t += bar) { const here = top.filter((n) => n.at >= t - bar / 32 && n.at < t + bar * (31 / 32)); if (here.length < 2) continue; const s = toSteps(here, t, bar / 16, sc); if (s && s.steps.filter((c) => c.active).length > 1) bars.push(s.steps); }
    for (const [steps, times] of often(bars, (s) => s.map((c) => (c.active ? `${c.degree}${c.oct}` : ".")).join(",")).slice(0, 4)) lines.push({ role, label: "", steps, times });
  }
  const count = { bass: 0, riff: 0 }; for (const l of lines) l.label = `${l.role === "bass" ? "Vraie basse" : "Vraie mélodie"} ${++count[l.role]}`;
  return { bpm, camelot, lines, suites: often(fours, (l) => l.join()).slice(0, 4).map(([degrees, times]) => ({ degrees, times })) };
}
const read = new Map<string, Promise<Real | null>>();
export function realIdeas(s: Song, bpm = 0, make = false): Promise<Real | null> { // null: its notes, its key or its tempo are not known
  let job = read.get(s.hash); if (job && !make) return job;
  job = (async () => {
    const r = await songRef(s), t = loadLibrary().tracks.find((x) => x.id === s.id || x.stemHash === s.hash), key = s.key ?? t?.camelot, at = t?.bpm || bpm; if (!r || !key || !at) return null;
    const { notes } = await fetch(`/api/stems/notes?${make ? "" : "read=1&"}hash=${r.hash}&model=${r.model}${r.qs}`).then((x) => x.json()); return notes ? realOf(during(notes, r.span)!, key, at) : null;
  })();
  read.set(s.hash, job); job.then((x) => { if (!x) read.delete(s.hash); }, () => read.delete(s.hash)); return job;
}
// which of these titles the user has, by title + year; asked at each drawing, so counted once per list of songs
const have = new WeakMap<readonly Song[], Map<string, Song>>();
export function ownedOf(mine: readonly Song[]): Map<string, Song> {
  let m = have.get(mine); if (m) return m; m = new Map();
  const dm = mine.filter((s) => s.dm).map((s) => ({ s, b: bare(s.name) }));
  for (const t of ACW_SONGS) { const b = bare(t.title), x = dm.find((o) => o.b.includes(b) && (!o.s.year || o.s.year === t.year)); if (x) m.set(t.title + t.year, x.s); }
  have.set(mine, m); return m;
}
const PC = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
export const chordName = (d: number, sc: Scale): string => { const n = (k: number) => sc.intervals[(d + k) % 7] + (d + k >= 7 ? 12 : 0), third = n(2) - n(0), fifth = n(4) - n(0); return `${PC[(sc.rootMidi + n(0)) % 12]}${third === 3 ? (fifth === 6 ? "dim" : "m") : ""}`; };
export const suiteName = (l: readonly number[], camelot: string): string => l.map((d) => chordName(d, camelotToScale(camelot))).join("  ");
export function playReal(v: VstInstance, r: Real, l: Real["lines"][number]): void {
  const fit = v.ideal ? idealsFor(l.role === "bass" ? "dm_90b" : "dm90_verite", presetsFor(v.vst))[0] : undefined;
  v.playWritten({ steps: l.steps, bpm: r.bpm, camelot: r.camelot, bass: l.role === "bass", preset: fit?.id });
}


export function selfTest(): string {
  const ok = (c: boolean, m: string) => { if (!c) throw new Error(`vstSongs: ${m}`); };
  ok(ACW_SONGS.length > 190 && new Set(ACW_SONGS.map((t) => t.title + t.year)).size === ACW_SONGS.length, `${ACW_SONGS.length} titles`);
  for (const t of ACW_SONGS) ok(ideasOf("juno", t).length >= 6, `${t.title}: too few ideas`);
  // a song made by hand: 120 BPM, first bar at 0.3 s, Am F C G, the same bass each bar
  const bar = 2, t0 = 0.3, drums: number[][] = [], bass: [number, number, number, number][] = [], other: [number, number, number, number][] = [];
  const roots = [57, 53, 48, 55];
  for (let b = 0; b < 16; b++) {
    const at = t0 + b * bar, r = roots[b % 4]; for (let k = 0; k < 4; k++) drums.push([at + k * 0.5, 0.9, k % 2]);
    for (const k of [0, 6, 10]) bass.push([at + k / 8, at + k / 8 + 0.2, r - 24, 0.8]);
    for (const x of r === 57 ? [0, 3, 7] : [0, 4, 7]) other.push([at, at + 1.9, r + x, 0.6]);
  }
  ok(Math.abs(phaseOf(drums, 120) - t0) < 0.03, `phase ${phaseOf(drums, 120)}`);
  const r = realOf({ drums, bass, other }, "8A", 120); ok(r.suites[0].degrees.join() === "0,5,2,6" && r.suites[0].times === 4, `chords ${r.suites[0]?.degrees}`);
  ok(r.lines.some((l) => l.role === "bass" && l.steps.map((c, i) => (c.active ? i : -1)).filter((i) => i >= 0).join() === "0,6,10"), "bass steps"); ok(suiteName([0, 5, 2, 6], "8A").replace(/ +/g, " ") === "Am F C G", suiteName([0, 5, 2, 6], "8A"));
  return "ok";
}
