// Three instruments ported from the Eurorack modules of Mutable Instruments (Emilie Gillet, MIT, see THIRD_PARTY_NOTICES.md):
// Clouds (the song cut into grains, live), Rings (strings and bells made of resonators) and Warps (one sound bent by another).
// The cores run without Web Audio, so lib/audio/mutableTest.ts checks them under Node.

const soft = (x) => (x > 3 ? 1 : x < -3 ? -1 : (x * (27 + x * x)) / (27 + 9 * x * x));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// a delay line read at a distance in samples
class Line {
  constructor(n) { this.n = n; this.b = new Float32Array(n); this.w = 0; }
  at(d) { let i = this.w + d; if (i >= this.n) i -= this.n; return this.b[i]; }
  glide(d) { const k = d | 0, f = d - k, a = this.at(k); return a + (this.at(k + 1) - a) * f; }
  put(v, d = 0) { let i = this.w + d; if (i >= this.n) i -= this.n; this.b[i] = v; }
  step() { this.w = this.w ? this.w - 1 : this.n - 1; }
}

// Griesinger topology of the Dattorro paper, as in Clouds: four all-passes, then a loop of two all-passes and a delay, twice
class Reverb {
  constructor(sr) {
    const k = sr / 32000, L = (n) => new Line(Math.round(n * k));
    this.k = k; this.ap = [113, 162, 241, 399].map(L); this.a = [L(1653), L(2038)]; this.d1 = L(3411); this.b = [L(1913), L(1663)]; this.d2 = L(4782 + 60);
    this.lp1 = 0; this.lp2 = 0; this.p1 = 0; this.p2 = 0; this.w1 = (2 * Math.PI * 0.5) / sr; this.w2 = (2 * Math.PI * 0.3) / sr;
    this.amount = 0; this.time = 0.5; this.kap = 0.7; this.lp = 0.7;
  }
  pass(line, x, g) { const old = line.at(line.n - 1), y = x + old * g; line.put(y); return old - y * g; }
  process(l, r) {
    const { k, ap, kap, a, b, d1, d2 } = this, n = l.length, amt = this.amount;
    if (amt < 0.001 && !this.tail) return;
    this.tail = amt >= 0.001;
    for (let i = 0; i < n; i++) {
      this.p1 += this.w1; this.p2 += this.w2;
      ap[0].put(ap[0].glide((10 + 30 * (1 + Math.cos(this.p1))) * k), Math.round(100 * k));
      let x = (l[i] + r[i]) * 0.2;
      for (let j = 0; j < 4; j++) x = this.pass(ap[j], x, kap);
      let y = x + d2.glide((4630 + 50 * (1 + Math.cos(this.p2))) * k) * this.time;
      this.lp1 += this.lp * (y - this.lp1); y = this.pass(a[1], this.pass(a[0], this.lp1, -kap), kap); d1.put(y);
      const wl = y * 2;
      y = x + d1.at(d1.n - 1) * this.time;
      this.lp2 += this.lp * (y - this.lp2); y = this.pass(b[1], this.pass(b[0], this.lp2, kap), -kap); d2.put(y);
      l[i] += (wl - l[i]) * amt; r[i] += (y * 2 - r[i]) * amt;
      for (let j = 0; j < 4; j++) ap[j].step();
      a[0].step(); a[1].step(); b[0].step(); b[1].step(); d1.step(); d2.step();
    }
    if (this.p1 > 6283) this.p1 %= 2 * Math.PI;
    if (this.p2 > 6283) this.p2 %= 2 * Math.PI;
    if (Math.abs(this.lp1) < 1e-12) this.lp1 = 0;
    if (Math.abs(this.lp2) < 1e-12) this.lp2 = 0;
  }
}

const RING = 1 << 18, MASK = RING - 1, GRAINS = 40, BINS = 128, BIN = RING / BINS; // 5.4 s at 48 kHz

class CloudsCore {
  constructor(sr, rand = Math.random) {
    this.sr = sr; this.rand = rand; this.L = new Float32Array(RING); this.R = new Float32Array(RING); this.head = 0; this.filled = 0;
    this.peaks = new Float32Array(BINS); this.grains = Array.from({ length: GRAINS }, () => ({ on: false }));
    this.p = { position: 0.1, size: 0.5, density: 0.5, texture: 0.7, pitch: 0, spread: 0.5, jitter: 0.1, feedback: 0, reverb: 0.3, freeze: false, auto: true };
    this.rev = new Reverb(sr); this.active = 0; this.gain = 1; this.take = 0; this.trigs = []; this.fbL = new Float32Array(128); this.fbR = new Float32Array(128); this.hpL = 0; this.hpR = 0;
  }
  set(p) { Object.assign(this.p, p); }
  trig(frame) { this.trigs.push(frame); if (this.trigs.length > 64) this.trigs.shift(); }
  size() { return 0.02 * Math.pow(30, this.p.size) * this.sr; }
  seed(delay) {
    const g = this.grains.find((x) => !x.on), p = this.p; if (!g || this.filled < 2048) return;
    const ratio = Math.pow(2, p.pitch / 12), size = Math.min(this.size(), (this.filled * 0.25) / Math.max(1, ratio)), eaten = size * ratio;
    // while the memory records, its head also eats the oldest sound: the grain must not meet it
    const room = Math.max(0, this.filled - eaten - (p.freeze ? 0 : size)), pos = clamp(p.position + p.jitter * (this.rand() - 0.5), 0, 1), pan = 0.5 + p.spread * (this.rand() - 0.5);
    g.on = true; g.wait = delay; g.start = this.head + delay * (p.freeze ? 0 : 1) - pos * room - eaten - 2; g.ph = 0; g.inc = ratio; g.env = 0; g.envInc = 2 / size;
    g.smooth = p.texture >= 0.5 ? (p.texture - 0.5) * 2 : 0; g.slope = p.texture >= 0.5 ? 1 : 0.5 / (p.texture + 0.01);
    g.gl = pan < 0.5 ? 1 : 2 * (1 - pan); g.gr = pan < 0.5 ? 2 * pan : 1; g.pan = pan;
  }
  process(inL, inR, outL, outR, frame) {
    const n = outL.length, p = this.p, { L, R, fbL, fbR } = this, fb = p.feedback, hp = Math.min(0.5, (2 * Math.PI * (20 + 100 * fb * fb)) / this.sr);
    // 1. the memory, with a part of the cloud sent back into it; frozen, nothing is written
    if (!p.freeze) for (let i = 0; i < n; i++) {
      this.hpL += hp * (fbL[i] - this.hpL); this.hpR += hp * (fbR[i] - this.hpR);
      const l = inL[i] + fb * (soft(fb * 1.4 * (fbL[i] - this.hpL) + inL[i]) - inL[i]), r = inR[i] + fb * (soft(fb * 1.4 * (fbR[i] - this.hpR) + inR[i]) - inR[i]);
      this.take = Math.min(1, this.take + 1 / 512); // after a freeze the new sound slides over the old one: no click
      const h = this.head, bin = (h / BIN) | 0;
      if (h % BIN === 0) this.peaks[bin] = 0;
      L[h] += (l - L[h]) * this.take; R[h] += (r - R[h]) * this.take;
      const a = Math.abs(L[h]) + Math.abs(R[h]); if (a > this.peaks[bin]) this.peaks[bin] = a;
      this.head = (h + 1) & MASK; if (this.filled < RING) this.filled++;
    } else this.take = 0;
    // 2. new grains: by chance as rain falls, or on the steps of the song
    const base = p.freeze ? 0 : -n; this.headAt = base;
    const want = GRAINS * Math.pow(p.density, 3), chance = want / this.size();
    if (p.auto) { for (let i = 0; i < n; i++) if (this.rand() < chance && want + 1 > this.active) this.plant(i, base); }
    for (let i = this.trigs.length - 1; i >= 0; i--) if (this.trigs[i] < frame + n) { const at = clamp(this.trigs[i] - frame, 0, n - 1); this.trigs.splice(i, 1); for (let k = 0; k < 1 + Math.round(p.density * 3); k++) this.plant(at, base); }
    // 3. the grains, added together
    outL.fill(0); outR.fill(0);
    let alive = 0;
    for (const g of this.grains) {
      if (!g.on) continue;
      alive++;
      let i = 0; if (g.wait) { i = Math.min(n, g.wait); g.wait -= i; }
      for (; i < n; i++) {
        let e = g.env >= 1 ? 2 - g.env : g.env;
        if (g.smooth) e += g.smooth * (0.5 - 0.5 * Math.cos(Math.PI * e) - e); else { e *= g.slope; if (e > 1) e = 1; }
        g.env += g.envInc; if (g.env >= 2) { g.on = false; break; }
        const x = g.start + g.ph, k = Math.floor(x), f = x - k, a = k & MASK, b = (k + 1) & MASK, l = (L[a] + (L[b] - L[a]) * f) * e, r = (R[a] + (R[b] - R[a]) * f) * e;
        outL[i] += l * g.gl + r * (1 - g.gr); outR[i] += r * g.gr + l * (1 - g.gl); g.ph += g.inc;
      }
    }
    this.active += (alive - this.active) * (alive > this.active ? 0.5 : 0.1);
    const goal = (this.active > 2 ? 1 / Math.sqrt(this.active - 1) : 1) * (1 + (clamp(1 + 2 * p.texture, 1, 2) - 1) * p.density);
    for (let i = 0; i < n; i++) { this.gain += 0.01 * (goal - this.gain); outL[i] *= this.gain; outR[i] *= this.gain; fbL[i] = outL[i]; fbR[i] = outR[i]; }
    this.rev.amount = p.reverb * 0.6; this.rev.time = 0.35 + 0.6 * p.reverb; this.rev.lp = 0.6 + 0.37 * fb; this.rev.process(outL, outR);
    for (let i = 0; i < n; i++) { outL[i] = soft(outL[i]); outR[i] = soft(outR[i]); }
  }
  plant(i, base) { const h = this.head; this.head = (h + base) & MASK; this.seed(i); this.head = h; }
  // what the panel draws: the memory from the newest sound to the oldest, and the grains in it
  view() {
    const h = (this.head / BIN) | 0, peaks = Array.from({ length: BINS }, (_, i) => Math.round(this.peaks[(h - i + BINS) % BINS] * 50) / 100);
    return { peaks, grains: this.grains.filter((g) => g.on && !g.wait).map((g) => [Math.round((((this.head - g.start - g.ph) & MASK) / RING) * 1000) / 1000, Math.round(g.pan * 100) / 100, Math.round((1 - Math.abs(1 - g.env)) * 100) / 100]) };
  }
}

const LEVEL = 0.12, MODES = 28, stiffness = (g) => (g < 0.25 ? -(0.25 - g) * 0.25 : g < 0.3 ? 0 : g < 0.9 ? 0.01 * Math.pow(10, ((g - 0.3) / 0.6) * 2.005) - 0.01 : 1.5 - Math.cos(((g - 0.9) / 0.1) ** 2 * Math.PI) / 2);

// one string, bar or bell: a bank of resonators whose partials are more or less in tune with the first one
class Body {
  constructor(sr) { this.sr = sr; for (const k of ["g", "r", "h", "a", "s1", "s2"]) this[k] = new Float64Array(MODES); this.modes = 0; this.f = 0; this.quiet = true; this.hit = null; this.lp = 0; this.pan = 0.5; }
  tune(hz, p) {
    this.f = hz;
    const f0 = hz / this.sr, st = p.structure, br = 1 - 0.2 * Math.pow(1 - st, 8), bright = p.brightness * br, rate = st * (2 - st) * 0.1;
    let stiff = stiffness(st), stretch = 1, q = Math.PI * this.sr * 0.08 * Math.pow(100, p.damping), loss = bright * (2 - bright) * 0.85 + 0.15;
    this.modes = 0; this.push = 1 + 2.5 * Math.pow(1 - p.damping, 2); // a short sound seems weaker: it is struck harder
    for (let i = 0; i < MODES; i++) {
      const f = f0 * (i + 1) * stretch; if (f >= 0.45 || f <= 0) break;
      const g = Math.tan(Math.PI * f), r = 1 / (1 + f * q);
      this.g[i] = g; this.r[i] = r; this.h[i] = 1 / (1 + r * g + g * g); this.a[i] = 0.5 + 0.5 * Math.cos(2 * Math.PI * p.position * i); this.modes = i + 1;
      stretch += stiff; stiff *= stiff < 0 ? 0.93 : 0.98; loss += rate * (1 - loss); q *= loss;
    }
    for (let i = this.modes; i < MODES; i++) this.s1[i] = this.s2[i] = 0;
  }
  // a hammer: hard ones are short and full of highs
  strike(vel, hard, wait) { this.hit = { i: -wait, n: Math.round(this.sr * (0.0035 - 0.0029 * hard)), v: vel, noise: 0.15 + 0.5 * hard }; this.quiet = false; }
  process(input, gain, l, r, rand) {
    if (this.quiet && !input) return;
    const n = l.length, { g, r: d, h, a, s1, s2, modes, hit } = this, pl = Math.cos((this.pan * Math.PI) / 2) * 1.4, pr = Math.sin((this.pan * Math.PI) / 2) * 1.4;
    let peak = 0;
    for (let i = 0; i < n; i++) {
      let x = input ? input[i] * gain : 0;
      if (hit && hit.i < 0) hit.i++; else if (hit && hit.i < hit.n) { const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * (hit.i + 0.5)) / hit.n); x += (hit.v * w * LEVEL * this.push * (1 + hit.noise * (rand() * 2 - 1)) * 48) / hit.n; hit.i++; }
      let odd = 0, even = 0;
      for (let m = 0; m < modes; m++) {
        const hp = (x - (d[m] + g[m]) * s1[m] - s2[m]) * h[m], bp = g[m] * hp + s1[m]; s1[m] = g[m] * hp + bp; const lp = g[m] * bp + s2[m]; s2[m] = g[m] * bp + lp;
        if (m & 1) even += a[m] * bp; else odd += a[m] * bp;
      }
      const y = odd + even, z = odd - even * 0.6; l[i] += (y * 0.8 + z * 0.2) * pl; r[i] += (y * 0.8 - z * 0.2 + odd * 0.4) * pr;
      const e = Math.abs(y); if (e > peak) peak = e;
    }
    if (this.hit && hit.i >= hit.n) this.hit = null;
    if (peak < 1e-5 && !this.hit) { this.quiet = true; s1.fill(0); s2.fill(0); }
  }
}

class RingsCore {
  constructor(sr, rand = Math.random) {
    this.sr = sr; this.rand = rand; this.p = { structure: 0.28, brightness: 0.5, damping: 0.5, position: 0.3, reverb: 0.3, volume: 0.7, song: 0 };
    this.voices = Array.from({ length: 6 }, () => new Body(sr)); this.chord = Array.from({ length: 4 }, () => new Body(sr)); this.next = 0; this.queue = []; this.hz = [110, 165, 220, 262];
    this.rev = new Reverb(sr); this.peak = 0; this.mono = new Float32Array(128); this.hp = 0; this.vol = 0; this.song = 0; this.voices.forEach((v, i) => { v.pan = [0.5, 0.3, 0.7, 0.4, 0.6, 0.5][i]; }); this.chord.forEach((v, i) => { v.pan = [0.5, 0.2, 0.8, 0.5][i]; }); this.set({});
  }
  set(p) { Object.assign(this.p, p); if (p.chord) this.hz = p.chord; this.chord.forEach((b, i) => b.tune(this.hz[i], this.p)); for (const v of this.voices) if (v.f) v.tune(v.f, this.p); }
  strike(e) { this.queue.push(e); this.queue.sort((a, b) => a.frame - b.frame); if (this.queue.length > 64) this.queue.shift(); }
  hush() { this.queue = []; }
  process(inL, inR, outL, outR, frame) {
    const n = outL.length, p = this.p; outL.fill(0); outR.fill(0);
    while (this.queue.length && this.queue[0].frame < frame + n) {
      const e = this.queue.shift(); let v = this.voices.find((b) => b.f === e.hz) || this.voices.find((b) => b.quiet);
      if (!v) { v = this.voices[this.next]; this.next = (this.next + 1) % this.voices.length; }
      if (v.f !== e.hz) { v.s1.fill(0); v.s2.fill(0); v.tune(e.hz, p); }
      v.strike(e.vel, clamp(p.brightness * 0.8 + e.vel * 0.2, 0, 1), Math.max(0, e.frame - frame));
    }
    for (const v of this.voices) v.process(null, 0, outL, outR, this.rand);
    if (p.song > 0 || this.song > 1e-4) {
      for (let i = 0; i < n; i++) { this.song += 0.002 * (p.song - this.song); const x = (inL[i] + inR[i]) * 0.5; this.hp += 0.01 * (x - this.hp); this.mono[i] = (x - this.hp) * this.song; }
      for (const v of this.chord) v.process(this.mono, 0.007, outL, outR, this.rand);
    } else for (const v of this.chord) v.process(null, 0, outL, outR, this.rand);
    this.rev.amount = p.reverb * 0.6; this.rev.time = 0.35 + 0.6 * p.reverb; this.rev.process(outL, outR);
    for (let i = 0; i < n; i++) { // the limiter of Rings: a resonator can grow very loud on its own note
      const a = Math.max(Math.abs(outL[i]), Math.abs(outR[i])); this.peak += (a - this.peak) * (a > this.peak ? 0.05 : 0.00002);
      this.vol += 0.002 * (p.volume - this.vol); const g = (this.peak > 1 ? 1 / this.peak : 1) * 0.8; outL[i] = soft(outL[i] * g) * this.vol; outR[i] = soft(outR[i] * g) * this.vol;
    }
  }
}

const diode = (x) => { const a = Math.abs(x) - 0.667, b = a + Math.abs(a); return 0.04324765822726063 * b * b * (x < 0 ? -1 : 1); };
const XMOD = [
  (a, b, t) => a * Math.sin((t * Math.PI) / 2) + b * Math.cos((t * Math.PI) / 2), // cross-fade
  (a, b, t) => Math.sin((a + b + a * b * 0.25) * (0.02 + t) * Math.PI * 2.2) * 0.8, // fold
  (a, b, t) => soft((diode(a + 2 * b) + diode(a - 2 * b)) * (4 + t * 24)), // ring modulator with diodes
  (a, b, t) => { const r = 4 * a * b * (1 + t * 8); return r / (1 + Math.abs(r)); }, // exact ring modulator
  (a, b, t) => { const x = (clamp(a, -1, 0.99997) * 32768) | 0, y = (clamp(b, -1, 0.99997) * 32768) | 0, s = (a + b) * 0.7; return s + ((x ^ y) / 32768 - s) * t; }, // the bits of one against the other
  (a, b, t) => { const x = t * 2.995, k = x | 0, big = Math.abs(a) > Math.abs(b), s = [a < b ? a : b, b > 0.05 ? b : a, big ? a : b, big ? Math.abs(a) : -Math.abs(b)]; return s[k] + (s[k + 1] - s[k]) * (x - k); }, // comparators
];

class WarpsCore {
  constructor() { this.p = { algo: 2, timbre: 0.4, a: 0.6, b: 0.6 }; this.now = { ...this.p }; this.last = [[0, 0], [0, 0]]; this.dc = [0, 0]; this.dcx = [0, 0]; }
  set(p) { Object.assign(this.p, p); }
  process(aL, aR, bL, bR, outL, outR) {
    const n = outL.length, { p, now } = this;
    for (let i = 0; i < n; i++) {
      for (const k in now) now[k] += 0.002 * (p[k] - now[k]);
      const x = clamp(now.algo, 0, XMOD.length - 1), k = Math.min(XMOD.length - 2, x | 0), f = x - k, ga = now.a * now.a * 3, gb = now.b * now.b * 3;
      for (let ch = 0; ch < 2; ch++) {
        const a = soft((ch ? aR : aL)[i] * ga), b = soft((ch ? bR : bL)[i] * gb), was = this.last[ch];
        // ponytail: twice the sample rate by straight lines, where Warps does six times with filters; do the same if the highs sound harsh
        let y = 0;
        for (let h = 1; h <= 2; h++) { const u = was[0] + (a - was[0]) * h * 0.5, v = was[1] + (b - was[1]) * h * 0.5, m = XMOD[k](u, v, now.timbre); y += (m + (XMOD[k + 1](u, v, now.timbre) - m) * f) * 0.5; }
        was[0] = a; was[1] = b;
        const z = y - this.dcx[ch] + 0.9985 * this.dc[ch]; this.dcx[ch] = y; this.dc[ch] = Math.abs(z) < 1e-12 ? 0 : z; // the comparators push the sound to one side
        (ch ? outR : outL)[i] = z;
      }
    }
  }
}

if (typeof exportsBox !== "undefined") Object.assign(exportsBox, { CloudsCore, RingsCore, WarpsCore, Reverb });

if (typeof registerProcessor !== "undefined") {
  const QUIET = new Float32Array(128), pair = (x) => (x && x[0] ? [x[0], x[1] || x[0]] : [QUIET, QUIET]);
  const make = (name, Core, run, extra) => registerProcessor(name, class extends AudioWorkletProcessor {
    constructor() { super(); this.core = new Core(sampleRate); this.port.onmessage = (e) => { const d = e.data; if (d.stop) this.dead = true; else if (d.set) this.core.set(d.set); else extra(this.core, d); }; }
    process(inputs, outputs) { run(this.core, inputs, outputs[0], this); return !this.dead; }
  });
  make("mutable-clouds", CloudsCore, (c, i, o, me) => { const [l, r] = pair(i[0]); c.process(l, r, o[0], o[1], currentFrame); if ((me.n = (me.n || 0) + 1) % 20 === 0) me.port.postMessage(c.view()); }, (c, d) => { if (d.trig !== undefined) c.trig(Math.round(d.trig * sampleRate)); });
  make("mutable-rings", RingsCore, (c, i, o) => { const [l, r] = pair(i[0]); c.process(l, r, o[0], o[1], currentFrame); }, (c, d) => { if (d.strike) c.strike({ ...d.strike, frame: Math.round(d.strike.at * sampleRate) }); if (d.hush) c.hush(); });
  make("mutable-warps", WarpsCore, (c, i, o) => { const [a, b] = pair(i[0]), [x, y] = pair(i[1]); c.process(a, b, x, y, o[0], o[1]); }, () => {});
}
