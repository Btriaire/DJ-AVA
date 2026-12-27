import type { Channels } from "./stemEdit";

export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function onePoleLP(x: Float32Array, sr: number, hz: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(x.length);
  const dt = 1 / sr;
  const rc = 1 / (2 * Math.PI * hz);
  const alpha = dt / (rc + dt);
  let y = 0;
  for (let i = 0; i < x.length; i++) {
    y += alpha * (x[i] - y);
    out[i] = y;
  }
  return out;
}

export function onePoleHP(x: Float32Array, sr: number, hz: number): Float32Array<ArrayBuffer> {
  const lp = onePoleLP(x, sr, hz);
  const out = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) {
    out[i] = x[i] - lp[i];
  }
  return out;
}

export function bitcrush(ch: Channels, sr: number, bits: number, hold: number): Channels {
  const n = ch.length;
  const len = ch[0].length;
  const out: Channels = new Array(n);
  const levels = Math.pow(2, bits);
  const scale = levels / 2;
  const h = Math.max(1, Math.floor(hold));
  for (let c = 0; c < n; c++) {
    const x = ch[c];
    const o = new Float32Array(len);
    let last = 0;
    for (let i = 0; i < len; i++) {
      if (i % h === 0) {
        const v = x[i];
        last = Math.round(v * scale) / scale;
      }
      o[i] = last;
    }
    out[c] = o;
  }
  return out;
}

export function ringMod(ch: Channels, sr: number, hz: number, mix: number): Channels {
  const n = ch.length;
  const len = ch[0].length;
  const out: Channels = new Array(n);
  const twoPiHz = 2 * Math.PI * hz;
  for (let c = 0; c < n; c++) {
    const x = ch[c];
    const o = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const s = Math.sin(twoPiHz * t);
      o[i] = x[i] * (1 - mix) + x[i] * s * mix;
    }
    out[c] = o;
  }
  return out;
}

export function tranceGate(ch: Channels, sr: number, bpm: number, division: number, duty: number, depth: number): Channels {
  const n = ch.length;
  const len = ch[0].length;
  const out: Channels = new Array(n);
  const stepSec = (60 / bpm) * (4 / division);
  const stepSamples = Math.floor(stepSec * sr);
  const dutySamples = Math.floor(stepSamples * duty);
  const smoothSamples = Math.max(1, Math.floor(0.002 * sr));
  const alpha = 1 / smoothSamples;
  for (let c = 0; c < n; c++) {
    const x = ch[c];
    const o = new Float32Array(len);
    let g = 1;
    for (let i = 0; i < len; i++) {
      const posInStep = i % stepSamples;
      const target = posInStep < dutySamples ? 1 : 1 - depth;
      g += alpha * (target - g);
      o[i] = x[i] * g;
    }
    out[c] = o;
  }
  return out;
}

export function stutter(ch: Channels, sr: number, sliceSec: number, repeats: number): Channels {
  const n = ch.length;
  const len = ch[0].length;
  const out: Channels = new Array(n);
  const sliceSamples = Math.floor(sliceSec * sr);
  const fadeSamples = Math.max(1, Math.floor(0.003 * sr));
  const totalStutter = sliceSamples * repeats;
  for (let c = 0; c < n; c++) {
    const x = ch[c];
    const o = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      let val = 0;
      if (i < totalStutter) {
        const posInSlice = i % sliceSamples;
        val = x[posInSlice];
        let fade = 1;
        if (posInSlice < fadeSamples) {
          fade = posInSlice / fadeSamples;
        } else if (posInSlice > sliceSamples - fadeSamples) {
          fade = (sliceSamples - posInSlice) / fadeSamples;
        }
        val *= fade;
      } else {
        const srcIdx = i - totalStutter + sliceSamples * repeats;
        if (srcIdx < len) {
          val = x[srcIdx];
        }
      }
      o[i] = val;
    }
    out[c] = o;
  }
  return out;
}

export function tapeStop(ch: Channels, sr: number, startFrac: number): Channels {
  const n = ch.length;
  const len = ch[0].length;
  const out: Channels = new Array(n);
  const startIdx = Math.floor(startFrac * len);
  const remaining = len - startIdx;
  for (let c = 0; c < n; c++) {
    const x = ch[c];
    const o = new Float32Array(len);
    for (let i = 0; i < startIdx; i++) {
      o[i] = x[i];
    }
    let readPos = startIdx;
    for (let i = startIdx; i < len; i++) {
      const progress = (i - startIdx) / remaining;
      const speed = 1 - progress;
      if (speed <= 0) {
        o[i] = 0;
        continue;
      }
      const nextPos = readPos + speed;
      const i0 = Math.floor(readPos);
      const i1 = Math.min(i0 + 1, len - 1);
      const frac = readPos - i0;
      o[i] = (x[i0] * (1 - frac) + x[i1] * frac) * speed;
      readPos = nextPos;
    }
    out[c] = o;
  }
  return out;
}

export function tapeStart(ch: Channels, sr: number, endFrac: number): Channels {
  const n = ch.length;
  const len = ch[0].length;
  const out: Channels = new Array(n);
  const endIdx = Math.floor(endFrac * len);
  for (let c = 0; c < n; c++) {
    const x = ch[c];
    const o = new Float32Array(len);
    let readPos = 0;
    for (let i = 0; i < len; i++) {
      let speed: number;
      if (i < endIdx) {
        speed = i / endIdx;
      } else {
        speed = 1;
      }
      if (speed < 0) speed = 0;
      if (speed > 1) speed = 1;
      const i0 = Math.floor(readPos);
      const i1 = Math.min(i0 + 1, len - 1);
      const frac = readPos - i0;
      o[i] = x[i0] * (1 - frac) + x[i1] * frac;
      readPos += speed;
    }
    out[c] = o;
  }
  return out;
}

export function shuffleSlices(ch: Channels, sr: number, n: number, seed: number): Channels {
  const chN = ch.length;
  const len = ch[0].length;
  const out: Channels = new Array(chN);
  const sliceLen = Math.floor(len / n);
  const fadeSamples = Math.max(1, Math.floor(0.003 * sr));
  const rand = rng(seed);
  const indices = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = indices[i];
    indices[i] = indices[j];
    indices[j] = tmp;
  }
  for (let c = 0; c < chN; c++) {
    const x = ch[c];
    const o = new Float32Array(len);
    for (let s = 0; s < n; s++) {
      const srcSlice = indices[s];
      const srcStart = srcSlice * sliceLen;
      const dstStart = s * sliceLen;
      for (let i = 0; i < sliceLen; i++) {
        const val = x[srcStart + i];
        let fade = 1;
        if (i < fadeSamples) {
          fade = i / fadeSamples;
        } else if (i > sliceLen - fadeSamples) {
          fade = (sliceLen - i) / fadeSamples;
        }
        o[dstStart + i] = val * fade;
      }
    }
    out[c] = o;
  }
  return out;
}

export function freeze(ch: Channels, sr: number, atFrac: number, grainMs: number): Channels {
  const n = ch.length;
  const len = ch[0].length;
  const out: Channels = new Array(n);
  const atIdx = Math.floor(atFrac * len);
  const grainSamples = Math.floor((grainMs / 1000) * sr);
  const hop = Math.floor(grainSamples / 2);
  const hann = new Float32Array(grainSamples);
  for (let i = 0; i < grainSamples; i++) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / grainSamples));
  }
  for (let c = 0; c < n; c++) {
    const x = ch[c];
    const o = new Float32Array(len);
    for (let i = 0; i < atIdx; i++) {
      o[i] = x[i];
    }
    const grain = new Float32Array(grainSamples);
    for (let i = 0; i < grainSamples; i++) {
      const idx = atIdx + i;
      grain[i] = idx < len ? x[idx] : 0;
    }
    for (let i = atIdx; i < len; i++) {
      const offset = i - atIdx;
      const grainIdx = offset % grainSamples;
      let val = 0;
      for (let h = 0; h < 2; h++) {
        const gIdx = grainIdx - h * hop;
        if (gIdx >= 0 && gIdx < grainSamples) {
          val += grain[gIdx] * hann[gIdx];
        }
      }
      o[i] = val * 2;
    }
    out[c] = o;
  }
  return out;
}

export function reverb(ch: Channels, sr: number, decaySec: number, wet: number): Channels {
  const n = ch.length;
  const len = ch[0].length;
  const out: Channels = new Array(n);
  const delaysMs = [29.7, 37.1, 41.1, 43.7];
  const apDelaysMs = [5, 1.7];
  const apGains = [0.7, 0.7];
  const combDelays = delaysMs.map((ms) => Math.floor((ms / 1000) * sr));
  const combFeedbacks = delaysMs.map((ms) => Math.pow(10, (-3 * (ms / 1000)) / decaySec));
  const apDelays = apDelaysMs.map((ms) => Math.floor((ms / 1000) * sr));
  for (let c = 0; c < n; c++) {
    const x = ch[c];
    const o = new Float32Array(len);
    const combBuffers = combDelays.map((d) => new Float32Array(d));
    const combIdx = combDelays.map(() => 0);
    const apBuffers = apDelays.map((d) => new Float32Array(d));
    const apIdx = apDelays.map(() => 0);
    for (let i = 0; i < len; i++) {
      let combSum = 0;
      for (let k = 0; k < 4; k++) {
        const buf = combBuffers[k];
        const idx = combIdx[k];
        const old = buf[idx];
        const fb = old * combFeedbacks[k];
        const val = x[i] + fb;
        buf[idx] = val;
        combSum += val;
        combIdx[k] = (idx + 1) % buf.length;
      }
      let apVal = combSum;
      for (let k = 0; k < 2; k++) {
        const buf = apBuffers[k];
        const idx = apIdx[k];
        const old = buf[idx];
        const val = apVal - apGains[k] * old;
        buf[idx] = val + apGains[k] * apVal;
        apVal = val;
        apIdx[k] = (idx + 1) % buf.length;
      }
      o[i] = x[i] * (1 - wet) + apVal * wet * 0.35;
    }
    out[c] = o;
  }
  return out;
}

export function reverseSwell(ch: Channels, sr: number, decaySec: number, wet: number): Channels {
  const n = ch.length;
  const len = ch[0].length;
  const out: Channels = new Array(n);
  const revIn: Channels = new Array(n);
  for (let c = 0; c < n; c++) {
    const x = ch[c];
    const r = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      r[i] = x[len - 1 - i];
    }
    revIn[c] = r;
  }
  const revRev = reverb(revIn, sr, decaySec, 1);
  for (let c = 0; c < n; c++) {
    const x = ch[c];
    const r = revRev[c];
    const o = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      const revVal = r[len - 1 - i];
      o[i] = x[i] + revVal * wet;
    }
    out[c] = o;
  }
  return out;
}

export function haas(ch: Channels, sr: number, ms: number): Channels {
  const n = ch.length;
  const len = ch[0].length;
  const out: Channels = new Array(n);
  if (n < 2) {
    for (let c = 0; c < n; c++) {
      out[c] = new Float32Array(ch[c]);
    }
    return out;
  }
  const delaySamples = Math.floor((ms / 1000) * sr);
  for (let c = 0; c < n; c++) {
    const x = ch[c];
    const o = new Float32Array(len);
    if (c === 0) {
      o.set(x);
    } else {
      for (let i = 0; i < len; i++) {
        const srcIdx = i - delaySamples;
        o[i] = srcIdx >= 0 ? x[srcIdx] : 0;
      }
    }
    out[c] = o;
  }
  return out;
}

export function leveler(ch: Channels, sr: number, targetDb: number, maxDb: number): Channels {
  const n = ch.length;
  const len = ch[0].length;
  const out: Channels = new Array(n);
  const winSamples = Math.floor(0.05 * sr);
  const smoothSamples = Math.max(1, Math.floor(0.03 * sr));
  const alpha = 1 / smoothSamples;
  const targetLin = Math.pow(10, targetDb / 20);
  const maxGainLin = Math.pow(10, maxDb / 20);
  const minGainLin = Math.pow(10, -maxDb / 20);
  const gains = new Float32Array(len);
  let currentGain = 1;
  let targetGain = 1;
  for (let i = 0; i < len; i++) {
    if (i % winSamples === 0) {
      let sumSq = 0;
      const end = Math.min(i + winSamples, len);
      for (let j = i; j < end; j++) {
        let mono = 0;
        for (let c = 0; c < n; c++) {
          mono += ch[c][j];
        }
        mono /= n;
        sumSq += mono * mono;
      }
      const rms = Math.sqrt(sumSq / (end - i));
      const rmsDb = 20 * Math.log10(rms + 1e-12);
      targetGain = 1;
      if (rmsDb > -60) {
        targetGain = targetLin / (rms + 1e-12);
        if (targetGain > maxGainLin) targetGain = maxGainLin;
        if (targetGain < minGainLin) targetGain = minGainLin;
      }
    }
    currentGain += alpha * (targetGain - currentGain);
    gains[i] = currentGain;
  }
  for (let c = 0; c < n; c++) {
    const x = ch[c];
    const o = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      o[i] = x[i] * gains[i];
    }
    out[c] = o;
  }
  return out;
}

// Returns blended channels without mutating inputs.
export function blend(dry: Float32Array[], wet: Float32Array[], amount: number): Float32Array[] {
  const a = Math.max(0, Math.min(1, amount));
  const inv = 1 - a;
  return dry.map((dryCh, ch) => {
    const wetCh = wet[ch];
    const out = new Float32Array(dryCh.length);
    for (let i = 0; i < dryCh.length; i++) {
      const wetSample = wetCh !== undefined && i < wetCh.length ? wetCh[i] : 0;
      out[i] = dryCh[i] * inv + wetSample * a;
    }
    return out;
  });
}

// The parts the play pads launch: spread over the whole sound, each one starting on the note or syllable start nearest
// to an even grid (so 30 syllables still give 8 parts across the cell), or equal parts when there are too few starts.
export function partsOf(onsets: number[], dur: number, n = 8): { a: number; b: number }[] {
  const all = onsets.filter((t) => t >= 0 && t < dur - 0.05).sort((x, y) => x - y);
  if (all.length < 3) return dur > 0 ? Array.from({ length: n }, (_, i) => ({ a: (dur * i) / n, b: (dur * (i + 1)) / n })) : [];
  const picked = new Set<number>();
  for (let k = 0; k < n; k++) {
    const target = (dur * k) / n;
    let best = all[0];
    for (const t of all) if (Math.abs(t - target) < Math.abs(best - target)) best = t;
    picked.add(best);
  }
  const starts = [...picked].sort((x, y) => x - y);
  return starts.map((a, i) => ({ a, b: i + 1 < starts.length ? starts[i + 1] : dur }));
}
