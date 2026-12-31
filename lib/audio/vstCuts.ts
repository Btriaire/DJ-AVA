// Real sounds on the keys of the synthesizers: the best held chords, notes, sung notes and hits of a prepared song, found by its notes,
// then read on the disk a few seconds at a time (never the whole stem).
import { onFreeMemory } from "@/lib/memory";
import type { Recipe } from "../keptSounds";
import type { Deck } from "./Deck";
import { monoBass } from "./jamReplay";
import { voiceNotes } from "./jamVoiceNotes";
import { loadLibrary, type LibTrack } from "../library";
import { noteName } from "../sampleFont";
import { getPrepState } from "../stemPrep";
import { dmYear } from "../vstDepeche";
import type { SongNotes } from "../vstSeq";
import { onlyNote } from "../noteComb";
import { level, morph, type Morph } from "./vstMorph";

export interface Turn { ls: number; le: number; xf: number; flat: boolean } // flat: the two waves are alike, their mix keeps its level by itself
export interface Zone { l: Float32Array; r: Float32Array; rate: number; root: number; v?: number; hold?: Turn | null; lo?: number; hi?: number; from?: number; to?: number; xf?: number } // from, to, xf: samples, where it starts, and where its loop ends when it is an exact number of beats. lo, hi: the only keys it answers to. v: how hard it was played, hold: where a held key turns round (null: it just ends)
export interface Sound extends Zone {
  name: string; loop: boolean; more?: Zone[]; // more: the same instrument on other notes, each key plays the nearest one
  bands?: { lo: number; hi: number; hue: number; name: string }[]; // several songs share the keys (lib/keyMap.ts)
  recipe?: Recipe; // how it was made, to make it again elsewhere (a track of the studio)
  beats?: number; bpm?: number; key?: string; // a riff: its length, the tempo and the key of its record
}
export type CutKind = "riff" | "pad" | "note" | "bass" | "voice" | "fx" | "hit";
export interface Cut { kind: CutKind; at: number; sec: number; m: number; label: string; stem?: string; beats?: number; bpm?: number; morph?: Morph; of?: Part; v?: number; take?: number } // seconds of the song; m: the note it is; take: another time the same note is played; stem: the only one it is read from
export interface SongRef { id: string; name: string; hash: string; model: string; qs: string; key?: string; span?: [number, number] } // span: only this moment of it, in seconds (a video where one instrument follows another)
export const CUT_KINDS: [CutKind, string][] = [["riff", "Riffs"], ["pad", "Nappes"], ["note", "Notes"], ["bass", "Basse"], ["voice", "Voix"], ["fx", "Effets"], ["hit", "Batterie"]];
type Part = Exclude<CutKind, "riff" | "fx">;
const STEMS: Record<Part, string[]> = { pad: ["other", "guitar", "piano"], note: ["other", "guitar", "piano"], bass: ["bass"], voice: ["vocals"], hit: ["drums"] };

// the best places of a song, the finest first, never the same note three times
export function bestCuts(notes: SongNotes | null, voice?: { contour: number[]; step: number } | null, tuning = 0): Cut[] {
  const found: (Cut & { score: number })[] = [], add = (kind: CutKind, at: number, sec: number, m: number, label: string, score: number, v = 0.7) => { found.push({ kind, at, sec, m: m + tuning, label, score, v }); };
  const other = [...(notes?.other ?? [])].sort((a, b) => a[0] - b[0]);
  let first = 0; // notes that ended long ago are not looked at again
  other.forEach(([t, end, , v], i) => {
    if (i && t - other[i - 1][0] < 0.04) return; // one look per attack
    while (first < i && other[first][1] < t && t - other[first][0] > 30) first++;
    let next = i; while (next < other.length && other[next][0] <= t + 0.12) next++;
    const held = other.slice(first, next).filter((o) => o[1] > t + 0.15 && o[0] <= t + 0.12), low = Math.min(...held.map((o) => o[2])), kinds = new Set(held.map((o) => o[2] % 12)).size;
    if (!held.length) return;
    const room = Math.min(4, (other[next]?.[0] ?? t + 4) - t, Math.max(...held.map((o) => o[1])) - t);
    if (room >= 1.1) add("pad", t, room, low, `${noteName(low)}${kinds > 1 ? ` · ${kinds} notes` : ""}`, room * (0.5 + v) * (1 + 0.15 * kinds), v);
    else if (kinds === 1 && end - t >= 0.16 && room >= 0.16) add("note", t, Math.min(room, end - t + 0.1), low, noteName(low), Math.min(0.8, room) * (0.3 + v), v);
  });
  const bass = monoBass(notes?.bass ?? []);
  bass.forEach(([t, end, m, v], i) => { const sec = Math.min(3, end - t, (bass[i + 1]?.[0] ?? Infinity) - t); if (sec > 0.14) add("bass", t, sec, m, noteName(m), Math.min(1.2, sec) * (0.3 + v), v); });
  if (voice) for (const { k0, k1, midi } of voiceNotes(voice.contour, voice.step)) {
    const x = voice.contour.slice(k0, k1).filter((p) => p >= 0), sec = Math.min(3.5, (k1 - k0) * voice.step); if (sec < 0.4 || !x.length) continue;
    const mean = x.reduce((a, b) => a + b, 0) / x.length, wide = Math.sqrt(x.reduce((a, b) => a + (b - mean) ** 2, 0) / x.length);
    add("voice", k0 * voice.step, sec, midi - tuning, noteName(midi), sec / (1 + 2 * wide));
  }
  const hits = [...(notes?.drums ?? [])].sort((a, b) => a[0] - b[0]);
  hits.forEach(([t, v, c], i) => { const gap = (hits[i + 1]?.[0] ?? t + 1) - t; if (gap > 0.14) add("hit", t, Math.min(0.55, gap - 0.01), 60 - tuning, ["Grosse caisse", "Caisse claire", "Charleston"][c] ?? "Coup", v * Math.min(0.4, gap)); });
  const out: Cut[] = [];
  for (const [kind] of CUT_KINDS) {
    const kept: Cut[] = [], tuned = kind !== "hit", names = new Set<string>();
    for (const { kind: k, at, sec, m, label, v } of found.filter((c) => c.kind === kind).sort((a, b) => b.score - a.score)) {
      const c: Cut = { kind: k, at, sec, m, label, v };
      const same = kept.filter((x) => x.label === c.label).length, far = !kept.some((x) => Math.abs(x.at - c.at) < 1);
      if (!far || same >= 3 || (!same && names.size >= (tuned ? 14 : 8)) || (!tuned && kept.length >= 8)) continue;
      names.add(c.label); kept.push(tuned && same ? { ...c, take: same } : c);
    }
    out.push(...kept);
  }
  return out;
}

// from the attack to the end of the piece, as loud as the synthesizers' own sounds
export function trimmed(l: Float32Array, r: Float32Array, rate: number, sec: number): [Float32Array, Float32Array] {
  const f = Math.round(rate * 0.005), level = (i: number) => { let s = 0; for (let k = i; k < i + f; k++) s += (l[k] ?? 0) ** 2 + (r[k] ?? 0) ** 2; return Math.sqrt(s / f / 2); };
  let top = 0; const near = Math.min(l.length - f, Math.round(rate * 0.3)); for (let i = 0; i < near; i += f) top = Math.max(top, level(i));
  let a = 0; while (a < near && level(a) < top * 0.35) a += f; a = Math.max(0, a - Math.round(rate * 0.004));
  const n = Math.min(l.length - a, Math.round(sec * rate)), out: [Float32Array, Float32Array] = [l.slice(a, a + n), r.slice(a, a + n)];
  let e = 0, p = 1e-6; const w = Math.min(n, rate); for (const c of out) { for (let i = 0; i < w; i++) e += c[i] ** 2; for (let i = 0; i < n; i++) p = Math.max(p, Math.abs(c[i])); }
  const g = Math.min(0.24 / Math.sqrt(e / w / 2 + 1e-9), 0.95 / p), fin = Math.min(n >> 2, Math.round(rate * 0.012)), fout = Math.min(n >> 2, Math.round(rate * 0.06));
  for (const c of out) for (let i = 0; i < n; i++) c[i] *= g * Math.min(1, (i + 1) / Math.min(fin, 48), (n - i) / fout);
  return out;
}

// the note really heard in a cut (periodicity at three moments), null when there is no clear one: the reading of a song takes one bass note in four for another
export function heardPitch(x: Float32Array, rate: number): number | null {
  const k = Math.max(1, Math.round(rate / 11025)), sr = rate / k, n = Math.floor(x.length / k), y = new Float32Array(n), w = Math.min(1024, n >> 1), far = Math.min(n - w - 2, Math.ceil(sr / 30)); if (far < 40) return null;
  for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < k; j++) s += x[i * k + j]; y[i] = s / k; }
  const got: number[] = [];
  for (const part of [0.15, 0.4, 0.65]) {
    const a = Math.round((n - w - far - 1) * part), c = new Float32Array(far + 1);
    for (let l = 0; l <= far; l++) { let u = 0, e = 1e-9; for (let i = a; i < a + w; i++) { u += y[i] * y[i + l]; e += y[i] ** 2 + y[i + l] ** 2; } c[l] = (2 * u) / e; }
    let from = 1; while (from < far && c[from] > 0) from++;
    let top = 0; for (let l = from; l < far; l++) top = Math.max(top, c[l]); if (top < 0.8) continue;
    const peak = (l: number) => { const d = c[l - 1] - 2 * c[l] + c[l + 1]; return d ? l + (0.5 * (c[l - 1] - c[l + 1])) / d : l; };
    let l = from; while (l < far && !(c[l] >= top * 0.9 && c[l] >= c[l - 1] && c[l] >= c[l + 1])) l++; if (l >= far) continue;
    let p = peak(l);
    for (let m = 2; p * m < far - 2; m++) { let b = Math.round(p * m); if (c[b + 1] > c[b]) b++; else if (c[b - 1] > c[b]) b--; if (!(c[b] > 0.6 && c[b] >= c[b - 1] && c[b] >= c[b + 1])) break; p = peak(b) / m; } // many periods: a finer measure
    got.push(69 + 12 * Math.log2(sr / p / 440));
  }
  if (got.length < 2) return null; got.sort((a, b) => a - b); const mid = got.length === 3 ? got[1] : (got[0] + got[1]) / 2;
  return got.filter((m) => Math.abs(m - mid) < 0.4).length > 1 ? mid : null;
}
// where a held key turns round without being heard: the two places whose waves and levels look most alike. null: none
export function turn(l: Float32Array, r: Float32Array, rate: number, least = 0): Turn | null {
  const k = Math.max(1, Math.round(rate / 5500)), n = Math.floor(l.length / k), y = new Float32Array(n), w = Math.round((rate / k) * 0.05); if (n < w * 6) return null;
  for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < k; j++) s += l[i * k + j] + r[i * k + j]; y[i] = s; }
  let best = { q: -1, a: 0, b: 0 };
  for (const end of [0.93, 0.86, 0.78]) {
    const b = Math.floor(Math.min(n * end, n - (rate / k) * 0.07)); let eb = 1e-9; for (let i = b - w; i < b; i++) eb += y[i] ** 2;
    for (let a = Math.max(w, Math.floor(n * 0.2)); a < b - n * 0.3; a++) { let u = 0, ea = 1e-9; for (let i = 1; i <= w; i++) { u += y[a - i] * y[b - i]; ea += y[a - i] ** 2; } const q = (u / Math.sqrt(ea * eb)) * Math.min(ea / eb, eb / ea) ** 0.25; if (q > best.q) best = { q, a, b }; }
  }
  if (best.q < least) return null;
  let to = { u: -Infinity, d: 0 }; const W = w * k, le = best.b * k; // to the sample
  for (let d = -k; d <= k; d++) { let u = 0; const ls = best.a * k + d; for (let i = 1; i <= W; i++) u += l[ls - i] * l[le - i] + r[ls - i] * r[le - i]; if (u > to.u) to = { u, d }; }
  const ls = best.a * k + to.d; return { ls, le, xf: Math.min(ls, best.q > 0.9 ? W : Math.round(rate * 0.25), (le - ls) >> 1), flat: best.q > 0.7 }; // alike: a short passage is enough; otherwise a long one hides it
}

const url = (s: SongRef, stem: string) => `/api/stems/${s.hash}/${stem}?model=${s.model}${s.qs}`;
type Piece = { l: Float32Array; r: Float32Array; rate: number };
export async function passages(s: SongRef, stem: string, spans: [number, number][]): Promise<Piece[]> { // several moments of one stem: a compressed one is unpacked once
  const get = (a: number, b: number) => fetch(url(s, stem), { headers: { Range: `bytes=${a}-${b}` } });
  if (s.qs.includes("wav=1")) {
    const h = new DataView(await (await get(0, 43)).arrayBuffer()), tag = (i: number) => (h.byteLength >= 44 ? h.getUint32(i) : 0), rate = tag(0) ? h.getUint32(24, true) : 0;
    if (tag(0) === 0x52494646 && tag(36) === 0x64617461 && h.getUint16(22, true) === 2 && h.getUint16(34, true) === 16) return Promise.all(spans.map(async ([from, to]) => {
      const a = Math.max(0, Math.round(from * rate)), b = Math.round(to * rate), x = await (await get(44 + a * 4, 43 + b * 4)).arrayBuffer(), pcm = new Int16Array(x, 0, (x.byteLength >> 2) * 2), n = pcm.length >> 1, l = new Float32Array(n), r = new Float32Array(n);
      for (let i = 0; i < n; i++) { l[i] = pcm[2 * i] / 32768; r[i] = pcm[2 * i + 1] / 32768; }
      return { l, r, rate };
    }));
  }
  const b = await new OfflineAudioContext(2, 1, 44100).decodeAudioData(await (await fetch(url(s, stem))).arrayBuffer());
  return spans.map(([from, to]) => { const cut = (c: number) => b.getChannelData(Math.min(c, b.numberOfChannels - 1)).slice(Math.max(0, Math.round(from * b.sampleRate)), Math.round(to * b.sampleRate)); return { l: cut(0), r: cut(1), rate: b.sampleRate }; });
}
// each cut on its own note of the keyboard; one stem after the other, so that never more than one is unpacked
export const wholeStem = async (s: SongRef, stem: string): Promise<Piece> => (await passages(s, stem, [[0, 36000]]))[0]; // the whole of one stem
async function zones(s: SongRef, cuts: Cut[], read = false): Promise<(Zone & { sure: boolean; cut?: Cut })[]> {
  if (!cuts.length) return [];
  const c0 = cuts[0], names = (c0.stem ? [c0.stem] : STEMS[c0.of ?? (c0.kind as Part)]).filter((n) => s.model === "htdemucs_6s" || (n !== "guitar" && n !== "piano")), sum: Piece[] = [];
  for (const n of names) (await passages(s, n, cuts.map((c) => [Math.max(0, c.at - 0.05), c.at + c.sec + 0.05]))).forEach((x, k) => {
    const y = sum[k]; if (!y) { sum[k] = x; return; }
    for (let i = 0; i < y.l.length; i++) { y.l[i] += x.l[i] ?? 0; y.r[i] += x.r[i] ?? 0; }
  });
  return cuts.flatMap((c, k) => { const x = sum[k]; if (!x?.l.length) return []; const [l, r] = trimmed(x.l, x.r, x.rate, c.sec); 
    const one = c.kind !== "hit" && !c.label.includes("·") && c.of !== "hit", mix = one ? l.map((v, i) => v + r[i]) : null, heard = mix && heardPitch(mix, x.rate), sung = c.kind === "pad" || c.kind === "voice";
    return [{ l, r, rate: x.rate, root: read ? (heard !== null && Math.abs(heard - c.m) < 0.7 ? heard : c.m) : heard ?? c.m, v: c.v, ...(read && { cut: c }), sure: !one || heard !== null, hold: c.kind === "hit" ? null : c.sec > 0.35 ? turn(l, r, x.rate, sung ? 0 : 0.9) : null }];
  });
}
const holds = (c: Cut) => c.kind === "pad" || (c.kind === "voice" && c.sec > 1);
const LOST = "Ce passage n'a pas pu être lu.", LEAD = 0.01;
export async function openCut(s: SongRef, c: Cut): Promise<Sound> {
  const name = `${s.name} · ${c.label}`;
  if (c.beats) { // a riff keeps its exact length: a hundredth of a second before it melts its end into its beginning
    const [x] = await passages(s, c.stem!, [[Math.max(0, c.at - LEAD), c.at + c.sec + LEAD]]); if (!x?.l.length) throw new Error(LOST);
    const from = Math.round(Math.min(c.at, LEAD) * x.rate), to = from + Math.round(c.sec * x.rate); level([x.l, x.r], 0.2);
    const riff: Sound = { ...x, name, root: 60, loop: true, from, to, xf: Math.min(from, 400), beats: c.beats, bpm: c.bpm, key: c.stem === "drums" ? undefined : s.key }; return c.morph ? { ...(await morph(riff, c.morph, c.bpm ?? 120)), name } : riff;
  }
  const [z] = await zones(s, [c]); if (!z) throw new Error(LOST);
  const sound = { ...z, name, loop: holds(c) }; return c.morph ? { ...(await morph(sound, c.morph, 120)), name } : sound;
}
// the loops of the song found in depth by Préparation (they fall on its bars and join their own beginning), two or three for each stem, the longest first
const PART: Record<string, string> = { other: "Synthés", guitar: "Guitare", piano: "Piano", bass: "Basse", drums: "Batterie", vocals: "Voix" };
interface Deep { bpm: number; stems: Record<string, { start: number; end: number; kind: string; bars: number; score: number }[]> }
export function riffCuts(deep: Deep | null): Cut[] {
  if (!deep || !(deep.bpm > 0)) return [];
  return Object.keys(PART).flatMap((stem) => {
    const kept: { start: number; end: number; bars: number }[] = [];
    for (const x of [...(deep.stems[stem] ?? [])].filter((p) => p.kind === "loop" && p.score > 0.4 && p.end > p.start).sort((a, b) => b.score * (1 + 0.08 * b.bars) - a.score * (1 + 0.08 * a.bars))) if (kept.length < 4 && !kept.some((k) => x.start < k.end - 0.2 && x.end > k.start + 0.2)) kept.push(x);
    return kept.map((x, i): Cut => ({ kind: "riff", at: x.start, sec: x.end - x.start, m: 60, label: `${PART[stem]} ${i + 1} · ${x.bars} mes.`, stem, beats: x.bars * 4, bpm: (x.bars * 240) / (x.end - x.start) }));
  });
}
// effects made from the song itself: its finest pads, voices, hits and riffs, passed through the tape tricks of lib/audio/vstMorph.ts
export function fxCuts(cuts: Cut[]): Cut[] {
  const first = (k: CutKind, n = 0, stem?: string) => cuts.filter((c) => !c.take && c.kind === k && (!stem || c.stem === stem))[n], out: Cut[] = [], add = (c: Cut | undefined, m: Morph, label: string) => { if (c) out.push({ ...c, kind: "fx", morph: m, label, ...(c.kind !== "riff" && c.kind !== "fx" && { of: c.kind }) }); };
  add(first("pad"), "freeze", "Nappe sans fin"); add(first("pad", 1), "freeze", "Nappe sans fin 2"); add(first("voice"), "freeze", "Voix sans fin"); add(first("pad", 2) ?? first("note"), "cloud", "Nuage"); add(first("voice", 1), "cloud", "Nuage de voix");
  add(first("pad"), "swell", "Montée"); add(first("voice"), "swell", "Montée de voix"); add(first("hit"), "boom", "Impact"); add(first("note"), "boom", "Gouffre"); add(first("voice"), "stutter", "Voix qui bégaie"); add(first("note", 1), "stutter", "Note qui bégaie");
  add(first("voice", 1) ?? first("voice"), "back", "Voix à l'envers"); add(first("riff", 0, "other"), "back", "Riff à l'envers"); add(first("riff", 0, "drums"), "back", "Batterie à l'envers"); add(first("riff", 0, "other"), "half", "Riff au ralenti"); add(first("riff", 0, "drums"), "half", "Batterie au ralenti");
  return out;
}
export type BankKind = "pad" | "note" | "bass" | "voice" | "held"; // held: one note at a time, long enough to build chords
export const BANK_NAME: Record<BankKind, string> = { pad: "Nappes", note: "Mélodie", bass: "Basse", voice: "Voix", held: "Nappe" };
const ROOM = 40; // seconds of sound in one instrument: about fourteen megabytes
export function bankCuts(cuts: Cut[], kind: BankKind): Cut[] { // the notes of an instrument, from the lowest to the highest: every note first, then other takes of the same ones
  const from = kind === "held" ? cuts.filter((c) => (c.kind === "pad" && !c.label.includes("·")) || (c.kind === "note" && c.sec >= 0.5)) : cuts.filter((c) => c.kind === kind), out: Cut[] = [];
  let sec = 0; const times = (c: Cut) => out.filter((x) => Math.round(x.m) === Math.round(c.m)).length;
  for (let n = 0; n < 3; n++) for (const c of from) if (!out.includes(c) && times(c) === n && sec + c.sec <= ROOM) { out.push(c); sec += c.sec; }
  return out.sort((a, b) => a.m - b.m);
}
export const keysOf = (cuts: Cut[]) => new Set(cuts.map((c) => Math.round(c.m))).size;
onFreeMemory(() => banks.clear()); // cut again from the stems when asked; what plays keeps its own
const banks = new Map<string, Promise<Sound | null>>(); // the last ones opened: fourteen megabytes each at most
export function bankOf(s: SongRef, kind: BankKind, cuts?: Cut[]): Promise<Sound | null> { // an instrument made of all the notes found in a song. null: it has none
  const key = `${s.hash}|${s.model}|${kind}|${s.span ?? ""}`, old = banks.get(key); if (old) return old;
  const job = (async () => {
    const all = bankCuts(cuts ?? (await cutsOf(s)), kind); if (!all.length) return null;
    let z = [...(await zones(s, all.filter((c) => c.kind !== "note"))), ...(await zones(s, all.filter((c) => c.kind === "note")))]; if (!z.length) return null;
    const sure = z.filter((x) => x.sure); if (new Set(sure.map((x) => Math.round(x.root))).size >= 3) z = sure; // a cut without a clear note would play false on every key around it
    z.sort((a, b) => a.root - b.root);
    return { ...z[0], more: z.slice(1), name: `${s.name} · ${BANK_NAME[kind]}`, loop: true };
  })();
  banks.set(key, job); if (banks.size > 5) banks.delete(banks.keys().next().value!);
  job.then((x) => { if (!x) banks.delete(key); }, () => banks.delete(key));
  return job;
}
type Struck = { at: number; d: number; m: number; v: number };
// the instrument of one part: the cleanest takes of each of its own notes, apart from the other notes of the stem. Pure
export function ownCuts(plays: readonly Struck[], all: readonly Struck[], stem: string): Cut[] {
  const s = [...all].sort((a, b) => a.at - b.at), got: (Cut & { score: number })[] = []; let first = 0;
  for (const n of [...plays].sort((a, b) => a.at - b.at)) {
    while (first < s.length && s[first].at < n.at - 12) first++; const long = Math.min(n.d, 1); let bad = 0; if (n.at < 0.05 || n.d < 0.1) continue;
    for (let i = first; i < s.length && s[i].at < n.at + long; i++) { const o = s[i]; if (Math.abs(o.at - n.at) < 1e-6 && o.m === n.m) continue; bad += o.v * Math.max(0, Math.min(o.at + o.d, n.at + long) - Math.max(o.at, n.at)); }
    got.push({ kind: stem === "bass" ? "bass" : "note", at: n.at, sec: Math.min(3, n.d + 0.06), m: n.m, label: noteName(Math.round(n.m)), stem, v: n.v, score: (long * (0.3 + n.v)) / (1 + (6 * bad) / long) });
  }
  const times = new Map<number, number>(), out: Cut[] = []; let room = 2 * ROOM;
  for (const { score, ...c } of got.sort((a, b) => b.score - a.score)) { const k = Math.round(c.m), t = times.get(k) ?? 0; if (score <= 0 || t >= 7 || room < c.sec) continue; times.set(k, t + 1); room -= c.sec; out.push(c); }
  return out;
}
// the same instrument twice: its notes as they are on the record, and each one freed from the notes that sounded with it. Both keep, of each key, the takes where the note itself weighs most
export async function ownSounds(s: SongRef, stem: string, plays: readonly Struck[], all: readonly Struck[]): Promise<Sound[]> {
  const z = (await zones(s, ownCuts(plays, all, stem), true)).map((x) => { const c = x.cut!, [l, r] = onlyNote(x.l, x.r, x.rate, x.root, all.filter((o) => o.at < c.at + c.sec && o.at + o.d > c.at && Math.abs(o.m - x.root) > 0.5).map((o) => o.m)); let u = 0, v = 1e-9, w = 1e-9; for (let i = 0; i < l.length; i++) { u += l[i] * x.l[i] + r[i] * x.r[i]; v += x.l[i] ** 2 + x.r[i] ** 2; w += l[i] ** 2 + r[i] ** 2; } return { x, l, r, pure: u / Math.sqrt(v * w) }; });
  if (z.length < 2) return []; const keys = new Map<number, typeof z>(); for (const c of z) { const k = Math.round(c.x.root); keys.set(k, [...(keys.get(k) ?? []), c]); }
  const best = [...keys.values()].map((l) => Math.max(...l.map((c) => c.pure))).sort((a, b) => b - a), least = Math.min(0.8, best[Math.min(best.length - 1, Math.max(3, best.length >> 1))]); // a key without a clear take is played by its neighbour
  const kept = [...keys.values()].flatMap((l) => l.filter((c) => c.pure >= least).sort((a, b) => b.pure - a.pure).slice(0, 3)).sort((a, b) => a.x.root - b.x.root), of = (zs: Zone[], name: string): Sound => ({ ...zs[0], more: zs.slice(1), name: `${s.name} · ${name}`, loop: true });
  return [of(kept.map(({ x }) => ({ l: x.l, r: x.r, rate: x.rate, root: x.root, v: x.v, hold: x.hold })), "vrai son"), of(kept.map(({ x, l, r }) => ({ l, r, rate: x.rate, root: x.root, v: x.v, hold: x.hold })), "vrai son isolé")];
}
// for each of the eight drums, its hit that stands most alone. Pure
export function ownHits(hits: readonly Struck[]): (Struck | null)[] {
  const s = [...hits].sort((a, b) => a.at - b.at), best: ({ x: Struck; score: number } | null)[] = Array(8).fill(null);
  s.forEach((h, i) => {
    let near = 0, next = h.at + 2; for (let j = i - 1; j >= 0 && s[j].at > h.at - 0.12; j--) near += s[j].v * (s[j].at > h.at - 0.04 ? 2 : 0.4);
    for (let j = i + 1; j < s.length && s[j].at < h.at + 2; j++) if (s[j].at < h.at + 0.04) near += s[j].v * 2; else { next = s[j].at; break; }
    const long = h.m === 5 || h.m === 7 ? 1.5 : 0.5, d = Math.min(long, next - h.at - 0.005), score = (h.v * Math.min(1, d / long)) / (1 + near), was = best[h.m]; if (h.at > 0.05 && d > 0.05 && h.m in best && (!was || score > was.score)) best[h.m] = { x: { ...h, d }, score };
  });
  return best.map((b) => b?.x ?? null);
}
// where a hit really starts, 2 ms before: a third of its top, over the first 80 ms. Without it the drums come 25 ms late. Pure
export function attackAt(l: Float32Array, rate: number): number {
  const f = Math.max(1, Math.round(rate / 1000)), n = Math.min(80, Math.floor(l.length / f)), e = Array.from({ length: n }, (_, i) => { let t = 0; for (let k = i * f; k < (i + 1) * f; k++) t = Math.max(t, Math.abs(l[k])); return t; }), top = Math.max(...e, 1e-6);
  return Math.max(0, e.findIndex((x) => x >= top / 3) - 2) * f;
}
// the kit of a song, each drum as loud beside the others as on the record. level: what the machine does to each of the eight
export async function ownKit(s: SongRef, hits: readonly Struck[], level: readonly number[]): Promise<(Sound | null)[]> {
  const pick = ownHits(hits), at = pick.flatMap((h) => (h ? [h] : [])), cut = await passages(s, "drums", at.map((h) => [Math.max(0, h.at - 0.02), h.at + h.d])); let k = 0;
  const out = pick.map((h, ch): Sound | null => { const y = h && cut[k++]; if (!h || !y?.l.length) return null; const from = attackAt(y.l, y.rate), x = { ...y, l: y.l.slice(from), r: y.r.slice(from) }; const g = 1 / (Math.max(0.2, h.v) * level[ch]), n = x.l.length, end = Math.min(n >> 1, Math.round(x.rate * 0.03)); for (const y of [x.l, x.r]) for (let i = 0; i < n; i++) y[i] *= g * Math.min(1, i / 60, (n - 1 - i) / end); return { ...x, root: 60, name: `${s.name}${h.at}`, loop: false }; });
  let top = 1e-4; for (const x of out) if (x) for (const v of x.l) top = Math.max(top, Math.abs(v)); for (const x of out) if (x) for (const y of [x.l, x.r]) for (let i = 0; i < y.length; i++) y[i] *= 0.9 / top;
  return out;
}
const within = (c: Cut[], s: SongRef) => (s.span ? c.filter((x) => x.at >= s.span![0] - 0.5 && x.at + x.sec <= s.span![1] + 0.5) : c);
export const during = (n: SongNotes | null, span?: [number, number]): SongNotes | null => { if (!n || !span) return n; const cut = <T extends number[]>(l?: T[]) => l?.filter((x) => x[0] >= span[0] && x[0] < span[1]); return { bass: cut(n.bass), other: cut(n.other), drums: cut(n.drums) }; };
export async function cutsOf(s: SongRef): Promise<Cut[]> {
  const q = `read=1&hash=${s.hash}&model=${s.model}${s.qs}`, read = (what: string) => fetch(`/api/stems/${what}?${q}`).then((r) => r.json()).catch(() => ({}));
  const [{ notes }, { pitch }, { samples }] = await Promise.all([read("notes"), read("pitch"), read("samples")]);
  const step = pitch ? pitch.hop * 4 : 0, contour: number[] | undefined = pitch?.contour, found = [...within(riffCuts(samples), s), ...bestCuts(during(notes ?? null, s.span), contour ? { contour: s.span ? contour.map((v, i) => (i * step >= s.span![0] && i * step < s.span![1] ? v : -1)) : contour, step } : null, notes?.tuning ?? 0)]; return [...found, ...fxCuts(found)];
}
// the loops of a song never searched in depth: found now, kept for ever (about a minute)
export async function findRiffs(s: SongRef): Promise<Cut[]> { return within(riffCuts((await fetch(`/api/stems/samples?deep=1&urgent=1&hash=${s.hash}&model=${s.model}${s.qs}`).then((r) => r.json())).samples ?? null), s); }

export const refOf = (d: Deck | null): SongRef | null => (d?.stemReady && d.stemHash ? { id: d.stemHash, name: d.name.replace(/\.\w{2,4}$/, ""), hash: d.stemHash, model: d.stemModel, qs: d.stemOptsQS(), key: d.key?.camelot } : null);
export const stemInputs = (d: Deck, names: string[]): AudioBuffer[] => names.map((n) => d.stemIndex(n)).filter((i) => i >= 0).map((i) => d.getStemBuffer(i)).filter((b) => b !== null);

const TITLES = /personal jesus|enjoy the silence|never let me down|people are people|master and servant|can'?t get enough|strangelove|policy of truth|world in my eyes|behind the wheel|black celebration|question of (time|lust)|everything counts|walking in my shoes|barrel of a gun|blasphemous rumou?rs|shake the disease|it'?s called a heart|leave in silence|but not tonight|waiting for the night|suffer well|john the revelator|wrong \(|ghosts again/i;
export const isDepeche = (name: string, artist = ""): boolean => /depeche/i.test(`${name} ${artist}`) || (TITLES.test(name) && !/ - /.test(name.replace(TITLES, "").replace(/ - (remaster|single|live|\d)/i, "")));
// the songs of the library whose stems are ready, by name; missing: those of DM that are not prepared yet
export interface Song { id: string; name: string; hash: string; dm: boolean; year: number; key?: string } // year: the album, 0 when it is not theirs
export async function songsWithStems(): Promise<{ songs: Song[]; missing: LibTrack[] }> {
  const have = new Set<string>((await fetch("/api/stems/list").then((r) => r.json())).hashes ?? []), ready = getPrepState().ready, out = new Map<string, Song>(), missing: LibTrack[] = [];
  const add = (id: string, name: string, hash: string, dm: boolean, key?: string) => { if (!out.has(hash)) out.set(hash, { id, name, hash, dm, year: dm ? dmYear(name) : 0, key }); };
  for (const t of loadLibrary().tracks) {
    const hash = [t.stemHash, ready.find((r) => r.trackId === t.id)?.hash].find((h) => h && have.has(h)), dm = isDepeche(t.name, `${t.meta?.artist ?? ""} ${t.meta?.channel ?? ""}`);
    if (hash) add(t.id, t.name, hash, dm, t.camelot); else if (dm) missing.push(t);
  }
  for (const r of ready) if (have.has(r.hash)) add(r.trackId, r.name, r.hash, isDepeche(r.name));
  return { songs: [...out.values()].sort((a, b) => a.name.localeCompare(b.name, "fr")), missing };
}
export async function songRef(s: { id: string; name: string; hash: string; key?: string }, six = false): Promise<SongRef | null> {
  const f = (await fetch(`/api/stems/status?find=${s.hash}${six ? "&six=1" : ""}`).then((r) => r.json())).found?.[0]; return f ? { id: s.id, name: s.name.replace(/\.\w{2,4}$/, ""), hash: s.hash, model: f.model, qs: f.qs, key: s.key } : null;
}

export function selfTest(): void {
  const ok = (x: boolean, m: string) => { if (!x) throw new Error(`vstCuts: ${m}`); };
  const cuts = bestCuts({ other: [[1, 4, 57, 0.8], [1.02, 4, 60, 0.7], [1.03, 3.9, 64, 0.7], [5, 5.6, 69, 0.9], [5.7, 5.9, 71, 0.5]], bass: [[1, 1.9, 33, 0.8], [2, 2.1, 35, 0.9]], drums: [[0, 0.9, 0], [0.5, 0.8, 1], [0.55, 0.4, 2]] }, { contour: [...Array<number>(10).fill(62), ...Array<number>(3).fill(-1)], step: 0.064 }, 0.2), of = (k: CutKind) => cuts.filter((c) => c.kind === k);
  ok(of("pad").length === 1 && of("pad")[0].m === 57.2 && of("pad")[0].sec > 2.8 && of("pad")[0].label === "A3 · 3 notes", "a held chord is a pad, on its lowest note, in the tuning of the record");
  ok(of("note")[0]?.label === "A4" && of("bass")[0]?.label === "A1" && of("voice")[0]?.m === 62 && of("hit")[0]?.label === "Grosse caisse", "notes, bass, voice and hits");
  const late = new Float32Array(44100); for (let i = 1323; i < 20000; i++) late[i] = 0.8 * Math.sin(i / 20) * Math.exp(-(i - 1323) / 4000); ok(Math.abs(attackAt(late, 44100) / 44.1 - 28) < 2.5 && attackAt(new Float32Array(100), 44100) === 0, "a hit starts on its attack");
  const run = [{ at: 1, d: 1, m: 60, v: 0.8 }, { at: 3, d: 1, m: 60, v: 0.8 }, { at: 3.1, d: 1, m: 64, v: 0.8 }]; ok(ownCuts(run, run, "other").find((c) => c.m === 60)?.at === 1, "the take of a note heard alone comes first");
  ok(ownHits([{ at: 1, d: 0.1, m: 0, v: 0.9 }, { at: 1.01, d: 0.1, m: 4, v: 0.9 }, { at: 3, d: 0.1, m: 0, v: 0.7 }])[0]?.at === 3, "a hit struck alone is preferred");
  const held = bankCuts([{ kind: "pad", at: 1, sec: 3, m: 57, label: "A3 · 3 notes" }, { kind: "pad", at: 5, sec: 2, m: 64, label: "E4" }, { kind: "note", at: 9, sec: 0.6, m: 60.1, label: "C4" }, { kind: "note", at: 12, sec: 0.7, m: 60.2, label: "C4" }, { kind: "note", at: 14, sec: 0.2, m: 67, label: "G4" }], "held");
  ok(held.map((c) => c.at).join() === "9,12,5" && keysOf(held) === 2, "chords are built with single notes long enough, from the lowest, with the other takes of each");
  const saw = (m: number, sec: number) => Float32Array.from({ length: Math.round(44100 * sec) }, (_, i) => { const p = (i / 44100) * 440 * 2 ** ((m - 69) / 12); return 0.3 * Math.sin(2 * Math.PI * p) + 0.4 * Math.sin(4 * Math.PI * p) + 0.2 * Math.sin(6 * Math.PI * p); });
  for (const m of [33.2, 45, 60.1, 76]) { const h = heardPitch(saw(m, 0.5), 44100); ok(h !== null && Math.abs(h - m) < 0.06, `the note of ${m} is heard: ${h}`); }
  let seed = 1; ok(heardPitch(Float32Array.from({ length: 22050 }, () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5), 44100) === null, "a noise has no note");
  const w1 = saw(50.3, 1.5), h1 = turn(w1, w1, 44100, 0.9); ok(!!h1 && h1.le - h1.ls > 10000 && Array.from({ length: 400 }, (_, i) => Math.abs(w1[h1.ls - i] - w1[h1.le - i])).every((d) => d < 0.06), "a held note turns round on the same wave");
  const loop = (start: number, bars: number, score: number, kind = "loop") => ({ start, end: start + bars * 2, kind, bars, score }), riffs = riffCuts({ bpm: 120, stems: { other: [loop(0, 1, 0.9), loop(0.5, 4, 0.9), loop(20, 2, 0.8), loop(30, 2, 0.1), loop(40, 0, 0.9, "shot")], drums: [loop(8, 2, 0.9)] } });
  ok(riffs.map((c) => `${c.stem}${c.at}`).join() === "other0.5,other20,drums8" && riffs[0].beats === 16 && riffs[0].bpm === 120, "the best loops of each stem, never one inside another");
  const fx = fxCuts([...riffs, ...cuts]); ok(fx.length > 8 && fx.every((c) => c.kind === "fx" && !!c.morph && (!!c.of || !!c.stem)) && new Set(fx.map((c) => c.label)).size === fx.length, "effects of the song itself");
  const x = new Float32Array(44100); for (let i = 4410; i < 44100; i++) x[i] = 0.05 * Math.sin(i * 0.05); const [l] = trimmed(x, x, 44100, 0.5);
  ok(l.length === 22050 && Math.abs(l[4000]) + Math.abs(l[4031]) > 0.1 && Math.max(...l) < 0.96, "cut on the attack and brought to level");
  ok(isDepeche("Personal Jesus.mp3") && isDepeche("Depeche Mode - Stripped") && !isDepeche("Personal Jesus - Johnny Cash") && !isDepeche("Marilyn Manson - Personal Jesus") && isDepeche("Enjoy the Silence - Remastered 2006"), "whose song it is");
}
