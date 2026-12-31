// A track of the studio played by one of the synthesizers (the same engine as the live ones), and a lightweight Standard MIDI File (.mid) parser for AVA Music Studio multitrack integration.
import { AS_RECORDED, renderVst } from "./audio/vstCore";
import { rebuild, type Recipe } from "./keptSounds";
import { patchFor } from "./vstModels";
import { camelotToScale, PATTERN_PRESETS, presetsFor, type PatternPresetId, type VstKind, type VstParams } from "./vstPresets";
import { chordNotes, strongestChords } from "./audio/chordHarmonyNotes";
import { keyOfChroma } from "./audio/key";
import { voiceLead } from "./audio/stemJam";
import { between, cellOf, harmonize, loopPlays, RATE_BEATS, stemPart, type Play, type SongNotes } from "./vstSeq";
import type { Stereo } from "./studioSong";

export interface MidiNoteEvent {
  startBeat: number;
  durBeat: number;
  midi: number;
  vel: number;
}

// Parse Standard MIDI File (.mid) note-on / note-off events into beat-based notes
export function parseMidiFile(buf: ArrayBuffer): MidiNoteEvent[] {
  const view = new DataView(buf);
  if (buf.byteLength < 14) return [];
  const magic = String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3));
  if (magic !== "MThd") return [];
  const division = view.getUint16(12, false);
  const ppq = division > 0 && (division & 0x8000) === 0 ? division : 480;

  const notes: MidiNoteEvent[] = [];
  let pos = 8 + view.getUint32(4, false);
  while (pos + 8 <= buf.byteLength) {
    const id = String.fromCharCode(view.getUint8(pos), view.getUint8(pos + 1), view.getUint8(pos + 2), view.getUint8(pos + 3));
    const len = view.getUint32(pos + 4, false);
    pos += 8;
    const end = Math.min(buf.byteLength, pos + len);
    if (id !== "MTrk") {
      pos = end;
      continue;
    }
    let tick = 0;
    let running = 0;
    const open = new Map<number, { start: number; vel: number }>();
    while (pos < end) {
      // Variable-length delta time
      let delta = 0;
      while (pos < end) {
        const b = view.getUint8(pos++);
        delta = (delta << 7) | (b & 0x7f);
        if ((b & 0x80) === 0) break;
      }
      tick += delta;
      if (pos >= end) break;
      let status = view.getUint8(pos);
      if (status >= 0x80) {
        pos++;
        if (status < 0xf0) running = status;
      } else {
        status = running;
      }
      const hi = status & 0xf0;
      if (hi === 0x90 || hi === 0x80) {
        if (pos + 2 > end) break;
        const note = view.getUint8(pos++);
        const vel = view.getUint8(pos++);
        const isOn = hi === 0x90 && vel > 0;
        if (isOn) {
          open.set(note, { start: tick, vel: vel / 127 });
        } else {
          const prev = open.get(note);
          if (prev) {
            open.delete(note);
            notes.push({
              startBeat: prev.start / ppq,
              durBeat: Math.max(0.12, (tick - prev.start) / ppq),
              midi: note,
              vel: prev.vel,
            });
          }
        }
      } else if (hi === 0xa0 || hi === 0xb0 || hi === 0xe0) {
        pos += 2;
      } else if (hi === 0xc0 || hi === 0xd0) {
        pos += 1;
      } else if (status === 0xff) {
        if (pos + 2 > end) break;
        pos++; // meta type
        let mLen = 0;
        while (pos < end) {
          const b = view.getUint8(pos++);
          mLen = (mLen << 7) | (b & 0x7f);
          if ((b & 0x80) === 0) break;
        }
        pos += mLen;
      } else if (status === 0xf0 || status === 0xf7) {
        let sLen = 0;
        while (pos < end) {
          const b = view.getUint8(pos++);
          sLen = (sLen << 7) | (b & 0x7f);
          if ((b & 0x80) === 0) break;
        }
        pos += sLen;
      } else {
        break;
      }
    }
    pos = end;
  }
  return notes.sort((a, b) => a.startBeat - b.startBeat).slice(0, 512);
}

// ---------- a layer: an instrument that plays with the song, on its chords, its melody, its bass, its voice or its drums, or on a pattern or a file
export type LayerFrom = "chords" | "other" | "bass" | "vocals" | "drums" | "pattern" | "midi";
export type LayerPlay = "note" | "chord" | "arp";
export interface Layer { vst: VstKind; preset: string; from: LayerFrom; play: LayerPlay; pattern: PatternPresetId; octave: number; midi?: MidiNoteEvent[]; file?: string; once?: true; params?: Partial<VstParams>; sound?: Recipe; prog?: number[] } // sound: real notes of a song in place of the oscillators; prog: its own chords, a degree per bar. once: notes played by hand, where they were played; params: knobs turned since the sound was chosen
export interface SongRead { notes: SongNotes | null; voice: { contour: number[]; step: number } | null; tuning: number; key?: string } // times of the stems
export interface LayerAt { prog?: number[]; at: number; sec: number; end: number; beat: number; phase: number; key?: string | null; shift: number } // at, end, phase: seconds of the song of the studio; shift: what to add for the time of the stems

const pcOf = (m: number) => ((Math.round(m) % 12) + 12) % 12;
// the notes tell major from minor better than the sound does: one wrong third and every chord is out of tune
export function keyOfNotes(notes: SongNotes): string | undefined {
  const c: number[] = Array(12).fill(0);
  for (const n of [...(notes.other ?? []), ...(notes.bass ?? [])]) c[pcOf(n[2])] += (n[1] - n[0]) * n[3];
  return c.filter((x) => x > 0).length > 2 ? keyOfChroma(c).camelot : undefined;
}
// the chord of every bar from `at`; without the notes of the song, the four chords everybody knows, in its key
export function barChords(read: SongRead | null, o: LayerAt): { at: number; d: number; root: number; notes: number[] }[] {
  const sc = camelotToScale(read?.key ?? o.key ?? undefined), bar = 4 * o.beat, pcs = sc.intervals.map((x) => pcOf(sc.rootMidi + x)), out: { at: number; d: number; root: number; notes: number[] }[] = [];
  const off = (((o.phase + o.shift) % bar) + bar) % bar, heard = read?.notes?.other?.length || read?.notes?.bass?.length ? strongestChords((read.notes.other ?? []) as [number, number, number, number][], (read.notes.bass ?? []) as [number, number, number, number][], pcs, bar, off, o.at + o.sec + o.shift) : null;
  let led: number[] | null = null;
  for (let k = Math.floor((o.at - o.phase) / bar + 1e-6), t = o.phase + k * bar; t < o.at + o.sec - 0.02; k++, t = o.phase + k * bar) {
    const c = heard?.[Math.round((t + o.shift - off) / bar)], own = o.prog?.length ? o.prog : sc.minor ? [0, 5, 2, 6] : [0, 4, 5, 3], deg = own[((k % own.length) + own.length) % own.length];
    if (heard && (!c || c.rest)) continue; // the song is silent there
    const root = c ? c.root : pcs[deg], minor = c ? c.minor : [3].includes(pcOf(pcs[(deg + 2) % 7] - pcs[deg])), at = Math.max(o.at, t), d = Math.min(t + bar, o.at + o.sec) - at, last = out.at(-1);
    if (last && last.root === root && Math.abs(last.at + last.d - at) < 0.01 && last.d < 4 * bar - 0.01) { last.d += d; continue; } // held as long as it lasts
    out.push({ at, d, root, notes: (led = voiceLead(led, chordNotes(root, minor, "triad", pcs))) });
  }
  return out;
}
// what the instrument plays, in seconds from the start of the layer
export function layerPlays(r: Layer, p: VstParams, read: SongRead | null, o: LayerAt): Play[] {
  const sc = camelotToScale(read?.key ?? o.key ?? undefined), up = 12 * r.octave - 12 * p.octave + (read?.tuning ?? 0), bpm = 60 / o.beat, out: Play[] = []; // a bass sound is an octave down on the keys; the song is written where it is heard
  if (r.from === "midi") {
    if (r.once) return (r.midi ?? []).map((n) => ({ at: n.startBeat * o.beat, d: n.durBeat * o.beat, m: n.midi + 12 * r.octave, v: n.vel })).filter((n) => n.at >= 0 && n.at < o.sec - 0.01).sort((a, b) => a.at - b.at);
    const notes = r.midi ?? [], long = Math.max(4, Math.ceil(Math.max(0, ...notes.map((n) => n.startBeat + n.durBeat)) / 4 - 0.01) * 4);
    for (let at = 0; notes.length && at * o.beat < o.sec; at += long) for (const n of notes) out.push({ at: (at + n.startBeat) * o.beat, d: n.durBeat * o.beat, m: n.midi + up, v: 0.3 + 0.7 * n.vel });
  } else if (r.from === "pattern") { // the steps move with the chords of the song when they are known
    const chords = read || o.prog ? barChords(read, o) : [], steps = PATTERN_PRESETS[r.pattern].steps, q = { ...p, arpMode: r.play === "chord" ? "chord" as const : r.play === "arp" ? "up" as const : p.arpMode }, u = o.beat * RATE_BEATS[q.arpRate];
    const shift = (k: number) => { const t = o.at + k * u + 0.01, c = chords.findLast((x) => x.at <= t); return c ? cellOf(c.root + 60, sc).degree : 0; };
    out.push(...loopPlays(steps, q, sc, bpm, Math.ceil(o.sec / (16 * u)), shift).plays.map((n) => ({ ...n, m: n.m + 12 * r.octave + (read?.tuning ?? 0) })));
  } else if (r.from === "chords") {
    for (const c of barChords(read, o)) {
      if (r.play === "chord") for (const m of c.notes) out.push({ at: c.at - o.at, d: c.d * 0.99, m: m + up, v: 0.7 });
      else if (r.play === "note") out.push({ at: c.at - o.at, d: c.d * 0.99, m: c.root + 48 + up, v: 0.8 });
      else for (let k = 0, h = o.beat / 2; k * h < c.d - 0.02; k++) out.push({ at: c.at - o.at + k * h, d: h * 0.85, m: [...c.notes, c.notes[0] + 12][k % 4] + up, v: k % 4 ? 0.62 : 0.85 });
    }
  } else {
    const part = between(stemPart(r.from === "other" ? "melody" : r.from, read?.notes ?? null, read?.voice), o.at + o.shift, o.at + o.shift + o.sec), chords = r.from === "drums" ? barChords(read, o) : [];
    part.forEach((n, k) => {
      const at = n.at - o.shift - o.at;
      if (r.from !== "drums") { const all = harmonize(n.m, r.play, sc, k); return all.forEach((m) => out.push({ ...n, at, m: m + up, v: n.v * (all.length > 1 ? 0.72 : 1) })); }
      const c = chords.findLast((x) => x.at <= at + o.at + 0.05)?.notes ?? [sc.rootMidi]; // the root on the kick, the chord on the snare, its top on the hats
      for (const m of n.m === 0 ? [c[0] - 12] : n.m === 1 ? c : [c[c.length - 1] + 12]) out.push({ ...n, at, m: m + up, v: n.m === 2 ? n.v * 0.6 : n.v });
    });
  }
  return out.filter((n) => n.at >= 0 && n.at < o.sec - 0.01).sort((a, b) => a.at - b.at);
}
export async function renderLayer(r: Layer, read: SongRead | null, o: LayerAt, rate: number): Promise<Stereo | null> { // null: nothing is played there
  const all = presetsFor(r.vst), sound = all.find((x) => x.id === r.preset) ?? all[0], real = r.sound ? await rebuild(r.sound) : null, own: VstParams = { ...sound.params, ...(real && AS_RECORDED), ...r.params }, plays = layerPlays(r, own, read, { ...o, prog: r.prog });
  if (!plays.length) return null;
  const out = await renderVst(patchFor(r.vst, { ...own, ...(r.play === "chord" && { mono: false }) }, sound.id), plays, { sec: o.sec, bpm: 60 / o.beat, rate, tail: 2.5, sound: real }), n = Math.min(out[0].length, Math.max(1, Math.round((o.end - o.at) * rate))), f = Math.min(n, Math.round(0.05 * rate)); // the last notes die away, never after the end of the song
  return out.map((c) => { const x = c.slice(0, n); if (n < c.length) for (let i = 0; i < f; i++) x[n - 1 - i] *= i / f; return x; }) as Stereo;
}

export const quantized = (l: readonly MidiNoteEvent[], step: number): MidiNoteEvent[] => (step ? l.map((n) => ({ ...n, startBeat: Math.round(n.startBeat / step) * step, durBeat: Math.max(step * 0.5, n.durBeat) })) : [...l]);

export function selfTest(): void {
  const ok = (c: boolean, m: string) => { if (!c) throw new Error(`studioVstRender: ${m}`); };
  const o: LayerAt = { at: 2.1, sec: 8, end: 60, beat: 0.5, phase: 0.1, key: "A minor", shift: 0.4 }, p = presetsFor("juno")[0].params, r: Layer = { vst: "juno", preset: "", from: "chords", play: "chord", pattern: "house", octave: 0 };
  const tri = (t: number, ...m: number[]) => m.map((x) => [t, t + 2, x, 0.8]), read: SongRead = { notes: { other: [...tri(2.5, 57, 60, 64), ...tri(4.5, 53, 57, 60), ...tri(6.5, 53, 57, 60)] as never, bass: [[2.5, 4.5, 45, 1], [4.5, 8.5, 41, 1]] as never }, voice: null, tuning: 0 };
  const c = barChords(read, o);
  ok(c.length === 2 && c[0].root === 9 && c[1].root === 5 && Math.abs(c[0].at - 2.1) < 1e-6 && Math.abs(c[1].d - 4) < 1e-6, `chords ${JSON.stringify(c)}`);
  const loud: [number, number, number, number][] = [[0, 46, 54, 1], [0, 12, 57, 1], [0, 13, 61, 1], [0, 7, 62, 1], [0, 3, 64, 1], [0, 5, 59, 1], [0, 4, 58, 1]]; // a song in F# minor whose sound was taken for major
  ok(keyOfNotes({ other: loud } as never) === "11A" && barChords({ ...read, key: "11A" }, o).every((x) => x.notes.every((m) => pcOf(m) !== 10)), `the key of the notes: ${keyOfNotes({ other: loud } as never)}`);
  ok(barChords(null, o).map((x) => x.root).join() === "5,0,7,9", "the four chords of the key");
  const chord = layerPlays(r, p, read, o); ok(chord.length === 6 && chord[0].at === 0 && chord.every((n) => [0, 2, 4, 5, 7, 9, 11].includes(pcOf(n.m))), "held chords");
  const bass = layerPlays({ ...r, from: "bass", play: "note" }, { ...p, octave: -1 }, read, o); ok(bass.length === 2 && bass[0].m === 57 && Math.abs(bass[1].at - 2) < 1e-6, `the bass is heard where it is written: ${JSON.stringify(bass)}`);
  ok(layerPlays({ ...r, from: "pattern", play: "note" }, p, null, o).length > 4 && !layerPlays({ ...r, from: "other" }, p, null, o).length, "a pattern needs no song, a melody does");
  const midi = layerPlays({ ...r, from: "midi", midi: [{ startBeat: 0, durBeat: 1, midi: 60, vel: 1 }] }, { ...p, octave: 0 }, null, o); ok(midi.length === 4 && midi[1].at === 2, "the file turns, bar after bar");
  const hand = layerPlays({ ...r, from: "midi", once: true, midi: [{ startBeat: 1, durBeat: 1, midi: 60, vel: 1 }] }, { ...p, octave: 2 }, read, o); ok(hand.length === 1 && hand[0].at === 0.5 && hand[0].m === 60, "what was played by hand is played once, as it was");
  ok(quantized([{ startBeat: 1.06, durBeat: 0.3, midi: 60, vel: 1 }], 0.25)[0].startBeat === 1, "brought to the grid");
}
