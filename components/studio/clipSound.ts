// What the blocks of a track are made of, and how they are played: the notes by the instrument or the drums of the track, the sounds as they were recorded.
import type { DJEngine } from "@/lib/audio/engine";
import { AS_RECORDED, VstInstance } from "@/lib/audio/vstCore";
import { VstDrumInstance, type DrumChannelIdx } from "@/lib/audio/vstDrumCore";
import { DM_KIT, type DrumKitId } from "@/lib/drumVoices";
import { idbDelBlob, idbGetBlob, idbPutBlob } from "@/lib/library";
import { rebuild } from "@/lib/keptSounds";
import { asBuffer } from "@/lib/lightSound";
import { lay } from "@/lib/studioClipRender";
import type { Clip, Note } from "@/lib/studioClips";
import { stereo, toBuffer, wavOf } from "@/lib/studioClient";
import type { Stereo } from "@/lib/studioSong";
import type { Rack } from "@/lib/studioRack";
import { layerPlays, renderLayer, type Layer, type LayerAt, type SongRead } from "@/lib/studioVstRender";
import { presetsFor } from "@/lib/vstPresets";
import type { Track } from "./track";

export interface Beats { beat: number; origin: number } // seconds of a beat; where the first bar starts in the song
export const HAND = "studiohand"; // the notes heard while they are written
export const DRUMS_OF_FILES: DrumKitId = DM_KIT[1990];

// ---------- the recorded sounds, by name
const names = new WeakMap<AudioBuffer, string>(), seen = new Map<string, WeakRef<AudioBuffer>>(), held = new Map<string, AudioBuffer>(); // held: those the blocks need, as long as the song is open
export const nameSound = (b: AudioBuffer, name: string): void => { names.set(b, name); seen.set(name, new WeakRef(b)); };
export const srcOf = (b: AudioBuffer): string => { let s = names.get(b); if (!s) nameSound(b, (s = `aud:${crypto.randomUUID()}`)); return s; };
export const soundOf = (src: string): AudioBuffer | null => held.get(src) ?? seen.get(src)?.deref() ?? null;
export const hold = (src: string): void => { const b = soundOf(src); if (b) held.set(src, b); };
export const letGo = (keep: ReadonlySet<string>): void => { for (const k of held.keys()) if (!keep.has(k)) held.delete(k); };

const drawn = new WeakMap<AudioBuffer, { beat: number; per: number; data: Float32Array }>();
export function peaksOf(src: string, beat: number): { per: number; data: Float32Array } | null { // how loud it is, 24 times in each beat
  const b = soundOf(src); if (!b) return null;
  const was = drawn.get(b); if (was && Math.abs(was.beat - beat) < 1e-6) return was;
  const per = 24, step = (beat * b.sampleRate) / per, n = Math.ceil(b.length / step), l = b.getChannelData(0), data = new Float32Array(n), skip = Math.max(1, Math.floor(step / 160));
  for (let i = 0; i < n; i++) { let top = 0; for (let j = Math.floor(i * step), to = Math.min(b.length, (i + 1) * step); j < to; j += skip) { const v = Math.abs(l[j]); if (v > top) top = v; } data[i] = top; }
  const made = { beat, per, data }; drawn.set(b, made); return made;
}

const FILE = (src: string) => `studio-audio:${src}`;
export async function saveSounds(clips: readonly Clip[], done: Set<string>): Promise<void> { // only what cannot be found again elsewhere
  const need = new Set(clips.flatMap((c) => (c.src?.startsWith("aud:") ? [c.src] : [])));
  for (const s of need) { const b = done.has(s) ? null : soundOf(s); if (b) { await idbPutBlob(FILE(s), wavOf(stereo(b), b.sampleRate)); done.add(s); } }
  for (const s of [...done]) if (!need.has(s)) { await idbDelBlob(FILE(s)); done.delete(s); }
}
export async function fetchSounds(ctx: BaseAudioContext, clips: readonly Clip[], other: (src: string) => Promise<AudioBuffer | null>): Promise<string[]> { // gives those that are lost
  const lost: string[] = [];
  for (const s of new Set(clips.flatMap((c) => (c.src ? [c.src] : [])))) {
    if (soundOf(s)) { hold(s); continue; }
    const file = s.startsWith("aud:") ? await idbGetBlob(FILE(s)) : null, b = file ? await ctx.decodeAudioData(await file.arrayBuffer()).catch(() => null) : s.startsWith("aud:") ? null : await other(s).catch(() => null);
    if (b) { nameSound(b, s); held.set(s, b); } else lost.push(s);
  }
  return lost;
}

// ---------- what a track that was not touched looks like
const read = new WeakMap<Layer, Clip[]>(); // the notes an instrument plays with the song
export async function readLayer(t: Track, song: SongRead | null, at: LayerAt, g: Beats): Promise<void> {
  const r = t.layer; if (!r || read.has(r)) return;
  const all = presetsFor(r.vst), own = { ...(all.find((p) => p.id === r.preset) ?? all[0]).params, ...(r.sound && AS_RECORDED), ...r.params }, tune = r.from === "midi" && r.once ? 0 : (song?.tuning ?? 0), len = at.sec / at.beat;
  const notes: Note[] = layerPlays(r, own, song, { ...at, prog: r.prog }).map((n) => ({ at: n.at / at.beat, len: n.d / at.beat, midi: Math.round(n.m - tune), vel: Math.min(1, n.v) }));
  read.set(r, notes.length ? [{ id: `${t.id}:0`, at: (t.start - g.origin) / at.beat, len, turn: len, name: t.name, notes, ...(tune && { up: tune }) }] : []);
}
const whole = new WeakMap<AudioBuffer, Clip[]>(), struck = new WeakMap<object, Clip[]>();
export function clipsOf(t: Track, g: Beats): Clip[] | null { // null: its notes are not read yet
  if (t.clips) return t.clips;
  if (t.layer) return read.get(t.layer) ?? null;
  const at = (t.start - g.origin) / g.beat, len = t.buf.duration / g.beat;
  if (t.hits) { let l = struck.get(t.hits); if (!l) struck.set(t.hits, (l = [{ id: `${t.id}:0`, at, len, turn: len, name: t.name, notes: t.hits.map((h) => ({ at: h.at / g.beat, len: 0.25, midi: h.ch, vel: Math.min(1, h.v) })) }])); return l; }
  let l = whole.get(t.buf); if (!l || l[0].at !== at || l[0].len !== len || l[0].id !== `${t.id}:0` || l[0].name !== t.name) whole.set(t.buf, (l = [{ id: `${t.id}:0`, at, len, turn: len, name: t.name, src: srcOf(t.buf), off: 0 }]));
  return l;
}
export const takes = (t: Track): "notes" | "drums" | "audio" => (t.layer ? "notes" : t.kit || t.hits ? "drums" : "audio"); // the blocks a track can hold
export const settled = (t: Track, clips: Clip[]): Track => ({ ...t, clips, rack: undefined, roll: undefined, hits: undefined, ...(t.hits && { kit: t.kit ?? DRUMS_OF_FILES }), ...(t.layer && !(t.clips && t.layer.once) && { layer: { ...t.layer, from: "midi", once: true, octave: 0, midi: [], file: undefined } }) });
export const flat = (t: Track, buf: AudioBuffer): Track => ({ ...t, buf, rack: undefined, roll: undefined, hits: undefined, clips: undefined, kit: undefined, layer: undefined, kind: t.kind === "vst" || t.kind === "drums" ? "audio" : t.kind }); // its sound was worked on: it is a recording now

const VOICE_OF = { kick: 0, snare: 1, clap: 2, perc: 3, hat: 4, open: 5 } as const;
export const notesOfRack = (r: Rack): { kit: DrumKitId; notes: Note[] } => ({ kit: r.kit === "brut" ? "dmx" : r.kit, notes: Object.entries(VOICE_OF).flatMap(([ch, midi]) => r.steps[ch as keyof typeof VOICE_OF].flatMap((on, i) => (on ? [{ at: (i + (i % 2 ? r.swing * 0.5 : 0)) / 4, len: 0.25, midi, vel: Math.min(1, 0.35 + r.vol[ch as keyof typeof VOICE_OF] * 0.6) }] : []))) }); // a pattern of the old step sequencer, one bar

// ---------- how it sounds
const offstage = new WeakMap<DJEngine, VstDrumInstance>(), turn = new WeakMap<DJEngine, Promise<unknown>>();
export function strike(engine: DJEngine, kit: DrumKitId, notes: readonly Note[], beat: number, sec: number, rate: number): Promise<Stereo> { // one kit at a time: they share the same desk
  const job = async (): Promise<Stereo> => {
    let d = offstage.get(engine); if (!d) offstage.set(engine, (d = new VstDrumInstance(engine)));
    d.setKit(kit);
    const s = await d.renderHits(notes.map((n) => ({ ch: Math.max(0, Math.min(7, Math.round(n.midi))) as DrumChannelIdx, v: n.vel, at: n.at * beat })), sec), k = 44100 / rate;
    if (k === 1) return s;
    return s.map((c) => { const o = new Float32Array(Math.floor(c.length / k)); for (let i = 0; i < o.length; i++) { const p = i * k, j = p | 0; o[i] = c[j] + ((c[j + 1] ?? 0) - c[j]) * (p - j); } return o; }) as Stereo;
  };
  const p = (turn.get(engine) ?? Promise.resolve()).then(job, job); turn.set(engine, p.catch(() => undefined)); return p;
}
export const nothing = (ctx: BaseAudioContext): AudioBuffer => ctx.createBuffer(2, 1, ctx.sampleRate);
export async function playClips(engine: DJEngine, t: Track, g: Beats): Promise<{ buf: AudioBuffer; start: number }> {
  const ctx = engine.ctx, l = t.clips ?? [], one = l.length === 1 ? l[0] : null, raw = one?.src ? soundOf(one.src) : null;
  if (!l.length) return { buf: nothing(ctx), start: 0 };
  if (one && raw && !one.mute && !one.off && !one.in && !one.out && (one.gain ?? 1) === 1 && Math.abs(one.len * g.beat - raw.duration) < 0.02 && one.turn >= one.len - 1e-6 && g.origin + one.at * g.beat >= 0) return { buf: raw, start: g.origin + one.at * g.beat }; // the recording itself
  const r = t.layer, made = await lay(l, {
    beat: g.beat, rate: ctx.sampleRate, voice: JSON.stringify(r ? [r.vst, r.preset, r.params, r.sound, r.play] : [t.kit]),
    sound: soundOf, keep: (s) => toBuffer(ctx, s),
    play: async (notes, beats) => {
      const sec = beats * g.beat;
      if (!r) return strike(engine, t.kit ?? DRUMS_OF_FILES, notes, g.beat, sec, ctx.sampleRate);
      const many = notes.some((n, i) => notes.some((m, j) => j > i && Math.abs(m.at - n.at) < 0.02)); // several notes at once: never a one-note synth
      return renderLayer({ ...r, from: "midi", once: true, octave: 0, play: many ? "chord" : r.play === "chord" ? "note" : r.play, midi: notes.map((n) => ({ startBeat: n.at, durBeat: n.len, midi: n.midi, vel: n.vel })) }, null, { at: 0, sec, end: sec + 2.5, beat: g.beat, phase: 0, shift: 0 }, ctx.sampleRate);
    },
  });
  if (!made) return { buf: nothing(ctx), start: 0 };
  const start = g.origin + made.at * g.beat, early = Math.max(0, Math.round(-start * ctx.sampleRate));
  return { buf: asBuffer(early ? made.sound.cut(early, made.sound.length) : made.sound), start: Math.max(0, start) };
}

// ---------- heard under the finger while it is written
const hands = new WeakMap<DJEngine, { v: VstInstance; d: VstDrumInstance; of: string }>();
export async function finger(engine: DJEngine, t: Track, midi: number, vel: number, on: boolean): Promise<void> {
  if (!t.layer && !t.kit) return;
  let h = hands.get(engine); if (!h) hands.set(engine, (h = { v: new VstInstance(engine, t.layer?.vst ?? "juno", HAND), d: new VstDrumInstance(engine, HAND), of: "" }));
  const r = t.layer, of = JSON.stringify(r ? [r.vst, r.preset, r.params, r.sound] : t.kit);
  if (!r) { if (on) { if (h.of !== of) h.d.setKit(t.kit!); h.of = of; h.d.hit(Math.max(0, Math.min(7, Math.round(midi))) as DrumChannelIdx, vel); } return; }
  if (!on) return h.v.noteOff(midi);
  if (h.of !== of) {
    h.of = of; h.v.stopAll(); h.v.setSync("free"); h.v.setSound(null); h.v.wear(presetsFor(r.vst).find((p) => p.id === r.preset) ?? presetsFor(r.vst)[0]); if (r.params) h.v.setParams(r.params);
    if (r.sound) { const s = await rebuild(r.sound).catch(() => null); if (h.of !== of) return; if (s) { h.v.setSound(s); if (r.params) h.v.setParams(r.params); } }
  }
  h.v.noteOn(midi, vel, 1.2);
}
export const fingersOff = (engine: DJEngine): void => { const h = hands.get(engine); h?.v.stopAll(); h?.d.stopAll(); };
