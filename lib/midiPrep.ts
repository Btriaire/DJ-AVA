// A prepared song becomes a score: every stem a track of notes, on the bars of the song, its chords as markers; kept in Musique > DJSynth MIDI.
import { loadLibrary, patchTrack, type LibTrack } from "./library";
import { applyFix, type Fixes } from "./midiFix";
import { vote } from "./midiVote";
import { isChild, parentOf } from "./midiSplit";
import { readMidi } from "./midiFile";
import { NOTES_REV } from "./stemNotesPure";
import { senseBars } from "./barSense";
import { gridOf, midiFiles, midiNotes, type Grid, type MidiTrack, type Tidy } from "./songMidi";

export type MidiFeel = "played" | "tight" | "grid" | "triplet";
export const MIDI_FEEL: { id: MidiFeel; label: string; what: string; tidy: Tidy }[] = [
  { id: "played", label: "Tel que joué", what: "Exactement ce qui est entendu, avec ses petits retards : le plus fidèle", tidy: { snap: 0, div: 4, key: false } },
  { id: "tight", label: "Resserré", what: "Les notes se rapprochent des doubles-croches, les mesures semblables se corrigent entre elles", tidy: { snap: 0.6, div: 4, key: true, vote: true } },
  { id: "grid", label: "Sur la grille", what: "Toutes les notes tombent juste sur les doubles-croches : pour les séquences et la techno", tidy: { snap: 1, div: 4, key: true, vote: true } },
  { id: "triplet", label: "Ternaire", what: "Sur la grille en triolets : swing, blues, shuffle", tidy: { snap: 1, div: 3, key: true, vote: true } },
];
const KEY = "djsynth.midi.feel";
export const midiFeel = (): MidiFeel => { try { const v = localStorage.getItem(KEY); return MIDI_FEEL.find((f) => f.id === v)?.id ?? "tight"; } catch { return "tight"; } };
export const setMidiFeel = (f: MidiFeel): void => { try { localStorage.setItem(KEY, f); } catch { /* full */ } };

export interface MidiInfo { name: string; notes: number; sure: number; lane: [number, number, number][] } // lane: start, length, pitch, each 0..1, for the drawing
export interface MidiEntry { song: string; hash: string | null; bpm: number; files: string[]; at: number; tracks?: MidiInfo[]; shift?: number; rev?: number; fixes?: Fixes } // shift: where the first second of the record falls in the files
export const listMidi = (): Promise<MidiEntry[]> => fetch("/api/midi", { cache: "no-store" }).then((r) => r.json()).then((a: { list?: MidiEntry[] }) => a.list ?? [], () => []);
export const midiUrl = (song: string, file: string) => `/api/midi?song=${encodeURIComponent(song)}&file=${encodeURIComponent(file)}`;
// asked from Préparation, taken by « Recréer un morceau », open or not
let asked: { song: string; file: string } | null = null;
export const MIDI_PLAY = "djsynth:midi-play";
export const askMidi = (song: string, file: string): void => { asked = { song, file }; window.dispatchEvent(new CustomEvent("djsynth:open-module", { detail: { key: "vstplay", go: true } })); window.dispatchEvent(new Event(MIDI_PLAY)); };
export const takeMidi = () => { const a = asked; asked = null; return a; };

const b64 = (b: Uint8Array): string => { let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };

// a file from outside, put with the others: the same one twice is kept once
export async function keepMidi(name: string, data: ArrayBuffer): Promise<MidiEntry> {
  const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", data)).slice(0, 8)].map((b) => b.toString(16).padStart(2, "0")).join(""), song = name.replace(/\.midi?$/i, ""), bpm = Math.max(20, Math.min(400, readMidi(data).bpm || 120));
  const r = await fetch("/api/midi", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ song, hash, bpm, files: [{ file: `${song}.mid`, b64: b64(new Uint8Array(data)) }] }) }), a = (await r.json().catch(() => ({}))) as { song?: string; error?: string };
  const e = a.song ? (await listMidi()).find((x) => x.song === a.song) : undefined; if (!r.ok || !e) throw new Error(a.error ?? "le fichier n'a pas pu être rangé");
  return e;
}
// the files of a song, with what the shelf shows of them; fixes left out: those already kept stay
export async function writeSong(song: string, hash: string, grid: Grid, tracks: readonly MidiTrack[], shift: number, fixes?: Fixes, from?: { rev: number; others: string[] }): Promise<{ song: string; files: number }> {
  const files = midiFiles(tracks, grid), end = Math.max(1, ...tracks.map((x) => x.notes.reduce((a, n) => Math.max(a, n.t + n.d), 0))), r3 = (x: number) => Math.round(x * 1000) / 1000;
  const info = tracks.map((x): MidiInfo => { const lo = x.notes.reduce((a, n) => Math.min(a, n.m), 127), hi = x.notes.reduce((a, n) => Math.max(a, n.m), 0), every = Math.ceil(x.notes.length / 400); return { name: x.name, notes: x.notes.length, sure: r3(x.sure), lane: x.notes.filter((_, i) => i % every === 0).map((n) => [r3(n.t / end), r3(n.d / end), r3((n.m - lo) / Math.max(1, hi - lo))]) }; });
  const r = await fetch("/api/midi", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ song, hash, bpm: Math.round(grid.bpm * 100) / 100, tracks: info, shift: r3(shift), fixes, ...from, files: files.map((f) => ({ file: f.file, b64: b64(f.bytes) })) }) });
  const a = (await r.json().catch(() => ({}))) as { song?: string; error?: string };
  if (!r.ok || !a.song) throw new Error(a.error ?? "les fichiers n'ont pas pu être écrits");
  return { song: a.song, files: files.length };
}

export async function convertToMidi(t: LibTrack, say: (s: string) => void = () => {}): Promise<string> {
  if (!t.stemHash) throw new Error("il faut d'abord ses stems");
  const [{ scoreOfSong, beatSec }, { songRef }] = await Promise.all([import("./audio/songMachine"), import("./audio/vstCuts")]); // the instruments are heavy: only loaded here
  const song = { id: t.id, name: t.name, hash: t.stemHash, dm: false, year: 0, key: t.camelot }, score = await scoreOfSong(song, say, true);
  const plays = (role: string) => score.tracks.find((x) => x.role === role)?.plays ?? [];
  say("Je cherche les mesures…");
  const ref = await songRef(song, true), deep = ref && ((await fetch(`/api/stems/samples?deep=1&hash=${ref.hash}&model=${ref.model}${ref.qs}&bpm=${t.bpm ?? 0}`).then((r) => r.json()).catch(() => null)) as { samples?: { bars?: number[] } } | null);
  const sensed = senseBars(deep?.samples?.bars ?? [], t.bpm || score.bpm, plays("drums"), plays("bass"), ["melody", "chords", "guitar", "piano"].flatMap(plays)); // the tempo and the first beat, read in the notes themselves
  if (sensed.ratio !== 1 && t.bpm && t.bpmEstimated) patchTrack(t.id, { bpm: Math.round(t.bpm * sensed.ratio * 100) / 100 }); // the library had it from our own guess: the sets and the decks get the right one
  const grid = gridOf(sensed.bars, (t.bpm || score.bpm) * sensed.ratio, plays("drums")), feel = MIDI_FEEL.find((f) => f.id === midiFeel())!;
  const tidy = grid.trust < 0.15 ? { ...feel.tidy, snap: 0, vote: false } : feel.tidy; // no steady beat found: pulling the notes to a wrong grid would spoil them
  say("J'écris les pistes…");
  const fixes = (await listMidi()).find((e) => e.hash === t.stemHash)?.fixes; // what was corrected by hand is put back on the new reading
  const tracks = midiNotes(score, grid, tidy).map((x) => ({ ...x, notes: applyFix(x.notes, fixes?.[x.name]) }));
  for (const name of Object.keys(fixes ?? {})) if (isChild(name) && !tracks.some((x) => x.name === name)) { // a part taken out of another by hand: put back right after it
    const at = tracks.findLastIndex((x) => parentOf(x.name) === parentOf(name)), notes = applyFix([], fixes![name]);
    if (at >= 0 && notes.length) tracks.splice(at + 1, 0, { ...tracks[at], name, notes, sure: vote(notes, { drums: tracks[at].role === "drums" }).backed });
  }
  const beats = grid.tempos.length ? grid.tempos : [{ t: 0, bpm: grid.bpm }], shift = beatSec(beats, grid.beat(20)) - 20;
  const { song: folder, files } = await writeSong(t.name, t.stemHash, grid, tracks, shift, undefined, { rev: NOTES_REV, others: loadLibrary().tracks.flatMap((x) => (x.id !== t.id && x.name === t.name && x.stemHash && x.stemHash !== t.stemHash ? [x.stemHash] : [])) });
  say(tidy.snap !== feel.tidy.snap ? `${files} fichiers. Son tempo n'est pas régulier : les notes sont laissées telles que jouées.` : `${files} fichiers, calés à ${grid.bpm.toFixed(1).replace(".", ",")} BPM.`);
  return folder;
}
