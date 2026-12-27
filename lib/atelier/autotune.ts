import type { Channels } from "./stemEdit";

export const SCALES: Record<"major" | "minor" | "chromatic", number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
};

export function hzToMidi(hz: number): number {
  return 69 + 12 * Math.log2(hz / 440);
}

export function midiToHz(m: number): number {
  return 440 * Math.pow(2, (m - 69) / 12);
}

export function snapToScale(midi: number, root: number, scale: number[]): number {
  const base = Math.floor(midi);
  const candidates: number[] = [];
  for (const delta of [-1, 0, 1]) {
    const n = base + delta;
    const pc = ((n - root) % 12 + 12) % 12;
    if (scale.includes(pc)) {
      candidates.push(n);
    }
  }
  if (candidates.length === 0) return base;
  let best = candidates[0];
  let bestDist = Math.abs(midi - best);
  for (let i = 1; i < candidates.length; i++) {
    const d = Math.abs(midi - candidates[i]);
    if (d < bestDist) {
      best = candidates[i];
      bestDist = d;
    }
  }
  return best;
}

export function yinPitch(x: Float32Array, sr: number, frame = 2048, hop = 256, threshold = 0.15): Float32Array {
  const len = Math.max(0, Math.floor((x.length - frame) / hop) + 1);
  const out = new Float32Array(len);
  const maxTau = Math.floor(sr / 70);
  const minTau = Math.max(1, Math.floor(sr / 1000));
  const tauLimit = Math.min(maxTau, frame - 1);

  for (let k = 0; k < len; k++) {
    const start = k * hop;
    let rms = 0;
    for (let i = 0; i < frame; i++) {
      const v = x[start + i];
      rms += v * v;
    }
    rms = Math.sqrt(rms / frame);
    if (rms < 0.01) {
      out[k] = 0;
      continue;
    }

    const d = new Float32Array(tauLimit + 1);
    d[0] = 1;
    for (let tau = 1; tau <= tauLimit; tau++) {
      let sum = 0;
      for (let i = 0; i < frame - tau; i++) {
        const diff = x[start + i] - x[start + i + tau];
        sum += diff * diff;
      }
      d[tau] = sum;
    }

    const cmnd = new Float32Array(tauLimit + 1);
    cmnd[0] = 1;
    let runningSum = 0;
    for (let tau = 1; tau <= tauLimit; tau++) {
      runningSum += d[tau];
      if (runningSum === 0) {
        cmnd[tau] = 1;
      } else {
        cmnd[tau] = (d[tau] * tau) / runningSum;
      }
    }

    let tauEstimate = -1;
    for (let tau = minTau; tau <= tauLimit; tau++) {
      if (cmnd[tau] < threshold) {
        while (tau + 1 <= tauLimit && cmnd[tau + 1] < cmnd[tau]) {
          tau++;
        }
        tauEstimate = tau;
        break;
      }
    }

    if (tauEstimate > 0) {
      let f0: number;
      if (tauEstimate > 1 && tauEstimate < tauLimit) {
        const s0 = cmnd[tauEstimate - 1];
        const s1 = cmnd[tauEstimate];
        const s2 = cmnd[tauEstimate + 1];
        const denom = 2 * (2 * s1 - s2 - s0);
        if (Math.abs(denom) > 1e-12) {
          const shift = (s2 - s0) / denom;
          f0 = sr / (tauEstimate + shift);
        } else {
          f0 = sr / tauEstimate;
        }
      } else {
        f0 = sr / tauEstimate;
      }
      out[k] = f0;
    } else {
      out[k] = 0;
    }
  }
  return out;
}

export function guessKey(f0: Float32Array): { root: number; scale: "major" | "minor" } {
  const hist = new Array(12).fill(0);
  for (let i = 0; i < f0.length; i++) {
    if (f0[i] > 0) {
      const midi = Math.round(hzToMidi(f0[i]));
      const pc = ((midi % 12) + 12) % 12;
      hist[pc]++;
    }
  }

  let totalWeight = 0;
  for (let i = 0; i < 12; i++) totalWeight += hist[i];
  if (totalWeight === 0) {
    return { root: 0, scale: "major" };
  }

  let bestScore = -Infinity;
  let bestRoot = 0;
  let bestScale: "major" | "minor" = "major";

  for (let root = 0; root < 12; root++) {
    for (const scaleName of ["major", "minor"] as const) {
      const scale = SCALES[scaleName];
      let score = 0;
      for (const degree of scale) {
        const pc = (root + degree) % 12;
        score += hist[pc];
      }
      score += 1.5 * hist[root];

      if (score > bestScore || (score === bestScore && scaleName === "major")) {
        bestScore = score;
        bestRoot = root;
        bestScale = scaleName;
      }
    }
  }

  return { root: bestRoot, scale: bestScale };
}

export function autotune(ch: Channels, sr: number, opts: { root: number | null; scale: "major" | "minor" | "chromatic"; speed: number; amount: number }): Channels {
  const nCh = ch.length;
  const len = ch[0].length;
  const out = new Array(nCh);
  for (let i = 0; i < nCh; i++) {
    out[i] = new Float32Array(len);
  }

  const mono = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    let sum = 0;
    for (let c = 0; c < nCh; c++) {
      sum += ch[c][i];
    }
    mono[i] = sum / nCh;
  }

  const hop = 256; // the pitch track step, the same as yinPitch's default
  const f0 = yinPitch(mono, sr, 2048, hop);
  const nHops = f0.length;

  let root: number;
  let scale: "major" | "minor" | "chromatic";
  if (opts.root !== null) {
    root = opts.root;
    scale = opts.scale;
  } else {
    if (opts.scale === "chromatic") {
      root = 0;
      scale = "chromatic";
    } else {
      const guess = guessKey(f0);
      root = guess.root;
      scale = guess.scale;
    }
  }

  const scaleArr = SCALES[scale];
  const rawRatios = new Float32Array(nHops);
  const voiced = new Uint8Array(nHops);

  for (let k = 0; k < nHops; k++) {
    if (f0[k] > 0) {
      voiced[k] = 1;
      const midi = hzToMidi(f0[k]);
      const snappedMidi = snapToScale(midi, root, scaleArr);
      const targetHz = midiToHz(snappedMidi);
      let ratio = Math.pow(targetHz / f0[k], opts.amount);
      if (ratio < 0.5) ratio = 0.5;
      if (ratio > 2) ratio = 2;
      rawRatios[k] = ratio;
    } else {
      rawRatios[k] = 1;
    }
  }

  const smoothRatios = new Float32Array(nHops);
  if (nHops > 0) {
    if (opts.speed === 0) {
      for (let k = 0; k < nHops; k++) {
        smoothRatios[k] = rawRatios[k];
      }
    } else {
      const tc = opts.speed * 0.2;
      const alpha = 1 - Math.exp(-hop / (tc * sr));
      smoothRatios[0] = rawRatios[0];
      for (let k = 1; k < nHops; k++) {
        smoothRatios[k] = alpha * rawRatios[k] + (1 - alpha) * smoothRatios[k - 1];
      }
    }
  }

  // every channel follows the same pitch track (the stereo image stays)
  for (let c = 0; c < nCh; c++) out[c] = psolaShift(ch[c], sr, f0, hop, smoothRatios);

  return out;
}

export function psolaShift(x: Float32Array, sr: number, f0: Float32Array, hop: number, ratios: Float32Array): Float32Array {
  const len = x.length;
  const out = new Float32Array(len);
  const wsum = new Float32Array(len);

  const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

  const periodAt = (t: number): number => {
    const k = Math.floor(t / hop);
    const f = k >= 0 && k < f0.length ? f0[k] : 0;
    const p = f > 0 ? sr / f : sr / 150;
    return clamp(p, 20, sr / 50);
  };

  const ratioAt = (t: number): number => {
    const k = Math.floor(t / hop);
    const r = k >= 0 && k < ratios.length ? ratios[k] : 1;
    return clamp(r, 0.5, 2);
  };

  const marks: number[] = [];
  let t = 0;
  while (t < len) {
    marks.push(t);
    t += periodAt(t);
  }

  const binarySearch = (target: number): number => {
    let lo = 0;
    let hi = marks.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (marks[mid] < target) {
        lo = mid + 1;
      } else {
        hi = mid;
      }
    }
    if (lo > 0 && Math.abs(marks[lo - 1] - target) < Math.abs(marks[lo] - target)) {
      return lo - 1;
    }
    return lo;
  };

  let ts = 0;
  while (ts < len) {
    const P = periodAt(ts);
    const r = ratioAt(ts);
    const mIdx = binarySearch(ts);
    const m = marks[mIdx];
    const half = Math.round(P);
    const tsRound = Math.round(ts);
    const mRound = Math.round(m);

    for (let j = -half; j <= half; j++) {
      const idx = tsRound + j;
      const srcIdx = mRound + j;
      if (idx >= 0 && idx < len && srcIdx >= 0 && srcIdx < len) {
        const w = 0.5 * (1 + Math.cos((Math.PI * j) / half));
        out[idx] += x[srcIdx] * w;
        wsum[idx] += w;
      }
    }
    ts += P / r;
  }

  for (let i = 0; i < len; i++) {
    if (wsum[i] > 1e-3) {
      out[i] = out[i] / wsum[i];
    } else {
      out[i] = x[i];
    }
  }

  return out;
}
