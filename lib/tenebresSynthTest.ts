import { seededRand, thunderSamples } from "./tenebresSynth";
import { THUNDERS } from "./tenebresBank";

type Kind = "crack" | "rumble" | "roll" | "distant" | "boom";
type ThunderEntry = { id: Kind; seconds: number; variants: number };

export function tenebresSynthTest(): string[] {
  const fails: string[] = [];
  const check = (ok: boolean, m: string): void => {
    if (!ok) fails.push(m);
  };

  function rms(a: Float32Array, from: number, to: number): number {
    const start = Math.max(0, Math.floor(from));
    const end = Math.min(a.length, Math.floor(to));
    if (end <= start) return 0;
    let sum = 0;
    for (let i = start; i < end; i++) {
      const value = a[i] ?? 0;
      sum += value * value;
    }
    return Math.sqrt(sum / (end - start));
  }

  function peak(a: Float32Array): number {
    let result = 0;
    for (let i = 0; i < a.length; i++) {
      const value = Math.abs(a[i] ?? 0);
      if (value > result) result = value;
    }
    return result;
  }

  const details1: string[] = [];
  const genRange = seededRand(1);
  for (let i = 0; i < 1000; i++) {
    const value = genRange();
    if (!(value >= 0 && value < 1)) {
      details1.push("valeur hors [0,1) a l'index " + i);
      break;
    }
  }

  const genSameA = seededRand(1);
  const genSameB = seededRand(1);
  let sameSequence = true;
  for (let i = 0; i < 10; i++) {
    if (genSameA() !== genSameB()) {
      sameSequence = false;
      break;
    }
  }
  if (!sameSequence) details1.push("meme graine ne donne pas la meme suite");

  const genDiffA = seededRand(1);
  const genDiffB = seededRand(2);
  let differentSequence = false;
  for (let i = 0; i < 10; i++) {
    if (genDiffA() !== genDiffB()) {
      differentSequence = true;
      break;
    }
  }
  if (!differentSequence) details1.push("graines 1 et 2 donnent des suites identiques");

  check(details1.length === 0, "Verification 1: " + details1.join("; "));

  const kinds = (THUNDERS as unknown as ThunderEntry[]).map((entry) => ({
    kind: entry.id,
    seconds: entry.seconds,
    variants: entry.variants
  }));

  const details2: string[] = [];
  for (const item of kinds) {
    const samples = thunderSamples(item.kind, 0, 8000);
    const expected = Math.round(item.seconds * 8000);
    if (samples.length !== expected) {
      details2.push(item.kind + ": longueur " + samples.length + " au lieu de " + expected);
    }
  }
  check(details2.length === 0, "Verification 2: " + details2.join("; "));

  const details3: string[] = [];
  for (const item of kinds) {
    for (let variant = 0; variant < item.variants; variant++) {
      const samples = thunderSamples(item.kind, variant, 8000);
      let allFinite = true;
      for (let i = 0; i < samples.length; i++) {
        if (!Number.isFinite(samples[i] ?? Number.NaN)) {
          allFinite = false;
          break;
        }
      }
      if (!allFinite) {
        details3.push(item.kind + " variant " + variant + ": echantillon non fini");
      }

      const samplePeak = peak(samples);
      if (!(samplePeak >= 0.94 && samplePeak <= 0.96)) {
        details3.push(item.kind + " variant " + variant + ": pic " + samplePeak + " hors [0.94,0.96]");
      }

      const lastValue = samples.length > 0 ? Math.abs(samples[samples.length - 1] ?? 0) : 0;
      if (!(lastValue < 0.01)) {
        details3.push(item.kind + " variant " + variant + ": dernier echantillon " + lastValue + " >= 0.01");
      }
    }
  }
  check(details3.length === 0, "Verification 3: " + details3.join("; "));

  const detA = thunderSamples("rumble", 1, 8000);
  const detB = thunderSamples("rumble", 1, 8000);
  let detSame = detA.length === detB.length;
  if (detSame) {
    for (let i = 0; i < detA.length; i++) {
      if (detA[i] !== detB[i]) {
        detSame = false;
        break;
      }
    }
  }
  check(detSame, "Verification 4: thunderSamples rumble variant 1 n'est pas deterministe");

  const details5: string[] = [];
  for (const item of kinds) {
    const a = thunderSamples(item.kind, 0, 8000);
    const b = thunderSamples(item.kind, 1, 8000);
    let differ = a.length !== b.length;
    if (!differ) {
      for (let i = 0; i < a.length; i++) {
        if (a[i] !== b[i]) {
          differ = true;
          break;
        }
      }
    }
    if (!differ) {
      details5.push(item.kind + ": variantes 0 et 1 identiques");
    }
  }
  check(details5.length === 0, "Verification 5: " + details5.join("; "));

  const crack = thunderSamples("crack", 0, 8000);
  const crackHead = rms(crack, 0, 800);
  const crackTailStart = Math.floor(crack.length * 0.7);
  const crackTail = rms(crack, crackTailStart, crack.length);

  const boom = thunderSamples("boom", 0, 8000);
  const boomFirst = rms(boom, 0, 8000);
  const boomLast = rms(boom, Math.max(0, boom.length - 8000), boom.length);

  const details6: string[] = [];
  if (!(crackHead > 4 * crackTail)) {
    details6.push("crack: rms debut " + crackHead + " pas > 4 fois rms fin " + crackTail);
  }
  if (!(boomFirst > 3 * boomLast)) {
    details6.push("boom: rms debut " + boomFirst + " pas > 3 fois rms fin " + boomLast);
  }
  check(details6.length === 0, "Verification 6: " + details6.join("; "));

  const details7: string[] = [];
  if (thunderSamples("crack", 0, 0).length !== 0) {
    details7.push("sampleRate 0 ne donne pas une longueur nulle");
  }
  if (thunderSamples("crack", 0, Number.NaN).length !== 0) {
    details7.push("sampleRate NaN ne donne pas une longueur nulle");
  }
  const nanVariantExpected = Math.round(1.2 * 8000);
  if (thunderSamples("crack", Number.NaN, 8000).length !== nanVariantExpected) {
    details7.push("variant NaN ne donne pas la longueur attendue " + nanVariantExpected);
  }
  check(details7.length === 0, "Verification 7: " + details7.join("; "));

  const sr = 8000;
  function highShare(x: Float32Array): number {
    const alpha = 1 - Math.exp(-2 * Math.PI * 150 / sr);
    let y = 0;
    let low = 0;
    let high = 0;
    for (let i = 0; i < x.length; i++) {
      const v = x[i];
      y += alpha * (v - y);
      low += y * y;
      const h = v - y;
      high += h * h;
    }
    const denom = low + high;
    return denom === 0 ? 0 : high / denom;
  }
  for (const t of THUNDERS) {
    for (let variant = 0; variant < t.variants; variant++) {
      const x = thunderSamples(t.id, variant, sr);
      const ratio = highShare(x);
      check(ratio >= 0.2, `Tonnerre ${t.id} variant ${variant} : trop grave pour etre audible (${(ratio * 100).toFixed(1)} % au-dessus de 150 Hz, il en faut 20 %)`);
    }
  }

  return fails;
}
