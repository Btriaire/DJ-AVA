// DX7 LAB: the DX7 as a stem module: 2-operator FM voices (the classic patches plus DJ stabs) that play the song's
// chords in rhythm, hold them, double the bass stem, or answer chord pads in the song's key
import type { DJEngine } from "./engine";
import type { Deck } from "./Deck";
import { JamModule, jamChanged, type PadDef } from "./jamModules";
import { monoBass } from "./jamReplay";
import { chordAt, degreeChord, degreeNames, heardShift, onJamTick, songToCtx, voiceLead } from "./stemJam";
import { perEngine } from "./perEngine";
import { Dx7Synth } from "./dx7Engine";
import { ModuleFx } from "./moduleFx";
import { DX7_PATCHES, dx7Patch } from "./dx7Patches";

// the saved ids of the old two-operator voices, now played by the six-operator ones
const LEGACY: Record<string, string> = { stab: "stab", organ90: "organ", ep1: "epiano1", ep2: "epiano2", bells: "bells", marimba: "marimba", clav: "clav", brass: "brass", strings: "strings", sbass: "bass1", slap: "slap", koto: "koto" };
export type StabRhythm = "contretemps" | "house" | "croches" | "deuxquatre" | "charleston";

export const STAB_RHYTHMS: Record<StabRhythm, { label: string; steps: number[] }> = {
  contretemps: { label: "Contretemps", steps: [2, 6, 10, 14] },
  house: { label: "House", steps: [0, 3, 6, 10, 12] },
  croches: { label: "Croches", steps: [0, 2, 4, 6, 8, 10, 12, 14] },
  deuxquatre: { label: "Sur 2 et 4", steps: [4, 12] },
  charleston: { label: "Charleston", steps: [0, 6] },
};

export function rhythmSteps(name: StabRhythm): number[] {
  return STAB_RHYTHMS[name].steps;
}

export type Dx7Mode = "off" | "stabs" | "accords" | "basse";

export class Dx7Lab extends JamModule {
  mode: Dx7Mode = "off";
  patch = "epiano1"; // id in DX7_PATCHES
  rhythm: StabRhythm = "contretemps";
  octave = 0;          // -1..1
  bright = 1;          // 0..2, FM index multiplier (BRILLANCE)
  gate = 0.5;          // 0.1..1, how long a stab lasts, part of a sixteenth * 2
  level = 1;           // 0..1.5 (setLevel applies outGain)
  echo = 0;            // 0..1 (setEcho applies the echo send)
  degree: number | null = null; // a chord pad held
  private voicing: number[] | null = null;
  private outGain: GainNode;
  private space: ModuleFx;
  reverb = 0;      // 0..1 (setReverb)
  private bassCache = new WeakMap<object, [number, number, number, number][]>();
  private synth: Dx7Synth;

  constructor(engine: DJEngine) {
    super(engine, "other");
    this.space = new ModuleFx(engine.ctx, this.bus);
    this.outGain = new GainNode(engine.ctx, { gain: 1 });
    this.outGain.connect(this.space.input);
    this.synth = new Dx7Synth(engine.ctx, this.outGain);
    this.synth.setPatch(dx7Patch(this.patch));
    this.gateModule("dx7");
    onJamTick(engine, (d, from, to) => { if (this.active) this.tick(d, from, to); });
  }

  setLevel(v: number) {
    this.level = Math.max(0, Math.min(1.5, v));
    this.outGain.gain.setTargetAtTime(this.level, this.engine.ctx.currentTime, 0.05);
  }

  setPatch(id: string) {
    this.patch = DX7_PATCHES.some((p) => p.id === id) ? id : "epiano1";
    this.synth.setPatch(dx7Patch(this.patch));
    jamChanged();
  }

  setBright(v: number) {
    this.bright = Math.max(0, Math.min(2, v));
    this.synth.setBright(this.bright);
  }

  restore(o: Record<string, unknown> | undefined): void {
    super.restore(o);
    this.patch = LEGACY[this.patch] ?? (DX7_PATCHES.some((p) => p.id === this.patch) ? this.patch : "epiano1");
    this.synth.setPatch(dx7Patch(this.patch));
    this.synth.setBright(this.bright);
  }

  setReverb(v: number) {
    this.reverb = Math.max(0, Math.min(1, v));
    this.space.setReverb(this.reverb);
  }

  setEcho(v: number) {
    this.echo = Math.max(0, Math.min(1, v));
    this.space.setEcho(this.echo);
  }

  protected routeTarget(deck: Deck) {
    return super.routeTarget(deck) ?? deck.crowdInput();
  }

  protected swapStems(d: Deck): number[] {
    const name = this.mode === "basse" ? "bass" : "other";
    const i = this.stem(d) >= 0 ? d.stemIndex(name) : -1;
    return i >= 0 ? [i] : [];
  }

  status() {
    return this.deck()?.playing ? "ok" : "stopped";
  }

  warning() {
    if (this.stem(this.deck()) < 0) {
      return this.mode === "basse" ? "Doubler la basse demande les stems du morceau." : "Sans stems : les accords restent sur la tonalité du morceau.";
    }
    return null;
  }

  private chord(d: Deck, t: number): number[] {
    const base = this.degree !== null ? degreeChord(d, this.degree, 48, "seventh") : chordAt(d, t, "seventh");
    const c = base.map((n) => n + 12 * this.octave);
    this.voicing = voiceLead(this.voicing, c);
    return this.voicing;
  }

  private play(notes: number[], at: number, dur: number, vel: number) {
    this.synth.play(notes, at, dur, vel);
    this.hit(at);
  }

  private tick(d: Deck, from: number, to: number) {
    if (d !== this.deck()) return;
    this.route(d);
    if (d.bpm <= 0) return;
    const sixteenth = 60 / d.bpm / 4;
    const rate = Math.max(0.25, d.playbackRate);

    if (this.mode === "stabs" || this.degree !== null) {
      for (let k = Math.ceil((from - d.beatGridOffset) / sixteenth); k * sixteenth + d.beatGridOffset < to; k++) {
        const s = d.beatGridOffset + k * sixteenth;
        const step = ((k % 16) + 16) % 16;
        if (rhythmSteps(this.rhythm).includes(step)) {
          this.play(this.chord(d, s + 0.02), songToCtx(d, s), this.gate * 2 * sixteenth / rate, 0.55 + 0.45 * this.dyn(d, s));
        }
      }
    } else if (this.mode === "accords") {
      for (let k = Math.ceil((from - d.beatGridOffset) / (16 * sixteenth)); k * 16 * sixteenth + d.beatGridOffset < to; k++) {
        const b = d.beatGridOffset + k * 16 * sixteenth;
        this.play(this.chord(d, b + 0.02), songToCtx(d, b), 4 * 4 * sixteenth / rate * 0.98, 0.5 + 0.4 * this.dyn(d, b));
      }
    } else if (this.mode === "basse") {
      const notes = this.bassCache.get(d.stemNotes?.bass ?? []) ?? monoBass(d.stemNotes?.bass ?? []);
      if (!this.bassCache.has(d.stemNotes?.bass ?? [])) {
        this.bassCache.set(d.stemNotes?.bass ?? [], notes);
      }
      for (const [s, e, m, v] of notes) {
        if (from <= s && s < to) {
          this.play([m + heardShift(d) + 12 * this.octave], songToCtx(d, s), Math.max(0.08, (e - s) / rate), Math.min(1, 0.4 + 0.6 * v));
        }
      }
    }
  }

  padChord(degree: number, on: boolean) {
    if (on) {
      this.degree = degree;
      if (this.status() === "stopped") {
        const d = this.deck();
        this.route(d);
        this.play(this.chord(d, d.position()), d.ctx.currentTime + 0.005, 0.6, 0.8);
      }
    } else if (this.degree === degree) {
      this.degree = null;
    }
    jamChanged();
  }

  pads(): PadDef[] {
    return [
      ...Array.from({ length: 6 }, (_, i) => ({
        id: `deg${i}`,
        label: degreeNames(this.deck())[i],
        sub: ["I", "II", "III", "IV", "V", "VI"][i],
        mode: "hold" as const,
        run: (on: boolean) => this.padChord(i, on),
      })),
      {
        id: "hit",
        label: "Stab",
        sub: "maintenant",
        mode: "hold" as const,
        run: (on: boolean) => {
          if (on) {
            const d = this.deck();
            this.route(d);
            this.play(this.chord(d, d.position()), d.ctx.currentTime + 0.005, 0.25, 0.9);
          }
        },
      },
    ];
  }
  protected keep(): string[] {
    return ["mode", "patch", "rhythm", "octave", "bright", "gate", "level", "echo", "reverb"];
  }
  protected resetFields(): void {
    this.mode = "off";
    this.setPatch("epiano1");
    this.rhythm = "contretemps";
    this.octave = 0;
    this.setBright(1);
    this.gate = 0.5;
    this.setLevel(1);
    this.setEcho(0);
    this.setReverb(0);
    this.degree = null;
    this.voicing = null;
  }
}

export const dx7Lab = perEngine((engine) => new Dx7Lab(engine), "djsynth.dx7lab.v1", (m) => { m.setLevel(m.level); m.setEcho(m.echo); m.setReverb(m.reverb); });

// runnable check: the stab rhythms and the saved voice ids
export function dx7Test(): void {
  for (const r of Object.values(STAB_RHYTHMS)) if (!r.steps.length || r.steps.some((x) => x < 0 || x > 15)) throw new Error("dx7 rhythm");
  if (rhythmSteps("deuxquatre").join() !== "4,12") throw new Error("dx7 2 and 4");
  for (const id of Object.values(LEGACY)) if (!DX7_PATCHES.some((p) => p.id === id)) throw new Error(`dx7 legacy voice ${id}`);
}
