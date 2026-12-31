// The song on the deck played by an album of Depeche Mode: its drums, its bass, its melody and its chords handed to five players of the
// rack, its voice through the vocoder, and a sequence of the album on top. The players are its own: the modules of the rack keep their settings.
import { DM_KIT } from "../drumVoices";
import { DM_BEAT_YEAR, DM_STEP_YEAR, dmYear } from "../vstDepeche";
import { idealsFor, playOf, roleOf } from "../vstIdeal";
import { dmOf, VST_PRESETS, type VstPreset } from "../vstPresets";
import type { DJEngine } from "./engine";
import { onModuleGate } from "./moduleGate";
import { bankOf, songRef, songsWithStems, type BankKind, type Song } from "./vstCuts";
import { VstInstance, type SyncSource } from "./vstCore";
import { VstDrumInstance } from "./vstDrumCore";

export const REMIX_GATE = "vstremix";
export type Part = "bass" | "melody" | "chords" | "vocals" | "seq";
export type Role = "drums" | Part;
const KIND: Record<Part, RegExp> = { bass: /Bass/, melody: /Lead|Pluck|Bell|Keys|Stab/, chords: /Pad|Strings|Rythm|Swell/, vocals: /Choir|Pad|Strings/, seq: /Seq|Arp/ };
export const ROLES: readonly { id: Role; name: string; what: string; mix: number; on: boolean }[] = [
  { id: "drums", name: "Batterie", what: "Sa batterie, coup pour coup, avec le kit de l'album", mix: 1, on: true },
  { id: "bass", name: "Basse", what: "Sa ligne de basse, avec une basse de l'album", mix: 1, on: true },
  { id: "melody", name: "Mélodie", what: "Ses notes, avec un son de l'album", mix: 0.6, on: true },
  { id: "chords", name: "Nappe", what: "Ses accords, tenus ou hachés en rythme", mix: 0.4, on: true },
  { id: "vocals", name: "Voix", what: "Le synthé parle avec sa voix", mix: 0.35, on: false },
  { id: "seq", name: "Séquence", what: "Une séquence de l'album, dans sa tonalité", mix: 0.35, on: false },
];
const REAL: Partial<Record<Role, BankKind>> = { bass: "bass", melody: "note", chords: "held", seq: "note" }; // the real notes that fit a part; the voice needs a synthesizer to speak through
// the user's own songs of the band, those of the album first, then the nearest ones: four at most
export const nearest = (songs: Song[], year: number): Song[] => songs.filter((s) => s.year).sort((a, b) => Math.abs(a.year - year) - Math.abs(b.year - year)).slice(0, 4);
// the sounds an album offers for a part; every album has some (vstDepeche.selfTest), the voice falls back on its pads
export const soundsFor = (year: number, part: Part): VstPreset[] => VST_PRESETS.filter((s) => dmOf(s) === year && KIND[part].test(s.category)).sort((a, b) => (part === "vocals" ? +(b.category === "Choir") - +(a.category === "Choir") : 0));

export class DmRemix {
  year = 1990;
  auto = true; // the album of the song that plays
  live = false;
  readonly drums: VstDrumInstance;
  readonly parts: Record<Part, VstInstance>;
  readonly on = Object.fromEntries(ROLES.map((r) => [r.id, r.on])) as Record<Role, boolean>;
  readonly mix = Object.fromEntries(ROLES.map((r) => [r.id, r.mix])) as Record<Role, number>;
  readonly pick = { bass: 0, melody: 0, chords: 0, vocals: 0, seq: 0, drums: 0 }; // which sound of the album; drums: 0 the song's own, then the rhythms of the album
  real = true; // the sounds cut out of the user's own records come first, when there are some
  owned: Song[] = [];
  private turn = { drums: 0, bass: 0, melody: 0, chords: 0, vocals: 0, seq: 0 }; // a sound still on its way when another one is asked for is dropped
  private seen = "";

  constructor(private engine: DJEngine) {
    const p = (vst: VstPreset["vst"]) => new VstInstance(engine, vst, REMIX_GATE);
    this.drums = new VstDrumInstance(engine, REMIX_GATE); this.parts = { bass: p("moog"), melody: p("emulator"), chords: p("violator"), vocals: p("violator"), seq: p("arp2600") };
    onModuleGate(REMIX_GATE, (open) => { if (!open) this.live = false; }, engine.lifeSignal); // the players shut themselves
    this.dress();
  }
  async loadReal(): Promise<void> { this.owned = (await songsWithStems()).songs.filter((s) => s.dm); if (this.owned.length && this.real) this.dress(); }
  setReal(on: boolean): void { this.real = on; for (const k of Object.keys(this.pick) as Role[]) this.pick[k] = 0; this.dress(); }
  private records(r: Role): Song[] { return this.real && REAL[r === "drums" ? "bass" : r] ? nearest(this.owned, this.year) : []; }
  activeDeck() { return this.parts.bass.activeDeck(); }
  title(): string { return this.parts.bass.activeDeck()?.name ?? ""; }
  // the song on the deck changed: its own album, if it is one of theirs. True when something moved.
  look(): boolean { const t = this.title(); if (t === this.seen) return false; this.seen = t; const y = this.auto ? dmYear(t) : 0; if (y && y !== this.year) this.album(y); return true; }
  setAuto(on: boolean): void { this.auto = on; this.seen = " "; this.look(); }
  sync(s: SyncSource): void { for (const v of Object.values(this.parts)) v.setSync(s); this.drums.setSync(s); if (this.live && s !== "free") this.start(); }
  album(y: number): void { this.year = y; for (const k of Object.keys(this.pick) as Role[]) this.pick[k] = 0; this.dress(); }
  beats(): string[] { return Object.keys(DM_BEAT_YEAR).filter((id) => DM_BEAT_YEAR[id] === this.year); }
  patterns(): string[] { return Object.keys(DM_STEP_YEAR).filter((id) => DM_STEP_YEAR[id] === this.year && !/bass|pad/.test(roleOf(id))); } // the bass and the pads have their own player
  private dress(): void { this.kit(); for (const p of Object.keys(this.parts) as Part[]) this.wear(p); if (this.live) this.play("drums"); }
  private wear(p: Part): void {
    const all = soundsFor(this.year, p), mine = this.records(p), i = this.pick[p], v = this.parts[p], me = ++this.turn[p], ids = this.patterns(), id = ids[i % ids.length], ideal = p === "seq" ? idealsFor(id, VST_PRESETS.filter((s) => dmOf(s) === this.year))[0] : null; v.wear(ideal ?? all[Math.max(0, i - mine.length) % all.length]);
    if (i < mine.length) void songRef(mine[i]).then((ref) => ref && bankOf(ref, REAL[p]!)).then((s) => { if (s && this.turn[p] === me) { v.setSound(s); if (p === "seq") this.level(); } }, () => {}); // nothing found in that song: the synthesizer stays
    if (ideal) { v.loadPatternPreset(id); v.setParams(playOf(id, ideal, v.bpm())); this.level(); }
  }
  private kit(): void {
    const me = ++this.turn.drums, s = this.records("drums")[0]; this.drums.setKit(DM_KIT[this.year]);
    if (s) void songRef(s).then((ref) => { if (ref && this.turn.drums === me) return this.drums.useSongKit(ref, () => this.turn.drums === me); }).catch(() => {});
  }
  private level(): void { const v = this.parts.seq, base = v.sound ? 0.85 : VST_PRESETS.find((s) => s.id === v.presetId)?.params.volume ?? 0.8; v.setParams({ volume: base * Math.min(1.2, this.mix.seq * 2) }); }
  step(r: Role, d: 1 | -1): void {
    const n = r === "drums" ? this.beats().length + 1 : r === "seq" ? this.patterns().length : this.records(r).length + soundsFor(this.year, r).length; this.pick[r] = (this.pick[r] + d + n) % n;
    if (r !== "drums") this.wear(r); else if (this.live) this.play("drums");
  }
  toggle(r: Role): void { this.on[r] = !this.on[r]; if (this.live) this.play(r); }
  setMix(r: Role, x: number): void { this.mix[r] = x; if (r === "drums") this.drums.setMix(x); else if (r === "seq") this.level(); else this.parts[r].setStemMix(x); }
  // a part taken over, or given back to the song
  private play(r: Role): void {
    const on = this.live && this.on[r];
    if (r === "drums") {
      const d = this.drums, beat = this.beats()[this.pick.drums - 1]; if (d.follow !== (on && !beat)) d.setFollow(on && !beat);
      if (beat) d.loadPattern(beat); if (d.playing !== (on && !!beat)) d.togglePlay(); d.setMix(on ? this.mix.drums : 0.5);
    } else if (r === "seq") { if (this.parts.seq.seqOn !== on) this.parts.seq.toggleSeq(); }
    else if (!on) this.parts[r].setStem("off"); else this.parts[r].setStem(r, r === "vocals" ? "talk" : "notes", this.mix[r]);
  }
  start(): void { void this.engine.ctx.resume(); this.live = true; for (const r of ROLES) this.play(r.id); }
  stopAll(): void { this.stop(); this.drums.stopAll(); for (const v of Object.values(this.parts)) v.stopAll(); } // and nothing left ringing
  stop(): void { this.live = false; for (const r of ROLES) this.play(r.id); } // the song as it was
  async engrave(): Promise<string> { // the whole remix in the stems of the deck, one part after the other
    if (!this.live) return "Lance d'abord le remix."; let said = "";
    for (const v of [this.parts.bass, this.parts.melody, this.parts.vocals, this.parts.chords, this.parts.seq, this.drums]) if (v === this.drums ? this.drums.follow || this.drums.playing : v !== this.drums && ((v as VstInstance).stemFollow !== "off" || (v as VstInstance).seqOn)) said = await v.engrave();
    this.stop(); return said ? "C'est gravé : tout le remix est dans les stems de la platine, pour tous les modules." : "Rien à graver.";
  }
  status(): string { return this.live ? (this.on.drums && !this.pick.drums ? this.drums.status() : "") || (["bass", "melody", "chords", "vocals"] as const).filter((p) => this.on[p]).map((p) => this.parts[p].stemStatus()).find(Boolean) || "" : ""; }
  sourceOf(r: Role): string { // the song a real sound comes from, "" for a machine
    return r === "drums" ? (this.drums.kit === "song" ? this.drums.songKit?.name ?? "" : "") : this.parts[r].sound?.name.split(" · ")[0] ?? "";
  }
  nameOf(r: Role): string { if (r !== "drums") return this.parts[r].sound?.name.split(" · ").at(-1) ?? VST_PRESETS.find((s) => s.id === this.parts[r].presetId)?.name.replace(/^(?:ACW|DM) · /, "") ?? ""; return ""; }
}

const all = new WeakMap<DJEngine, DmRemix>();
export function remixOf(engine: DJEngine): DmRemix { let r = all.get(engine); if (!r) all.set(engine, (r = new DmRemix(engine))); return r; }
