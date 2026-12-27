// DSP kernels of the rack: dynamics (comp, transient, multiband, loudness + limiter), tuned comb, rhythmic gate, phaser, stutter, ducker.
// Values arrive by message ({ set: { key: value } }) and are smoothed per block; { beat, bpm, at } locks the rhythmic ones on the beat grid.
const db = (x) => 20 * Math.log10(x + 1e-9);
const lin = (d) => Math.pow(10, d / 20);
const soft = (x) => (Math.abs(x) < 0.9 ? x : Math.sign(x) * (0.9 + 0.1 * Math.tanh((Math.abs(x) - 0.9) * 10))); // full scale is never passed
const coef = (sec) => 1 - Math.exp(-1 / (Math.max(1e-5, sec) * sampleRate));
const STEPPED = new Set(["beats", "pattern", "chord", "stages", "repeat", "reverse"]);

class Kernel extends AudioWorkletProcessor {
  constructor(o) {
    super();
    this.opt = o.processorOptions ?? {};
    this.t = { ...this.opt.init };
    this.v = { ...this.t };
    this.beat = null; // position in beats, null = no grid (free run)
    this.bpm = 0;
    this.free = 0; // free-running phase, in cycles
    this.blocks = 0;
    this.port.onmessage = ({ data: d }) => {
      if (d.set) for (const k in d.set) { this.t[k] = d.set[k]; if (!(k in this.v) || STEPPED.has(k)) this.v[k] = d.set[k]; }
      if ("beat" in d) {
        this.bpm = d.bpm;
        if (d.beat === null) this.beat = null;
        else {
          const b = d.beat + ((currentTime - d.at) * d.bpm) / 60;
          const e = this.beat === null ? 1 : b - this.beat;
          this.beat = Math.abs(e) > 0.1 ? b : this.beat + e * 0.3; // a seek jumps, the jitter of the clock is absorbed
        }
      }
    };
  }
  tick(n) {
    for (const k in this.t) if (!STEPPED.has(k)) { const d = this.t[k] - this.v[k]; this.v[k] = Math.abs(d) < 1e-6 ? this.t[k] : this.v[k] + d * 0.15; }
    this.cycle0 = this.locked() ? this.beat / this.v.beats : this.free;
    this.dc = this.locked() ? this.bpm / 60 / sampleRate / this.v.beats : (this.v.rate ?? 0) / sampleRate;
    this.free += ((this.v.rate ?? 0) * n) / sampleRate;
    if (this.beat !== null) this.beat += (this.bpm / 60 / sampleRate) * n;
  }
  locked() { return this.v.beats > 0 && this.beat !== null; }
  meter(m) { if (++this.blocks % 16 === 0) this.port.postMessage(m); }
  process([a, key], [out]) {
    const L = out[0], R = out[1] ?? out[0];
    this.tick(L.length);
    if (a && a.length) this.run(a[0], a[1] ?? a[0], L, R, L.length, key);
    else this.run(this.zero ??= new Float32Array(L.length), this.zero, L, R, L.length, key);
    return true;
  }
}

// gain reduction (dB, <= 0) of a soft-knee compressor for a level
const curve = (x, thr, ratio, knee) => {
  const o = x - thr, s = 1 / ratio - 1;
  if (2 * o < -knee) return 0;
  if (2 * o <= knee) return (s * (o + knee / 2) ** 2) / (2 * knee);
  return s * o;
};

class Dyn extends Kernel {
  constructor(o) {
    super(o);
    this.g = [0, 0, 0]; // smoothed reduction per band, dB
    this.hp = [0, 0];
    this.e = [0, 0, 0, 0];
    this.s = new Float64Array(16);
    if (this.opt.mode === "loud") {
      this.N = Math.round(0.0015 * sampleRate);
      this.dl = new Float32Array(this.N); this.dr = new Float32Array(this.N);
      this.req = new Float32Array(this.N).fill(1); this.box = new Float32Array(this.N).fill(1); this.sum = this.N;
      this.i = 0; this.rel = 1; this.up = 0; this.pow = 0; this.k = new Float64Array(4);
    }
  }
  run(l, r, L, R, n) { this[this.opt.mode](l, r, L, R, n); }
  // slow gain that gives the treated sound the loudness it had before: only its shape changes, switching on is not a volume jump
  match(inn, out, n) {
    const a = 1 - Math.exp(-n / (0.8 * sampleRate));
    this.pin = (this.pin ?? inn) + (inn - (this.pin ?? inn)) * a; this.pout = (this.pout ?? out) + (out - (this.pout ?? out)) * a;
    const m = this.pout > 1e-7 * n ? Math.max(0.25, Math.min(30, Math.sqrt(this.pin / this.pout))) : 1, from = this.mk ?? m;
    this.mk = m; this.step = (m - from) / n;
    return from;
  }
  follow(i, target, att, rel) { const g = this.g[i]; return (this.g[i] = g + (target - g) * (target < g ? att : rel)); }
  comp(l, r, L, R, n) {
    const { thresh, ratio, gain, attack, release, keep } = this.v, a = coef(attack), b = coef(release), h = coef(1 / (2 * Math.PI * (20 + keep * 230)));
    const up = lin(gain);
    let low = 0, pi = 0, po = 0;
    for (let i = 0; i < n; i++) {
      this.hp[0] += (l[i] - this.hp[0]) * h; this.hp[1] += (r[i] - this.hp[1]) * h; // the detector does not hear the lows below KEEP
      const g = this.follow(0, curve(db(Math.max(Math.abs(l[i] - this.hp[0]), Math.abs(r[i] - this.hp[1]))), thresh, ratio, 6), a, b);
      if (g < low) low = g;
      const k = lin(g);
      L[i] = l[i] * k; R[i] = r[i] * k;
      pi += l[i] ** 2 + r[i] ** 2; po += L[i] ** 2 + R[i] ** 2;
    }
    this.level(L, R, n, pi, po, up);
    this.meter({ gr: [low] });
  }
  level(L, R, n, pi, po, up = 1) {
    let m = this.match(pi, po, n);
    for (let i = 0; i < n; i++) { m += this.step; L[i] = soft(L[i] * m * up); R[i] = soft(R[i] * m * up); }
  }
  // two pairs of envelopes: fast against slow rise = the hit, slow against fast fall = the tail
  transient(l, r, L, R, n) {
    const { attack, sustain } = this.v, e = this.e;
    const A = (attack - 0.25) * 2.4, S = (sustain - 0.5) * 2.4, a1 = coef(0.0005), a2 = coef(0.025), r1 = coef(0.12), r3 = coef(0.03), r4 = coef(0.35), sm = coef(0.0008);
    let peak = 0, pi = 0, po = 0;
    for (let i = 0; i < n; i++) {
      const x = Math.max(Math.abs(l[i]), Math.abs(r[i]));
      e[0] += (x - e[0]) * (x > e[0] ? a1 : r1);
      e[1] += (x - e[1]) * (x > e[1] ? a2 : r1);
      e[2] += (x - e[2]) * (x > e[2] ? a1 : r3);
      e[3] += (x - e[3]) * (x > e[3] ? a1 : r4);
      const quiet = Math.min(1, e[3] * 200); // silence and hiss are left alone
      const g = quiet * (A * Math.min(9, Math.max(0, db(e[0]) - db(e[1]))) + S * Math.min(12, Math.max(0, db(e[3]) - db(e[2]))));
      this.g[0] += (Math.max(-24, Math.min(14, g)) - this.g[0]) * sm;
      if (Math.abs(this.g[0]) > Math.abs(peak)) peak = this.g[0];
      const k = lin(this.g[0]);
      L[i] = l[i] * k; R[i] = r[i] * k;
      pi += l[i] ** 2 + r[i] ** 2; po += L[i] ** 2 + R[i] ** 2;
    }
    this.level(L, R, n, pi, po);
    this.meter({ gr: [peak] });
  }
  // three bands split by subtraction: at rest they add up to exactly the input
  multi(l, r, L, R, n) {
    const v = this.v, s = this.s, c1 = 2 * Math.sin((Math.PI * 220) / sampleRate), c2 = 2 * Math.sin((Math.PI * 4000) / sampleRate), low = [0, 0, 0], k = [1, 1, 1];
    const amt = [v.lo, v.mid, v.hi], thr = amt.map((x) => -14 - x * 22), ratio = amt.map((x) => 1 + x * 7), out = [v.gLo, v.gMid, v.gHi].map(lin);
    let pi = 0, po = 0;
    const at = [coef(0.02), coef(0.008), coef(0.003)], re = [coef(0.22), coef(0.15), coef(0.09)];
    const split = (x, o, c) => { // two-pole state-variable lowpass
      s[o] += c * s[o + 1]; s[o + 1] += c * (x - s[o] - 1.414 * s[o + 1]); return s[o];
    };
    for (let i = 0; i < n; i++) {
      const lo = split(l[i], 0, c1), hi = l[i] - split(l[i], 2, c2), mi = l[i] - lo - hi;
      const lo2 = split(r[i], 4, c1), hi2 = r[i] - split(r[i], 6, c2), mi2 = r[i] - lo2 - hi2;
      const lev = [Math.max(Math.abs(lo), Math.abs(lo2)), Math.max(Math.abs(mi), Math.abs(mi2)), Math.max(Math.abs(hi), Math.abs(hi2))];
      for (let b = 0; b < 3; b++) { const g = this.follow(b, curve(db(lev[b]), thr[b], ratio[b], 6), at[b], re[b]); if (g < low[b]) low[b] = g; k[b] = lin(g); }
      pi += l[i] ** 2 + r[i] ** 2; po += (lo * k[0] + mi * k[1] + hi * k[2]) ** 2 + (lo2 * k[0] + mi2 * k[1] + hi2 * k[2]) ** 2;
      L[i] = lo * k[0] * out[0] + mi * k[1] * out[1] + hi * k[2] * out[2]; R[i] = lo2 * k[0] * out[0] + mi2 * k[1] * out[1] + hi2 * k[2] * out[2];
    }
    this.level(L, R, n, pi, po);
    this.meter({ gr: low });
  }
  // rides the level up to the target loudness (measured at its own output), then a look-ahead limiter that never passes the ceiling
  loud(l, r, L, R, n) {
    const { target, punch, ceil } = this.v, N = this.N, top = lin(ceil), want = -14 + target * 8, active = target >= 0.02;
    const a = coef(0.001 + punch * 0.045), b = coef(0.12), rel = coef(0.09), hp = coef(1 / (2 * Math.PI * 90)), sh = coef(1 / (2 * Math.PI * 1700)), slow = coef(1.2);
    const ratio = active ? 1.5 + target * 2 : 1, k = this.k;
    let low = 0;
    for (let i = 0; i < n; i++) {
      const g = this.follow(0, curve(db(Math.max(Math.abs(l[i]), Math.abs(r[i]))) + this.up, -11, ratio, 8), a, b), m = lin(g + this.up);
      const x = l[i] * m, y = r[i] * m, p = Math.max(Math.abs(x), Math.abs(y)), q = p > top ? top / p : 1;
      const j = this.i;
      this.req[j] = q;
      let mn = 1; // smallest gain the samples now in the look-ahead need
      if (q < 1) this.hot = N;
      if (this.hot > 0) { this.hot--; for (let z = 0; z < N; z++) if (this.req[z] < mn) mn = this.req[z]; }
      this.rel = mn < this.rel ? mn : this.rel + (mn - this.rel) * rel;
      this.sum += this.rel - this.box[j]; this.box[j] = this.rel;
      const lim = Math.min(1, this.sum / N);
      if (lim < low) low = lim;
      const ox = this.dl[j], oy = this.dr[j];
      this.dl[j] = x; this.dr[j] = y; this.i = j + 1 === N ? 0 : j + 1;
      L[i] = Math.max(-top, Math.min(top, ox * lim)); R[i] = Math.max(-top, Math.min(top, oy * lim));
      // loudness close to BS.1770: lows out, highs lifted 4 dB
      let pw = 0;
      for (let c = 0; c < 2; c++) { const w = c ? R[i] : L[i]; k[c] += (w - k[c]) * hp; const u = w - k[c]; k[c + 2] += (u - k[c + 2]) * sh; const z = u + (u - k[c + 2]) * 0.58; pw += z * z; }
      this.pow += (pw - this.pow) * slow;
      if (lim - 1 < low) low = lim - 1;
    }
    const lufs = -0.691 + 10 * Math.log10(this.pow + 1e-12);
    if (!active) this.up += (0 - this.up) * 0.02;
    else if (lufs > -45) this.up = Math.max(0, Math.min(10, this.up + ((want - lufs) * n) / sampleRate / 0.9)); // a silence does not wind the gain up
    this.meter({ gr: [this.g[0] + db(1 + low)], up: this.up, lufs });
  }
}
registerProcessor("rack-dyn", Dyn);

const CHORDS = [[1], [1, 1.4983], [1, 1.2599, 1.4983], [1, 1.1892, 1.4983], [1, 2]];
class Comb extends Kernel {
  constructor(o) {
    super(o);
    this.len = 8192;
    this.b = Array.from({ length: 6 }, () => new Float32Array(this.len));
    this.lp = new Float64Array(6);
    this.w = 0;
  }
  run(l, r, L, R, n) {
    const { tune, reso, move, damp, chord } = this.v, ratios = CHORDS[chord] ?? CHORDS[0], g = Math.min(0.97, reso), d = damp * 0.75, M = this.len - 1;
    const out = Math.sqrt(1 - g * g) / Math.sqrt(ratios.length);
    for (let i = 0; i < n; i++) {
      const c = this.cycle0 + i * this.dc;
      let sl = 0, sr = 0;
      for (let q = 0; q < ratios.length; q++) for (let ch = 0; ch < 2; ch++) {
        const z = q * 2 + ch, b = this.b[z];
        const len = Math.max(2, (sampleRate / (tune * ratios[q])) * (1 + 0.5 * move * Math.sin(2 * Math.PI * (c + ch * 0.12 * move))) - d / (1 - d)); // the loop filter's own delay is taken off, the note stays true
        const p = this.w - len + this.len * 2, f = Math.floor(p), y = b[f & M] + (b[(f + 1) & M] - b[f & M]) * (p - f);
        this.lp[z] += (y - this.lp[z]) * (1 - d);
        const s = (ch ? r[i] : l[i]) + this.lp[z] * g;
        b[this.w] = Math.abs(s) > 1.5 ? Math.sign(s) * (1.5 + Math.tanh(Math.abs(s) - 1.5)) : s;
        if (ch) sr += y; else sl += y;
      }
      this.w = (this.w + 1) & M;
      L[i] = sl * out; R[i] = sr * out;
    }
  }
}
registerProcessor("rack-comb", Comb);

class Gate extends Kernel {
  constructor(o) { super(o); this.g = 1; }
  run(l, r, L, R, n) {
    const { depth, width, smooth, pattern } = this.v, pat = this.opt.patterns[pattern] ?? this.opt.patterns[0], a = coef(0.0008 + smooth * 0.04);
    for (let i = 0; i < n; i++) {
      const c = this.cycle0 + i * this.dc, s = Math.floor(c), step = pat[((s % pat.length) + pat.length) % pat.length] === "x";
      this.g += ((step && c - s < width ? 1 : 1 - depth) - this.g) * a;
      L[i] = l[i] * this.g; R[i] = r[i] * this.g;
    }
  }
}
registerProcessor("rack-gate", Gate);

const STAGES = [4, 6, 10];
class Phaser extends Kernel {
  constructor(o) { super(o); this.z = [new Float64Array(20), new Float64Array(20)]; this.last = [0, 0]; }
  run(l, r, L, R, n) {
    const { depth, fb, width, stages } = this.v, S = STAGES[stages] ?? 6;
    for (let ch = 0; ch < 2; ch++) {
      const x = ch ? r : l, y = ch ? R : L, z = this.z[ch];
      let last = this.last[ch], a = 0;
      for (let i = 0; i < n; i++) {
        if (i % 16 === 0) {
          const t = Math.tan((Math.PI * Math.min(16000, 220 * Math.pow(2, (1 + depth * 5) * (0.5 - 0.5 * Math.cos(2 * Math.PI * (this.cycle0 + i * this.dc + ch * width * 0.25)))))) / sampleRate);
          a = (t - 1) / (t + 1);
        }
        let s = x[i] + last * fb * 0.85;
        for (let k = 0; k < S; k++) { const o = a * s + z[k]; z[k] = s - a * o; s = o; }
        last = s;
        y[i] = (x[i] + s) * 0.62 * (1 - fb * 0.25);
      }
      this.last[ch] = last;
    }
  }
}
registerProcessor("rack-phaser", Phaser);

// echo of a short slice; REPEAT (or the dice, once per step) loops the last slice for real until it is released
class Glitch extends Kernel {
  constructor(o) {
    super(o);
    this.len = 1 << 17; this.M = this.len - 1;
    this.b = [new Float32Array(this.len), new Float32Array(this.len)]; // the input
    this.e = [new Float32Array(this.len), new Float32Array(this.len)]; // the echo
    this.w = 0; this.hold = 0; this.pos = 0; this.size = 0; this.from = 0; this.left = 0; this.step = null;
  }
  run(l, r, L, R, n) {
    const { time, fb, repeat, chance, reverse } = this.v, M = this.M, d = Math.max(64, Math.min(this.len - 200, time * sampleRate)), sm = coef(0.003);
    for (let i = 0; i < n; i++) {
      const c = Math.floor(this.locked() ? this.cycle0 + i * this.dc : (currentFrame + i) / d);
      if (c !== this.step) {
        this.step = c;
        if (this.left > 0) this.left--;
        else if (chance > 0 && Math.random() < chance * 0.6) { this.left = 1 + Math.floor(Math.random() * 3); this.size = 0; }
      }
      const on = repeat || this.left > 0;
      if (on && !this.size) { this.size = Math.round(d); this.from = this.w - this.size; this.pos = 0; }
      this.hold += ((on ? 1 : 0) - this.hold) * sm;
      if (!on && this.hold < 0.001) this.size = 0;
      let gl = 0, gr = 0;
      if (this.size) {
        const q = reverse ? this.size - 1 - this.pos : this.pos, k = (this.from + q + this.len) & M, f = Math.min(1, Math.min(this.pos, this.size - 1 - this.pos) / 96);
        gl = this.b[0][k] * f; gr = this.b[1][k] * f;
        if (++this.pos >= this.size) this.pos = 0;
      }
      const p = this.w - d + this.len * 2, f0 = Math.floor(p), fr = p - f0;
      const rd = (b) => b[f0 & M] + (b[(f0 + 1) & M] - b[f0 & M]) * fr, el = rd(this.e[0]), er = rd(this.e[1]);
      this.e[0][this.w] = l[i] + el * fb; this.e[1][this.w] = r[i] + er * fb;
      this.b[0][this.w] = l[i]; this.b[1][this.w] = r[i];
      if (this.size && ((this.w - this.from + this.len) & M) > this.len - 256) this.keep();
      this.w = (this.w + 1) & M;
      const trim = Math.sqrt(1 - Math.min(0.9, fb) ** 2 * 0.8);
      L[i] = el * trim * (1 - this.hold) + gl * this.hold; R[i] = er * trim * (1 - this.hold) + gr * this.hold;
    }
  }
  // the ring is about to write over the held slice: copy it just behind the write head
  keep() {
    const to = this.w - this.size;
    for (const b of this.b) { const s = new Float32Array(this.size); for (let i = 0; i < this.size; i++) s[i] = b[(this.from + i + this.len) & this.M]; for (let i = 0; i < this.size; i++) b[(to + i + this.len) & this.M] = s[i]; }
    this.from = to;
  }
}
registerProcessor("rack-glitch", Glitch);

// input 0 = the echoes or the reverb, input 1 = the direct sound that pushes them down
class Duck extends Kernel {
  constructor(o) { super(o); this.env = 0; this.g = 1; }
  run(l, r, L, R, n, key) {
    const duck = this.v.duck, a = coef(0.004), b = coef(0.22), sm = coef(0.006), kl = key?.[0], kr = key?.[1] ?? kl;
    for (let i = 0; i < n; i++) {
      const x = kl ? Math.max(Math.abs(kl[i]), Math.abs(kr[i])) : 0;
      this.env += (x - this.env) * (x > this.env ? a : b);
      if (i % 8 === 0) this.to = lin(-20 * duck * Math.max(0, Math.min(1, (db(this.env) + 42) / 24)));
      this.g += (this.to - this.g) * sm;
      L[i] = l[i] * this.g; R[i] = r[i] * this.g;
    }
  }
}
registerProcessor("rack-duck", Duck);
