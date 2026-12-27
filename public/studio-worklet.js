// The Studio module's audio: a 16-step effect sequencer, then the end of the mix (width, gain, true-peak limiter, loudness
// meters, and the memory of the last minute). The cores run without Web Audio, so lib/audio/studioTest.ts checks them under Node.
// The limiter's sliding maximum (a deque of fixed size) follows chrisguttandin/limiter-audio-worklet-processor (MIT, see THIRD_PARTY_NOTICES.md).

const LANES = 8; // gate, filter, repeat, reverse, brake, crush, pan, echo
const RING = 1 << 18, MASK = RING - 1; // 5.4 s at 48 kHz
const REPEATS = [2, 3, 4, 6, 8];

class StepFxCore {
  constructor(sr) {
    this.sr = sr;
    this.L = new Float32Array(RING); this.R = new Float32Array(RING);
    this.eL = new Float32Array(RING); this.eR = new Float32Array(RING);
    this.on = false; this.run = false; this.t0 = 0; this.len = sr / 8;
    this.steps = new Uint8Array(LANES * 16);
    this.amt = new Float32Array(LANES).fill(0.7);
    this.abs = null; this.start = 0; this.flags = new Uint8Array(LANES); this.lastSeg = 0; this.odd = false;
    this.lastL = 0; this.lastR = 0; this.dL = 0; this.dR = 0;
    this.gate = 1; this.cut = 1; this.fWet = 0; this.cWet = 0; this.gl = 1; this.gr = 1; this.send = 0;
    this.z = new Float64Array(4); this.g = 0; this.k = 1; this.hold = 0; this.hL = 0; this.hR = 0;
    this.fast = Math.exp(-1 / (sr * 0.0015)); // gains and pan: no click, still tight
    this.click = Math.exp(-1 / (sr * 0.002)); // the jump between two places of the sound fades out
  }
  set(m) {
    if (m.on !== undefined) this.on = m.on;
    if (m.steps) this.steps.set(m.steps);
    if (m.amt) this.amt.set(m.amt);
    if (m.clock) { this.run = m.clock.run; if (m.clock.run) { this.t0 = m.clock.t0; this.len = Math.max(64, m.clock.len); } }
  }
  process(iL, iR, oL, oR, frame) {
    const { L, R, eL, eR, flags, amt, sr, fast, click, z } = this;
    const echoLen = Math.min(RING - 256, Math.round(this.len * 3));
    for (let i = 0; i < iL.length; i++) {
      const f = frame + i, w = f & MASK;
      L[w] = iL[i]; R[w] = iR[i];
      const live = this.on && this.run && f >= this.t0;
      const abs = live ? Math.floor((f - this.t0) / this.len) : null;
      let jump = false;
      if (abs !== this.abs) {
        const moved = flags[2] | flags[3] | flags[4];
        this.abs = abs; this.start = f; this.lastSeg = 0;
        const s = abs === null ? 0 : abs & 15;
        this.odd = abs !== null && (abs & 1) === 1;
        for (let k = 0; k < LANES; k++) flags[k] = abs === null ? 0 : this.steps[k * 16 + s];
        jump = !!(moved | flags[2] | flags[3] | flags[4]);
      }
      const n = f - this.start;
      let x = iL[i], y = iR[i];
      if (flags[3]) { // the step before, backwards
        const p = (this.start - 1 - n) & MASK, a = amt[3];
        x += (L[p] - x) * a; y += (R[p] - y) * a;
      } else if (flags[2]) { // the start of the step again and again
        const seg = Math.max(64, Math.round(this.len / REPEATS[Math.min(4, Math.floor(amt[2] * 5))]));
        const q = Math.floor(n / seg), p = (this.start + n - q * seg) & MASK;
        if (q !== this.lastSeg) { this.lastSeg = q; jump = true; }
        x = L[p]; y = R[p];
      } else if (flags[4]) { // the tape slows down
        const u = n / this.len, at = this.start + this.len * (u - 0.5 * amt[4] * u * u);
        const p = Math.floor(at), r = at - p, a = p & MASK, b = (p + 1) & MASK;
        x = L[a] + (L[b] - L[a]) * r; y = R[a] + (R[b] - R[a]) * r;
      }
      if (jump) { this.dL = this.lastL - x; this.dR = this.lastR - y; }
      if (this.dL !== 0 || this.dR !== 0) {
        x += this.dL; y += this.dR; this.dL *= click; this.dR *= click;
        if (Math.abs(this.dL) + Math.abs(this.dR) < 1e-6) { this.dL = 0; this.dR = 0; }
      }
      this.lastL = x; this.lastR = y;

      // lo-fi
      this.cWet = flags[5] + (this.cWet - flags[5]) * fast;
      if (this.cWet > 1e-4) {
        const every = 1 + amt[5] * 14, q = Math.pow(2, 11 - amt[5] * 7);
        if (++this.hold >= every) { this.hold = 0; this.hL = Math.round(x * q) / q; this.hR = Math.round(y * q) / q; }
        x += (this.hL - x) * this.cWet; y += (this.hR - y) * this.cWet;
      }
      // low-pass with a little resonance; its cutoff slides
      this.fWet = flags[1] + (this.fWet - flags[1]) * fast;
      if (this.fWet > 1e-4) {
        if ((f & 15) === 0) { const fc = 9000 * Math.pow(140 / 9000, amt[1]); this.g = Math.tan(Math.PI * Math.min(0.45, fc / sr)); this.k = 0.9; }
        const g = this.g, a1 = 1 / (1 + g * (g + this.k)), a2 = g * a1, a3 = g * a2;
        let v3 = x - z[1], v1 = a1 * z[0] + a2 * v3, v2 = z[1] + a2 * z[0] + a3 * v3;
        z[0] = 2 * v1 - z[0]; z[1] = 2 * v2 - z[1]; x += (v2 - x) * this.fWet;
        v3 = y - z[3]; v1 = a1 * z[2] + a2 * v3; v2 = z[3] + a2 * z[2] + a3 * v3;
        z[2] = 2 * v1 - z[2]; z[3] = 2 * v2 - z[3]; y += (v2 - y) * this.fWet;
      } else if (z[0] !== 0 || z[1] !== 0) z.fill(0);
      // gate, then pan
      const gt = flags[0] ? 1 - amt[0] : 1; this.gate = gt + (this.gate - gt) * fast;
      const tl = flags[6] && this.odd ? 1 - amt[6] : 1, tr = flags[6] && !this.odd ? 1 - amt[6] : 1;
      this.gl = tl + (this.gl - tl) * fast; this.gr = tr + (this.gr - tr) * fast;
      x *= this.gate * this.gl; y *= this.gate * this.gr;
      // echo: the step is sent, its tail rings on over the next ones, crossed left and right
      const st = flags[7] ? amt[7] : 0; this.send = st + (this.send - st) * fast;
      const e = (f - echoLen) & MASK, bL = eL[e], bR = eR[e];
      eL[w] = x * this.send + bR * 0.55; eR[w] = y * this.send + bL * 0.55;
      if (Math.abs(eL[w]) < 1e-9) eL[w] = 0; if (Math.abs(eR[w]) < 1e-9) eR[w] = 0;
      oL[i] = x + bL * 0.7; oR[i] = y + bR * 0.7;
    }
  }
}

// ITU-R BS.1770 loudness: momentary (400 ms), short term (3 s), integrated (gated), plus the left/right correlation
class LoudnessCore {
  constructor(sr, k) {
    this.k = k; this.z = new Float64Array(16); this.hop = Math.round(sr / 10); this.n = 0;
    this.sum = 0; this.ll = 0; this.rr = 0; this.lr = 0; this.corr = 0;
    this.blocks = new Float64Array(30); this.b = 0; this.count = 0;
    this.hist = new Uint32Array(800); this.histE = new Float64Array(800); // 0.1 LU boxes from -70 to +10
    this.m = -99; this.s = -99; this.i = -99;
  }
  reset() { this.hist.fill(0); this.histE.fill(0); this.i = -99; }
  tick(x, y) {
    const k = this.k, z = this.z;
    let v = x;
    let a = k.b0Stage1 * v + k.b1Stage1 * z[0] + k.b2Stage1 * z[1] - k.a1Stage1 * z[2] - k.a2Stage1 * z[3];
    z[1] = z[0]; z[0] = v; z[3] = z[2]; z[2] = a;
    const l = k.b0Stage2 * a + k.b1Stage2 * z[4] + k.b2Stage2 * z[5] - k.a1Stage2 * z[6] - k.a2Stage2 * z[7];
    z[5] = z[4]; z[4] = a; z[7] = z[6]; z[6] = l;
    v = y;
    a = k.b0Stage1 * v + k.b1Stage1 * z[8] + k.b2Stage1 * z[9] - k.a1Stage1 * z[10] - k.a2Stage1 * z[11];
    z[9] = z[8]; z[8] = v; z[11] = z[10]; z[10] = a;
    const r = k.b0Stage2 * a + k.b1Stage2 * z[12] + k.b2Stage2 * z[13] - k.a1Stage2 * z[14] - k.a2Stage2 * z[15];
    z[13] = z[12]; z[12] = a; z[15] = z[14]; z[14] = r;
    this.sum += l * l + r * r; this.ll += x * x; this.rr += y * y; this.lr += x * y;
    if (++this.n < this.hop) return false;
    this.close();
    return true;
  }
  close() {
    this.blocks[this.b] = this.sum / this.n; this.b = (this.b + 1) % 30; this.count = Math.min(30, this.count + 1);
    const c = this.ll * this.rr > 1e-12 ? this.lr / Math.sqrt(this.ll * this.rr) : 0;
    this.corr += (c - this.corr) * 0.3;
    this.n = 0; this.sum = 0; this.ll = 0; this.rr = 0; this.lr = 0;
    const mean = (n) => { let e = 0; const c = Math.min(n, this.count); for (let j = 1; j <= c; j++) e += this.blocks[(this.b - j + 30) % 30]; return e / Math.max(1, c); };
    const db = (e) => (e > 1e-10 ? -0.691 + 10 * Math.log10(e) : -99);
    const e4 = mean(4);
    this.m = db(e4); this.s = db(mean(30));
    if (this.count >= 4 && this.m > -70) { const h = Math.min(799, Math.floor((this.m + 70) * 10)); this.hist[h]++; this.histE[h] += e4; }
    let e = 0, n = 0; for (let j = 0; j < 800; j++) { e += this.histE[j]; n += this.hist[j]; }
    if (!n) return;
    const from = Math.max(0, Math.ceil((db(e / n) - 10 + 70) * 10));
    e = 0; n = 0; for (let j = from; j < 800; j++) { e += this.histE[j]; n += this.hist[j]; }
    if (n) this.i = db(e / n);
  }
}

// Look-ahead limiter that also sees the peaks between the samples (4x, 12-tap interpolation)
class LimiterCore {
  constructor(sr) {
    const A = Math.round(sr * 0.003), D = 6;
    this.delay = A + D; this.win = A; this.size = A + D + 8;
    this.L = new Float32Array(this.size); this.R = new Float32Array(this.size); this.w = 0;
    this.hist = [new Float32Array(24), new Float32Array(24)]; this.h = 0;
    this.taps = [0.25, 0.5, 0.75].map((ph) => Float32Array.from({ length: 12 }, (_, i) => { const t = i - 5 - ph; return (Math.sin(Math.PI * t) / (Math.PI * t)) * (0.5 + 0.5 * Math.cos((Math.PI * t) / 6.5)); }));
    this.q = new Float64Array(A + 1); this.qi = new Float64Array(A + 1); this.qa = 0; this.qn = 0; // increasing gains, oldest first
    this.avg = new Float64Array(A).fill(1); this.ai = 0; this.sum = A;
    this.env = 1; this.rel = Math.exp(-1 / (sr * 0.12)); this.t = 0;
    this.on = false; this.ceil = 0.89; this.minGain = 1;
    this.outL = 0; this.outR = 0;
  }
  // the highest value around the sample that entered 6 ticks ago, itself and the 3 points that follow it
  peak(ch) {
    const h = this.hist[ch], o = this.h; let top = Math.abs(h[o + 5]);
    for (let p = 0; p < 3; p++) { const c = this.taps[p]; let s = 0; for (let i = 0; i < 12; i++) s += c[i] * h[o + i]; s = Math.abs(s); if (s > top) top = s; }
    return top;
  }
  tick(x, y) {
    this.h = (this.h + 1) % 12; // the last 12 samples are always contiguous, oldest first
    const a = (this.h + 11) % 12;
    this.hist[0][a] = this.hist[0][a + 12] = x; this.hist[1][a] = this.hist[1][a + 12] = y;
    const pk = Math.max(this.peak(0), this.peak(1));
    const need = this.on && pk > this.ceil ? this.ceil / pk : 1;
    const q = this.q, qi = this.qi, cap = q.length, W = this.win, t = this.t++;
    while (this.qn && q[(this.qa + this.qn - 1) % cap] >= need) this.qn--;
    const e = (this.qa + this.qn) % cap; q[e] = need; qi[e] = t; this.qn++;
    if (qi[this.qa] <= t - W) { this.qa = (this.qa + 1) % cap; this.qn--; }
    const low = q[this.qa];
    this.env = low < this.env ? low : low + (this.env - low) * this.rel;
    this.sum += this.env - this.avg[this.ai]; this.avg[this.ai] = this.env;
    if (++this.ai === W) { this.ai = 0; let s = 0; for (let i = 0; i < W; i++) s += this.avg[i]; this.sum = s; } // no rounding drift
    const g = Math.min(1, this.sum / W);
    if (g < this.minGain) this.minGain = g;
    const S = this.size; this.L[this.w] = x; this.R[this.w] = y;
    const r = (this.w - this.delay + S) % S; this.w = (this.w + 1) % S;
    this.outL = this.L[r] * g; this.outR = this.R[r] * g;
  }
}

class FinalCore {
  constructor(sr, k, memorySeconds) {
    this.lim = new LimiterCore(sr); this.out = new LoudnessCore(sr, k); this.in = new LoudnessCore(sr, k);
    this.size = Math.round(sr * memorySeconds); this.mL = new Float32Array(this.size); this.mR = new Float32Array(this.size);
    this.from = -1; this.end = 0;
    this.gain = 1; this.width = 1; this.mono = 0; this.g = 1; this.wd = 1; this.mn = 0; this.lp = 0;
    this.lpK = 1 - Math.exp((-2 * Math.PI * 130) / sr); this.glide = Math.exp(-1 / (sr * 0.08));
    this.tp = 0; this.tpMax = 0; this.meter = null;
  }
  set(m) {
    if (m.gain !== undefined) this.gain = m.gain;
    if (m.width !== undefined) this.width = m.width;
    if (m.mono !== undefined) this.mono = m.mono;
    if (m.limit !== undefined) this.lim.on = m.limit;
    if (m.ceil !== undefined) this.lim.ceil = m.ceil;
    if (m.reset) { this.out.reset(); this.in.reset(); this.tpMax = 0; }
  }
  process(iL, iR, pL, pR, oL, oR, frame) {
    const lim = this.lim, k = this.glide;
    const hole = this.from < 0 ? this.size : frame - this.end; // the browser stops calling while nothing plays: that time was silence
    if (hole < 0 || hole >= this.size) this.from = frame;
    else for (let i = 0; i < hole; i++) { const w = (this.end + i) % this.size; this.mL[w] = 0; this.mR[w] = 0; }
    for (let i = 0; i < iL.length; i++) {
      this.g = this.gain + (this.g - this.gain) * k; this.wd = this.width + (this.wd - this.width) * k; this.mn = this.mono + (this.mn - this.mono) * k;
      const mid = (iL[i] + iR[i]) * 0.5; let side = (iL[i] - iR[i]) * 0.5;
      this.lp += (side - this.lp) * this.lpK;
      side = (side - this.lp * this.mn) * this.wd;
      lim.tick((mid + side) * this.g, (mid - side) * this.g);
      const x = lim.outL, y = lim.outR;
      oL[i] = x; oR[i] = y;
      const p = Math.max(Math.abs(x), Math.abs(y)); if (p > this.tp) this.tp = p;
      const w = (frame + i) % this.size; this.mL[w] = x; this.mR[w] = y;
      this.in.tick(pL[i], pR[i]);
      if (this.out.tick(x, y)) {
        this.tpMax = Math.max(this.tpMax, this.tp);
        this.meter = { m: this.out.m, s: this.out.s, i: this.out.i, corr: this.out.corr, inM: this.in.m, inS: this.in.s, inI: this.in.i, peak: this.tp, peakMax: this.tpMax, gr: lim.minGain, from: Math.max(this.from, frame + i - this.size + 1), at: frame + i };
        this.tp = 0; lim.minGain = 1;
      }
    }
    this.end = frame + iL.length;
  }
  // a piece of the memory, in order
  read(start, n) {
    const l = new Float32Array(n), r = new Float32Array(n), a = ((start % this.size) + this.size) % this.size, first = Math.min(n, this.size - a);
    l.set(this.mL.subarray(a, a + first)); r.set(this.mR.subarray(a, a + first));
    if (first < n) { l.set(this.mL.subarray(0, n - first), first); r.set(this.mR.subarray(0, n - first), first); }
    return [l, r];
  }
}

if (typeof exportsBox !== "undefined") Object.assign(exportsBox, { StepFxCore, LoudnessCore, LimiterCore, FinalCore });

if (typeof registerProcessor !== "undefined") {
  const QUIET = new Float32Array(128);
  const pair = (input) => (input && input[0] ? [input[0], input[1] || input[0]] : [QUIET, QUIET]);
  registerProcessor("studio-step", class extends AudioWorkletProcessor {
    constructor() { super(); this.core = new StepFxCore(sampleRate); this.port.onmessage = (e) => { if (e.data.stop) this.dead = true; else this.core.set(e.data); }; }
    process(inputs, outputs) { const [l, r] = pair(inputs[0]); this.core.process(l, r, outputs[0][0], outputs[0][1], currentFrame); return !this.dead; }
  });
  const PIECE = 16384; // the memory is handed over piece by piece: a minute copied at once would stop the sound
  registerProcessor("studio-final", class extends AudioWorkletProcessor {
    constructor(o) {
      super();
      this.core = new FinalCore(sampleRate, o.processorOptions.k, o.processorOptions.memory); this.jobs = [];
      this.port.onmessage = (e) => { const d = e.data; if (d.stop) this.dead = true; else if (d.grab) this.jobs.push({ ...d.grab, at: d.grab.start }); else this.core.set(d); };
    }
    process(inputs, outputs) {
      const [l, r] = pair(inputs[0]), [pl, pr] = pair(inputs[1]);
      this.core.process(l, r, pl, pr, outputs[0][0], outputs[0][1], currentFrame);
      if (this.core.meter) { this.port.postMessage({ meter: this.core.meter }); this.core.meter = null; }
      const j = this.jobs[0];
      if (j && this.core.end >= Math.min(j.end, j.at + PIECE)) {
        const n = Math.min(PIECE, j.end - j.at), [a, b] = this.core.read(j.at, n);
        this.port.postMessage({ piece: { id: j.id, offset: j.at - j.start, l: a, r: b, last: j.at + n >= j.end } }, [a.buffer, b.buffer]);
        j.at += n; if (j.at >= j.end) this.jobs.shift();
      }
      return !this.dead;
    }
  });
}
