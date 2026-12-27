// Kontra: up to four instruments stacked on one keyboard, each with its zone, its level and its colour. The arrangement (library, rack, coloured keyboard)
// comes from KONTRA (https://github.com/DerpcatMusic/KONTRA, Apache-2.0); the instruments are DJSynth's own and those of the user's folder.
import type { DJEngine } from "./engine";
import { moduleOpen, onModuleGate } from "./moduleGate";
import { perEngine, tickEvery } from "./perEngine";
import { SampledInstrument } from "./sampledInstrument";
import { deckOf, leadSide } from "./copilot";
import { heardShift, jamScale, onJamTick, snapToScale, songToCtx, spb } from "./stemJam";
import { cleanNotes, monoBass } from "./jamReplay";
import type { Deck } from "./Deck";
import type { StemNotes } from "../stemNotes";

export const MAX_PARTS = 4;
export interface PartSet { id: string; level: number; pan: number; semis: number; lo: number; hi: number; attack: number; release: number; mute: boolean; solo: boolean }
const LIMITS = { level: [0, 1.5, 0.8], pan: [-1, 1, 0], semis: [-24, 24, 0], lo: [0, 127, 0], hi: [0, 127, 127], attack: [0, 2, 0], release: [0, 4, 0] } as const;
type Dial = keyof typeof LIMITS;
export function cleanPart(x: unknown): PartSet | null {
  const o = (x ?? {}) as Record<string, unknown>;
  if (typeof o.id !== "string" || !o.id || o.id.length > 700) return null;
  const n = (k: Dial) => { const [lo, hi, def] = LIMITS[k], v = o[k]; return typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def; };
  return { id: o.id, level: n("level"), pan: n("pan"), semis: Math.round(n("semis")), lo: Math.round(n("lo")), hi: Math.round(n("hi")), attack: n("attack"), release: n("release"), mute: o.mute === true, solo: o.solo === true };
}
// which parts answer a key: its zone holds it, it is not muted, and when a part is soloed only the soloed ones play
export const answering = <T extends PartSet>(parts: T[], midi: number): T[] => { const solo = parts.some((p) => p.solo); return parts.filter((p) => midi >= p.lo && midi <= p.hi && !p.mute && (!solo || p.solo)); };

export const STACKS: { name: string; what: string; parts: (Partial<PartSet> & { id: string })[] }[] = [
  { name: "Piano et cordes", what: "Le piano devant, les cordes derrière", parts: [{ id: "sfz_steinway" }, { id: "mk_string_ensemble_1", level: 0.45, attack: 0.35, release: 0.8 }] },
  { name: "Basse et Rhodes", what: "Contrebasse à gauche, Rhodes à droite", parts: [{ id: "sfz_upright_bass", hi: 52 }, { id: "sfz_rhodes", lo: 53, level: 0.7 }] },
  { name: "Grand orchestre", what: "Basses, cordes, cuivres et chœur en couches", parts: [{ id: "mk_string_ensemble_1", level: 0.7 }, { id: "mk_brass_section", level: 0.45, lo: 48 }, { id: "mk_choir_aahs", level: 0.4, attack: 0.3, release: 0.8, lo: 55 }] },
  { name: "Cloches de nuit", what: "Mbira et nappe de voix", parts: [{ id: "sfz_mbira" }, { id: "mk_choir_aahs", level: 0.35, attack: 0.6, release: 1.6 }] },
];

// who plays: the DJ alone, or also the notes of the song's own bass, of its melody (synths, guitar, piano), or of both
export const PLAYERS = [["me", "Moi"], ["bass", "La basse"], ["other", "La mélodie"], ["both", "Les deux"]] as const;
export type Player = (typeof PLAYERS)[number][0];
const REPLACED: Record<Player, string[]> = { me: [], bass: ["bass"], other: ["other", "guitar", "piano"], both: ["bass", "other", "guitar", "piano"] };
type Line = [start: number, end: number, midi: number, vel: number][];
// the notes a song gives to Kontra, in order: its bass one note at a time, its melody cleaned of the ghosts of the transcription
export function songLine(n: StemNotes | null, by: Player): Line {
  const bass = by === "bass" || by === "both" ? monoBass(n?.bass ?? []) : [], other = by === "other" || by === "both" ? cleanNotes(n?.other ?? []) : [];
  return [...bass, ...other].sort((a, b) => a[0] - b[0]) as Line;
}

export interface Part extends PartSet { voice: SampledInstrument; pad: StereoPannerNode; ring: Map<number, number>; ready: Promise<boolean> | null }
export class Kontra {
  parts: Part[] = [];
  picked = 0; // the part the library replaces
  inKey = false; // every key lands on a note of the song
  pedal = false;
  held = new Map<number, number>(); // key -> velocity, what the keyboard on screen lights
  private playing = new Map<number, ((at?: number) => void)[]>();
  private waiting = new Set<number>(); // keys let go while the pedal is down
  by: Player = "me"; // not kept between sessions: an app that opens never takes a stem away by itself
  readonly out: GainNode; // everything Kontra plays: what Nuages, Billes, Croisement and the dub echo can listen to
  private sung: { key: number; at: number; end: number; stop: (at?: number) => void }[] = []; // the notes played by the song or by the Synth
  private line: { of: StemNotes; by: Player; notes: Line } | null = null;
  private quiet: { deck: Deck; hash: string; was: Map<number, number> } | null = null; // the stems Kontra replaces, and their levels before
  private reached: { deck: Deck; to: number } | null = null;
  private rolling = false;
  constructor(private e: DJEngine) {
    this.out = new GainNode(e.ctx); this.out.connect(e.mixInput);
    onJamTick(e, (deck, from, to) => this.tick(deck, from, to));
    tickEvery(e, 100, () => { const on = e.deckA.playing || e.deckB.playing; if (this.rolling && !on) this.hushSung(); this.rolling = on; }); // the song stops: its long notes too
    onModuleGate("kontra", (open) => { if (!open) { this.follow("me"); this.panic(); this.listenMidi(false); for (const p of this.parts) { p.voice.unload(); p.ready = null; } } }, e.lifeSignal);
  }

  add(x: Partial<PartSet> & { id: string }): void { if (this.parts.length >= MAX_PARTS) return; this.parts.push(this.make(cleanPart(x)!)); this.picked = this.parts.length - 1; void this.load(this.parts[this.picked]); }
  private make(set: PartSet): Part {
    const voice = new SampledInstrument(this.e.ctx, 48), pad = new StereoPannerNode(this.e.ctx, { pan: set.pan });
    voice.out.gain.value = set.level; voice.out.connect(pad).connect(this.out);
    return { ...set, voice, pad, ring: new Map(), ready: null };
  }
  load(p: Part): Promise<boolean> { return (p.ready ??= p.voice.load(p.id)); }
  // another instrument in the picked part: its zone and its settings stay
  choose(id: string): void {
    const p = this.parts[this.picked];
    if (!p) { this.add({ id }); return; }
    p.voice.unload(); p.id = id; p.ready = null; void this.load(p);
  }
  remove(i: number): void { const [p] = this.parts.splice(i, 1); if (p) { p.voice.unload(); setTimeout(() => p.pad.disconnect(), 120); } this.picked = Math.max(0, Math.min(this.picked, this.parts.length - 1)); }
  stack(i: number): void { this.panic(); while (this.parts.length) this.remove(0); for (const x of STACKS[i].parts) this.add(x); this.picked = 0; }
  pick(i: number): void { this.picked = i; }
  toggleKey(): void { this.inKey = !this.inKey; }
  put(i: number, o: Partial<PartSet>): void {
    const p = this.parts[i], t = this.e.ctx.currentTime; if (!p) return;
    Object.assign(p, cleanPart({ ...p, ...o }));
    if (p.lo > p.hi) { if (o.lo !== undefined) p.hi = p.lo; else p.lo = p.hi; }
    p.voice.out.gain.setTargetAtTime(p.level, t, 0.015); p.pad.pan.setTargetAtTime(p.pan, t, 0.015);
  }

  down(key: number, vel = 0.8): void {
    this.up(key, true);
    this.held.set(key, vel);
    const note = this.inKey ? snapToScale(key, jamScale(deckOf(this.e, leadSide(this.e))).pcs) : key, stops: ((at?: number) => void)[] = [];
    this.playing.set(key, stops);
    for (const p of answering(this.parts, key)) {
      const hit = () => { const n = note + p.semis; p.ring.set(n, performance.now()); stops.push(p.voice.strike(n, this.e.ctx.currentTime, vel, { attack: p.attack, release: p.release })); };
      if (p.voice.ready()) hit();
      else void this.load(p).then(() => { if (this.playing.get(key) === stops && p.voice.ready()) hit(); }); // still held when the sounds arrive: it plays
    }
  }
  up(key: number, now = false): void {
    this.held.delete(key);
    if (this.pedal && !now) { this.waiting.add(key); return; }
    this.waiting.delete(key);
    const stops = this.playing.get(key); this.playing.delete(key);
    stops?.forEach((f) => f());
  }
  setPedal(on: boolean): void { this.pedal = on; if (!on) for (const k of [...this.waiting]) if (!this.held.has(k)) this.up(k, true); }
  panic(): void { this.pedal = false; for (const k of [...this.playing.keys()]) this.up(k, true); this.held.clear(); this.hushSung(); for (const p of this.parts) p.voice.silence(); }

  // ---- played by the song, or by the Synth ----
  get lead(): Deck { return deckOf(this.e, leadSide(this.e)); }
  follow(by: Player): void {
    if (by === this.by) return;
    this.hushSung(); this.giveBack(); this.by = by;
    if (by === "me") return;
    this.wake();
    const d = this.lead; // stems prepared but not playing: they are switched on, otherwise nothing could be replaced
    void (async () => { if (!d.stemReady && d.stemCached && d.stemStatus !== "working") await d.ensureStems(); if (this.by !== "me" && d.stemReady && !d.stemsActive) d.setStemsActive(true); })();
  }
  wake(): void { if (moduleOpen("kontra")) for (const p of this.parts) void this.load(p); }
  get canPlay(): boolean { return this.parts.some((p) => p.voice.ready()); }
  private notes(n: StemNotes): Line { if (this.line?.of !== n || this.line.by !== this.by) this.line = { of: n, by: this.by, notes: songLine(n, this.by) }; return this.line.notes; }
  // what is missing before the song can play Kontra, in plain words
  why(): string {
    if (this.by === "me") return "";
    const d = this.lead, n = d.stemNotes;
    if (!this.parts.length) return "Choisis d'abord un instrument.";
    if (!d.name) return "Charge un morceau sur un deck.";
    if (d.stemStatus === "working") return "Chargement des stems du morceau…";
    if (!d.stemsActive) return "Ce morceau n'a pas de stems : prépare-les dans Préparation.";
    if (!n) return d.analysisPending ? "Lecture des notes du morceau en cours…" : "Les notes de ce morceau n'ont pas été lues.";
    if (!this.notes(n).length) return "Aucune note trouvée dans cette partie du morceau.";
    return d.playing ? "" : "Lance le morceau : Kontra joue ses notes.";
  }
  private tick(deck: Deck, from: number, to: number): void {
    if (this.by === "me") return;
    if (deck !== this.lead) { if (this.quiet?.deck === deck) this.giveBack(); return; }
    const n = deck.stemNotes;
    if (!n || !deck.stemsActive) return;
    const notes = this.notes(n);
    if (!notes.length) return;
    if (!this.canPlay) { this.wake(); return; } // the original stays until the instruments are there
    this.replace(deck);
    if (this.reached?.deck !== deck || Math.abs(this.reached.to - from) > 0.02) this.hushSung(); // a jump, a loop, another deck
    this.reached = { deck, to };
    const rate = Math.max(0.25, deck.playbackRate), shift = heardShift(deck);
    let k = 0; for (let hi = notes.length; k < hi; ) { const mid = (k + hi) >> 1; if (notes[mid][0] < from) k = mid + 1; else hi = mid; }
    for (; k < notes.length && notes[k][0] < to; k++) { const [s, end, midi, vel] = notes[k]; this.sing(midi + shift, songToCtx(deck, s), Math.max(0.08, (end - s) / rate), 0.35 + 0.65 * Math.min(1, vel)); }
  }
  private replace(deck: Deck): void {
    if (this.quiet && (this.quiet.deck !== deck || this.quiet.hash !== deck.stemHash)) this.giveBack();
    if (this.quiet) return;
    const was = new Map<number, number>();
    for (const name of REPLACED[this.by]) { const i = deck.stemIndex(name); if (i >= 0) { was.set(i, deck.stemSettledVol(i)); deck.rampStemVol(i, 0, spb(deck)); } }
    this.quiet = { deck, hash: deck.stemHash, was };
  }
  // the stems come back where they were, unless another song took the deck or a hand moved them meanwhile
  private giveBack(): void {
    const q = this.quiet; this.quiet = null;
    if (q && q.deck.stemHash === q.hash) for (const [i, v] of q.was) if (q.deck.stemSettledVol(i) < 0.01) q.deck.rampStemVol(i, v, spb(q.deck));
  }
  private hushSung(): void { for (const s of this.sung) s.stop(); this.sung = []; this.reached = null; }
  // a note with a known length, on every part whose zone holds it
  sing(key: number, at: number, sec: number, vel: number): void {
    const now = this.e.ctx.currentTime; at = Math.max(at, now);
    this.sung = this.sung.filter((s) => s.end > now);
    for (const p of answering(this.parts, key)) if (p.voice.ready()) {
      const n = key + p.semis;
      this.sung.push({ key, at, end: at + sec, stop: p.voice.strike(n, at, vel, { attack: p.attack, release: p.release, until: at + sec }) });
      setTimeout(() => p.ring.set(n, performance.now()), (at - now) * 1000);
    }
  }
  // the Synth plays Kontra through this, as it plays its own sounds
  readonly player = {
    note: (midi: number, when: number, dur: number, vel: number): void => this.sing(midi, when, dur, vel),
    chord: (midis: number[], when: number, dur: number, vel: number, _kind: string, strum = 0, dir: "down" | "up" = "down"): void => [...midis].sort((a, b) => (dir === "down" ? a - b : b - a)).forEach((m, i) => this.sing(m, when + i * strum, dur, vel)),
  };
  sounds(key: number): boolean { const t = this.e.ctx.currentTime; return this.held.has(key) || this.sung.some((s) => s.key === key && s.at <= t && t < s.end); }

  // the notes of the MIDI keyboard come here instead of the Synth, as long as it is asked for
  get midi(): boolean { return this.e.midi.keys === this.midiKeys; }
  private midiKeys = { on: (n: number, v: number) => this.down(n, v), off: (n: number) => this.up(n), pedal: (on: boolean) => this.setPedal(on) };
  listenMidi(on: boolean): void { if (on) { this.e.midi.keys = this.midiKeys; void this.e.midi.enable(); } else if (this.midi) { this.e.midi.keys = null; this.panic(); } }

  get voices(): number { return this.parts.reduce((n, p) => n + p.voice.sounding, 0); }
  snapshot(): Record<string, unknown> { return { parts: this.parts.map((p) => cleanPart(p)), picked: this.picked, inKey: this.inKey }; }
  // the sounds themselves wait for the first note or for the user: an app that opens does not load four pianos
  restore(o: Record<string, unknown> | undefined): void {
    if (!Array.isArray(o?.parts)) return;
    this.parts = o.parts.map(cleanPart).filter((p) => p !== null).slice(0, MAX_PARTS).map((p) => this.make(p));
    this.picked = Math.max(0, Math.min(this.parts.length - 1, Number(o.picked) || 0)); this.inKey = o.inKey === true;
  }
}
export const kontra = perEngine((e) => new Kontra(e), "djsynth.kontra.v1");

export function selfTest(): void {
  const ok = (c: boolean, m: string) => { if (!c) throw new Error(`kontra: ${m}`); };
  const p = (o: object) => cleanPart({ id: "x", ...o })!;
  ok(cleanPart({}) === null && cleanPart(null) === null && p({ level: NaN, pan: 9, lo: -4, semis: 1.4 }).pan === 1 && p({ level: NaN }).level === 0.8 && p({ semis: 1.4 }).semis === 1, "a damaged save is cleaned");
  const split = [p({ hi: 52 }), p({ lo: 53 }), p({ mute: true })];
  ok(answering(split, 52).length === 1 && answering(split, 52)[0] === split[0] && answering(split, 53)[0] === split[1], "a split keyboard");
  split[2].mute = false; split[2].solo = true;
  ok(answering(split, 60).length === 1 && answering(split, 60)[0] === split[2], "a soloed part plays alone");
  const song = { version: 1, bass: [[2, 3, 40, 0.8], [2.01, 3, 52, 0.3]], other: [[1, 2, 64, 0.8], [2.5, 2.52, 70, 0.9]] } as StemNotes, starts = (by: Player) => songLine(song, by).map((n) => n[2]).join();
  ok(starts("me") === "" && starts("bass") === "40" && starts("other") === "64" && starts("both") === "64,40" && songLine(null, "both").length === 0, "the notes the song gives, in order, without the ghosts");
}
