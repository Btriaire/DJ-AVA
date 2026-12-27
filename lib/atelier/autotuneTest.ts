import { SCALES, autotune, guessKey, hzToMidi, midiToHz, snapToScale, yinPitch } from "./autotune";

export function autotuneTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string) => {
    if (!ok) fails.push(m);
  };

  const sine = (hz: number, sec: number, sr: number, amp = 0.5): Float32Array => {
    const n = Math.floor(sec * sr);
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      out[i] = amp * Math.sin(2 * Math.PI * hz * i / sr);
    }
    return out;
  };

  const median = (xs: number[]): number => {
    const nz = xs.filter((x) => x !== 0).sort((a, b) => a - b);
    if (nz.length === 0) return 0;
    const mid = Math.floor(nz.length / 2);
    if (nz.length % 2 === 0) return (nz[mid - 1] + nz[mid]) / 2;
    return nz[mid];
  };

  const sr = 22050;

  check(hzToMidi(440) === 69, "hzToMidi(440) !== 69");
  check(Math.abs(midiToHz(60) - 261.63) < 0.01, "midiToHz(60) not close to 261.63");

  check(snapToScale(61, 0, SCALES.major) === 60, "snapToScale(61, 0, major) !== 60");
  check(snapToScale(66, 0, SCALES.major) === 65, "snapToScale(66, 0, major) !== 65");
  check(snapToScale(70, 9, SCALES.minor) === 69, "snapToScale(70, 9, minor) !== 69");
  check(snapToScale(61.4, 0, SCALES.chromatic) === 61, "snapToScale(61.4, 0, chromatic) !== 61");

  const sig220 = sine(220, 1, sr);
  const f0s220 = yinPitch(sig220, sr);
  const voiced220 = f0s220.filter((f) => f > 0);
  check(voiced220.length > 0, "yinPitch on 220Hz sine: no voiced frames");
  if (voiced220.length > 0) {
    const med220 = median(Array.from(voiced220));
    check(Math.abs(med220 - 220) / 220 < 0.01, `yinPitch 220Hz median ${med220} not within 1% of 220`);
  }

  const silence = new Float32Array(sr);
  const f0sSil = yinPitch(silence, sr);
  check(f0sSil.every((f) => f === 0), "yinPitch on silence: not all frames are 0");

  const f0Arr: number[] = [];
  for (let i = 0; i < 5; i++) {
    f0Arr.push(440);
    f0Arr.push(523.25);
    f0Arr.push(659.25);
    f0Arr.push(783.99);
    f0Arr.push(587.33);
  }
  for (let i = 0; i < 4; i++) f0Arr.push(440); // A is the most sung note
  const guess = guessKey(new Float32Array(f0Arr));
  check(guess.root === 9, `guessKey root ${guess.root} !== 9`);
  check(guess.scale === "minor", `guessKey scale ${guess.scale} !== "minor"`);

  const sig450 = sine(450, 1.5, sr);
  const inputCopy = new Float32Array(sig450);
  const out1 = autotune([sig450], sr, { root: 0, scale: "chromatic", speed: 0, amount: 1 });
  check(out1.length === 1 && out1[0].length === sig450.length, "autotune output length mismatch");
  const skip = Math.floor((0.2 * sr) / 256); // in pitch frames (hop 256)
  const f0sOut1 = yinPitch(out1[0], sr);
  const voicedOut1 = f0sOut1.slice(skip, f0sOut1.length - skip).filter((f) => f > 0);
  check(voicedOut1.length > 0, "autotune 450Hz: no voiced frames in middle");
  if (voicedOut1.length > 0) {
    const medOut1 = median(Array.from(voicedOut1));
    check(Math.abs(medOut1 - 440) / 440 < 0.01, `autotune 450Hz median ${medOut1} not within 1% of 440`);
  }

  const out2 = autotune([sig450], sr, { root: 0, scale: "chromatic", speed: 0, amount: 0 });
  const f0sOut2 = yinPitch(out2[0], sr);
  const voicedOut2 = f0sOut2.slice(skip, f0sOut2.length - skip).filter((f) => f > 0);
  check(voicedOut2.length > 0, "autotune amount 0: no voiced frames in middle");
  if (voicedOut2.length > 0) {
    const medOut2 = median(Array.from(voicedOut2));
    check(Math.abs(medOut2 - 450) / 450 < 0.01, `autotune amount 0 median ${medOut2} not within 1% of 450`);
  }

  let mutated = false;
  for (let i = 0; i < sig450.length; i++) {
    if (sig450[i] !== inputCopy[i]) {
      mutated = true;
      break;
    }
  }
  check(!mutated, "input was mutated");

  return fails;
}
