import { fft } from "./fft";

export function onlyNote(l: Float32Array, r: Float32Array, rate: number, midi: number, others: readonly number[] = []): [Float32Array, Float32Array] {
  const len = l.length;
  if (len < 256) return [new Float32Array(l), new Float32Array(r)];
  const N = Math.max(4, 2 ** Math.round(Math.log2(rate * 0.186))), H = N >> 2;
  const f0 = 440 * 2 ** ((midi - 69) / 12), binHz = rate / N;
  const win = new Float64Array(N), mask = new Float64Array(N);
  for (let i = 0; i < N; i++) win[i] = Math.sin((Math.PI * i) / N);
  for (let k = 0; k <= N / 2; k++) {
    const f = k * binHz, h = Math.max(1, Math.round(f / f0));
    const target = (h * f0 * Math.sqrt(1 + 0.00005 * h * h)) / Math.sqrt(1.00005);
    const d = Math.abs(f - target), w = Math.max(1.6 * binHz, 0.012 * h * f0);
    let g = d <= w ? 1 : Math.exp(-(((d - w) / (0.8 * binHz)) ** 2));
    for (const m of others) { const f2 = 440 * 2 ** ((m - 69) / 12); for (let h2 = 1; h2 <= 16; h2++) if (h2 < h && Math.abs(f - h2 * f2) < w) g *= 0.5; }
    if (f < 0.6 * f0) g = 0; else if (f > 24 * f0) g = 0.25;
    mask[k] = g; if (k > 0) mask[N - k] = g;
  }
  const paddedLen = len + 2 * N, invN = 1 / N;
  const outL = new Float64Array(paddedLen), outR = new Float64Array(paddedLen), norm = new Float64Array(paddedLen);
  const re = new Float64Array(N), im = new Float64Array(N);
  for (let s = 0; s + N <= paddedLen; s += H) {
    for (let i = 0; i < N; i++) { const idx = s + i - N, wv = win[i]; if (idx >= 0 && idx < len) { re[i] = l[idx] * wv; im[i] = r[idx] * wv; } else { re[i] = 0; im[i] = 0; } }
    fft(re, im);
    for (let k = 0; k < N; k++) { const g = mask[k]; re[k] *= g; im[k] *= g; }
    for (let i = 0; i < N; i++) im[i] = -im[i];
    fft(re, im);
    for (let i = 0; i < N; i++) { const wv = win[i], p = s + i; outL[p] += re[i] * invN * wv; outR[p] += -im[i] * invN * wv; norm[p] += wv * wv; }
  }
  const resL = new Float32Array(len), resR = new Float32Array(len);
  const K = Math.min(len, Math.round(0.5 * rate)), t0 = 0.012 * rate, t1 = 0.035 * rate;
  let sumIn = 0, sumOut = 0;
  for (let i = 0; i < len; i++) {
    const nrm = norm[N + i], mL = outL[N + i] / nrm, mR = outR[N + i] / nrm;
    let a = 0; if (i <= t0) a = 0.5; else if (i < t1) a = (0.5 * (t1 - i)) / (t1 - t0);
    const vL = mL + (l[i] - mL) * a, vR = mR + (r[i] - mR) * a;
    resL[i] = vL; resR[i] = vR;
    if (i < K) { sumIn += l[i] * l[i] + r[i] * r[i]; sumOut += vL * vL + vR * vR; }
  }
  const rmsIn = Math.sqrt(sumIn / (2 * K)), rmsOut = Math.sqrt(sumOut / (2 * K));
  const gain = rmsOut > 1e-12 ? Math.min(4, rmsIn / rmsOut) : 1;
  if (gain !== 1) for (let i = 0; i < len; i++) { resL[i] *= gain; resR[i] *= gain; }
  return [resL, resR];
}

export function selfTest(): void {
  const rate = 44100, len = rate, midiA = 57, midiB = 61, fA = 220, fB = 277.18;
  const tone = (f: number): Float32Array => {
    const x = new Float32Array(len);
    for (let i = 0; i < len; i++) { let v = 0; const t = i / rate; for (let h = 1; h <= 6; h++) v += Math.sin(2 * Math.PI * f * h * t) / h; x[i] = v; }
    return x;
  };
  const a = tone(fA), b = tone(fB), sum = new Float32Array(len);
  for (let i = 0; i < len; i++) sum[i] = a[i] + b[i];
  const [oL, oR] = onlyNote(sum, sum, rate, midiA, [midiB]);
  if (oL.length !== len || oR.length !== len) throw new Error("selfTest: output length mismatch");
  for (let i = 0; i < len; i++) if (!Number.isFinite(oL[i]) || !Number.isFinite(oR[i])) throw new Error("selfTest: non-finite sample");
  const level = (x: Float32Array, freq: number): number => {
    const s0 = 8820, M = 35280 - s0, w = (2 * Math.PI * freq) / rate, coeff = 2 * Math.cos(w);
    let sp = 0, sp2 = 0;
    for (let n = 0; n < M; n++) {
      const hann = 0.5 * (1 - Math.cos((2 * Math.PI * n) / (M - 1)));
      const s = x[s0 + n] * hann + coeff * sp - sp2;
      sp2 = sp; sp = s;
    }
    return Math.sqrt(Math.max(0, sp * sp + sp2 * sp2 - coeff * sp * sp2));
  };
  const inRatio = level(sum, fB) / level(sum, fA), outRatio = level(oL, fB) / level(oL, fA);
  const drop = 20 * Math.log10(outRatio / inRatio);
  if (!(drop <= -18)) throw new Error(`selfTest: other note dropped only ${drop.toFixed(1)} dB (need >= 18 dB)`);
  const [lL] = onlyNote(a, a, rate, midiA, []);
  if (lL.length !== len) throw new Error("selfTest: lone note length mismatch");
  const s0 = 8820, M = 35280 - s0;
  let mx = 0, my = 0;
  for (let i = 0; i < M; i++) { mx += a[s0 + i]; my += lL[s0 + i]; }
  mx /= M; my /= M;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < M; i++) { const dx = a[s0 + i] - mx, dy = lL[s0 + i] - my; sxy += dx * dy; sxx += dx * dx; syy += dy * dy; }
  const corr = sxy / Math.sqrt(sxx * syy);
  if (!(corr > 0.97)) throw new Error(`selfTest: lone note correlation ${corr.toFixed(3)} <= 0.97`);
  for (let i = 0; i < len; i++) if (!Number.isFinite(lL[i])) throw new Error("selfTest: non-finite lone output");
}
