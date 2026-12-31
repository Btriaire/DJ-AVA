// The one engine behind the 26 synthesizers. Live it runs in an AudioWorklet; the loops sent to a deck or to AVA Studio run the very same
// code in an OfflineAudioContext, so what is sent is what was heard; scripts/check-vst.ts runs it under Node. A patch (see lib/vstModels.ts)
// says what the instrument is made of (its source, its filter, its room) and where its knobs are. The waves are drawn on the main thread.

const CH = 16; // the engine thinks every 16 samples: pitch, filter and envelopes move in straight lines in between
const N = 2048, VOICES = 12;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const soft = (x) => (x > 3 ? 1 : x < -3 ? -1 : (x * (27 + x * x)) / (27 + 9 * x * x));
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const SIN = Float32Array.from({ length: 4098 }, (_, i) => Math.sin((2 * Math.PI * i) / 4096));
const sin1 = (p) => { const x = (p - Math.floor(p)) * 4096, i = x | 0; return SIN[i] + (SIN[i + 1] - SIN[i]) * (x - i); };
const QUIET = new Float32Array(21 * (N + 1));
const TABS = {}; // the waves, shared by every instrument of the page

// ---- what is struck: partials (times the note), their level, how fast they die, how far their twin beats, the noise of the blow ----
const METALS = {
  pipe: { r: [1, 2.756, 5.404, 8.933, 13.34, 18.64], a: [1, 0.72, 0.5, 0.34, 0.2, 0.12], t: 0.9, fall: 0.55, beat: 0.0016, noise: 0.35, tone: 3200 },
  rail: { r: [1, 1.58, 2.76, 3.91, 5.4, 7.13, 8.93, 11.2, 13.34, 16.1], a: [0.8, 0.5, 1, 0.6, 0.8, 0.42, 0.5, 0.3, 0.26, 0.16], t: 1.5, fall: 0.35, beat: 0.0011, noise: 0.5, tone: 5200 },
  anvil: { r: [1, 1.41, 2.09, 2.83, 3.64, 4.35, 5.87, 7.21, 9.1, 11.3], a: [0.5, 0.42, 0.9, 0.7, 1, 0.66, 0.6, 0.5, 0.34, 0.22], t: 0.5, fall: 0.25, beat: 0.0023, noise: 0.75, tone: 6400 },
  gong: { r: [1, 1.26, 1.52, 1.93, 2.31, 2.68, 3.11, 3.55, 4.2, 4.9, 5.7, 6.6], a: [1, 0.6, 0.7, 0.55, 0.6, 0.45, 0.5, 0.4, 0.36, 0.3, 0.26, 0.2], t: 3.4, fall: 0.3, beat: 0.0034, noise: 0.18, tone: 1800, bloom: 0.12 },
  glass: { r: [1, 2.32, 4.25, 6.63, 9.38, 12.2], a: [1, 0.55, 0.45, 0.3, 0.22, 0.14], t: 0.8, fall: 0.5, beat: 0.0008, noise: 0.22, tone: 8800 },
  sheet: { r: [1, 1.19, 1.43, 1.71, 2.06, 2.44, 2.91, 3.47, 4.13, 5.02, 6.1, 7.4], a: [0.5, 0.6, 0.7, 0.8, 0.9, 1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4], t: 1.1, fall: 0.15, beat: 0.0061, noise: 0.9, tone: 3800, bloom: 0.03 },
  hammer: { r: [1, 1.5, 2.2, 3.4, 5.9, 8.1], a: [1, 0.7, 0.4, 0.4, 0.5, 0.3], t: 0.2, fall: 0.4, beat: 0.002, noise: 1, tone: 2300, drop: 7 },
  chain: { r: [2.1, 3.3, 4.9, 6.2, 7.7, 9.3, 11.4, 13.1], a: [0.4, 0.6, 0.8, 1, 0.9, 0.8, 0.6, 0.5], t: 0.09, fall: 0.1, beat: 0.004, noise: 0.6, tone: 7200, hits: 9 },
  spring: { r: [1, 1.9, 2.9, 4.1, 5.6, 7.4], a: [1, 0.7, 0.6, 0.5, 0.4, 0.3], t: 0.7, fall: 0.3, beat: 0.003, noise: 0.2, tone: 2600, drop: 19 },
};
// ---- what sings: five resonances per vowel (Hz, level, width), from the closed "ou" to the open "a" and the bright "i"; and the body of a violin ----
const VOWELS = [
  [[350, 1, 45], [600, 0.32, 65], [2700, 0.11, 110], [2900, 0.13, 120], [3300, 0.05, 130]],
  [[400, 1, 45], [800, 0.42, 80], [2600, 0.22, 100], [2800, 0.2, 120], [3000, 0.06, 130]],
  [[650, 1, 85], [1080, 0.6, 95], [2650, 0.4, 125], [2900, 0.34, 130], [3250, 0.1, 140]],
  [[400, 1, 70], [1700, 0.32, 85], [2600, 0.34, 100], [3200, 0.28, 120], [3580, 0.12, 125]],
  [[290, 1, 45], [1870, 0.3, 95], [2800, 0.24, 105], [3250, 0.2, 120], [3540, 0.09, 125]],
];
// the consonant before the vowel: seconds, where the first two resonances come from (0: the vowel's), the upper ones, the voice, the breath, the hiss
const SAY = { m: [0.12, 240, 0, 0.05, 0.75, 0, 0], n: [0.1, 240, 1500, 0.12, 0.65, 0, 0], l: [0.09, 310, 1050, 0.3, 0.6, 0, 0], b: [0.06, 200, 700, 0.25, 0.3, 0.3, 0], d: [0.065, 260, 1800, 0.5, 0.3, 0.6, 0.5], t: [0.075, 0, 1800, 0.6, 0.02, 0.4, 1.1], h: [0.12, 0, 0, 0.8, 0.12, 1.1, 0.05], s: [0.15, 0, 0, 0.5, 0, 0, 0.9] };
const LIFT = [1, 1.25, 1.7, 2.1, 2.3], AIR = 1.1; // measured on twelve sung stems: what a mouth sends above 2.5 kHz
const VIOLIN = [[290, 0.7, 90], [560, 0.8, 140], [1150, 0.6, 260], [2400, 0.7, 500], [3600, 0.4, 700]];
// ---- the rooms: size, seconds, damping, distance; "hansa" is the big hall by the Berlin wall where the sounds of 1983-86 were played back and re-recorded ----
const SPACES = {
  hall: { z: 1, t: 2.6, d: 0.4, pre: 18 }, plate: { z: 0.62, t: 1.7, d: 0.22, pre: 4 }, room: { z: 0.36, t: 0.6, d: 0.45, pre: 2, early: 0.5 },
  hansa: { z: 1.4, t: 3.3, d: 0.6, pre: 26, early: 0.9 }, spring: { z: 0.5, t: 1.8, d: 0.5, pre: 0, chirp: true }, gated: { z: 0.55, t: 2.6, d: 0.18, pre: 0, gate: 0.24, early: 0.6 }, shimmer: { z: 1.25, t: 4.2, d: 0.35, pre: 12, up: 0.42 },
};
// chorus: [delay ms, depth ms, phase, left, right] of each tap, and its two speeds
const CHORUS = {
  juno: { taps: [[3.4, 1.75, 0, 1, 0], [3.4, 1.75, 0.5, 0, 1]], hz: 0.51, fast: 0, dry: 0.8 },
  ensemble: { taps: [[6, 1.6, 0, 1, 0.1], [6.4, 1.6, 0.333, 0.6, 0.6], [6.8, 1.6, 0.667, 0.1, 1]], hz: 0.62, fast: 6.1, dry: 0.25 },
  wide: { taps: [[9, 1.4, 0, 0.8, 0], [13, 1.7, 0.37, 0, 0.8], [17, 1.2, 0.61, 0.5, 0.1], [21, 1.5, 0.83, 0.1, 0.5]], hz: 0.37, fast: 0, dry: 0.85 },
};

class Env { // 1 rises, 2 falls to its plateau, 3 let go
  constructor() { this.v = 0; this.s = 0; }
  step(a, d, sus, r) {
    if (this.s === 1) { this.v += (1.3 - this.v) * a; if (this.v >= 1) { this.v = 1; this.s = 2; } }
    else if (this.s === 2) this.v += (sus - this.v) * d;
    else if (this.s === 3) { this.v -= this.v * r; if (this.v < 0.0002) { this.v = 0; this.s = 0; } }
    return this.v;
  }
}

// between two samples of a record, along a curve: a note moved up or down keeps its brightness
const cubic = (x, k, t) => { const b = x[k], c = x[k + 1] || 0, a = k ? x[k - 1] : b, d = x[k + 2] || 0; return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); };
class Twice {
  constructor() { this.x = new Float64Array(6); this.y = new Float64Array(10); }
  up(X, Y) {
    const h = this.x;
    for (let i = 0; i < CH; i++) {
      const x = Math.abs(X[i]) < 1e-20 ? 0 : X[i];
      Y[2 * i] = h[3];
      Y[2 * i + 1] = (150 * (h[3] + h[4]) - 25 * (h[2] + h[5]) + 3 * (h[1] + x)) / 256;
      h[0] = h[1]; h[1] = h[2]; h[2] = h[3]; h[3] = h[4]; h[4] = h[5]; h[5] = x;
    }
    for (let i = 0; i < 6; i++) if (Math.abs(h[i]) < 1e-20) h[i] = 0;
  }
  down(Y, X) {
    const h = this.y, n = 2 * CH;
    for (let i = 0; i < CH; i++) {
      const c = 2 * i - 4;
      const a = c < 0 ? h[c + 9] : Y[c], b = c - 1 < 0 ? h[c + 8] : Y[c - 1], d = c + 1 < 0 ? h[c + 10] : Y[c + 1];
      const e = c - 3 < 0 ? h[c + 6] : Y[c - 3], f = c + 3 < 0 ? h[c + 12] : Y[c + 3], g = c - 5 < 0 ? h[c + 4] : Y[c - 5], k = c + 5 < 0 ? h[c + 14] : Y[c + 5];
      X[i] = (256 * a + 150 * (b + d) - 25 * (e + f) + 3 * (g + k)) / 512;
    }
    for (let i = 0; i < 9; i++) { const t = Y[n - 9 + i]; h[i] = Math.abs(t) < 1e-20 ? 0 : t; }
    h[9] = 0;
  }
  clear() { this.x.fill(0); this.y.fill(0); }
}
class Voice {
  constructor() {
    this.on = false; this.age = 0; this.midi = -1; this.pitch = 60; this.target = 60; this.vel = 1; this.acc = 0; this.off = -1; this.start = 0; this.held = false; this.pan = 0;
    this.env = new Env(); this.fenv = new Env(); this.amp = 0; this.g = [0, 0]; this.ph = new Float64Array(26); this.dr = 0; this.wander = 0; this.curve = null; this.dyn = null; this.cs = 0.01;
    this.z = new Float64Array(8); // filter memory, four stages on each side
    this.tw = [new Twice(), new Twice()];
    this.re = new Float64Array(24); this.im = new Float64Array(24); this.cr = new Float64Array(24); this.ci = new Float64Array(24); this.gl = new Float32Array(24); this.gr = new Float32Array(24); this.parts = 0; // partials of a struck object
    this.fz = new Float64Array(24); this.nz = 0; this.nb = [0, 0]; this.hits = 0; this.next = 0; this.idx = 0; this.idx2 = 0; this.perc = 0; this.click = 0; this.sub = 1;
    this.line = null; this.lw = 0; this.ap = 0; this.lp = 0; // the string
    this.sp = 0; this.fb = 0;
  }
}

class Biquad {
  constructor() { this.b0 = 1; this.b1 = this.b2 = this.a1 = this.a2 = 0; this.zl1 = this.zl2 = this.zr1 = this.zr2 = 0; this.flat = true; }
  shelf(type, f, db, sr, q = 0.7) {
    this.flat = Math.abs(db) < 0.05; const A = 10 ** (db / 40), w = (2 * Math.PI * f) / sr, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q), sq = 2 * Math.sqrt(A) * al; let b0, b1, b2, a0, a1, a2;
    if (type === "low") { b0 = A * (A + 1 - (A - 1) * c + sq); b1 = 2 * A * (A - 1 - (A + 1) * c); b2 = A * (A + 1 - (A - 1) * c - sq); a0 = A + 1 + (A - 1) * c + sq; a1 = -2 * (A - 1 + (A + 1) * c); a2 = A + 1 + (A - 1) * c - sq; }
    else if (type === "high") { b0 = A * (A + 1 + (A - 1) * c + sq); b1 = -2 * A * (A - 1 + (A + 1) * c); b2 = A * (A + 1 + (A - 1) * c - sq); a0 = A + 1 - (A - 1) * c + sq; a1 = 2 * (A - 1 - (A + 1) * c); a2 = A + 1 - (A - 1) * c - sq; }
    else { b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * c; a2 = 1 - al / A; }
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0;
  }
  highpass(f, sr) { this.flat = f < 12; const w = (2 * Math.PI * f) / sr, c = Math.cos(w), al = Math.sin(w) / 1.414, a0 = 1 + al; this.b0 = this.b2 = (1 + c) / 2 / a0; this.b1 = -(1 + c) / a0; this.a1 = (-2 * c) / a0; this.a2 = (1 - al) / a0; }
  run(L, R, n) {
    if (this.flat) return;
    const { b0, b1, b2, a1, a2 } = this; let { zl1, zl2, zr1, zr2 } = this;
    for (let i = 0; i < n; i++) {
      const x = L[i], y = b0 * x + zl1; zl1 = b1 * x - a1 * y + zl2; zl2 = b2 * x - a2 * y; L[i] = y;
      const u = R[i], v = b0 * u + zr1; zr1 = b1 * u - a1 * v + zr2; zr2 = b2 * u - a2 * v; R[i] = v;
    }
    this.zl1 = zl1; this.zl2 = zl2; this.zr1 = zr1; this.zr2 = zr2;
  }
}

class Chorus {
  constructor(sr) { this.sr = sr; this.b = new Float32Array(4096); this.w = 0; this.p1 = 0; this.p2 = 0; this.d = new Float64Array(4); this.wet = 0; }
  run(L, R, n, kind, amount) {
    if (amount < 0.005 && this.wet < 0.001) { this.wet = 0; return; }
    const k = CHORUS[kind] || CHORUS.wide, { b, d, sr } = this, wet0 = this.wet, wet1 = wet0 + (amount - wet0) * 0.05; this.wet = wet1;
    this.p1 += ((amount > 0.55 ? 1.6 : 1) * k.hz * n) / sr; this.p2 += (k.fast * n) / sr; if (this.p1 > 1) this.p1 -= 1; if (this.p2 > 1) this.p2 -= 1;
    const T = k.taps, w = this.w;
    for (let i = 0; i < n; i++) { b[(w + i) & 4095] = (L[i] + R[i]) * 0.5; const dry = 1 - (1 - k.dry) * (wet0 + ((wet1 - wet0) * i) / n); L[i] *= dry; R[i] *= dry; }
    for (let t = 0; t < T.length; t++) {
      const [ms, dep, ph, gl, gr] = T[t], x = (this.p1 + ph) % 1, tri = 4 * Math.abs(x - 0.5) - 1, to = ((ms + dep * (k.fast ? sin1(x) * 0.8 + sin1(this.p2 + ph) * 0.12 : tri)) * sr) / 1000, from = d[t] || to, st = (to - from) / n; d[t] = to;
      for (let i = 0; i < n; i++) { const a = w + i - (from + st * i), j = Math.floor(a), f = a - j, y = (b[j & 4095] + (b[(j + 1) & 4095] - b[j & 4095]) * f) * (wet0 + ((wet1 - wet0) * i) / n); L[i] += y * gl; R[i] += y * gr; }
    }
    this.w = (w + n) & 4095;
  }
}

class Echo { // left, right, left: each repeat a little darker, and driven like a tape
  constructor(sr) { this.sr = sr; this.n = 1 << 17; this.l = new Float32Array(this.n); this.r = new Float32Array(this.n); this.w = 0; this.t = 0; this.lp = [0, 0]; this.hp = [0, 0]; }
  clear() { this.l.fill(0); this.r.fill(0); this.lp.fill(0); this.hp.fill(0); this.dirty = false; }
  run(L, R, OL, OR, n, seconds, fb, wet) {
    this.dirty = true;
    const want = clamp(seconds * this.sr, 64, this.n - 64), m = this.n - 1, { l, r, lp, hp } = this; if (!this.t) this.t = want;
    if (Math.abs(want - this.t) > this.sr * 0.25) this.t = want;
    for (let i = 0; i < n; i++) {
      this.t += (want - this.t) * 0.0004; const a = this.w - this.t, j = Math.floor(a), f = a - j, x = l[j & m] + (l[(j + 1) & m] - l[j & m]) * f, y = r[j & m] + (r[(j + 1) & m] - r[j & m]) * f;
      lp[0] += (x - lp[0]) * 0.36; lp[1] += (y - lp[1]) * 0.36; hp[0] += (lp[0] - hp[0]) * 0.022; hp[1] += (lp[1] - hp[1]) * 0.022;
      const u = lp[0] - hp[0], v = lp[1] - hp[1];
      l[this.w & m] = soft((L[i] + R[i]) * 0.5 + v * fb) + 1e-18; r[this.w & m] = soft(u * (0.35 + fb)) + 1e-18; this.w = (this.w + 1) & m;
      OL[i] += u * wet; OR[i] += v * wet;
    }
  }
}

class Room {
  constructor(sr) {
    this.sr = sr; this.pre = new Float32Array(8192); this.pw = 0; this.kind = ""; this.lines = []; this.lp = new Float64Array(8); this.w = 0; this.chirp = new Float64Array(40); this.gate = 0; this.up = new Float32Array(8192); this.uw = 0; this.ur = 0; this.level = 0;
    for (let i = 0; i < 8; i++) this.lines.push(new Float32Array(8192));
  }
  set(kind) {
    if (kind === this.kind) return;
    this.kind = kind; const s = (this.s = SPACES[kind] || SPACES.hall), k = this.sr / 44100;
    this.len = [1433, 1601, 1867, 2053, 2251, 2399, 2617, 2797].map((x) => Math.min(8000, Math.round(x * s.z * k)));
    this.fb = this.len.map((x) => 10 ** ((-3 * x) / (this.sr * s.t)));
    this.early = [11, 17, 25, 34, 46, 61].map((ms) => Math.round((ms * this.sr) / 1000));
  }
  clear() { for (const l of this.lines) l.fill(0); this.pre.fill(0); this.up.fill(0); this.lp.fill(0); this.dirty = false; }
  run(L, R, OL, OR, n, wet) {
    this.dirty = true;
    const { s, len, fb, lines, lp, pre } = this, pd = Math.round((s.pre * this.sr) / 1000) + 1, damp = 1 - s.d * 0.85, m = 8191, o = this.o || (this.o = new Float64Array(8));
    for (let i = 0; i < n; i++) {
      let x = (L[i] + R[i]) * 0.5 + 1e-18;
      if (s.chirp) { const c = this.chirp; for (let j = 0; j < 40; j += 2) { const y = c[j] - 0.62 * x; c[j] = x + 0.62 * y; x = y; } } // a spring sends the lows after the highs
      if (s.up) { // an octave above, fed back into the hall
        const U = this.up; this.ur += 1; if (this.ur >= 4096) this.ur -= 4096; const a = this.ur, b = (a + 2048) % 4096, ra = (this.uw - 4096 + a) & m, rb = (this.uw - 4096 + b) & m, g = Math.abs(a / 2048 - 1);
        x += (U[ra] * (1 - g) + U[rb] * g) * s.up;
      }
      pre[this.pw] = x; x = pre[(this.pw - pd) & m];
      let el = 0, er = 0;
      if (s.early) for (let j = 0; j < 6; j++) { const y = pre[(this.pw - this.early[j]) & m] * (0.9 - j * 0.12); if (j & 1) er += y; else el += y; }
      this.pw = (this.pw + 1) & m;
      let sum = 0;
      for (let j = 0; j < 8; j++) { const y = lines[j][(this.w - len[j]) & m]; lp[j] += (y - lp[j]) * damp; o[j] = lp[j] * fb[j]; sum += o[j]; }
      sum *= 0.25;
      for (let j = 0; j < 8; j++) lines[j][this.w] = o[j] - sum + (j & 1 ? -x : x) * 0.35;
      this.w = (this.w + 1) & m;
      let a = (o[0] - o[2] + o[4] - o[6]) * 0.55 + el * (s.early || 0) * 0.32, b = (o[1] - o[3] + o[5] - o[7]) * 0.55 + er * (s.early || 0) * 0.32;
      if (s.up) { this.up[this.uw] = (a + b) * 0.4; this.uw = (this.uw + 1) & m; }
      if (s.gate) { const v = Math.abs(L[i]) + Math.abs(R[i]); this.level += (v > this.level ? 0.02 : 0.0002) * (v - this.level); if (v > this.level * 1.5 && v > 0.02) this.gate = s.gate * this.sr; this.gate--; const g = this.gate > 0 ? 1 : Math.max(0, 1 + this.gate / (0.02 * this.sr)); a *= g * 1.5; b *= g * 1.5; }
      OL[i] += a * wet; OR[i] += b * wet;
    }
  }
}

class Rotor { // the turning horn and drum of a Leslie cabinet: pitch, level and place move together, and it takes a second to speed up
  constructor(sr) { this.sr = sr; this.b = new Float32Array(1024); this.w = 0; this.h = 0; this.d = 0.3; this.vh = 0.8; this.vd = 0.7; this.lo = 0; }
  run(L, R, n, fast) {
    const m = 1023, { b, sr } = this;
    this.vh += ((fast ? 6.7 : 0.8) - this.vh) * (n / sr) * (fast ? 1.6 : 1); this.vd += ((fast ? 5.8 : 0.68) - this.vd) * (n / sr) * 0.55;
    for (let i = 0; i < n; i++) {
      const x = (L[i] + R[i]) * 0.5; this.lo += (x - this.lo) * 0.108; b[this.w] = x - this.lo; this.h += this.vh / sr; this.d += this.vd / sr;
      const a = sin1(this.h), c = sin1(this.h + 0.25), t1 = this.w - (30 + 15 * a), t2 = this.w - (30 + 15 * c), j1 = Math.floor(t1), j2 = Math.floor(t2);
      const y1 = b[j1 & m] + (b[(j1 + 1) & m] - b[j1 & m]) * (t1 - j1), y2 = b[j2 & m] + (b[(j2 + 1) & m] - b[j2 & m]) * (t2 - j2), e = sin1(this.d), f = sin1(this.d + 0.25);
      L[i] = y1 * (0.72 - 0.3 * a) + this.lo * (0.85 - 0.16 * e); R[i] = y2 * (0.72 - 0.3 * c) + this.lo * (0.85 - 0.16 * f); this.w = (this.w + 1) & m;
    }
  }
}

const BANDS = 18;
class Talk { // the voice of the song opens eighteen bands of the synthesizer: it speaks with the synthesizer's sound
  constructor(sr) {
    this.c = new Float64Array(BANDS * 3); this.m = new Float64Array(BANDS * 2); this.k = new Float64Array(BANDS * 4); this.e = new Float64Array(BANDS); this.hp = 0; this.up = 1 - Math.exp(-1 / (0.0025 * sr)); this.dn = 1 - Math.exp(-1 / (0.03 * sr));
    for (let i = 0; i < BANDS; i++) { const f = 130 * (7600 / 130) ** (i / (BANDS - 1)), w = (2 * Math.PI * f) / sr, al = Math.sin(w) / (2 * 4.6), a0 = 1 + al; this.c[i * 3] = al / a0; this.c[i * 3 + 1] = (-2 * Math.cos(w)) / a0; this.c[i * 3 + 2] = (1 - al) / a0; }
  }
  run(L, R, V, n) {
    const { c, m, k, e } = this;
    for (let i = 0; i < n; i++) {
      const x = V[i], l = L[i], r = R[i]; let a = 0, b = 0;
      for (let j = 0, q = 0, s = 0, t = 0; j < BANDS; j++, q += 3, s += 2, t += 4) {
        const b0 = c[q], a1 = c[q + 1], a2 = c[q + 2], y = b0 * x + m[s]; m[s] = m[s + 1] - a1 * y; m[s + 1] = -b0 * x - a2 * y;
        const v = y < 0 ? -y : y; e[j] += (v - e[j]) * (v > e[j] ? this.up : this.dn);
        const yl = b0 * l + k[t]; k[t] = k[t + 1] - a1 * yl; k[t + 1] = -b0 * l - a2 * yl; const yr = b0 * r + k[t + 2]; k[t + 2] = k[t + 3] - a1 * yr; k[t + 3] = -b0 * r - a2 * yr;
        a += yl * e[j]; b += yr * e[j];
      }
      this.hp += (x - this.hp) * 0.5; const air = (x - this.hp) * 0.5; // the s and the t of the words
      L[i] = a * 26 + air; R[i] = b * 26 + air;
    }
  }
}

class VstCore {
  constructor(sr) {
    this.sr = sr; this.dt = CH / sr; this.frame = 0; this.q = []; this.own = {}; this.smp = null; this.voices = Array.from({ length: VOICES }, (_, i) => Object.assign(new Voice(), { card: [1, 2, 3].map((k) => 2 * ((i * 0.618034 * k + k * 0.377) % 1) - 1) })); this.keys = []; this.count = 0; this.last = 60; this.seed = 12345;
    this.L = new Float32Array(CH); this.R = new Float32Array(CH); this.T = new Float32Array(CH); this.BL = new Float32Array(CH); this.BR = new Float32Array(CH); this.OL = new Float32Array(CH); this.OR = new Float32Array(CH); this.Y2 = new Float64Array(2 * CH); this.tw = [new Twice(), new Twice()];
    this.lfo = 0; this.lfoV = 0; this.vib = 0; this.sh = 0; this.bend = 0; this.mod = 0; this.duck = 1; this.duckK = 0.01; this.duckTo = 1; this.bpm = 124; this.quiet = 1e9; this.sm = null; this.ext = new Voice(); this.follow = 0;
    this.hp = new Biquad(); this.lo = new Biquad(); this.mi = new Biquad(); this.hi = new Biquad(); this.chorus = new Chorus(sr); this.echo = new Echo(sr); this.room = new Room(sr); this.rotor = new Rotor(sr); this.talk = null; this.hold = [0, 0, 0]; this.ew = 0; this.rw = 0; this.dc = [0, 0, 0, 0]; this.dr = [0, 0]; this.lim = 1; this.cut = 1; this.cutting = false; this.hz = [0, 0]; this.lastN = 0;
    this.set({ src: "va", flt: "ladder", wave: "saw", waveB: "saw" });
  }
  set(patch) {
    const p = (this.p = Object.assign({ mix: 1, tune: 0, accent: 1, perc2: false, percSlow: false, grain: 0, twin: 0, morph: 0, morphY: 0.5, unison: 1, detune: 0, subLevel: 0, noiseLevel: 0, octave: 0, glide: 0, filterMode: "lowpass", cutoff: 4000, resonance: 1, envDepth: 0, drive: 0, attack: 0.005, decay: 0.3, sustain: 0.7, release: 0.2, lfoRate: 1, toCut: 0, toPitch: 0, toAmp: 0, toPan: 0, toMorph: 0, chorus: 0, delay: 0, reverb: 0, volume: 0.85, eqLow: 0, eqMid: 0, eqHigh: 0, fmRatio: 2, fmIndex: 300, fmDecay: 0.3, tine: 0, leslie: "off", percussion: 0, damping: 0.4, brightness: 0.6, pwm: 0.5, sync: 0, ring: 0, xmod: 0, semi: 0, vowel: 0.5, breath: 0.1, mouth: 1, singers: 3, say: "", vowelFrom: -1, vowelTime: 0.16, metal: "pipe", scan: 0, pwmMod: 0, hpf: 0, space: "hall", echoBeats: 0.75, chorusKind: "wide", driveKind: "tube", drift: 2, width: 0.7, mono: false, track: 0.35, comp: 0.35, subSquare: false, tape: 0, trim: 0, lfoShape: "sine", lfoBeats: 0, ext: 0, talk: 0, sampleOn: 0, fAttack: -1, fDecay: -1, fSustain: -1, aDecay: -1, aSustain: -1 }, this.p, patch));
    const k = (x) => 1 - Math.exp(-this.dt * x), own = (x, y) => (x >= 0 ? x : y), fd = own(p.fDecay, p.decay), fs = own(p.fSustain, p.sustain * 0.45), rel = Math.max(0.02, p.release), src = p.sampleOn ? "sample" : p.src; // -1: the filter follows the envelope of the sound
    this.kA = k(1.466 / Math.max(0.0012, p.attack)); this.kD = k(4.6 / Math.max(0.02, own(p.aDecay, p.decay))); this.aS = own(p.aSustain, p.sustain); this.kR = k(5.5 / rel); this.kFA = k(1.466 / Math.max(0.0012, own(p.fAttack, Math.min(p.attack, 0.4)))); this.kFD = k(4.6 / Math.max(0.02, fd)); this.fS = fs;
    this.kP = k(p.glide > 0.004 ? 4 / p.glide : 1e6); this.kS = k(4 / Math.max(0.06, p.glide)); const was = this.src; this.src = src;
    this.hp.highpass(p.hpf, this.sr); this.lo.shelf("low", 140, p.eqLow, this.sr); this.mi.shelf("peak", 1150, p.eqMid, this.sr, 1.1); this.hi.shelf("high", 5200, p.eqHigh, this.sr); this.room.set(p.space);
    this.sm ??= { cut: p.cutoff, vol: p.volume, morph: p.morph, y: p.morphY, drive: p.drive, vowel: p.vowel, pwm: p.pwm };
    if (src === "string") for (const v of this.voices) v.line ??= new Float32Array(4096);
    if (src !== was) for (const v of this.voices) if (v.on) this.excite(v, v.target); // a note still ringing is struck again by its new instrument: it never was before
    if (p.talk) this.talk ??= new Talk(this.sr);
  }
  tab(id) { return this.own[id] || TABS[id === "supersaw" ? "saw" : id] || QUIET; }
  rnd() { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) | 0; return this.seed * 4.656612873e-10; } // -1..1
  push(e) { const q = this.q; let i = q.length; while (i > 0 && q[i - 1].f > e.f) i--; q.splice(i, 0, e); if (q.length > 4096) q.shift(); }
  panic(now = false) { this.q.length = 0; this.keys.length = 0; for (const v of this.voices) { v.off = -1; if (now) { v.on = false; v.env.v = 0; v.env.s = 0; } else if (v.on) { v.env.s = 3; v.fast = true; } } this.ext.env.s = this.ext.env.s ? 3 : 0; }
  hush() { this.panic(); this.ext.env.s = this.ext.env.v = 0; this.cutting = this.quiet <= this.sr * 2.5; } // Stop: the notes, and what is left of them in the echo and the room
  event(e) {
    if (e.k === "on") this.noteOn(e);
    else if (e.k === "off") this.noteOff(e.m);
    else if (e.k === "duck") { this.duckTo = 1 - e.depth; this.duckK = 1 - Math.exp((-this.dt * 3.2) / Math.max(0.05, e.sec)); }
    else if (e.k === "set") this.set(e.p);
  }
  noteOn(e) {
    const p = this.p, V = this.voices, m = e.m + p.octave * 12; let v, tie = false;
    if (p.mono) {
      v = V[0]; const down = v.on && v.env.s > 0 && v.env.s < 3; tie = down && !!(e.l || (!e.d && this.keys.length));
      if (!e.d) this.keys.push(e.m);
      if (!v.on || (!tie && p.glide < 0.004)) v.pitch = m;
      v.slide = !!e.l;
    } else {
      v = V.find((x) => x.on && x.midi === e.m && x.env.s < 4);
      if (v && (this.src === "metal" || this.src === "string" || this.src === "sample")) { v.env.s = v.fenv.s = 3; v.fast = this.src !== "metal"; v.held = false; v.off = -1; v = null; }
      v ||= V.find((x) => !x.on);
      if (!v) { v = V[0]; for (const x of V) if ((x.env.s === 3) !== (v.env.s === 3) ? x.env.s === 3 : x.env.s === 3 ? x.env.v < v.env.v : x.age < v.age) v = x; }
      v.pitch = p.glide > 0.004 && this.count ? this.last : m; v.slide = false;
    }
    const fresh = !v.on; this.last = m; this.count++;
    v.on = true; v.midi = e.m; v.age = this.count; v.target = m; v.vel = clamp(e.v, 0.02, 1.2); v.acc = e.a ? p.accent : 0; v.held = !e.d; v.skip = e.o || 0; v.start = this.frame; v.off = e.d ? this.frame + Math.max(CH, Math.round(e.d * this.sr)) : -1; v.curve = e.c || null; v.dyn = e.y || null; v.cs = e.s || 0.01; v.fast = false;
    if (tie) return;
    v.env.s = 1; v.fenv.s = 1; v.fenv.v *= p.mono ? 0.35 : fresh ? 0 : 0.5; v.dr = this.rnd() * p.drift; v.wander = Math.abs(this.rnd()); v.pan = p.mono ? 0 : ((this.count * 0.618) % 1) * 2 - 1;
    if (fresh) { v.im.fill(0); v.z.fill(0); v.tw[0].clear(); v.tw[1].clear(); v.fz.fill(0); v.nb[0] = v.nb[1] = 0; v.amp = 0; for (let i = 0; i < 26; i++) v.ph[i] = p.unison > 1 || i >= 8 || (p.src === "va" && p.drift > 0.5) ? Math.abs(this.rnd()) : 0; if (p.src === "fm" || p.src === "ppg") v.ph.fill(0); }
    v.idx = 1; v.idx2 = 1; v.perc = 1; v.click = 1; v.fb = 0; v.sub = 1;
    this.excite(v, m);
    this.ext.env.s = 1; this.ext.fenv.s = 1; this.ext.vel = v.vel; this.ext.off = v.off; this.ext.acc = v.acc;
  }
  excite(v, m) { if (this.src === "metal") this.strike(v, m); else if (this.src === "string") this.pluck(v, m); else if (this.src === "sample") this.cue(v, m); }
  noteOff(m) {
    const i = this.keys.lastIndexOf(m); if (i >= 0) this.keys.splice(i, 1);
    if (this.p.mono) { const v = this.voices[0]; if (this.keys.length) { const back = this.keys[this.keys.length - 1]; v.target = back + this.p.octave * 12; v.midi = back; this.last = v.target; v.slide = false; } else if (v.held) { v.env.s = v.env.s ? 3 : 0; v.fenv.s = v.fenv.s ? 3 : 0; } }
    else for (const v of this.voices) if (v.on && v.midi === m && v.held) { v.env.s = 3; v.fenv.s = 3; v.held = false; }
    if (!this.keys.length && !this.p.mono) { if (!this.voices.some((v) => v.on && v.held)) this.ext.env.s = this.ext.env.s ? 3 : 0; } else if (!this.keys.length) this.ext.env.s = this.ext.env.s ? 3 : 0;
  }

  // ---------- the sources: each one writes 16 samples in L and R ----------
  level(f) { const h = (1024 * f) / (0.46 * this.sr); return h <= 1 ? 0 : Math.min(20, Math.ceil(2 * Math.log2(h))) * (N + 1); }
  add(T, o, ph, inc, a, b) { // one turning wave
    const { L, R } = this;
    for (let i = 0; i < CH; i++) { const x = ph * N, k = x | 0, s = T[o + k], y = s + (T[o + k + 1] - s) * (x - k); L[i] += y * a; R[i] += y * b; ph += inc; if (ph >= 1) ph -= 1; }
    return ph;
  }
  pulse(o, ph, inc, a, b, w) { // two saws, one behind the other: the width of the pulse is their distance
    const { L, R } = this, T = this.tab("saw"); let q = ph + w; if (q >= 1) q -= 1;
    for (let i = 0; i < CH; i++) { const x = ph * N, k = x | 0, s = T[o + k], z = q * N, j = z | 0, t = T[o + j], y = s + (T[o + k + 1] - s) * (x - k) - t - (T[o + j + 1] - t) * (z - j); L[i] += y * a; R[i] += y * b; ph += inc; if (ph >= 1) ph -= 1; q += inc; if (q >= 1) q -= 1; }
    return ph;
  }
  synced(T, o, ph, inc, a, b, r) { // restarted by a slower one: the hard, tearing sweep
    const { L, R } = this;
    for (let i = 0; i < CH; i++) { let q = ph * r; q -= q | 0; const x = q * N, k = x | 0, s = T[o + k], y = (s + (T[o + k + 1] - s) * (x - k)) * (ph > 0.94 ? (1 - ph) * 16.667 : 1); L[i] += y * a; R[i] += y * b; ph += inc; if (ph >= 1) ph -= 1; }
    return ph;
  }
  wave(id, ph, f, o, a, b, pw) { return id === "square" && Math.abs(pw - 0.5) > 0.01 ? this.pulse(o, ph, f / this.sr, a, b, pw) : this.add(this.tab(id), o, ph, f / this.sr, a, b); }
  analog(v, f) {
    const { p, sm, L, R } = this, U = p.wave === "supersaw" || p.waveB === "supersaw" ? Math.max(5, Math.min(7, p.unison)) : clamp(Math.round(p.unison), 1, 7), g = (0.5 * p.mix) / Math.sqrt(U), mo = clamp(sm.morph + this.mMorph, 0, 1), ga = Math.cos(mo * 1.5708) * g, gb = Math.sin(mo * 1.5708) * g, pw = clamp(sm.pwm + this.mPwm, 0.04, 0.96), o = this.level(f), fB = f * 2 ** (p.semi / 12);
    if (p.ring > 0.01 || p.xmod > 0.01) {
      const sq = p.waveB === "square" && Math.abs(pw - 0.5) > 0.01, T = this.tab(sq ? "saw" : p.waveB), hard = p.sync > 0.01 ? 1 + p.sync * (2 + 6 * v.fenv.v) : 1, A = this.tab(p.wave), X = this.T, oB = this.level(fB), iB = (fB * 1.0012 * 2 ** (p.detune / 2400)) / this.sr, iA = f / this.sr, x = p.xmod * (0.15 + 0.85 * v.fenv.v) * 1.6, ring = p.ring; let a = v.ph[0], b = v.ph[8];
      for (let i = 0; i < CH; i++) {
        const u = b * N, j = u | 0; let y = T[oB + j] + (T[oB + j + 1] - T[oB + j]) * (u - j); if (sq) { const c = ((b + pw) % 1) * N, n = c | 0; y -= T[oB + n] + (T[oB + n + 1] - T[oB + n]) * (c - n); } X[i] = y; b += iB; if (b >= 1) b -= 1;
        const w = ((a * hard) % 1) * N, k = w | 0, z = (A[o + k] + (A[o + k + 1] - A[o + k]) * (w - k)) * (hard > 1 && a > 0.94 ? (1 - a) * 16.667 : 1); a += iA * (1 + x * y); a -= Math.floor(a);
        L[i] = R[i] = ((z * (1 - ring) + z * y * 2.4 * ring) * 0.5 * Math.cos(mo * 0.9) + y * mo * 0.3) * p.mix;
      }
      v.ph[0] = a; v.ph[8] = b;
    } else for (let u = 0; u < U; u++) {
      const s = U === 1 ? 0 : (u / (U - 1)) * 2 - 1, det = 2 ** ((Math.sign(s) * Math.abs(s) ** 1.3 * p.detune) / 1200), w = s * p.width, l = Math.sqrt((1 - w) * 0.5) * 1.414, r = Math.sqrt((1 + w) * 0.5) * 1.414;
      if (ga > 0.004) v.ph[u] = p.sync > 0.01 ? this.synced(this.tab(p.wave), o, v.ph[u], (f * det) / this.sr, ga * l, ga * r, 1 + p.sync * (2 + 6 * v.fenv.v)) : this.wave(p.wave, v.ph[u], f * det, o, ga * l, ga * r, pw);
      if (gb > 0.004) { const d2 = U === 1 ? 2 ** (p.detune / 2400) : 1 / det ** 0.8; v.ph[8 + u] = this.wave(p.waveB, v.ph[8 + u], fB * d2, this.level(fB), gb * r, gb * l, 1 - pw); }
    }
  }
  twin(v, f) { // a second machine on the same sequencer: an octave up, thin, slightly out of tune, a breath late
    const late = clamp((this.frame - v.start) / this.sr / 0.004 - 2, 0, 1), g = this.p.twin * 0.42 * late, w = this.p.width * 0.8; v.ph[17] = this.pulse(this.level(f * 2), v.ph[17], (f * 2.0035) / this.sr, g * (1 - w * 0.5), g * (1 + w * 0.3), 0.27);
  }
  table(v, f) { // two waves melted into one another on the same cycle
    const { p, sm, L, R } = this, U = p.wave === "supersaw" || p.waveB === "supersaw" ? Math.max(5, Math.min(7, p.unison)) : clamp(Math.round(p.unison), 1, 7), g = (0.55 * p.mix * Math.cos(p.grain * 1.2)) / Math.sqrt(U), mo = clamp(sm.morph + this.mMorph, 0, 1), A = this.tab(p.wave), B = this.tab(p.waveB), o = this.level(f), y = sm.y, own = p.semi && p.grain < 0.01, kB = own ? 2 ** (p.semi / 12) : 1, oB = own ? this.level(f * kB) : o;
    for (let u = 0; u < U; u++) {
      const s = U === 1 ? 0 : (u / (U - 1)) * 2 - 1, inc = (f * 2 ** ((s * p.detune) / 1200)) / this.sr, w = s * p.width, l = Math.sqrt((1 - w) * 0.5) * 1.414 * g, r = Math.sqrt((1 + w) * 0.5) * 1.414 * g, warp = p.sync > 0.01 ? 1 + p.sync * (1 + 5 * mo) : 0; let ph = v.ph[u], pb = v.ph[18 + u];
      for (let i = 0; i < CH; i++) {
        let q = ph, e = 1; if (warp) { q = ph * warp; q -= q | 0; if (ph > 0.94) e = (1 - ph) * 16.667; }
        const x = q * N, k = x | 0, t = x - k, a = A[o + k] + (A[o + k + 1] - A[o + k]) * t; let b;
        if (own) { const x2 = pb * N, k2 = x2 | 0; b = B[oB + k2] + (B[oB + k2 + 1] - B[oB + k2]) * (x2 - k2); pb += inc * kB; if (pb >= 1) pb -= 1; } else b = B[o + k] + (B[o + k + 1] - B[o + k]) * t;
        const z = (a + (b - a) * mo) * e; L[i] += z * l; R[i] += z * r; ph += inc; if (ph >= 1) ph -= 1;
      }
      v.ph[u] = ph; v.ph[18 + u] = pb;
    }
    if (p.src === "spectral") { const up = this.level(f * 2), g2 = y * 0.24; v.ph[14] = this.add(B, up, v.ph[14], (f * 2.004) / this.sr, g2, g2 * 0.4); v.ph[15] = this.add(A, up, v.ph[15], (f * 1.997) / this.sr, g2 * 0.4, g2); }
  }
  grains(v, f) { // a cloud: five short puffs of the same waves, each with its own place, pitch and moment
    const { p, sm, L, R } = this, A = this.tab(p.wave), B = this.tab(p.waveB), o = this.level(f * 1.5 * 2 ** (Math.max(0, p.semi) / 12)), wild = sm.y, g = 0.62 * Math.sin(p.grain * 1.5708) * p.mix;
    for (let q = 0; q < 5; q++) {
      if (!(v.im[q] > 0) || v.re[q] >= 1) { // a new puff
        const first = !(v.im[q] > 0), jump = this.rnd(), w = this.rnd() * p.width; v.re[q] = first ? q / 5 : 0; v.im[q] = this.dt / (0.045 + 0.13 * Math.abs(this.rnd())); v.cr[q] = 2 ** (((jump > 1 - 0.5 * wild ? 12 : jump < -1 + 0.24 * wild ? 7 : 0) + (this.rnd() * (6 + p.detune + 22 * wild)) / 100 + p.semi) / 12);
        v.ci[q] = clamp(sm.morph + this.mMorph + this.rnd() * 0.45, 0, 1); v.gl[q] = Math.sqrt((1 - w) * 0.5); v.gr[q] = Math.sqrt((1 + w) * 0.5); v.ph[8 + q] = Math.abs(this.rnd());
      }
      const e0 = sin1(v.re[q] * 0.5), e1 = sin1(Math.min(1, v.re[q] + v.im[q]) * 0.5), inc = (f * v.cr[q]) / this.sr, mo = v.ci[q], gl = v.gl[q] * g, gr = v.gr[q] * g; let ph = v.ph[8 + q], e = e0 * e0; const de = (e1 * e1 - e) / CH;
      for (let i = 0; i < CH; i++) { const x = ph * N, k = x | 0, t = x - k, a = A[o + k] + (A[o + k + 1] - A[o + k]) * t, b = B[o + k] + (B[o + k + 1] - B[o + k]) * t, z = (a + (b - a) * mo) * e; L[i] += z * gl; R[i] += z * gr; e += de; ph += inc; if (ph >= 1) ph -= 1; }
      v.ph[8 + q] = ph; v.re[q] += v.im[q];
    }
  }
  vector(v, f) { // four waves at the corners, the joystick mixes them
    const { p, sm } = this, x = clamp(sm.morph + this.mMorph, 0, 1), y = sm.y, C = [[p.wave === "saw" || !p.wave ? "saw" : p.wave, (1 - x) * y, -6], ["bell", x * y, 7], ["formant", (1 - x) * (1 - y), -11], ["metallic", x * (1 - y), 12]], w = p.width;
    for (let c = 0; c < 4; c++) { const g = Math.sqrt(C[c][1]) * 0.5; if (g < 0.02) { v.ph[c] = (v.ph[c] + (f * CH) / this.sr) % 1; continue; } const g2 = c & 1 ? 1 - w * 0.6 : 1, fc = c > 1 ? f * 2 ** (p.semi / 12) : f, o = this.level(fc); v.ph[c] = this.add(this.tab(C[c][0]), o, v.ph[c], (fc * 2 ** ((C[c][2] + p.detune * (c - 1.5) * 0.3) / 1200)) / this.sr, g * g2, g * (c & 1 ? 1 : 1 - w * 0.6)); }
  }
  ppg(v, f) { // 32 waves of 128 steps in 8 bits, walked through one by one: the glassy steps of 1982 are its voice
    const { p, sm, L, R } = this, F = this.tab("ppg:" + p.wave), pos = clamp(sm.morph + this.mMorph + p.scan * (v.fenv.v - 0.3), 0, 0.999) * 32, set = clamp(Math.ceil(Math.log2((64 * f) / (0.5 * this.sr))), 0, 3), k = (set * 32 + (pos | 0)) * 128, U = clamp(Math.round(p.unison), 1, 4), g = 0.62 / Math.sqrt(U);
    for (let u = 0; u < U; u++) {
      const s = U === 1 ? 0 : (u / (U - 1)) * 2 - 1, inc = (f * 2 ** ((s * p.detune) / 1200)) / this.sr, w = s * p.width, l = Math.sqrt((1 - w) * 0.5) * 1.414 * g, r = Math.sqrt((1 + w) * 0.5) * 1.414 * g; let ph = v.ph[u];
      for (let i = 0; i < CH; i++) { const x = ph * 128, j = x | 0, a = F[k + j], z = a + (F[k + ((j + 1) & 127)] - a) * (x - j) * 0.75; L[i] += z * l; R[i] += z * r; ph += inc; if (ph >= 1) ph -= 1; }
      v.ph[u] = ph;
    }
  }
  fm(v, f) { // two stacks of two operators; the second one is the little hammer noise of an electric piano
    const { p, L, R } = this, i1 = f / this.sr, i2 = i1 * p.fmRatio, i3 = i1 * 14, amt = (p.fmIndex / 200) * (0.35 + 0.65 * v.vel) * (1 + 0.45 * v.acc) * (1 + this.mMorph), kd = Math.exp(-4.2 * this.dt / Math.max(0.03, p.fmDecay)), kt = Math.exp(-this.dt / 0.05), d = 2 ** (p.detune / 2400), Ta = p.src === "additive" ? this.tab("organ:draw") : null, o = Ta ? this.level(f * 0.5) : 0; let [a, b, c, e, h] = v.ph, x0 = v.idx, y0 = v.idx2, fb = v.fb;
    const x1 = 0.1 + (v.idx - 0.1) * kd, y1 = v.idx2 * kt, sx = (x1 - x0) / CH, sy = (y1 - y0) / CH;
    for (let i = 0; i < CH; i++) {
      x0 += sx; y0 += sy; const mod = sin1(b + fb * 0.06), q = amt * x0 * 0.159; fb = mod;
      let l, r; if (Ta) { const at = (ph) => { ph -= Math.floor(ph); const x = ph * N, k = x | 0; return Ta[o + k] + (Ta[o + k + 1] - Ta[o + k]) * (x - k); }; l = at(h + mod * q * 0.5); r = at(c * 0.5 + 0.02 + mod * q * 0.5); h += i1 * 0.5; if (h >= 1) h -= 1; l *= 0.9; r *= 0.9; }
      else { l = sin1(a + mod * q); r = sin1(c + mod * q * 0.92); }
      if (p.tine > 0.01) { const t = sin1(a + sin1(e) * p.tine * y0 * 0.26 * v.vel) * 0.45 * p.tine; l += t; r += t; }
      L[i] = l * 0.62; R[i] = r * 0.62; a += i1; if (a >= 1) a -= 1; b += i2; if (b >= 1) b -= Math.floor(b); c += i1 * d; if (c >= 2) c -= 2; e += i3; if (e >= 1) e -= Math.floor(e);
    }
    v.ph[0] = a; v.ph[1] = b; v.ph[2] = c; v.ph[3] = e; v.ph[4] = h; v.idx = x1; v.idx2 = y1; v.fb = fb;
  }
  organ(v, f) {
    const { p, L, R } = this, o = this.level(f * 0.5); v.ph[0] = this.add(this.tab("organ:draw"), o, v.ph[0], (f * 0.5) / this.sr, 0.62, 0.62);
    const k = Math.exp(-this.dt / (p.percSlow ? 0.55 : 0.12)), kc = Math.exp(-this.dt / 0.0022), pi = (f * (p.perc2 ? 2 : 3)) / this.sr; let a = v.ph[1];
    for (let i = 0; i < CH; i++) { const y = sin1(a) * v.perc * p.percussion * 0.5 + this.rnd() * v.click * 0.22; L[i] += y; R[i] += y; a += pi; if (a >= 1) a -= Math.floor(a); }
    v.ph[1] = a; v.perc *= k; v.click *= kc;
  }
  choir(v, f) { // up to three singers per note, each with its own vibrato, through the resonances of a mouth (or of a violin)
    const { p, sm, L, R } = this, bow = p.src === "bowed", T = this.tab(bow ? "saw" : "glottis"), o = this.level(f), w = p.width, ever = (this.frame - v.start) / this.sr, N = bow ? 3 : clamp(Math.round(p.singers), 1, 3), one = N === 1, g = (bow ? 0.34 : 0.4) * (one ? 1.7 : N === 2 ? 1.2 : 1);
    const C = !bow && SAY[p.say], shut = C && ever < C[0] ? 0.5 + 0.5 * Math.cos((Math.PI * ever) / C[0]) : 0, on = shut ? 1 - shut * (1 - C[4]) : 1; // shut: how much of the consonant is left
    for (let s = 0; s < N; s++) {
      const vib = sin1(v.wander + s * 0.31 + ever * (4.7 + s * 0.45 + v.wander * 0.5)) * (bow ? 7 : one ? 24 : 13) * clamp(one ? (ever - 0.25) / 0.8 : ever / 0.7, 0, 1) + (one ? 6 * sin1(ever * 1.7 + v.wander) - 70 * Math.exp(-ever * 32) : 0); // a singer alone comes to the note from under it, and trembles later
      const inc = (f * 2 ** ((vib + (one ? 0 : (s - 1) * (5 + p.detune * 0.55))) / 1200)) / this.sr; v.ph[s] = this.add(T, o, v.ph[s], inc, on * (s === 2 ? g * (1 - w) : g), on * (s === 0 && !one ? g * (1 - w) : g));
    }
    const from = p.vowelFrom >= 0 ? Math.exp((-ever * 3) / Math.max(0.03, p.vowelTime)) : 0, br = p.breath * (bow ? 0.1 : 0.5) + (shut ? shut * C[5] : 0), hiss = shut ? shut * C[6] : 0, mix = bow ? 0.55 : 0.12, pos = clamp(sm.vowel + (from ? (p.vowelFrom - sm.vowel) * from : 0) + this.mMorph, 0, 1) * 3.999, k = pos | 0, t = pos - k, A = bow ? VIOLIN : VOWELS[k], B = bow ? VIOLIN : VOWELS[k + 1], z = v.fz, T2 = this.T, size = bow ? 1 : p.mouth;
    for (let i = 0; i < CH; i++) { const n = this.rnd() * br; L[i] += n; R[i] += n * 0.8; }
    for (let ch = 0; ch < 2; ch++) {
      const X = ch ? R : L; T2.fill(0);
      for (let j = 0; j < 5; j++) {
        let fr = (A[j][0] + (B[j][0] - A[j][0]) * t) * size, gn = (A[j][1] + (B[j][1] - A[j][1]) * t) * (bow ? 1 : LIFT[j]); const bw = A[j][2] + (B[j][2] - A[j][2]) * t;
        if (!bow && j === 0 && fr < f) fr = f; // high notes: the mouth opens until it sings with the note
        if (shut) { if (j < 2 && C[1 + j]) fr += (C[1 + j] * size - fr) * shut; if (j) gn *= 1 - shut * (1 - C[3]); }
        const r = Math.exp((-Math.PI * bw) / this.sr), a1 = 2 * r * Math.cos((2 * Math.PI * fr) / this.sr), a2 = r * r, b0 = (1 - a2) * 0.5 * gn, q = ch * 10 + j * 2; let y1 = z[q], y2 = z[q + 1], x1 = z[20 + ch * 2], x2 = z[21 + ch * 2];
        for (let i = 0; i < CH; i++) { const x = X[i], y = b0 * (x - x2) + a1 * y1 - a2 * y2; y2 = y1; y1 = y; x2 = x1; x1 = x; T2[i] += y; }
        z[q] = y1; z[q + 1] = y2;
      }
      z[21 + ch * 2] = X[CH - 2]; z[20 + ch * 2] = X[CH - 1];
      if (bow) for (let i = 0; i < CH; i++) X[i] = X[i] * mix + T2[i] * 1.5;
      else { let q = v.nb[ch]; for (let i = 0; i < CH; i++) { const x = X[i]; X[i] = x * mix + T2[i] * 2.6 + (x - q) * AIR; q = x; } v.nb[ch] = q; } // the edge of the folds, above the mouth
    }
    if (hiss) for (let i = 0; i < CH; i++) { const n = this.rnd(), y = (n - this.lastN) * 0.5 * hiss; this.lastN = n; L[i] += y; R[i] += y; } // a « s », the tip of a « t »
  }
  strike(v, m) {
    const p = this.p, M = METALS[p.metal] || METALS.pipe, f = hz(m), hard = (0.35 + 0.65 * v.vel) * clamp(0.45 + p.fmIndex / 1100, 0.45, 1.35), long = clamp(p.decay / 0.5, 0.15, 6), bend = 1 + (clamp(p.fmRatio, 0.5, 7) - 2.76) * 0.045, fall = M.fall * clamp(1.5 - p.fmDecay, 0.4, 1.4); v.parts = 0; v.hits = M.hits || 0; v.next = 0; v.nz = 1;
    for (let j = 0; j < M.r.length; j++) for (let k = 0; k < 2; k++) {
      const q = v.parts, fr = f * M.r[j] ** bend * (1 + (k ? M.beat : -M.beat)); if (fr > this.sr * 0.44 || q >= 24) continue;
      const t = (M.t * long) / M.r[j] ** fall, d = Math.exp(-6.9 / (t * this.sr)), w = (2 * Math.PI * fr) / this.sr, amp = (M.a[j] * hard ** (j * 0.35) * (M.bloom ? 0.25 : 0.42)) / Math.sqrt(M.r.length * 0.5);
      v.cr[q] = Math.cos(w) * d; v.ci[q] = Math.sin(w) * d; const s = (k ? 1 : -1) * (0.25 + 0.5 * ((j * 0.37) % 1)) * p.width; v.gl[q] = 0.5 * (1 - s); v.gr[q] = 0.5 * (1 + s); v.re[q] = v.hits ? 0 : amp; v.im[q] = 0; v.ph[q % 20] = amp; v.parts++;
    }
    v.dropped = M.drop || 0;
  }
  metal(v) {
    const { p, L, R } = this, M = METALS[p.metal] || METALS.pipe, n = v.parts;
    if (v.hits > 0 && (v.next -= CH) <= 0) { v.hits--; v.next = this.sr * (0.012 + 0.03 * Math.abs(this.rnd())); const g = 0.35 + 0.65 * Math.abs(this.rnd()); for (let q = 0; q < n; q++) v.re[q] += v.ph[q % 20] * g * (0.5 + 0.5 * Math.abs(this.rnd())); v.nz = g; }
    if (M.bloom) { const t = (this.frame - v.start) / this.sr; if (t < M.bloom * 4) for (let q = 0; q < n; q++) { const k = 1 + (this.dt / M.bloom) * 0.9 * (q / n) * Math.exp(-t / M.bloom); v.re[q] *= k; v.im[q] *= k; } } // the high partials of a big plate wake up late
    const slow = v.dropped ? 2 ** ((v.dropped * v.fenv.v) / 12) - 1 : 0;
    for (let q = 0; q < n; q++) {
      let a = v.re[q], b = v.im[q], c = v.cr[q], s = v.ci[q]; const gl = v.gl[q], gr = v.gr[q]; if (Math.abs(a) + Math.abs(b) < 1e-6) continue;
      if (slow) { const w = Math.atan2(s, c) * slow, x = Math.cos(w), y = Math.sin(w), t = c * x - s * y; s = c * y + s * x; c = t; }
      for (let i = 0; i < CH; i++) { const t = a * c - b * s; b = a * s + b * c; a = t; L[i] += b * gl; R[i] += b * gr; }
      v.re[q] = a; v.im[q] = b;
    }
    const kn = Math.exp(-this.dt / (0.004 + 0.012 * M.noise)), c = clamp((2 * Math.PI * M.tone) / this.sr, 0, 1); // the blow itself
    for (let i = 0; i < CH; i++) { const x = this.rnd() * v.nz * M.noise * 0.5; v.nb[0] += (x - v.nb[0]) * c; v.nb[1] += (v.nb[0] - v.nb[1]) * c * 0.3; const y = (v.nb[0] - v.nb[1]) * 1.6; L[i] += y; R[i] += y; }
    v.nz *= kn;
  }
  pluck(v, m) {
    const { p } = this, D = Math.min(4000, this.sr / hz(m)), n = Math.ceil(D) + 1, b = v.line, c = 0.08 + 0.9 * p.brightness * (0.5 + 0.5 * v.vel), pick = Math.max(1, Math.round(n * 0.17)); let lp = 0, sum = 0;
    for (let i = 0; i < n; i++) { lp += (this.rnd() - lp) * c; b[i] = lp; }
    for (let i = n - 1; i >= pick; i--) b[i] -= b[i - pick] * 0.8;
    for (let i = 0; i < n; i++) sum += b[i]; let e = 0; for (let i = 0; i < n; i++) { b[i] -= sum / n; e += b[i] * b[i]; }
    const g = 0.42 / Math.sqrt(e / n + 1e-9); for (let i = 0; i < n; i++) b[i] *= g;
    v.lw = n; v.lp = 0; v.ap = 0; v.x1 = 0;
  }
  string(v, f) {
    const { p, L, R } = this, b = v.line, held = v.env.s < 3, ring = 0.25 + 7 * (1 - p.damping) ** 2, sec = held ? ring : Math.min(ring, Math.max(0.05, p.release)), rho = 10 ** (-3 / (f * sec)), s = 0.05 + 0.42 * p.damping, D = this.sr / f - s, k = Math.floor(D - 0.2), fr = D - k, c = (1 - fr) / (1 + fr);
    for (let i = 0; i < CH; i++) { const x = b[(v.lw - k) & 4095], y = c * x + v.x1 - c * v.ap; v.x1 = x; v.ap = y; const z = (y + (v.lp - y) * s) * rho; v.lp = y; b[v.lw & 4095] = z; v.lw = (v.lw + 1) & 4095; L[i] = y; R[i] = y; }
  }
  cue(v, m) { let all = this.smp; if (!all) return; if (all[0].lo !== undefined) { const k = Math.round(m), far = (z) => Math.max(z.lo - k, k - z.hi, 0), near = Math.min(...all.map(far)); all = all.filter((z) => far(z) === near); } // several songs share the keys: each answers on its own ones, the nearest one in a gap
    let S = all[0]; for (const z of all) if (Math.abs(m - z.root) < Math.abs(m - S.root)) S = z;
    const takes = all.length > 1 ? all.filter((z) => Math.abs(z.root - S.root) < 0.5) : all; // the same note played several times on the record: the one struck about as hard, never twice the same in a row
    if (takes.length > 1) { let best = null; for (const z of takes) if (z !== this.took && (!best || Math.abs((z.v ?? 0.7) - v.vel) < Math.abs((best.v ?? 0.7) - v.vel))) best = z; this.took = S = best; }
    v.S = S; v.sp = this.p.reverse ? S.end - 2 : S.start + (v.skip || 0) * S.rate; } // skip: seconds already gone, for a riff joined on its way
  sample(v, m) { // a piece of the song's own voice, bass, synth or drums, played from the keys
    const S = v.S, { p, L, R } = this; if (!S) return;
    const inc = 2 ** ((m - S.root) / 12) * (S.rate / this.sr), A = S.l, B = S.r, ls = S.ls, le = S.le, xf = S.xf, loop = p.loop && le > ls + 64 && !p.reverse; let x = v.sp;
    for (let i = 0; i < CH; i++) {
      if (x < S.start || x >= S.end - 1) { v.env.s = 0; v.env.v = 0; break; }
      const k = x | 0, t = x - k; let a = cubic(A, k, t), b = cubic(B, k, t);
      if (loop && x > le - xf) { const w = (x - (le - xf)) / xf, y = x - (le - ls), j = y | 0, u = y - j, g1 = S.flat ? 1 - w : Math.cos(w * 1.5708), g2 = S.flat ? w : Math.sin(w * 1.5708); a = a * g1 + cubic(A, j, u) * g2; b = b * g1 + cubic(B, j, u) * g2; }
      L[i] = a; R[i] = b; x += p.reverse ? -inc : inc; if (loop && x >= le) x -= le - ls;
    }
    v.sp = x;
  }

  // ---------- the filters: what a Moog, a 303, a Roland, an Oberheim, a Korg and a Buchla do to the same wave ----------
  filter(v, g1, res, stereo) {
    const { p, L, R } = this, kind = p.flt, z = v.z, g0 = v.lastG || g1, dg = (g1 - g0) / CH, mode = p.filterMode; v.lastG = g1;
    if (kind === "sem" || kind === "lpg") {
      const q = kind === "lpg" ? 0.75 : 0.6 + clamp(res, 0, 20) * 0.35, r2 = 1 / q;
      for (let ch = 0; ch < (stereo ? 2 : 1); ch++) {
        const X = ch ? R : L, o = ch * 4; let a = z[o], b = z[o + 1], g = g0;
        for (let i = 0; i < CH; i++) {
          g += dg; const x = X[i], h = (x - (r2 + g) * a - b) / (1 + r2 * g + g * g), bp = g * h + a; a = g * h + bp; const lp = g * bp + b; b = g * bp + lp;
          X[i] = mode === "lowpass" ? lp : mode === "highpass" ? h : bp * Math.min(1, r2 * 2.2);
        }
        z[o] = Math.abs(a) < 1e-15 ? 0 : a; z[o + 1] = Math.abs(b) < 1e-15 ? 0 : b;
      }
    } else {
      const h0 = Math.tan(Math.atan(g0) / 2), h1 = Math.tan(Math.atan(g1) / 2), dg2 = (h1 - h0) / (2 * CH), Y = this.Y2;
      if (kind === "ms20") {
        const q = 0.6 + clamp(res, 0, 20) * 0.8, r2 = 1 / q;
        for (let ch = 0; ch < (stereo ? 2 : 1); ch++) {
          const X = ch ? R : L, o = ch * 4, W = v.tw[ch]; let a = z[o], b = z[o + 1], g = h0; W.up(X, Y);
          for (let i = 0; i < 2 * CH; i++) {
            g += dg2; const x = soft(Y[i] * 1.6), hp = (x - (r2 + g) * a - b) / (1 + r2 * g + g * g), bp = g * hp + a; a = g * hp + bp; a = soft(a * 0.75) * 1.3333; const lp = g * bp + b; b = g * bp + lp;
            Y[i] = mode === "lowpass" ? lp : mode === "highpass" ? hp : bp * Math.min(1, r2 * 2.2);
          }
          W.down(Y, X); z[o] = Math.abs(a) < 1e-15 ? 0 : a; z[o + 1] = Math.abs(b) < 1e-15 ? 0 : b;
        }
      } else {
        const acid = kind === "diode", k = clamp((res - 0.7) / 17.3, 0, 1) ** 0.6 * (acid ? 4.3 : 4.05), comp = 1 + p.comp * k, hot = kind === "ladder" ? 1.5 : acid ? 1.9 : 1;
        for (let ch = 0; ch < (stereo ? 2 : 1); ch++) {
          const X = ch ? R : L, o = ch * 4, W = v.tw[ch]; let a = z[o], b = z[o + 1], c = z[o + 2], d = z[o + 3], g = h0; W.up(X, Y);
          for (let i = 0; i < 2 * CH; i++) {
            g += dg2; const G = g / (1 + g), H = acid ? (2 * g) / (1 + 2 * g) : G, S = (1 - G) * (G * G * b + G * c + d) + G * G * G * (1 - H) * a;
            let u = (Y[i] * comp - k * S) / (1 + k * G * G * G * H); u = soft(u * hot) / hot;
            let w = (u - a) * H; const y1 = w + a; a = y1 + w;
            w = (y1 - b) * G; const y2 = w + b; b = y2 + w;
            w = (y2 - c) * G; const y3 = w + c; c = y3 + w;
            w = (y3 - d) * G; const y4 = w + d; d = y4 + w;
            Y[i] = mode === "lowpass" ? y4 : mode === "highpass" ? u - y4 : y2 - y3;
          }
          W.down(Y, X); z[o] = Math.abs(a) < 1e-15 ? 0 : a; z[o + 1] = Math.abs(b) < 1e-15 ? 0 : b; z[o + 2] = Math.abs(c) < 1e-15 ? 0 : c; z[o + 3] = Math.abs(d) < 1e-15 ? 0 : d;
        }
      }
    }
  }

  voice(v) {
    const { p, L, R, BL, BR, sr } = this, t = this.frame - v.start; L.fill(0); R.fill(0);
    if (v.off >= 0 && this.frame >= v.off && v.env.s < 3) { v.env.s = 3; v.fenv.s = 3; v.off = -1; }
    const own = Math.min(1, p.drift / 5), ek = 1 + 0.09 * own * v.card[0], fk = 1 + 0.11 * own * v.card[1]; // the voice cards of an analog machine are never alike: envelopes, filter and level are a little off on each, always the same way
    const e = v.env.step(this.kA * ek, this.kD * ek, this.aS, v.fast ? 0.12 : this.kR * ek), fe = v.fenv.step(this.kFA * fk, this.kFD * fk * (v.acc && p.flt === "diode" ? 2.2 : 1), this.fS, v.fast ? 0.12 : this.kR);
    v.pitch += (v.target - v.pitch) * (v.slide ? this.kS : this.kP);
    let m = v.pitch + this.bend + p.tune + this.mPitch + (v.dr + p.drift * 0.4 * sin1(v.wander + (t / sr) * 0.23)) / 100, dyn = 1;
    if (v.curve) { const x = t / (sr * v.cs), k = Math.min(v.curve.length - 1, x | 0), j = Math.min(v.curve.length - 1, k + 1); m += v.curve[k] + (v.curve[j] - v.curve[k]) * Math.min(1, x - k); }
    if (v.dyn) { const x = t / (sr * v.cs), k = Math.min(v.dyn.length - 1, x | 0), j = Math.min(v.dyn.length - 1, k + 1); dyn = v.dyn[k] + (v.dyn[j] - v.dyn[k]) * Math.min(1, x - k); }
    if (p.tape > 0.01) m += (sin1(v.wander * 0.3 + (this.frame / sr) * 0.7) * 0.11 + sin1((this.frame / sr) * 7.3) * 0.035 - 1.2 * Math.exp((-t / sr) * 24) + 0.045 * (((v.midi * 0.618034) % 1) * 2 - 1)) * p.tape; // the reel that starts, breathes and trembles
    const f = clamp(hz(m), 8, sr * 0.45), s = this.src; let stereo = true;
    if (s === "table" || s === "spectral") { this.table(v, f); if (p.grain > 0.01) this.grains(v, f); } else if (s === "vector") this.vector(v, f); else if (s === "ppg") this.ppg(v, f); else if (s === "fm" || s === "additive") this.fm(v, f); else if (s === "organ") { this.organ(v, f); stereo = false; } else if (s === "choir" || s === "bowed") this.choir(v, f); else if (s === "metal") this.metal(v); else if (s === "string") { this.string(v, f); stereo = false; } else if (s === "sample") this.sample(v, m); else { this.analog(v, f); if (p.twin > 0.01) this.twin(v, f); stereo = p.twin > 0.01 || p.unison > 1 || p.wave === "supersaw" || p.waveB === "supersaw"; }
    if (p.subLevel > 0.01 && s !== "sample") { const T = p.subSquare ? this.tab("square") : null, g = p.subLevel * 0.6 * v.sub; if (s === "metal" || s === "string") v.sub *= Math.exp((-this.dt * 5) / Math.max(0.1, p.decay)); if (T) v.ph[16] = this.add(T, this.level(f * 0.5), v.ph[16], (f * 0.5) / sr, g * 0.8, g * 0.8); else { let a = v.ph[16]; const inc = (f * 0.5) / sr; for (let i = 0; i < CH; i++) { const y = sin1(a) * g; L[i] += y; R[i] += y; a += inc; if (a >= 1) a -= 1; } v.ph[16] = a; } }
    if (p.noiseLevel > 0.005) { const g = p.noiseLevel * 0.42; for (let i = 0; i < CH; i++) { const y = this.rnd() * g; L[i] += y; R[i] += stereo ? this.rnd() * g : y; } }
    const vf = 0.45 + 0.55 * v.vel, peak = Math.log2((this.sm.cut + p.envDepth * vf * (1 + 0.6 * v.acc)) / this.sm.cut), key = ((m - 60) / 12) * p.track; let oct = p.flt === "lpg" ? (e * e - 1) * 5 * (1 - 0.4 * p.sustain) + peak * e : peak * fe;
    oct += this.mCut + key + own * (0.07 * v.card[2] + 0.035 * sin1(v.wander * 0.7 + (t / sr) * 0.11)); if (p.tape > 0.01) oct -= 0.05 * p.tape * (1 + v.card[1]); const fc = clamp(this.sm.cut * 2 ** oct, 24, sr * 0.46);
    this.filter(v, Math.tan((Math.PI * fc) / sr), p.resonance * (1 + 0.35 * v.acc), stereo); if (!stereo) R.set(L); // one side was filtered: the other one is the same
    const lv = e * (0.3 + 0.7 * v.vel) * (1 + 0.35 * v.acc) * dyn * (1 - this.mAmp) * 0.5 * (1 + 0.05 * own * v.card[1]), side = stereo ? v.pan * 0.12 : v.pan * 0.3 * p.width, a0 = v.g[0], b0 = v.g[1], a1 = lv * (1 - side), b1 = lv * (1 + side), da = (a1 - a0) / CH, db = (b1 - b0) / CH;
    for (let i = 0; i < CH; i++) { BL[i] += L[i] * (a0 + da * (i + 1)); BR[i] += R[i] * (b0 + db * (i + 1)); }
    v.g[0] = a1; v.g[1] = b1; if (v.env.s === 0) { v.on = false; v.g[0] = v.g[1] = 0; v.fast = false; }
  }
  // the stem of the deck goes through the filter in place of the oscillators; its own loudness opens the filter, or the notes do
  through(xl, xr, at) {
    const { p, L, R, BL, BR, ext: v } = this; let peak = 0;
    for (let i = 0; i < CH; i++) { L[i] = xl[at + i]; R[i] = xr[at + i]; const a = Math.abs(L[i]) + Math.abs(R[i]); if (a > peak) peak = a; }
    this.follow += (Math.min(1, peak * 0.8) - this.follow) * (peak * 0.8 > this.follow ? 0.35 : 0.02);
    if (v.off >= 0 && this.frame >= v.off && v.env.s < 3) { v.env.s = 3; v.off = -1; }
    const gate = p.ext === 2, e = gate ? v.env.step(this.kA, this.kD, this.aS, this.kR) : 1, fe = gate ? v.fenv.step(this.kFA, this.kFD, this.fS, this.kR) : this.follow, oct = Math.log2((this.sm.cut + p.envDepth) / this.sm.cut) * fe + this.mCut;
    this.filter(v, Math.tan((Math.PI * clamp(this.sm.cut * 2 ** oct, 24, this.sr * 0.46)) / this.sr), p.resonance, true);
    const g0 = v.amp, g1 = e * (1 - this.mAmp); v.amp = g1; for (let i = 0; i < CH; i++) { const g = g0 + ((g1 - g0) * (i + 1)) / CH; BL[i] += L[i] * g; BR[i] += R[i] * g; }
  }
  modulate() {
    const { p, sm } = this, rate = p.lfoBeats > 0 ? this.bpm / 60 / p.lfoBeats : p.lfoRate; for (const [k, to] of [["cut", clamp(p.cutoff, 40, 18000)], ["vol", p.volume], ["morph", p.morph], ["y", p.morphY], ["drive", p.drive], ["vowel", p.vowel], ["pwm", p.pwm]]) sm[k] += (to - sm[k]) * 0.12;
    this.lfo += rate * this.dt; if (this.lfo >= 1) { this.lfo -= Math.floor(this.lfo); this.sh = this.rnd(); } this.vib += 5.4 * this.dt; if (this.vib >= 1) this.vib -= 1;
    const x = this.lfo, w = p.lfoShape === "square" ? (x < 0.5 ? 1 : -1) : p.lfoShape === "saw" ? 1 - 2 * x : p.lfoShape === "random" ? this.sh : p.lfoShape === "triangle" ? 1 - 4 * Math.abs(x - 0.5) : sin1(x); this.lfoV += (w - this.lfoV) * 0.35;
    const y = this.lfoV; this.mCut = y * 2 * p.toCut + this.mod * 0.7; this.mPitch = y * 0.7 * p.toPitch + sin1(this.vib) * this.mod * 0.35; this.mAmp = p.toAmp * (0.5 - 0.5 * y); this.mPan = y * p.toPan; this.mMorph = y * 0.5 * p.toMorph; this.mPwm = y * 0.4 * p.toMorph + p.pwmMod * sin1((this.frame / this.sr) * 0.43);
    const d = this.duckTo; if (d < this.duck) this.duck += (d - this.duck) * 0.45; else this.duck += (1 - this.duck) * this.duckK; if (this.duck <= d + 0.03) this.duckTo = 1;
  }
  shape(L, R) { // the instrument's own dirt
    const { p, sm } = this, d = sm.drive, kind = p.driveKind;
    if (kind === "bit8" || kind === "bit12") { // the converters of the first samplers: few steps, and a clock one can hear
      const step = clamp((kind === "bit8" ? 24000 : 30000) * (1 - 0.6 * d), 7000, 48000) / this.sr, q = kind === "bit8" ? 100 : 900, h = this.hold;
      for (let i = 0; i < CH; i++) { h[2] += step; if (h[2] >= 1) { h[2] -= 1; const a = clamp(L[i] * 1.2, -1, 1), b = clamp(R[i] * 1.2, -1, 1), A = Math.sign(a) * Math.sqrt(Math.abs(a)), B = Math.sign(b) * Math.sqrt(Math.abs(b)), x = Math.round(A * q) / q, y = Math.round(B * q) / q; h[0] = x * Math.abs(x) * 0.833; h[1] = y * Math.abs(y) * 0.833; } L[i] = h[0]; R[i] = h[1]; }
    }
    if (d < 0.012) return;
    const fold = kind === "fold", Y = this.Y2, k = fold ? (1 + d * 5) * 0.32 : 1 + d * d * 22, g = fold ? 0.72 : 1.15 / k ** 0.72, bias = d * 0.12, off = soft(bias);
    for (let ch = 0; ch < 2; ch++) { // at twice the rate: what the curve adds above the range does not fold back down
      const X = ch ? R : L, W = this.tw[ch]; W.up(X, Y);
      if (fold) for (let i = 0; i < 2 * CH; i++) Y[i] = sin1(Y[i] * k) * g; else for (let i = 0; i < 2 * CH; i++) Y[i] = (soft(Y[i] * k + bias) - off) * g;
      W.down(Y, X);
    }
  }
  process(outL, outR, inp, frame) {
    this.frame = frame; const n = outL.length, { p, BL, BR, OL, OR, q } = this, xl = inp && inp[0] && inp[0][0], xr = xl && (inp[0][1] || xl), vo = inp && inp[1] && inp[1][0], vr = vo && (inp[1][1] || vo); let any = q.length > 0 && q[0].f < frame + n;
    if (!any) for (const v of this.voices) if (v.on) { any = true; break; }
    if ((p.ext && xl) || (p.talk && vo)) any = true;
    if (!any && this.quiet > this.sr * 2.5) { outL.fill(0); outR.fill(0); return; } // nothing plays, the last echo has died: it costs nothing
    let peak = 0;
    for (let c = 0; c < n; c += CH) {
      this.frame = frame + c; while (q.length && q[0].f < this.frame + CH) this.event(q.shift());
      const P = this.p; BL.fill(0); BR.fill(0); this.modulate();
      for (const v of this.voices) if (v.on) this.voice(v);
      if (P.ext && xl) this.through(xl, xr, c);
      if (P.talk && vo && this.talk) { const T = this.T; for (let i = 0; i < CH; i++) T[i] = (vo[c + i] + vr[c + i]) * 0.5; this.talk.run(BL, BR, T, CH); }
      this.hp.run(BL, BR, CH); this.shape(BL, BR); this.lo.run(BL, BR, CH); this.mi.run(BL, BR, CH); this.hi.run(BL, BR, CH);
      if (P.leslie !== "off") this.rotor.run(BL, BR, CH, P.leslie === "fast");
      const d = this.duck, a = d * (1 - Math.max(0, this.mPan) * 0.9), b = d * (1 + Math.min(0, this.mPan) * 0.9), D = this.dr, da = ((D[0] || a) - a) / CH, db = ((D[1] || b) - b) / CH; for (let i = 0; i < CH; i++) { BL[i] *= a + da * (CH - 1 - i); BR[i] *= b + db * (CH - 1 - i); } D[0] = a; D[1] = b;
      this.chorus.run(BL, BR, CH, P.chorusKind, P.chorus); OL.set(BL); OR.set(BR);
      const ew = (this.ew += (P.delay * 0.8 - this.ew) * 0.03), rw = (this.rw += (P.reverb * 1.35 - this.rw) * 0.03);
      if (ew > 0.002) this.echo.run(BL, BR, OL, OR, CH, (P.echoBeats * 60) / this.bpm, 0.34 + 0.22 * P.delay, ew); else if (this.echo.dirty) this.echo.clear();
      if (rw > 0.002) this.room.run(BL, BR, OL, OR, CH, rw); else if (this.room.dirty) this.room.clear();
      const g = this.sm.vol * 10 ** (P.trim / 20) * 1.1, z = this.dc;
      if (any && P.chorus > 0.01 && P.chorusKind !== "wide") { const h = P.chorus * 0.00055, z = this.hz; for (let i = 0; i < CH; i++) { z[0] += (this.rnd() - z[0]) * 0.35; z[1] += (this.rnd() - z[1]) * 0.35; OL[i] += z[0] * h; OR[i] += z[1] * h; } } // the breath of the bucket brigades in a Juno or a Solina
      const c0 = this.cut, c1 = clamp(c0 + (this.cutting ? -1 : 1) * (this.dt / 0.02), this.cutting ? 0 : -3, 1); this.cut = c1; // Stop fades in 20 ms, then stays shut 60 ms while the chorus empties itself
      for (let i = 0; i < CH; i++) {
        const x = OL[i] * g, y = OR[i] * g, u = x - z[0] + 0.9992 * z[1], v = y - z[2] + 0.9992 * z[3]; z[0] = x; z[1] = u; z[2] = y; z[3] = v;
        const e = Math.max(Math.abs(u), Math.abs(v)); if (e > peak) peak = e; const want = e > 0.89 ? 0.89 / e : 1; this.lim += (want - this.lim) * (want < this.lim ? 0.35 : 0.0002);
        const cut = Math.max(0, c0 + ((c1 - c0) * i) / CH) * this.lim; outL[c + i] = clamp(u * cut, -0.99, 0.99); outR[c + i] = clamp(v * cut, -0.99, 0.99);
      }
      if (this.cutting && !c1) { this.cutting = false; this.cut = -3; for (const v of this.voices) { v.on = false; v.env.s = 0; v.env.v = 0; } }
      if (c0 < 0 && c1 >= 0) { this.echo.clear(); this.room.clear(); z.fill(0); } // last: what the chorus and the rotor still held went through them
    }
    this.frame = frame + n; this.quiet = any || peak > 2e-5 ? 0 : this.quiet + n; // longer than the silence between two echoes
  }
}

if (typeof exportsBox !== "undefined") Object.assign(exportsBox, { VstCore, TABS, METALS, SPACES, CHORUS });

if (typeof registerProcessor !== "undefined") {
  registerProcessor("vst", class extends AudioWorkletProcessor {
    constructor(o) {
      super(); this.core = new VstCore(sampleRate); this.port.onmessage = (e) => this.take(e.data); for (const m of (o.processorOptions || {}).first || []) this.take(m);
    }
    take(d) {
      const c = this.core; if (Array.isArray(d)) { for (const x of d) this.take(x); return; }
      if (d.tab) Object.assign(TABS, d.tab); if (d.own) Object.assign(c.own, d.own); if (d.bpm) c.bpm = d.bpm; if (d.set) c.set(d.set); if (d.smp !== undefined) c.smp = d.smp; if (d.bend !== undefined) c.bend = d.bend; if (d.mod !== undefined) c.mod = d.mod;
      if (d.k) { d.f = Math.max(Math.round((d.at || 0) * sampleRate), 0); if (d.k === "off") { c.q = c.q.filter((e) => e.k !== "on" || e.m !== d.m || e.d || e.f <= currentFrame); d.f = currentFrame; c.push(d); } else if (d.f > currentFrame) c.push(d); else { d.f = currentFrame; c.push(d); } }
      if (d.panic) c.panic(d.panic === 2); if (d.hush) c.hush(); if (d.stop) this.dead = true;
    }
    process(inputs, outputs) { const o = outputs[0]; this.core.process(o[0], o[1], inputs, currentFrame); return !this.dead; }
  });
}
