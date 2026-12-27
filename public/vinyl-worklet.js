// A record under a hand: a few seconds of song, read wherever the score or the hand puts the needle.
// The score is a table (lib/scratchMath.ts): the place of the record over time, and when the fader is open.
class VinylCore {
  constructor(sr) { this.sr = sr; this.L = null; this.g = 0; this.kg = 1 - Math.exp(-1 / (sr * 0.0007)); this.kh = 1 - Math.exp(-1 / (sr * 0.007)); this.stop(); this.place = 0; }
  stop() { this.mode = "off"; }
  // l, r: the song around the anchor; zero: where the anchor is in them, in samples
  load(l, r, zero) { this.L = l; this.R = r; this.zero = zero; this.last = zero; }
  // pos: seconds of song every 1/res beat; open: [from, to] in beats; beat: where the score is at frame f0; bps: beats a second
  play(m) { this.mode = "score"; this.s = m; }
  clock(m) { if (this.mode === "score") { this.s.beat = m.beat; this.s.f0 = m.f0; this.s.bps = m.bps; } }
  grab(m) { this.mode = "hand"; this.s = m; this.target = 0; this.h1 = 0; this.h2 = 0; } // open/len: a fader pattern on the beat, or none
  move(sec) { this.target = sec; }
  read(b, x) {
    const i = Math.floor(x), f = x - i;
    if (i < 1 || i + 2 >= b.length) return 0;
    const p = b[i - 1], a = b[i], c = b[i + 1], d = b[i + 2];
    return a + 0.5 * f * (c - p + f * (2 * p - 5 * a + 4 * c - d + f * (3 * (a - c) + d - p)));
  }
  at(b) {
    const t = this.s.pos, x = Math.max(0, Math.min(t.length - 1, b * this.s.res)), i = Math.min(t.length - 2, Math.floor(x)), f = x - i;
    const a = t[i], c = t[i + 1], p = i > 0 ? t[i - 1] : 2 * a - c, d = i + 2 < t.length ? t[i + 2] : 2 * c - a;
    return a + 0.5 * f * (c - p + f * (2 * p - 5 * a + 4 * c - d + f * (3 * (a - c) + d - p)));
  }
  process(outL, outR, frame) {
    if (!this.L || (this.mode === "off" && this.g < 1e-4)) { this.g = 0; outL.fill(0); outR.fill(0); return; }
    const s = this.s, rest = 0.003 * (s.bps || 2); // the fader shuts 3 ms before the record jumps back
    for (let i = 0; i < outL.length; i++) {
      let open = this.mode !== "off", x = this.last;
      if (this.mode !== "off") {
        let b = s.beat + ((frame + i - s.f0) / this.sr) * s.bps;
        if (this.mode === "hand") {
          this.h1 += (this.target - this.h1) * this.kh; this.h2 += (this.h1 - this.h2) * this.kh;
          x = this.zero + this.h2 * this.sr;
          if (s.len) b = ((b % s.len) + s.len) % s.len;
        } else {
          if (b < 0 || (s.once && b >= s.len)) { open = false; b = b < 0 ? 0 : s.len; }
          else if (!s.once) b = ((b % s.len) + s.len) % s.len;
          x = this.zero + this.at(b) * this.sr;
          if (s.jump && b > s.len - rest) open = false;
        }
        if (open && s.open) { open = false; for (const o of s.open) if (b >= o[0] && b < o[1]) { open = true; break; } }
      } else x = this.last + (this.v || 0); // let go: the sound fades while the record keeps its speed
      const v = x - this.last;
      this.v = v; this.last = x;
      this.g += ((open ? Math.min(1, Math.abs(v) * 20) : 0) - this.g) * this.kg; // a record that does not move makes no sound
      outL[i] = this.read(this.L, x) * this.g; outR[i] = this.read(this.R, x) * this.g;
    }
    this.place = (this.last - this.zero) / this.sr;
  }
}

if (typeof registerProcessor === "function") {
  registerProcessor("vinyl", class extends AudioWorkletProcessor {
    constructor() {
      super();
      this.c = new VinylCore(sampleRate); this.n = 0;
      this.port.onmessage = ({ data: m }) => { if (m.load) this.c.load(...m.load); if (m.do) this.c[m.do](m.with); };
    }
    process(_, [out]) {
      this.c.process(out[0], out[1], currentFrame);
      if (this.c.mode !== "off" && ++this.n % 6 === 0) this.port.postMessage(this.c.place);
      return true;
    }
  });
} else if (typeof exportsBox !== "undefined") exportsBox.VinylCore = VinylCore;
