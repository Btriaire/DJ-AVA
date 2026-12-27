import type { Stereo } from "./studioSong";
import type { StudioMarker } from "./studioMaster";

export function trimSilence(st: Stereo, rate: number, thresholdDb = -45, padSec = 0.08): Stereo {
  const [L, R] = st;
  const len = L.length;
  const th = Math.pow(10, thresholdDb / 20);
  let s = 0;
  let e = len - 1;
  while (s < len && Math.max(Math.abs(L[s]), Math.abs(R[s])) < th) s++;
  while (e >= 0 && Math.max(Math.abs(L[e]), Math.abs(R[e])) < th) e--;
  if (s >= len || e < 0) return [L.slice(), R.slice()];
  const pad = Math.round(padSec * rate);
  const start = Math.max(0, s - pad);
  const end = Math.min(len, e + 1 + pad);
  const outL = L.slice(start, end);
  const outR = R.slice(start, end);
  const fLen = Math.min(Math.floor(outL.length / 4), Math.round(0.005 * rate));
  for (let i = 0; i < fLen; i++) {
    const g = i / Math.max(1, fLen);
    outL[i] *= g;
    outR[i] *= g;
    const j = outL.length - 1 - i;
    outL[j] *= g;
    outR[j] *= g;
  }
  return [outL, outR];
}

export function reverseStereo(st: Stereo): Stereo {
  const [L, R] = st;
  const Lr = new Float32Array(L.length);
  const Rr = new Float32Array(R.length);
  for (let i = 0; i < L.length; i++) {
    Lr[i] = L[L.length - 1 - i];
    Rr[i] = R[R.length - 1 - i];
  }
  return [Lr, Rr];
}

export function detectSectionMarkers(st: Stereo, rate: number, bpm = 0): StudioMarker[] {
  const [L, R] = st;
  const dur = L.length / rate;
  if (dur < 16) return [{ id: "auto-0", at: 0, label: "Intro" }];
  let win = 2;
  if (bpm >= 60 && bpm <= 200) win = Math.min(8, Math.max(2, (60 / bpm) * 16)); // 4 bars clamped to 2..8s
  const nWin = Math.max(1, Math.floor(dur / win));
  const rms: number[] = [];
  for (let w = 0; w < nWin; w++) {
    const a = Math.floor(w * win * rate);
    const b = Math.min(L.length, Math.floor((w + 1) * win * rate));
    let sum = 0;
    for (let i = a; i < b; i++) sum += L[i] * L[i] + R[i] * R[i];
    rms.push(Math.sqrt(sum / Math.max(1, (b - a) * 2)));
  }
  const sorted = [...rms].sort((a, b) => a - b);
  const q = (p: number) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
  const p35 = q(0.35);
  const p70 = q(0.7);
  const markers: StudioMarker[] = [{ id: "auto-0", at: 0, label: "Intro" }];
  let lastAt = 0;
  let hadDrop = false;
  let hadBreak = false;
  let hadCouplet = false;
  for (let w = 1; w < nWin; w++) {
    const t = Math.round(w * win * 10) / 10;
    if (t - lastAt < 12) continue;
    const cur = rms[w];
    const prev = rms[w - 1];
    const delta = prev > 0 ? (cur - prev) / prev : 0;
    if (cur >= p70 && (prev < p70 || delta > 0.35)) {
      markers.push({ id: `auto-${markers.length}`, at: t, label: hadDrop ? "Refrain" : "Drop" });
      hadDrop = true;
      lastAt = t;
    } else if (cur <= p35 && prev > p35 && t < dur - 8) {
      markers.push({ id: `auto-${markers.length}`, at: t, label: hadBreak ? "Pont" : "Break" });
      hadBreak = true;
      lastAt = t;
    } else if (!hadCouplet && cur > p35 && cur < p70 && t > 5) {
      markers.push({ id: `auto-${markers.length}`, at: t, label: "Couplet" });
      hadCouplet = true;
      lastAt = t;
    }
  }
  if (dur >= 45) {
    const oAt = Math.round(dur * 0.85 * 10) / 10;
    if (oAt - lastAt >= 12) markers.push({ id: `auto-${markers.length}`, at: oAt, label: "Outro" });
  }
  markers.sort((a, b) => a.at - b.at);
  return markers.slice(0, 8);
}

export function selfTest(): void {
  const assert = (ok: boolean, m: string) => {
    if (!ok) throw new Error(`studioEdit: ${m}`);
  };
  const rate = 8000;
  const sil = Math.round(0.5 * rate);
  const tone = rate;
  const L = new Float32Array(sil * 2 + tone);
  const R = new Float32Array(sil * 2 + tone);
  for (let i = sil; i < sil + tone; i++) {
    const v = Math.sin((2 * Math.PI * 440 * i) / rate) * 0.5;
    L[i] = v;
    R[i] = v;
  }
  const trimmed = trimSilence([L, R], rate);
  assert(trimmed[0].length < L.length && trimmed[0].length >= tone, "trimSilence length");
  let peak = 0;
  for (let i = 0; i < trimmed[0].length; i++) peak = Math.max(peak, Math.abs(trimmed[0][i]));
  assert(peak > 0.4, "trimSilence preserves tone");

  const src: Stereo = [new Float32Array([1, 2, 3]), new Float32Array([4, 5, 6])];
  const rev = reverseStereo(src);
  assert(rev[0][0] === 3 && rev[0][2] === 1 && rev[1][0] === 6 && src[0][0] === 1, "reverseStereo");

  // 90s synthetic track: quiet intro (0..15), medium verse (15..35), loud drop (35..55), quiet break (55..70), loud drop (70..80), quiet outro (80..90)
  const sRate = 100;
  const sL = new Float32Array(90 * sRate);
  const sR = new Float32Array(90 * sRate);
  const segs: [number, number, number][] = [[0, 15, 0.08], [15, 35, 0.35], [35, 55, 0.85], [55, 70, 0.1], [70, 80, 0.85], [80, 90, 0.08]];
  for (const [a, b, amp] of segs) {
    for (let i = a * sRate; i < b * sRate; i++) {
      sL[i] = amp;
      sR[i] = amp;
    }
  }
  const mks = detectSectionMarkers([sL, sR], sRate, 120);
  assert(mks.length >= 3 && mks.length <= 8, `marker count ${mks.length}`);
  assert(mks[0].label === "Intro" && mks[0].at === 0, "starts with Intro");
  assert(mks.some((m) => m.label === "Drop"), "has Drop");
  assert(mks.some((m) => m.label === "Break" || m.label === "Outro"), "has Break or Outro");
}
