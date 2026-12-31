// The MIDI keyboard on everything that makes a sound: the instrument in front, any other one, the drum machine, the
// one-shot effects, the effects of a deck. midiKeys.ts knows the messages, this file knows the app.
import type { DJEngine } from "./engine";
import type { VstInstance } from "./vstCore";
import { vstOf } from "./vstCore";
import { drumVstOf, DRUM_CHANNELS, type DrumChannelIdx } from "./vstDrumCore";
import { DECK_FX, FX_META } from "./fxTypes";
import { SFX_LIST } from "./SoundFX";
import { djMidi, holdFx, STEMS } from "./djMidi";
import { MidiKeys, KNOBS, type Voice } from "./midiKeys";
import { moduleOpen } from "./moduleGate";
import { perEngine } from "./perEngine";
import { patchFor } from "../vstModels";
import { controlOf, fromNorm, knobsOf, shown, toNorm } from "../vstControls";
import { ALL_VSTS, type VstKind } from "../vstPresets";
import { SHORT } from "../vstSounds";
import { VST_GATE } from "../vstGate";

// an instrument on the screen: its panel strikes the keys itself, so a note also goes where the mouse sends it (steps, recording)
export interface Front { v: VstInstance; on: (m: number, vel?: number) => void; off: (m: number) => void; go?: (d: 1 | -1) => void }

const MAX_LOUD = 1.5; // the knob stays in the safe part of the volume
const at = (note: number, n: number): number => (((note - 36) % n) + n) % n; // the first pad, and every C two octaves lower or higher, is the first one
const HELD = [...DECK_FX, "vocals", "drums", "bass"]; // one octave: nine effects, then three stems to cut
const heldName = (id: string): string => FX_META.get(id as (typeof DECK_FX)[number])?.label ?? `Sans ${STEMS.find(([s]) => s === id)?.[1]}`;

export class MidiPlay {
  readonly keys = new MidiKeys((t) => this.reach(t));
  private fronts: Front[] = []; // the last one touched is the last
  private voices = new WeakMap<object, Voice>();
  constructor(private e: DJEngine) {
    e.midi.play = (d) => this.keys.receive(d);
    djMidi(e).vst = (what) => this.command(what);
    e.lifeSignal.addEventListener("abort", () => this.keys.panic(), { once: true });
  }
  get front(): VstInstance | null { return this.fronts.at(-1)?.v ?? null; }
  show(f: Front): () => void { this.fronts = [f, ...this.fronts]; this.keys.touched(); return () => { this.fronts = this.fronts.filter((x) => x !== f); this.keys.touched(); }; }
  touch(f: Front): void { if (this.fronts.at(-1) !== f) { this.fronts = [...this.fronts.filter((x) => x !== f), f]; this.keys.touched(); } }
  // does the keyboard play this instrument now?
  plays(v: VstInstance): boolean { return this.keys.zones.some((z) => (z.to === "auto" ? this.front === v : z.to === `vst:${v.vst}` && this.vst(v.vst)?.v === v)); }

  private command(what: string): void {
    const f = this.fronts.at(-1), v = f?.v; if (!v) return;
    if (what === "seq") v.toggleSeq(); else if (what === "hold") v.setHold(!v.hold); else if (what === "stop") v.stopAll(); else f.go?.(what === "next" ? 1 : -1);
    this.keys.touched();
  }
  private vst(kind: VstKind): Front | null {
    const f = this.fronts.findLast((x) => x.v.vst === kind); if (f) return f;
    if (!moduleOpen(VST_GATE[kind])) return null;
    const v = vstOf(this.e, kind); return { v, on: (m, vel) => v.press(m, vel), off: (m) => v.lift(m) };
  }
  private once(key: object, make: () => Voice): Voice { let v = this.voices.get(key); if (!v) this.voices.set(key, (v = make())); return v; }
  private reach(t: string): Voice | null {
    const e = this.e;
    if (t === "auto") { const f = this.fronts.at(-1); return f ? this.voiceOf(f) : this.reach("synth"); }
    if (t.startsWith("vst:")) { const f = this.vst(t.slice(4) as VstKind); return f && this.voiceOf(f); }
    if (t === "synth") return this.once(e.synth, () => ({ press: (n, v) => e.synth.noteOn(n, v), lift: (n) => e.synth.noteOff(n), bend: (x) => e.synth.setBend(x * 2), mod: (x) => e.synth.setVibrato(x * 50), knob: (i, n) => e.midi.turn(i, n) }));
    if (t === "sampler") return this.once(e.sampler, () => ({ press: (n, v) => e.sampler.play(at(n, e.sampler.pads.length), v), lift: (n) => e.sampler.release(at(n, e.sampler.pads.length)) }));
    if (t === "sfx") return this.once(e.soundFx, () => ({ press: (n, v) => { const x = SFX_LIST[at(n, 24)]; if (x) e.soundFx.trigger(x.id, 0.35 + 0.65 * v); }, lift: () => {}, stop: () => e.soundFx.stopAll() }));
    if (t === "drum") { if (!moduleOpen("vstdrum")) return null; const d = drumVstOf(e); return this.once(d, () => ({ press: (n, v) => d.hit(at(n, 8) as DrumChannelIdx, v), lift: () => {} })); }
    if (t === "deckfx:A" || t === "deckfx:B") { const d = t.endsWith("A") ? e.deckA : e.deckB; return this.once(d, () => ({ press: (n) => holdFx(d, HELD[at(n, 12)], true), lift: (n) => holdFx(d, HELD[at(n, 12)], false) })); }
    return null;
  }
  private voiceOf(f: Front): Voice {
    const { v } = f;
    return this.once(f.v, () => ({
      press: (n, vel) => (this.fronts.findLast((x) => x.v === v) ?? f).on(n, vel), lift: (n) => (this.fronts.findLast((x) => x.v === v) ?? f).off(n),
      bend: (x) => v.setPitchBend(x), mod: (x) => v.setModWheel(x), stop: () => v.allNotesOff(),
      knob: (i, n) => {
        if (i === KNOBS - 1) { v.setLoud(n * MAX_LOUD); return "Volume"; }
        const k = knobsOf(patchFor(v.vst, v.params), !!v.sound)[i]; if (!k) return null;
        v.setParams({ [k[0]]: fromNorm(k[0], n) }); return k[1];
      },
    }));
  }

  // what a key plays, when it is not a note
  readonly nameAt = (t: string, note: number): string => t === "sfx" ? SFX_LIST[at(note, 24)]?.label ?? "" : t === "drum" ? DRUM_CHANNELS[at(note, 8)].name : t.startsWith("deckfx:") ? heldName(HELD[at(note, 12)]) : t === "sampler" ? `Pad ${at(note, this.e.sampler.pads.length) + 1}` : "";
  knobs(): { name: string; value: number; text: string }[] {
    const z = this.keys.zones[0].to, v = z.startsWith("vst:") ? this.vst(z.slice(4) as VstKind)?.v : this.front; if (!v) return [];
    const p = patchFor(v.vst, v.params);
    return [...knobsOf(p, !!v.sound).map(([k, name]) => ({ name, value: toNorm(k, shown(p, k)), text: controlOf(k).say(shown(p, k)) })), { name: "Volume", value: Math.min(1, v.loud / MAX_LOUD), text: `${Math.round(v.loud * 100)} %` }];
  }
  turn(slot: number, n: number): void { this.reach(this.keys.zones[0].to)?.knob?.(slot, n); this.keys.touched(); }
  targets(): { group: string; items: [string, string][] }[] {
    const f = this.front;
    return [
      { group: "Instruments", items: [["auto", f ? `L'instrument touché en dernier : ${SHORT[f.vst]}` : "L'instrument touché en dernier"], ["synth", "Synthé de l'app"], ...ALL_VSTS.map((k): [string, string] => [`vst:${k}`, SHORT[k]]).sort((a, b) => a[1].localeCompare(b[1]))] },
      { group: "Rythme et effets", items: [["drum", "Boîte à rythme"], ["sfx", "Sons d'effet (riser, impact, sirène…)"], ["deckfx:A", "Effets du deck A, tant que tu tiens la touche"], ["deckfx:B", "Effets du deck B, tant que tu tiens la touche"], ["sampler", "Pads du sampler"]] },
      { group: "Rien", items: [["off", "Aucun son"]] },
    ];
  }
  snapshot(): Record<string, unknown> { return this.keys.snapshot(); }
  restore(o: Record<string, unknown> | undefined): void { this.keys.restore(o); }
}
export const midiPlay = perEngine((e) => new MidiPlay(e), "djsynth.midikeys.v1");
