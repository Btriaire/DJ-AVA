export function bars(db: ArrayLike<number>, rate: number, n = 30): number[] {
  if (n <= 0) return [];
  const out = new Array<number>(n).fill(0);
  const len = db.length;
  if (len === 0 || rate <= 0) return out;
  const bw = rate / (2 * len);
  const ratio = Math.pow(16000 / 30, 1 / n);
  for (let i = 0; i < n; i++) {
    const f0 = 30 * Math.pow(ratio, i);
    const f1 = f0 * ratio;
    let lo = Math.ceil(f0 / bw);
    let hi = Math.floor(f1 / bw);
    if (hi < lo) {
      const k = Math.round(((f0 + f1) * 0.5) / bw);
      lo = Math.min(len - 1, Math.max(0, k));
      hi = lo;
    }
    lo = Math.max(0, lo);
    hi = Math.min(len - 1, hi);
    if (lo > hi) {
      out[i] = 0;
      continue;
    }
    let maxDb = -Infinity;
    for (let k = lo; k <= hi; k++) {
      const v = db[k];
      if (v > maxDb) maxDb = v;
    }
    const m = (maxDb + 80) / 70;
    out[i] = m < 0 ? 0 : m > 1 ? 1 : m;
  }
  return out;
}

export function stereo(
  l: ArrayLike<number>,
  r: ArrayLike<number>,
): { corr: number; peak: number; rms: number; width: number } {
  const len = Math.min(l.length, r.length);
  if (len <= 0) return { corr: 1, peak: -90, rms: -Infinity, width: 0 };
  let sumLR = 0;
  let sumLL = 0;
  let sumRR = 0;
  let maxAbs = 0;
  let midE = 0;
  let sideE = 0;
  for (let i = 0; i < len; i++) {
    const lv = l[i];
    const rv = r[i];
    const al = Math.abs(lv);
    const ar = Math.abs(rv);
    if (al > maxAbs) maxAbs = al;
    if (ar > maxAbs) maxAbs = ar;
    sumLR += lv * rv;
    sumLL += lv * lv;
    sumRR += rv * rv;
    const mid = (lv + rv) * 0.5;
    const side = (lv - rv) * 0.5;
    midE += mid * mid;
    sideE += side * side;
  }
  const denom = Math.sqrt(sumLL * sumRR);
  const corr = denom > 1e-12 ? Math.max(-1, Math.min(1, sumLR / denom)) : 1;
  const peak = maxAbs > 0 ? Math.max(-90, 20 * Math.log10(maxAbs)) : -90;
  const rmsLin = Math.sqrt((sumLL + sumRR) / (2 * len));
  const rms = rmsLin > 0 ? 20 * Math.log10(rmsLin) : -Infinity;
  const tot = midE + sideE;
  const width = tot > 1e-12 ? Math.max(0, Math.min(1, sideE / tot)) : 0;
  return { corr, peak, rms, width };
}

export function advice(m: {
  corr: number;
  peak: number;
  rms: number;
}): { tone: "ok" | "warn" | "bad"; text: string } {
  if (m.peak > -0.3) return { tone: "bad", text: "Ça sature : baisse le volume général." };
  if (m.corr < 0) return { tone: "bad", text: "Phase inversée : le son disparaît en mono." };
  if (m.corr < 0.25) return { tone: "warn", text: "Très large : vérifie en mono." };
  if (m.rms < -24 && m.peak > -90) return { tone: "warn", text: "Plutôt doux : tu peux monter." };
  if (m.peak <= -90) return { tone: "ok", text: "Silence." };
  return { tone: "ok", text: "Tout va bien." };
}

export function selfTest(): void {
  const z = new Float32Array(1024).fill(-80);
  const b0 = bars(z, 48000);
  const arr = new Float32Array(1024).fill(-200);
  arr[47] = -10;
  const b1 = bars(arr, 48000);
  const mono = new Float32Array([0.5, -0.5, 0.25]);
  const inv = new Float32Array([-0.5, 0.5, -0.25]);
  const silent = new Float32Array(3);
  const sMono = stereo(mono, mono);
  const sInv = stereo(mono, inv);
  const sSil = stereo(silent, silent);
  const checks: Array<[boolean, string]> = [
    [b0.length === 30 && b0.every((v) => v === 0), "bars silence"],
    [b1.length === 30 && Math.max(...b1) === 1 && b1.every((v) => v >= 0 && v <= 1), "bars pic"],
    [Math.abs(sMono.corr - 1) < 1e-6 && Math.abs(sMono.width) < 1e-6, "stereo mono"],
    [Math.abs(sInv.corr + 1) < 1e-6 && Math.abs(sInv.width - 1) < 1e-6, "stereo oppose"],
    [sSil.corr === 1 && sSil.peak === -90 && sSil.rms === -Infinity && sSil.width === 0, "stereo silence"],
    [
      advice({ corr: 1, peak: 0, rms: -10 }).tone === "bad" &&
        advice({ corr: -0.1, peak: -6, rms: -12 }).tone === "bad",
      "conseil sature phase",
    ],
    [
      advice({ corr: 0.1, peak: -6, rms: -12 }).tone === "warn" &&
        advice({ corr: 0.9, peak: -10, rms: -30 }).tone === "warn" &&
        advice({ corr: 1, peak: -90, rms: -90 }).text === "Silence." &&
        advice({ corr: 0.9, peak: -10, rms: -20 }).text === "Tout va bien.",
      "conseil autres",
    ],
  ];
  for (const [ok, name] of checks) {
    if (!ok) throw new Error(`selfTest: ${name}`);
  }
}
