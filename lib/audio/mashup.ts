import type { DJEngine } from "./engine";
import type { Deck } from "./Deck";
import { JamModule, jamChanged, type PadDef } from "./jamModules";
import { mashupCompat, voiceSeek, type MashupCompat } from "../mashupPlan";
import { perEngine } from "./perEngine";

export type Side = "A" | "B";

export class Mashup extends JamModule {
  voiceOf: Side | null = null;
  shift = 0;
  private saved: { pitch: number; keyLock: boolean; keyShift: number; volsV: number[]; volsI: number[]; cross: number } | null = null;

  constructor(engine: DJEngine) { super(engine, "vocals"); this.gateModule("mashup"); }
  pads(): PadDef[] { return []; }
  protected keep(): string[] { return []; }
  protected resetFields(): void { this.stop(); }
  protected closed(): void { this.stop(); }

  private decks(side: Side): { voice: Deck; instr: Deck } { return side === "A" ? { voice: this.engine.deckA, instr: this.engine.deckB } : { voice: this.engine.deckB, instr: this.engine.deckA }; }

  compat(side: Side): MashupCompat { const { voice, instr } = this.decks(side); return mashupCompat({ bpm: voice.bpm, key: voice.key }, { bpm: instr.bpm, key: instr.key }); }

  ready(side: Side): string | null { const { voice, instr } = this.decks(side); if (!voice.name || !instr.name) return "Charge un morceau sur chaque platine."; if (!voice.stemReady || !instr.stemReady) return "Prépare les stems des deux morceaux (ils sont séparés à la demande)."; return null; }

  async start(side: Side): Promise<void> { const { voice, instr } = this.decks(side); if (!voice.name || !instr.name) return; if (this.voiceOf !== null) this.stop(); for (const d of [voice, instr]) { if (!d.stemReady) await d.ensureStems(); if (d.stemReady && !d.stemsActive) d.setStemsActive(true); } if (!voice.stemReady || !instr.stemReady) { jamChanged(); return; } const c = this.compat(side); this.shift = c.shift; this.saved = { pitch: voice.pitchPct, keyLock: voice.keyLock, keyShift: voice.keyShift, volsV: voice.stemNames.map((_, i) => voice.stemVol[i] ?? 1), volsI: instr.stemNames.map((_, i) => instr.stemVol[i] ?? 1), cross: this.engine.getCrossfade() }; this.engine.sync(side); if (!voice.keyLock) voice.toggleKeyLock(); voice.setKeyShift(this.shift); const vi = voice.stemNames.indexOf("vocals"); voice.stemNames.forEach((_, i) => voice.rampStemVol(i, i === vi ? 1 : 0, 2)); const ii = instr.stemNames.indexOf("vocals"); instr.stemNames.forEach((_, i) => instr.rampStemVol(i, i === ii ? 0 : 1, 2)); this.engine.setCrossfade(0.5); this.voiceOf = side; if (voice.playing && instr.playing) this.realign(); jamChanged(); }

  realign(): void { if (this.voiceOf === null) return; const { voice, instr } = this.decks(this.voiceOf); if (!instr.playing) return; const t = voiceSeek({ pos: voice.position(), offset: voice.beatGridOffset, bpm: voice.bpm }, { pos: instr.position(), offset: instr.beatGridOffset, bpm: instr.bpm }); if (Math.abs(t - voice.position()) > 0.02) { voice.seek(t); jamChanged(); } }

  setShift(n: number): void { this.shift = Math.max(-6, Math.min(6, Math.round(n))); if (this.voiceOf) this.decks(this.voiceOf).voice.setKeyShift(this.shift); jamChanged(); }

  stop(): void { if (this.voiceOf === null) return; const { voice, instr } = this.decks(this.voiceOf); const s = this.saved; if (s) { voice.setPitch(s.pitch); if (voice.keyLock !== s.keyLock) voice.toggleKeyLock(); voice.setKeyShift(s.keyShift); s.volsV.forEach((v, i) => voice.rampStemVol(i, v, 1)); s.volsI.forEach((v, i) => instr.rampStemVol(i, v, 1)); this.engine.setCrossfade(s.cross); } this.voiceOf = null; this.saved = null; jamChanged(); }

  info(): string { if (this.voiceOf === null) return ""; const { voice, instr } = this.decks(this.voiceOf); const other = this.voiceOf === "A" ? "B" : "A"; return `Voix de ${this.voiceOf} (${voice.name}) sur ${other} (${instr.name}) · tempo ${instr.bpm > 0 ? instr.bpm.toFixed(0) : "?"} · voix ${this.shift > 0 ? "+" : ""}${this.shift} demi-ton${Math.abs(this.shift) > 1 ? "s" : ""}`; }
}

export const mashup = perEngine((engine) => new Mashup(engine));
