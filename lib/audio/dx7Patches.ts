// The voices of the DX7 module: patch data for the 6-operator engine (public/dx7-worklet.js).
// They are written for this engine in the manner of the classic DX7 sounds (an electric piano with a bell-like tine, FM brass,
// the slap bass, marimba, tubular bells...), not copied from any Yamaha cartridge.
export type Eg4 = [number, number, number, number];
export interface Dx7Op {
  ratio: number; // frequency ratio to the note; 0.5 is the octave below
  detune: number; // cents
  level: number; // output level 0..99 (0.75 dB a step); on a modulator it is the modulation depth
  vel: number; // velocity sensitivity 0..7
  kscale: number; // dB per octave above middle C taken off this operator (negative = louder up high)
  rscale: number; // rate scaling 0..7: higher notes run their envelope faster
  egR: Eg4; // rates 1..4
  egL: Eg4; // levels 1..4 (4 = where it ends after the key is released)
  fixed?: boolean;
  fixedHz?: number;
}
export interface Dx7Patch {
  id: string;
  name: string; // what the display shows, 10 characters at most, as on the real one
  family: string;
  algorithm: number;
  feedback: number; // 0..7
  volume: number;
  transpose?: number;
  lfo?: { rate: number; pitch: number; amp: number };
  ops: [Dx7Op, Dx7Op, Dx7Op, Dx7Op, Dx7Op, Dx7Op];
}

const op = (ratio: number, level: number, egR: Eg4, egL: Eg4, extra: Partial<Dx7Op> = {}): Dx7Op => ({ ratio, detune: 0, level, vel: 0, kscale: 0, rscale: 0, egR, egL, ...extra });
const mute = (): Dx7Op => op(1, 0, [99, 99, 99, 99], [0, 0, 0, 0]);
const SUSTAIN: Eg4 = [99, 99, 99, 70];
const FULL: Eg4 = [99, 99, 99, 0];

export const DX7_PATCHES: Dx7Patch[] = [
  {
    id: "epiano1", name: "E. Piano 1", family: "Claviers", algorithm: 5, feedback: 6, volume: 0.9,
    ops: [
      op(1, 99, [99, 40, 28, 45], [99, 88, 45, 0], { vel: 2 }),
      op(1, 84, [99, 55, 35, 40], [99, 38, 0, 0], { vel: 5, kscale: 1.5 }),
      op(1, 88, [99, 38, 30, 45], [99, 82, 40, 0], { detune: 3, vel: 2 }),
      op(14, 80, [99, 72, 50, 60], [99, 22, 0, 0], { vel: 6, kscale: 3 }),
      op(1, 80, [99, 36, 30, 45], [99, 80, 38, 0], { detune: -3, vel: 2 }),
      op(1, 70, [99, 58, 40, 50], [99, 32, 0, 0], { vel: 4 }),
    ],
  },
  {
    id: "epiano2", name: "E. Piano 2", family: "Claviers", algorithm: 5, feedback: 4, volume: 0.9,
    ops: [
      op(1, 99, [99, 36, 25, 40], [99, 90, 55, 0], { vel: 3 }),
      op(2, 66, [99, 48, 33, 40], [99, 38, 0, 0], { vel: 5, kscale: 1 }),
      op(1, 86, [99, 34, 26, 40], [99, 84, 50, 0], { detune: 4, vel: 3 }),
      op(7, 58, [99, 62, 45, 55], [99, 28, 0, 0], { vel: 6, kscale: 2 }),
      mute(),
      mute(),
    ],
  },
  {
    id: "brass", name: "Brass 1", family: "Cuivres", algorithm: 22, feedback: 5, volume: 0.8,
    ops: [
      op(1, 99, [62, 40, 99, 45], [99, 92, 80, 0], { vel: 2 }),
      op(1, 78, [58, 35, 99, 45], [99, 80, 70, 0], { vel: 3 }),
      op(1, 94, [64, 40, 99, 45], [99, 90, 80, 0], { detune: 5 }),
      op(1, 94, [64, 40, 99, 45], [99, 90, 80, 0], { detune: -4 }),
      op(1, 90, [62, 40, 99, 45], [99, 88, 78, 0], { detune: 1 }),
      op(1, 82, [60, 38, 99, 50], [99, 78, 72, 0], { vel: 4 }),
    ],
  },
  {
    id: "bass1", name: "Bass 1", family: "Basses", algorithm: 5, feedback: 5, volume: 1,
    ops: [
      op(1, 99, [99, 45, 99, 65], [99, 92, 88, 0], { vel: 1 }),
      op(1, 84, [99, 55, 45, 60], [99, 45, 20, 0], { vel: 4, kscale: 2 }),
      op(0.5, 92, [99, 50, 99, 65], [99, 90, 85, 0]),
      op(1, 40, [99, 80, 60, 60], [99, 10, 0, 0], { vel: 4 }),
      mute(),
      mute(),
    ],
  },
  {
    id: "slap", name: "Slap bass", family: "Basses", algorithm: 5, feedback: 7, volume: 1,
    ops: [
      op(1, 99, [99, 55, 40, 70], [99, 80, 25, 0], { vel: 2 }),
      op(1, 96, [99, 75, 55, 70], [99, 20, 0, 0], { vel: 5 }),
      op(0.5, 85, [99, 50, 40, 70], [99, 78, 30, 0]),
      op(3, 70, [99, 85, 60, 70], [99, 5, 0, 0], { vel: 5 }),
      mute(),
      mute(),
    ],
  },
  {
    id: "marimba", name: "Marimba", family: "Percussions", algorithm: 5, feedback: 0, volume: 1,
    ops: [
      op(1, 99, [99, 50, 38, 60], [99, 50, 0, 0], { vel: 3, rscale: 3 }),
      op(4, 74, [99, 80, 70, 70], [99, 5, 0, 0], { vel: 5 }),
      op(1, 60, [99, 60, 50, 70], [99, 30, 0, 0], { vel: 3 }),
      op(10, 56, [99, 99, 99, 99], [99, 0, 0, 0], { vel: 6 }),
      mute(),
      mute(),
    ],
  },
  {
    id: "bells", name: "Tub bells", family: "Percussions", algorithm: 5, feedback: 0, volume: 0.9,
    ops: [
      op(1, 99, [99, 28, 18, 38], [99, 90, 40, 0], { vel: 2, rscale: 2 }),
      op(3.5, 80, [99, 36, 25, 45], [99, 60, 10, 0], { vel: 4 }),
      op(1.41, 80, [99, 30, 20, 40], [99, 85, 35, 0], { vel: 2 }),
      op(5.9, 70, [99, 40, 30, 50], [99, 45, 0, 0], { vel: 4 }),
      op(2.76, 62, [99, 33, 22, 40], [99, 75, 25, 0]),
      op(1, 56, [99, 45, 30, 50], [99, 40, 0, 0]),
    ],
  },
  {
    id: "clav", name: "Clav", family: "Claviers", algorithm: 5, feedback: 7, volume: 1,
    ops: [
      op(1, 99, [99, 60, 40, 70], [99, 70, 10, 0], { vel: 3 }),
      op(3, 82, [99, 78, 60, 70], [99, 10, 0, 0], { vel: 5 }),
      op(1, 75, [99, 62, 45, 70], [99, 60, 8, 0]),
      op(5, 60, [99, 85, 65, 70], [99, 5, 0, 0], { vel: 6 }),
      mute(),
      mute(),
    ],
  },
  {
    id: "organ", name: "Full organ", family: "Orgues", algorithm: 32, feedback: 4, volume: 0.55,
    ops: [
      op(0.5, 92, SUSTAIN, FULL),
      op(1, 99, SUSTAIN, FULL),
      op(2, 88, SUSTAIN, FULL),
      op(3, 70, SUSTAIN, FULL),
      op(4, 62, SUSTAIN, FULL),
      op(6, 50, SUSTAIN, FULL),
    ],
  },
  {
    id: "strings", name: "Strings 1", family: "Nappes", algorithm: 22, feedback: 4, volume: 0.7,
    lfo: { rate: 5.2, pitch: 6, amp: 0.05 },
    ops: [
      op(1, 96, [32, 40, 99, 38], [99, 95, 92, 0], { detune: -6 }),
      op(1, 64, [34, 40, 99, 40], [99, 80, 70, 0]),
      op(1, 94, [30, 40, 99, 36], [99, 95, 92, 0], { detune: 7 }),
      op(1, 92, [34, 40, 99, 38], [99, 94, 90, 0], { detune: -2 }),
      op(1, 94, [32, 40, 99, 36], [99, 95, 92, 0], { detune: 4 }),
      op(1, 74, [30, 40, 99, 40], [99, 85, 80, 0]),
    ],
  },
  {
    id: "flute", name: "Flute 1", family: "Vents", algorithm: 5, feedback: 3, volume: 0.9,
    lfo: { rate: 5.6, pitch: 8, amp: 0.04 },
    ops: [
      op(1, 99, [44, 60, 99, 50], [99, 94, 90, 0], { vel: 1 }),
      op(1, 58, [48, 55, 99, 50], [99, 70, 62, 0]),
      mute(),
      mute(),
      mute(),
      mute(),
    ],
  },
  {
    id: "koto", name: "Koto", family: "Percussions", algorithm: 5, feedback: 2, volume: 1,
    ops: [
      op(1, 99, [99, 48, 36, 60], [99, 60, 0, 0], { vel: 3, rscale: 2 }),
      op(3, 78, [99, 72, 55, 65], [99, 15, 0, 0], { vel: 5 }),
      op(2, 70, [99, 45, 32, 60], [99, 50, 0, 0]),
      op(5, 55, [99, 70, 50, 60], [99, 10, 0, 0], { vel: 5 }),
      mute(),
      mute(),
    ],
  },
  {
    id: "stab", name: "House stab", family: "Danse", algorithm: 7, feedback: 6, volume: 0.9,
    ops: [
      op(1, 99, [99, 62, 42, 70], [99, 55, 0, 0], { vel: 2 }),
      op(1, 80, [99, 70, 55, 70], [99, 25, 0, 0], { vel: 4 }),
      op(1, 94, [99, 60, 40, 70], [99, 55, 0, 0], { detune: 6 }),
      op(2, 70, [99, 70, 55, 70], [99, 20, 0, 0], { vel: 3 }),
      op(1, 76, [99, 68, 50, 70], [99, 30, 0, 0]),
      op(1, 82, [99, 75, 55, 70], [99, 15, 0, 0], { vel: 4 }),
    ],
  },
];

export function dx7Patch(id: string): Dx7Patch {
  return DX7_PATCHES.find((p) => p.id === id) ?? DX7_PATCHES[0];
}
