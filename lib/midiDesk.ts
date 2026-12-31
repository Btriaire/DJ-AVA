// The desk where a MIDI conversion is mended: the notes of one part, played over a few bars by an instrument or by the real stem, read again, kept.
import type { DJEngine } from "./audio/engine";
import { beatSec, gmDrum, SongMachine, stemOfRole, twoHands, type MRole } from "./audio/songMachine";
import { songRef } from "./audio/vstCuts";
import type { VstInstance } from "./audio/vstCore";
import type { VstDrumInstance } from "./audio/vstDrumCore";
import { loadLibrary } from "./library";
import { readMidi } from "./midiFile";
import { applyFix, diffFix, type FNote } from "./midiFix";
import { MIDI_FEEL, midiFeel, midiUrl, writeSong, type MidiEntry } from "./midiPrep";
import { childName, isChild, parentOf, type Heard } from "./midiSplit";
import { vote } from "./midiVote";
import { scaleOf, tidy } from "./songMidi";
import { loudOf, stemPart, type Play, type SongNotes } from "./vstSeq";

const ROLE: Record<string, MRole> = { Batterie: "drums", Basse: "bass", "Mélodie": "melody", Accords: "chords", Guitare: "guitar", Piano: "piano", Chant: "voice" }; // the names scoreOfSong gives
const roleOf = (name: string): MRole | undefined => ROLE[parentOf(name)];
type Tempos = { t: number; bpm: number }[];
export function secBeat(tempos: Tempos, sec: number): number { // the way back of beatSec
  let i = 0; while (i + 1 < tempos.length && beatSec(tempos, tempos[i + 1].t) <= sec) i++;
  return Math.max(0, tempos[i].t + ((sec - beatSec(tempos, tempos[i].t)) * tempos[i].bpm) / 60);
}
export interface Desk {
  tracks: { name: string; drums: boolean; notes: FNote[] }[]; scale: Set<number> | null; bars: number;
  pick(name: string): void; show(notes: FNote[]): void; play(barA: number, barB: number): void; stop(): void; playing(): boolean; beat(): number;
  real(): boolean; setReal(on: boolean): Promise<void>; ping(m: number): void; reread(barA: number, barB: number, sense: number): Promise<FNote[]>;
  heard(name: string): Promise<{ list: Heard[]; mates: FNote[] }>; next(name: string): string; save(name: string, notes: FNote[]): Promise<void>; split(name: string, left: FNote[], out: FNote[]): Promise<string>; merge(name: string, notes: FNote[]): Promise<string>; close(): void;
}
const machines = new WeakMap<DJEngine, SongMachine>(); // its own: « Recréer un morceau » keeps its song

export async function openDesk(entry: MidiEntry, engine: DJEngine): Promise<Desk> {
  const { hash, shift } = entry, whole = entry.files.find((f) => f.startsWith("00 "));
  if (!hash || shift === undefined || !whole) throw new Error("Ce morceau vient d'une version plus ancienne : clique d'abord sur « Refaire ».");
  const r = await fetch(midiUrl(entry.song, whole)); if (!r.ok) throw new Error("Ses fichiers MIDI ne sont plus dans le dossier.");
  const song = readMidi(await r.arrayBuffer()), tempos: Tempos = song.tempos.length ? song.tempos : [{ t: 0, bpm: song.bpm }], key = loadLibrary().tracks.find((t) => t.stemHash === hash)?.camelot ?? null;
  const tracks = song.parts.map((p) => ({ name: p.name, drums: p.drums, notes: p.notes.map((n): FNote => ({ ...n, m: p.drums ? gmDrum(n.m) : n.m })) }));
  const end = tracks.reduce((a, t) => t.notes.reduce((b, n) => Math.max(b, n.t + n.d), a), 4), bars = Math.ceil(end / 4), sec = (b: number) => beatSec(tempos, b);
  const machine = machines.get(engine) ?? new SongMachine(engine, "midifix"); machines.set(engine, machine);
  const sure = new Map((entry.tracks ?? []).map((x) => [x.name, x.sure])); // of the parts left alone
  let role: MRole = "melody", fixes = { ...entry.fixes };
  const plays = (l: readonly FNote[]): Play[] => l.map((n) => { const at = sec(n.t); return { at, d: Math.max(0.02, sec(n.t + n.d) - at), m: n.m, v: n.v }; }).sort((a, b) => a.at - b.at);
  const lane = () => machine.lanes.get("part")!;
  // the notes of some parts change (null: the part goes away), everything is written again
  const write = async (change: Record<string, FNote[] | null>) => {
    const next = { ...fixes }, old = (n: string) => tracks.find((x) => x.name === n)?.notes ?? [];
    for (const [n, l] of Object.entries(change)) if (l) next[n] = diffFix(old(n), l, fixes[n]); else delete next[n];
    const after = tracks.filter((x) => change[x.name] !== null).map((x) => (change[x.name] ? { ...x, notes: applyFix(change[x.name]!) } : x));
    for (const [n, l] of Object.entries(change)) if (l && !after.some((x) => x.name === n)) after.splice(after.findLastIndex((x) => parentOf(x.name) === parentOf(n)) + 1, 0, { name: n, drums: roleOf(n) === "drums", notes: applyFix(l) });
    await writeSong(entry.song, hash, { bpm: song.bpm, tempos, trust: entry.files.some((f) => /^boucle/i.test(f)) ? 1 : 0, beat: (s) => secBeat(tempos, s + shift) }, after.map((x) => ({ role: roleOf(x.name) ?? "melody", name: x.name, notes: x.notes, sure: (!change[x.name] && sure.get(x.name)) || vote(x.notes, { drums: x.drums }).backed })), shift, next);
    tracks.splice(0, tracks.length, ...after); fixes = next;
  };
  return {
    tracks, scale: scaleOf(key), bars,
    pick(n) {
      role = roleOf(n) ?? (tracks.find((t) => t.name === n)?.drums ? "drums" : "melody");
      machine.load({ name: entry.song, bpm: song.bpm, grid: 4, sec: sec(bars * 4), key, year: 0, from: "midi", tracks: [{ id: "part", role, name: n, plays: plays(tracks.find((t) => t.name === n)?.notes ?? []) }] }, { song: { id: hash, name: entry.song, hash, dm: false, year: 0 }, shift });
      if (!lane().on) machine.toggle("part"); // a voice is silent by default there
      (lane().player as Partial<VstInstance>).ready?.(); // opened now: the first notes are not lost
    },
    show(l) { const t = machine.score?.tracks[0]; if (t) t.plays = plays(l); },
    play(a, b) { void engine.ctx.resume(); machine.pause(); machine.setLoop([sec(a * 4), sec(b * 4)]); machine.seek(sec(a * 4)); machine.play(); },
    stop() { machine.stopAll(); },
    playing: () => machine.playing,
    beat: () => secBeat(tempos, machine.pos),
    real: () => machine.realId !== null,
    async setReal(on) { if (on !== (machine.realId !== null)) await machine.original("part"); },
    ping(m) { void engine.ctx.resume(); const p = lane().player; if (role === "drums") (p as VstDrumInstance).hit(m as Parameters<VstDrumInstance["hit"]>[0], 0.8); else (p as VstInstance).playAt({ at: engine.ctx.currentTime + 0.01, m, v: 0.7, d: 0.25 }); },
    async reread(a, b, sense) {
      const ref = await songRef({ id: hash, name: entry.song, hash }, true); if (!ref) throw new Error("Ses stems sont introuvables.");
      const from = Math.max(0, sec(a * 4) - shift), to = sec(b * 4) - shift;
      const x = (await fetch(`/api/stems/notes?hash=${ref.hash}&model=${ref.model}${ref.qs}&stem=${stemOfRole(role, ref.model)}&from=${from.toFixed(3)}&to=${to.toFixed(3)}&sense=${sense}`).then((q) => q.json()).catch(() => ({}))) as { list?: [number, number, number, number][]; error?: string };
      if (!x.list) throw new Error(x.error ?? "Ce passage n'a pas pu être relu.");
      const l = x.list, of = (n: SongNotes) => stemPart("melody", n);
      const got: Play[] = role === "drums" ? l.map((n) => ({ at: n[0], d: 0.1, m: n[2], v: Math.max(0.2, Math.min(1, n[3])) })) : role === "bass" ? stemPart("bass", { bass: l }) : role === "voice" ? l.map((n) => ({ at: n[0], d: Math.max(0.08, n[1] - n[0]), m: n[2], ...loudOf(n) })) : role === "melody" ? twoHands(of({ other: l }))[0] : role === "chords" ? twoHands(of({ other: l }))[1] : of({ other: l });
      const beats = got.map((p): FNote => { const t = secBeat(tempos, p.at + shift); return { t, d: Math.max(0.03, secBeat(tempos, p.at + p.d + shift) - t), m: Math.round(p.m), v: p.v, ...(p.q !== undefined && { c: p.q }) }; });
      return tidy(beats, { ...MIDI_FEEL.find((f) => f.id === midiFeel())!.tidy, key: false }, null, role === "drums").filter((n) => n.t >= a * 4 - 0.001 && n.t < b * 4 - 0.001);
    },
    async heard(name) { // the map of the song, made at its preparation: how loud each stem is, every half second
      const ref = await songRef({ id: hash, name: entry.song, hash }, true); if (!ref) return { list: [], mates: [] };
      const a = (await fetch(`/api/stems/map?hash=${ref.hash}&model=${ref.model}${ref.qs}`).then((q) => q.json()).catch(() => ({}))) as { map?: { hop?: number; stems?: Record<string, number[]> } };
      const stem = stemOfRole(role, ref.model), l = a.map?.stems?.[stem] ?? [], hop = a.map?.hop ?? 0.5;
      return { list: l.map((v, i) => ({ t: secBeat(tempos, i * hop + shift), v })), mates: tracks.filter((x) => x.name !== name && stemOfRole(roleOf(x.name) ?? "melody", ref.model) === stem).flatMap((x) => x.notes) }; // mates: the parts read in the same stem
    },
    next: (n) => childName(n, tracks.map((x) => x.name)),
    save: (n, notes) => write({ [n]: notes }),
    async split(n, left, out) {
      if (tracks.length >= 12) throw new Error("Douze pistes au plus : rends-en une à sa piste d'origine d'abord.");
      const to = childName(n, tracks.map((x) => x.name)); await write({ [n]: left, [to]: out }); return to;
    },
    async merge(n, notes) {
      const p = parentOf(n), home = tracks.find((x) => x.name === p); if (!isChild(n) || !home) throw new Error("Sa piste d'origine n'existe plus.");
      await write({ [p]: applyFix(home.notes, { del: [], add: notes }), [n]: null }); return p;
    },
    close() { machine.stopAll(); if (machine.score) machine.load({ ...machine.score, tracks: [] }); }, // the stem in memory is let go
  };
}
export function selfTest(): void {
  const t = [{ t: 0, bpm: 120 }, { t: 8, bpm: 90 }, { t: 12, bpm: 140 }];
  for (const b of [0, 3.5, 8, 10.2, 12, 40]) if (Math.abs(secBeat(t, beatSec(t, b)) - b) > 1e-6) throw new Error(`midiDesk: ${b} beats and back`);
}
