import type { Channels } from "./stemEdit";
import { onePoleHP, onePoleLP, rng } from "./cellFx";

export function deEss(ch: Channels, sr: number, thresholdDb: number, reductionDb: number): Channels {
  const n = ch[0].length;
  const out: Channels = ch.map(() => new Float32Array(n));
  const threshold = Math.pow(10, thresholdDb / 20);
  const maxReduction = Math.pow(10, -reductionDb / 20);
  const attack = 1e-3;
  const release = 60e-3;
  const aAtk = 1 - Math.exp(-1 / (sr * attack));
  const aRel = 1 - Math.exp(-1 / (sr * release));

  const lo: Channels = ch.map((x) => onePoleLP(x, sr, 5500));
  const hi: Channels = ch.map((x, i) => {
    const l = lo[i];
    const h = new Float32Array(n);
    for (let j = 0; j < n; j++) h[j] = x[j] - l[j];
    return h;
  });

  let env = 0;
  for (let i = 0; i < n; i++) {
    let maxAbs = 0;
    for (let c = 0; c < ch.length; c++) {
      const v = Math.abs(hi[c][i]);
      if (v > maxAbs) maxAbs = v;
    }
    const a = maxAbs > env ? aAtk : aRel;
    env += a * (maxAbs - env);

    let g = 1;
    if (env > threshold) {
      const excess = env / threshold;
      g = 1 / excess;
      if (g < maxReduction) g = maxReduction;
    }

    for (let c = 0; c < ch.length; c++) {
      out[c][i] = lo[c][i] + hi[c][i] * g;
    }
  }
  return out;
}

export function breathCut(ch: Channels, sr: number, thresholdDb: number, floorDb: number): Channels {
  const n = ch[0].length;
  const out: Channels = ch.map(() => new Float32Array(n));
  const frameSize = Math.floor(0.01 * sr);
  const holdFrames = Math.max(1, Math.round(0.04 * sr / frameSize));
  const smoothCoeff = 1 - Math.exp(-1 / (sr * 0.005));
  const threshold = Math.pow(10, thresholdDb / 20);
  const floorGain = Math.pow(10, floorDb / 20);

  const frames = Math.ceil(n / frameSize);
  const frameGains = new Float32Array(frames);
  let holdCounter = 0;

  for (let f = 0; f < frames; f++) {
    const start = f * frameSize;
    const end = Math.min(start + frameSize, n);
    let sumSq = 0;
    for (let c = 0; c < ch.length; c++) {
      for (let i = start; i < end; i++) {
        sumSq += ch[c][i] * ch[c][i];
      }
    }
    const rms = Math.sqrt(sumSq / ((end - start) * ch.length));
    let gain = 1;
    if (rms < threshold) {
      holdCounter = holdFrames;
    }
    if (holdCounter > 0) {
      holdCounter--;
      gain = floorGain;
    }
    frameGains[f] = gain;
  }

  for (let c = 0; c < ch.length; c++) {
    const x = ch[c];
    const o = out[c];
    let g = 1;
    for (let i = 0; i < n; i++) {
      const f = Math.min(Math.floor(i / frameSize), frames - 1);
      g += smoothCoeff * (frameGains[f] - g);
      o[i] = x[i] * g;
    }
  }
  return out;
}

export function doubler(ch: Channels, sr: number, ms: number, cents: number, mix: number): Channels {
  const n = ch[0].length;
  const out: Channels = ch.map(() => new Float32Array(n));
  const depth = (cents / 100) * 1.2;
  const baseDelay = ms;
  const freq = 0.7;

  for (let c = 0; c < ch.length; c++) {
    const x = ch[c];
    const o = out[c];
    const sign = c === 0 ? 1 : -1;

    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const mod = depth * Math.sin(2 * Math.PI * freq * t) * sign;
      const dMs = baseDelay + mod;
      const dSamples = dMs * sr / 1000;

      let delayed = 0;
      if (dSamples >= 0) {
        const idx = i - dSamples;
        if (idx >= 0) {
          const i0 = Math.floor(idx);
          const frac = idx - i0;
          const i1 = i0 + 1;
          if (i1 < n) {
            delayed = x[i0] * (1 - frac) + x[i1] * frac;
          } else {
            delayed = x[i0];
          }
        }
      }

      o[i] = x[i] * (1 - mix * 0.5) + delayed * mix;
    }
  }
  return out;
}

export function telephone(ch: Channels, sr: number, drive: number): Channels {
  const n = ch[0].length;
  const out: Channels = ch.map(() => new Float32Array(n));
  const clipNorm = Math.tanh(1 + drive * 8);

  for (let c = 0; c < ch.length; c++) {
    const x = ch[c];
    const o = out[c];
    let buf = new Float32Array(n);
    for (let i = 0; i < n; i++) buf[i] = x[i];
    buf = onePoleHP(buf, sr, 300);
    buf = onePoleHP(buf, sr, 300);
    buf = onePoleLP(buf, sr, 3400);
    buf = onePoleLP(buf, sr, 3400);

    for (let i = 0; i < n; i++) {
      o[i] = Math.tanh(buf[i] * (1 + drive * 8)) / clipNorm;
    }
  }
  return out;
}

export function whisper(ch: Channels, sr: number, mix: number, seed: number): Channels {
  const n = ch[0].length;
  const out: Channels = ch.map(() => new Float32Array(n));
  const attack = 3e-3;
  const release = 40e-3;
  const aAtk = 1 - Math.exp(-1 / (sr * attack));
  const aRel = 1 - Math.exp(-1 / (sr * release));

  let env = 0;
  const envs = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let c = 0; c < ch.length; c++) sum += Math.abs(ch[c][i]);
    const mono = sum / ch.length;
    const a = mono > env ? aAtk : aRel;
    env += a * (mono - env);
    envs[i] = env;
  }

  const rand = rng(seed);
  let noise = new Float32Array(n);
  for (let i = 0; i < n; i++) noise[i] = rand() * 2 - 1;
  noise = onePoleHP(noise, sr, 1800);
  noise = onePoleHP(noise, sr, 1800);

  let noiseSumSq = 0;
  let inputSumSq = 0;
  for (let i = 0; i < n; i++) {
    noiseSumSq += noise[i] * noise[i];
    for (let c = 0; c < ch.length; c++) {
      inputSumSq += ch[c][i] * ch[c][i];
    }
  }
  const noiseRms = Math.sqrt(noiseSumSq / n);
  const inputRms = Math.sqrt(inputSumSq / (n * ch.length));
  const scale = noiseRms > 0 ? inputRms / noiseRms : 0;

  for (let c = 0; c < ch.length; c++) {
    const x = ch[c];
    const o = out[c];
    for (let i = 0; i < n; i++) {
      const shapedNoise = noise[i] * scale * envs[i];
      o[i] = x[i] * (1 - mix) + shapedNoise * mix;
    }
  }
  return out;
}

export function syllableStutter(ch: Channels, sr: number, onsets: number[], repeats: number): Channels {
  const n = ch[0].length;
  const out: Channels = ch.map(() => new Float32Array(n));
  if (onsets.length === 0) {
    for (let c = 0; c < ch.length; c++) out[c].set(ch[c]);
    return out;
  }

  const fadeSamples = Math.floor(0.003 * sr);
  const startSample = Math.floor(onsets[0] * sr);
  const endSample = onsets.length > 1 ? Math.floor(onsets[1] * sr) : n;
  const syllableLen = endSample - startSample;

  if (startSample >= n) {
    for (let c = 0; c < ch.length; c++) out[c].set(ch[c]);
    return out;
  }

  for (let c = 0; c < ch.length; c++) {
    const x = ch[c];
    const o = out[c];

    for (let i = 0; i < Math.min(startSample, n); i++) {
      o[i] = x[i];
    }

    let writeIdx = startSample;
    for (let r = 0; r < repeats; r++) {
      for (let j = 0; j < syllableLen; j++) {
        if (writeIdx >= n) break;
        let val = x[startSample + j];
        if (j < fadeSamples) val *= j / fadeSamples;
        if (j >= syllableLen - fadeSamples) val *= (syllableLen - j) / fadeSamples;
        o[writeIdx] = val;
        writeIdx++;
      }
    }

    const continueFrom = endSample;
    for (let i = continueFrom; i < n; i++) {
      if (i >= writeIdx) {
        o[i] = x[i];
      }
    }
  }
  return out;
}

export function syllableShuffle(ch: Channels, sr: number, onsets: number[], seed: number): Channels {
  const n = ch[0].length;
  const out: Channels = ch.map(() => new Float32Array(n));
  if (onsets.length === 0) {
    for (let c = 0; c < ch.length; c++) out[c].set(ch[c]);
    return out;
  }

  const fadeSamples = Math.floor(0.003 * sr);
  const segments: { start: number; end: number }[] = [];
  const preStart = Math.floor(onsets[0] * sr);
  segments.push({ start: 0, end: preStart });

  for (let i = 0; i < onsets.length - 1; i++) {
    const s = Math.floor(onsets[i] * sr);
    const e = Math.floor(onsets[i + 1] * sr);
    segments.push({ start: s, end: e });
  }
  const lastStart = Math.floor(onsets[onsets.length - 1] * sr);
  segments.push({ start: lastStart, end: n });

  const shufflable = segments.slice(1);
  const rand = rng(seed);
  for (let i = shufflable.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = shufflable[i];
    shufflable[i] = shufflable[j];
    shufflable[j] = tmp;
  }

  const orderedSegments = [segments[0], ...shufflable];

  for (let c = 0; c < ch.length; c++) {
    const x = ch[c];
    const o = out[c];
    let writeIdx = 0;
    for (const seg of orderedSegments) {
      const len = seg.end - seg.start;
      for (let j = 0; j < len; j++) {
        if (writeIdx >= n) break;
        let val = x[seg.start + j];
        if (j < fadeSamples) val *= j / fadeSamples;
        if (j >= len - fadeSamples) val *= (len - j) / fadeSamples;
        o[writeIdx] = val;
        writeIdx++;
      }
    }
  }
  return out;
}

export function vocalChop(ch: Channels, sr: number, bpm: number, division: number, pattern: number[]): Channels {
  const n = ch[0].length;
  const out: Channels = ch.map(() => new Float32Array(n));
  const stepDur = (60 / bpm) * (4 / division);
  const stepSamples = Math.floor(stepDur * sr);
  const fadeSamples = Math.floor(0.002 * sr);

  for (let c = 0; c < ch.length; c++) {
    const x = ch[c];
    const o = out[c];
    for (let i = 0; i < n; i++) {
      const stepIdx = Math.floor(i / stepSamples);
      const patternIdx = pattern[stepIdx % pattern.length];
      if (patternIdx === -1) {
        o[i] = 0;
      } else {
        const stepStart = stepIdx * stepSamples;
        const posInStep = i - stepStart;
        let val = x[patternIdx * stepSamples + posInStep];
        if (posInStep < fadeSamples) val *= posInStep / fadeSamples;
        if (posInStep >= stepSamples - fadeSamples) val *= (stepSamples - posInStep) / fadeSamples;
        o[i] = val;
      }
    }
  }
  return out;
}

export function octaveChoir(ch: Channels, sr: number, up: Channels, down: Channels, mix: number): Channels {
  const n = ch[0].length;
  const out: Channels = ch.map(() => new Float32Array(n));
  let peak = 0;
  for (let c = 0; c < ch.length; c++) {
    const x = ch[c];
    const u = up[c];
    const d = down[c];
    const o = out[c];
    for (let i = 0; i < n; i++) {
      const val = x[i] + (u[i] + d[i]) * mix * 0.5;
      o[i] = val;
      const absVal = Math.abs(val);
      if (absVal > peak) peak = absVal;
    }
  }
  if (peak > 1) {
    for (let c = 0; c < ch.length; c++) {
      const o = out[c];
      for (let i = 0; i < n; i++) {
        o[i] = Math.tanh(o[i]);
      }
    }
  }
  return out;
}

export function presence(ch: Channels, sr: number, db: number): Channels {
  const n = ch[0].length;
  const out: Channels = ch.map(() => new Float32Array(n));
  const gain = Math.pow(10, db / 20) - 1;
  for (let c = 0; c < ch.length; c++) {
    const x = ch[c];
    const o = out[c];
    const hp = onePoleHP(x, sr, 2500);
    for (let i = 0; i < n; i++) {
      o[i] = x[i] + hp[i] * gain;
    }
  }
  return out;
}

export function warmth(ch: Channels, sr: number, db: number): Channels {
  const n = ch[0].length;
  const out: Channels = ch.map(() => new Float32Array(n));
  const gain = Math.pow(10, db / 20) - 1;
  for (let c = 0; c < ch.length; c++) {
    const x = ch[c];
    const o = out[c];
    const lp = onePoleLP(x, sr, 250);
    for (let i = 0; i < n; i++) {
      o[i] = x[i] + lp[i] * gain;
    }
  }
  return out;
}
