import { SampledInstrument } from "./sampledInstrument";

// An orchestra in place of the bass: double basses play the line, cellos double it an octave up, strings add an open fifth and octave on long notes,
// horns hold the long ones. Every voice follows the one bass note, so it stays in key with the song and with itself.
const SECTIONS = [
  { id: "contrabass", label: "contrebasses", shift: 0, lo: 28, gain: 0.95, vel: 0.95, minLen: 0 },
  { id: "cello", label: "violoncelles", shift: 12, lo: 36, gain: 0.6, vel: 0.6, minLen: 0 },
  { id: "string_ensemble_1", label: "cordes", shift: 19, lo: 36, gain: 0.45, vel: 0.4, minLen: 0.45 },
  { id: "french_horn", label: "cors", shift: 12, lo: 41, gain: 0.5, vel: 0.45, minLen: 0.9 },
] as const;

export class BassOrchestra {
  readonly out: GainNode;
  private parts: { sec: (typeof SECTIONS)[number]; inst: SampledInstrument }[];

  constructor(ctx: BaseAudioContext) {
    this.out = new GainNode(ctx, { gain: 1 });
    this.parts = SECTIONS.map((sec) => {
      const inst = new SampledInstrument(ctx);
      inst.out.gain.value = sec.gain;
      inst.out.connect(this.out);
      return { sec, inst };
    });
  }

  async load(): Promise<void> {
    await Promise.all(this.parts.map((p) => p.inst.load(p.sec.id)));
  }

  ready(): boolean {
    return this.parts.some((p) => p.inst.ready());
  }

  status(): string {
    const ok = this.parts.filter((p) => p.inst.ready()).length;
    if (ok === this.parts.length) return "Orchestre prêt : contrebasses, violoncelles, cordes et cors";
    if (this.parts.some((p) => p.inst.failed) && ok === 0) return "Orchestre indisponible (réseau ?) : la basse synthé joue à sa place";
    const missing = this.parts.filter((p) => !p.inst.ready()).map((p) => p.sec.label).join(", ");
    return `Chargement de l'orchestre : ${missing}`;
  }

  setSustain(hold: number, releaseExtra: number): void {
    for (const p of this.parts) { p.inst.hold = hold; p.inst.releaseExtra = releaseExtra; }
  }

  setVibrato(rate: number, depth: number): void {
    for (const p of this.parts) { p.inst.vibRate = rate; p.inst.vibDepth = depth; }
  }

  // one bass note (midi, in the low register) played by the whole section list
  note(midi: number, at: number, len: number, vel: number): void {
    for (const { sec, inst } of this.parts) {
      if (!inst.ready() || len < sec.minLen) continue;
      let m = midi + sec.shift;
      while (m < sec.lo) m += 12; // below its range a section plays the octave above
      inst.note(m, at, len, Math.min(1, vel * sec.vel), len > 0.35 ? "pad" : "pluck");
    }
  }
}
