import { blend, partsOf, bitcrush, freeze, haas, leveler, reverb, reverseSwell, ringMod, shuffleSlices, stutter, tapeStart, tapeStop, tranceGate } from "./cellFx";
import { breathCut, deEss, doubler, octaveChoir, presence, syllableShuffle, syllableStutter, telephone, vocalChop, warmth, whisper } from "./voiceFx";

function sine(hz: number, sec: number, sr: number, amp: number): Float32Array {
  const n = Math.floor(sec * sr);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    out[i] = amp * Math.sin(2 * Math.PI * hz * i / sr);
  }
  return out;
}

function rms(x: Float32Array, from: number, to: number, rate = 8000): number {
  const start = Math.floor(from * rate);
  const end = Math.floor(to * rate);
  let sum = 0;
  let count = 0;
  for (let i = start; i < end; i++) {
    if (i >= 0 && i < x.length) {
      sum += x[i] * x[i];
      count++;
    }
  }
  return count > 0 ? Math.sqrt(sum / count) : 0;
}

export function cellFxTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => { if (!ok) fails.push(m); };

  const sr = 8000;
  const srHigh = 22050;
  const sec = 1;
  const n = Math.floor(sec * sr);
  const mono = sine(220, sec, sr, 1);
  const stereo = [mono.slice(), mono.slice()];
  const stereoCopy = [mono.slice(), mono.slice()];

  const cases: [string, (c: Float32Array[]) => Float32Array[]][] = [
    ["bitcrush", (c) => bitcrush(c, sr, 4, 2)], ["ringMod", (c) => ringMod(c, sr, 50, 0.5)],
    ["tranceGate", (c) => tranceGate(c, sr, 120, 8, 0.5, 1)], ["stutter", (c) => stutter(c, sr, 0.1, 4)],
    ["tapeStop", (c) => tapeStop(c, sr, 0.5)], ["tapeStart", (c) => tapeStart(c, sr, 0.5)],
    ["shuffleSlices", (c) => shuffleSlices(c, sr, 4, 7)], ["freeze", (c) => freeze(c, sr, 0.5, 60)],
    ["reverb", (c) => reverb(c, sr, 1, 0.5)], ["reverseSwell", (c) => reverseSwell(c, sr, 1, 0.5)],
    ["haas", (c) => haas(c, sr, 15)], ["leveler", (c) => leveler(c, sr, -18, 12)],
    ["deEss", (c) => deEss(c, sr, -30, 10)], ["breathCut", (c) => breathCut(c, sr, -40, -30)],
    ["doubler", (c) => doubler(c, sr, 20, 15, 0.5)], ["telephone", (c) => telephone(c, sr, 0.3)],
    ["whisper", (c) => whisper(c, sr, 0.5, 3)], ["syllableStutter", (c) => syllableStutter(c, sr, [0.2, 0.4], 3)],
    ["syllableShuffle", (c) => syllableShuffle(c, sr, [0.2, 0.4, 0.6], 5)], ["vocalChop", (c) => vocalChop(c, sr, 120, 8, [0, -1, 2, 1])],
    ["octaveChoir", (c) => octaveChoir(c, sr, c, c, 0.5)], ["presence", (c) => presence(c, sr, 6)], ["warmth", (c) => warmth(c, sr, 6)],
  ];

  for (const [name, run] of cases) {
    const out = run(stereo);
    check(out.length === 2, `${name} channel count`);
    check(out[0].length === n && out[1].length === n, `${name} length`);
    let mutated = false;
    for (let c = 0; c < 2; c++) {
      for (let j = 0; j < n; j++) {
        if (stereo[c][j] !== stereoCopy[c][j]) { mutated = true; break; }
      }
    }
    check(!mutated, `${name} mutation`);
  }

  const bcOut = bitcrush([mono.slice()], sr, 1, 2);
  const vals = new Set<number>();
  for (let i = 0; i < bcOut[0].length; i++) vals.add(bcOut[0][i]);
  check(vals.size <= 3, "bitcrush 1 bit distinct values");

  const tgOut = tranceGate([mono.slice()], sr, 120, 4, 0.5, 1);
  const rmsOff = rms(tgOut[0], 0.35, 0.45);
  const rmsOn = rms(tgOut[0], 0.1, 0.2);
  check(rmsOff < 0.05 && rmsOn > 0.3, "tranceGate depth duty");

  const tsOut = tapeStop([mono.slice()], sr, 0.5);
  const lastStart = Math.floor(0.9 * n);
  let lastSum = 0;
  for (let i = lastStart; i < n; i++) lastSum += tsOut[0][i] * tsOut[0][i];
  const lastRms = Math.sqrt(lastSum / (n - lastStart));
  let firstIdentical = true;
  const firstEnd = Math.floor(0.4 * n);
  for (let i = 0; i < firstEnd; i++) {
    if (tsOut[0][i] !== mono[i]) { firstIdentical = false; break; }
  }
  check(lastRms < 0.12 && rms(tsOut[0], 0.98, 1) < 0.02 && firstIdentical, "tapeStop behavior");

  const stOut = stutter([mono.slice()], sr, 0.1, 3);
  let maxDiff = 0;
  const s1Start = Math.floor(0.12 * sr);
  const s1End = Math.floor(0.18 * sr);
  const s2Start = Math.floor(0.02 * sr);
  for (let i = s1Start; i < s1End; i++) {
    const d = Math.abs(stOut[0][i] - stOut[0][i - (s1Start - s2Start)]);
    if (d > maxDiff) maxDiff = d;
  }
  check(maxDiff < 0.05, "stutter repeat");

  const imp = new Float32Array(n);
  imp[0] = 1;
  const rvOut = reverb([imp], sr, 1, 0.5);
  const rvRms = rms(rvOut[0], 0.2, 0.4);
  check(rvRms > 1e-4, "reverb tail");

  const lowSine = sine(220, sec, sr, 0.01);
  const lvOut = leveler([lowSine.slice()], sr, -18, 12);
  const inRms = rms(lowSine, 0.5, 1);
  const outRms = rms(lvOut[0], 0.5, 1);
  check(outRms >= 3 * inRms, "leveler gain");

  const deSineHigh = sine(7000, sec, srHigh, 0.5);
  const deOutHigh = deEss([deSineHigh.slice()], srHigh, -30, 10);
  const deInRmsHigh = rms(deSineHigh, 0, 1, srHigh);
  const deOutRmsHigh = rms(deOutHigh[0], 0, 1, srHigh);
  check(deOutRmsHigh < deInRmsHigh * 0.8, "deEss high freq");

  const deSineLow = sine(200, sec, srHigh, 0.5);
  const deOutLow = deEss([deSineLow.slice()], srHigh, -30, 10);
  const deInRmsLow = rms(deSineLow, 0, 1, srHigh);
  const deOutRmsLow = rms(deOutLow[0], 0, 1, srHigh);
  check(Math.abs(deOutRmsLow - deInRmsLow) < deInRmsLow * 0.1, "deEss low freq");

  const bcSine1 = sine(220, 0.5, sr, 0.5);
  const bcSine2 = sine(220, 0.5, sr, 0.003);
  const bcSig = new Float32Array(n);
  bcSig.set(bcSine1, 0);
  bcSig.set(bcSine2, Math.floor(0.5 * sr));
  const bcOut2 = breathCut([bcSig.slice()], sr, -40, -30);
  const bcInRms2 = rms(bcSig, 0.5, 1);
  const bcOutRms2 = rms(bcOut2[0], 0.5, 1);
  const bcInRms1 = rms(bcSig, 0, 0.5);
  const bcOutRms1 = rms(bcOut2[0], 0, 0.5);
  check(bcOutRms2 < 0.6 * bcInRms2 && Math.abs(bcOutRms1 - bcInRms1) < bcInRms1 * 0.05, "breathCut");

  const telSine = sine(60, sec, srHigh, 0.5);
  const telOut = telephone([telSine.slice()], srHigh, 0.3);
  const telInRms = rms(telSine, 0, 1, srHigh);
  const telOutRms = rms(telOut[0], 0, 1, srHigh);
  check(telOutRms < 0.5 * telInRms, "telephone low cut");

  const ssSine = sine(220, sec, sr, 1);
  const ssOut = syllableStutter([ssSine.slice()], sr, [0.2, 0.3], 3);
  let ssMaxDiff = 0;
  const ss1Start = Math.floor(0.31 * sr);
  const ss1End = Math.floor(0.39 * sr);
  const ss2Start = Math.floor(0.21 * sr);
  for (let i = ss1Start; i < ss1End; i++) {
    const d = Math.abs(ssOut[0][i] - ssOut[0][i - (ss1Start - ss2Start)]);
    if (d > ssMaxDiff) ssMaxDiff = d;
  }
  check(ssMaxDiff < 0.05, "syllableStutter repeat");

  const vcOut = vocalChop([mono.slice()], sr, 120, 8, [-1]);
  const vcRms = rms(vcOut[0], 0, 1);
  check(vcRms < 1e-4, "vocalChop mute");

  const shOut1 = shuffleSlices([mono.slice()], sr, 4, 7);
  const shOut2 = shuffleSlices([mono.slice()], sr, 4, 7);
  let shIdentical = true;
  for (let i = 0; i < n; i++) {
    if (shOut1[0][i] !== shOut2[0][i]) { shIdentical = false; break; }
  }
  check(shIdentical, "shuffleSlices deterministic");

  const whOut1 = whisper([mono.slice()], sr, 0.5, 3);
  const whOut2 = whisper([mono.slice()], sr, 0.5, 3);
  let whIdentical = true;
  for (let i = 0; i < n; i++) {
    if (whOut1[0][i] !== whOut2[0][i]) { whIdentical = false; break; }
  }
  check(whIdentical, "whisper deterministic");

  const bd = blend([new Float32Array([1, 1, 1])], [new Float32Array([0, 0])], 0.25);
  check(Math.abs(bd[0][0] - 0.75) < 1e-6 && Math.abs(bd[0][2] - 0.75) < 1e-6 && bd[0].length === 3, "blend mixes dry and wet, a short wet is silence");
  check(blend([new Float32Array([0.5])], [new Float32Array([1])], 3)[0][0] === 1, "blend amount is clamped");
  const pp = partsOf([0.1, 0.5, 0.9, 1.4], 2);
  check(pp.length === 4 && pp[0].a === 0.1 && pp[0].b === 0.5 && pp[3].b === 2, "parts follow the onsets, the last runs to the end");
  const dense = partsOf(Array.from({ length: 40 }, (_, i) => i * 0.15), 6, 8);
  check(dense.length === 8 && dense[7].a > 4.5 && dense[1].a > 0.5, "many onsets: the parts spread over the whole sound");
  const eq = partsOf([0.3], 2, 8);
  check(eq.length === 8 && eq[0].a === 0 && Math.abs(eq[7].b - 2) < 1e-9, "too few onsets give equal parts");
  check(partsOf([], 0).length === 0, "no sound, no parts");
  return fails;
}
