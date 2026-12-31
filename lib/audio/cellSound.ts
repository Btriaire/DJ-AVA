// A cell saved from a stem (Stem Sample Pad, Atelier) becomes a sound for the keys: a loop keeps its length, a note is played on the note it is.
import { readSoundWav, listSoundMetas } from "../soundBankStore";
import type { SoundMeta } from "../soundBank";
import { heardPitch, turn, type Sound } from "./vstCuts";
import { level } from "./vstMorph";

export function soundOfCell(m: SoundMeta, l: Float32Array, r: Float32Array, rate: number): Sound {
  const L = new Float32Array(l);
  const R = new Float32Array(r);
  const drums = m.stem === "drums";
  let root: number;
  let loop: boolean;
  let hold: ReturnType<typeof turn> | undefined;
  let from: number | undefined;
  let to: number | undefined;
  let xf: number | undefined;
  let beats: number | undefined;
  let bpm: number | undefined;

  if (m.kind === "loop" && m.bars > 0 && m.bpm > 0) {
    root = 60;
    loop = true;
    from = 0;
    to = Math.min(L.length, Math.round((m.bars * 240 / m.bpm) * rate));
    xf = 0;
    beats = m.bars * 4;
    bpm = m.bpm;
  } else {
    loop = false;
    if (drums) {
      root = 60;
    } else {
      const n = Math.min(L.length, R.length);
      const mono = new Float32Array(n);
      for (let i = 0; i < n; i++) mono[i] = (L[i] + R[i]) * 0.5;
      root = heardPitch(mono, rate) ?? 60;
    }
    hold = drums ? null : L.length / rate > 0.35 ? turn(L, R, rate, 0.9) : null;
  }

  level([L, R], 0.2);

  const s: Sound = { l: L, r: R, rate, root, name: m.name, loop };
  if (hold !== undefined) s.hold = hold;
  if (from !== undefined) s.from = from;
  if (to !== undefined) s.to = to;
  if (xf !== undefined) s.xf = xf;
  if (beats !== undefined) s.beats = beats;
  if (bpm !== undefined) s.bpm = bpm;
  return s;
}

export async function openCell(id: string): Promise<Sound | null> {
  const metas = await listSoundMetas();
  const m = metas.find((x) => x.id === id);
  if (!m) return null;

  const wav = await readSoundWav(id);
  if (!wav) return null;

  let buf: AudioBuffer;
  try {
    const ctx = new OfflineAudioContext(2, 1, 44100);
    buf = await ctx.decodeAudioData(wav);
  } catch {
    return null;
  }

  const n = buf.numberOfChannels;
  if (n < 1) return null;
  const l = buf.getChannelData(0);
  const r = buf.getChannelData(Math.min(1, n - 1));
  return soundOfCell(m, l, r, buf.sampleRate);
}

export const songOfCell = (m: Pick<SoundMeta, "name" | "song">): string => {
  if (m.song) return m.song;
  const i = m.name.indexOf(" · ");
  return i >= 0 ? m.name.slice(0, i) : "";
};

export function selfTest(): void {
  const cell = (id: string, kind: SoundMeta["kind"], stem: string, bars: number, bpm: number): SoundMeta => ({ id, name: id, kind, stem, bars, bpm, seconds: 1, createdAt: 0, tags: [], sampleRate: 44100, channels: 2, keepPitch: true });
  const rate = 44100;

  // loop: 2 bars @ 120 BPM
  const nLoop = 200000;
  const ll = new Float32Array(nLoop).fill(0.1);
  const lr = new Float32Array(nLoop).fill(0.1);
  const loopMeta = cell("loop", "loop", "other", 2, 120);
  const ls = soundOfCell(loopMeta, ll, lr, rate);
  if (ls.to !== 176400 || ls.beats !== 8) throw new Error("loop cell");

  // other: sawtooth MIDI 57, 0.8 s
  const note = 57;
  const f = 440 * Math.pow(2, (note - 69) / 12);
  const nSaw = Math.round(0.8 * rate);
  const saw = new Float32Array(nSaw);
  for (let i = 0; i < nSaw; i++) {
    saw[i] = 2 * ((i * f / rate) % 1) - 1;
  }
  const sawR = new Float32Array(saw);
  const otherMeta = cell("other", "shot", "other", 0, 0);
  const os = soundOfCell(otherMeta, saw, sawR, rate);
  if (Math.abs(os.root - 57) >= 0.1) throw new Error("other root");

  // drums
  const dl = new Float32Array(1000).fill(0.1);
  const dr = new Float32Array(1000).fill(0.1);
  const drumMeta = cell("drums", "shot", "drums", 0, 0);
  const ds = soundOfCell(drumMeta, dl, dr, rate);
  if (ds.root !== 60 || ds.hold !== null) throw new Error("drums cell");

  // song name
  if (songOfCell({ name: "Titre · Basse 1" }) !== "Titre") throw new Error("song cell");

  // input arrays must stay untouched
  const il = Float32Array.from([0.1, -0.2, 0.3, -0.4]);
  const ir = Float32Array.from([-0.1, 0.2, -0.3, 0.4]);
  const bl = new Float32Array(il);
  const br = new Float32Array(ir);
  const inm = cell("input", "shot", "other", 0, 0);
  soundOfCell(inm, il, ir, rate);
  for (let i = 0; i < il.length; i++) {
    if (il[i] !== bl[i] || ir[i] !== br[i]) throw new Error("input mutated");
  }
}
