// DX7-style 6-operator FM synthesizer, one file used twice: as an AudioWorklet in the browser and as a plain module in node (tests).
// Phase modulation like the Yamaha chip: each operator is a sine whose phase is pushed by the outputs of the operators feeding it.
// Envelopes run in decibels: four rates and four levels per operator (level 0..99 = 0.75 dB per step, 99 = full).
"use strict";

// The algorithms: for each, which operators feed which, the carriers (heard), and the operator that feeds back on itself.
// Numbers follow the Yamaha chart. mods[op] = the operators whose output modulates op. Only the ones listed are offered.
const ALGORITHMS = {
  1: { carriers: [1, 3], mods: { 1: [2], 3: [4], 4: [5], 5: [6] }, fb: 6 },
  2: { carriers: [1, 3], mods: { 1: [2], 3: [4], 4: [5], 5: [6] }, fb: 2 },
  5: { carriers: [1, 3, 5], mods: { 1: [2], 3: [4], 5: [6] }, fb: 6 },
  7: { carriers: [1, 3], mods: { 1: [2], 3: [4, 5], 5: [6] }, fb: 6 },
  8: { carriers: [1, 3], mods: { 1: [2], 3: [4, 5], 5: [6] }, fb: 4 },
  9: { carriers: [1, 3], mods: { 1: [2], 3: [4, 5], 5: [6] }, fb: 2 },
  16: { carriers: [1], mods: { 1: [2, 3, 5], 3: [4], 5: [6] }, fb: 6 },
  17: { carriers: [1], mods: { 1: [2, 3, 5], 3: [4], 5: [6] }, fb: 2 },
  22: { carriers: [1, 3, 4, 5], mods: { 1: [2], 3: [6], 4: [6], 5: [6] }, fb: 6 },
  31: { carriers: [1, 2, 3, 4, 5], mods: { 5: [6] }, fb: 6 },
  32: { carriers: [1, 2, 3, 4, 5, 6], mods: {}, fb: 6 },
};
const ALGORITHM_IDS = Object.keys(ALGORITHMS).map(Number);
const TWO_PI = Math.PI * 2;
const MAX_VOICES = 16;
const MOD_SCALE = 2; // phase swing, in cycles, of a modulator at level 99 (about 12.6 rad: the chip's reach)
const SILENT_DB = -96;

const levelToDb = (l) => (l <= 0 ? SILENT_DB : (Math.min(99, l) - 99) * 0.75);
const dbToAmp = (db) => (db <= SILENT_DB ? 0 : Math.pow(10, db / 20));
const rateToSpeed = (r) => 1.2 * Math.pow(1.075, Math.max(0, Math.min(99, r))); // dB per second

// the evaluation order: an operator after everything that modulates it (feedback loops aside)
function orderOf(alg) {
  const seen = new Set();
  const out = [];
  const visit = (op) => {
    if (seen.has(op)) return;
    seen.add(op);
    for (const m of alg.mods[op] || []) visit(m);
    out.push(op);
  };
  for (let op = 1; op <= 6; op++) visit(op);
  return out;
}

class Voice {
  constructor(sr) {
    this.sr = sr;
    this.active = false;
    this.ph = new Float64Array(6);
    this.fbHist = [0, 0];
    this.out = new Float64Array(6);
    this.eg = Array.from({ length: 6 }, () => ({ stage: 0, db: SILENT_DB, held: false }));
    this.opDb = new Float64Array(6); // per-operator static gain in dB: output level, velocity, key scaling
    this.freq = 440;
    this.age = 0;
    this.id = 0;
    this.released = false;
    this.startAt = 0;
  }

  start(patch, midi, vel, id, startAt) {
    this.active = true;
    this.id = id;
    this.released = false;
    this.age = 0;
    this.startAt = startAt;
    this.freq = 440 * Math.pow(2, (midi - 69 + (patch.transpose || 0)) / 12);
    this.midi = midi;
    this.fbHist[0] = this.fbHist[1] = 0;
    this.ph.fill(0);
    for (let i = 0; i < 6; i++) {
      const op = patch.ops[i];
      const octaves = (midi - 60) / 12;
      let db = levelToDb(op.level);
      if (op.level > 0) {
        db -= (op.vel || 0) * (1 - vel) * 6; // velocity sensitivity: up to 42 dB softer at the lowest velocity
        db -= (op.kscale || 0) * octaves; // key scaling: dB per octave above middle C (negative = louder up high)
      }
      this.opDb[i] = db;
      this.eg[i].stage = 0;
      this.eg[i].db = SILENT_DB;
      this.eg[i].held = false;
    }
  }

  release() {
    this.released = true;
  }

  // one sample of the whole voice, 0 when silent
  tick(patch, algo, order, dt, lfoPitch, lfoAmp, bright) {
    let any = false;
    const o = this.out;
    for (let n = 0; n < 6; n++) {
      const i = order[n] - 1;
      const op = patch.ops[i];
      // envelope, in dB
      const e = this.eg[i];
      const target = this.released ? levelToDb(op.egL[3]) : levelToDb(op.egL[Math.min(e.stage, 2)]);
      const stageRate = this.released ? op.egR[3] : op.egR[Math.min(e.stage, 2)];
      const rs = Math.pow(2, ((op.rscale || 0) / 7) * ((this.midi - 60) / 12)); // rate scaling: higher notes run faster
      const sp = rateToSpeed(stageRate) * rs * dt * (target > e.db ? 6 : 1);
      if (e.db < target) e.db = Math.min(target, e.db + sp);
      else if (e.db > target) e.db = Math.max(target, e.db - sp);
      if (!this.released && e.stage < 2 && Math.abs(e.db - target) < 0.01) e.stage++;
      const amp = dbToAmp(e.db + this.opDb[i]);
      // frequency
      const f = op.fixed ? op.fixedHz : this.freq * op.ratio * Math.pow(2, (op.detune || 0) / 1200 + lfoPitch);
      this.ph[i] += (f * dt) % 1;
      if (this.ph[i] >= 1) this.ph[i] -= 1;
      // phase modulation from the operators feeding this one
      let pm = 0;
      const feeds = algo.mods[i + 1];
      if (feeds) for (const m of feeds) pm += o[m - 1];
      pm *= bright; // the BRILLANCE knob: how far the modulators push
      if (i + 1 === algo.fb && patch.feedback > 0) pm += ((this.fbHist[0] + this.fbHist[1]) * 0.5) * (TWO_PI * Math.pow(2, patch.feedback - 8));
      const y = Math.sin(TWO_PI * this.ph[i] + pm * TWO_PI * MOD_SCALE) * amp;
      o[i] = y;
      if (i + 1 === algo.fb) { this.fbHist[1] = this.fbHist[0]; this.fbHist[0] = y; }
      if (amp > 1e-5 || !this.released || e.db > SILENT_DB + 1) any = true;
    }
    let s = 0;
    for (const c of algo.carriers) s += o[c - 1];
    this.age += dt;
    // a released voice is over when every carrier has faded
    if (this.released) {
      let live = false;
      for (const c of algo.carriers) if (this.eg[c - 1].db + this.opDb[c - 1] > -80) live = true;
      if (!live) this.active = false;
    }
    void any;
    return (s * lfoAmp) / Math.sqrt(algo.carriers.length); // the more carriers, the more of them add up
  }
}

class Dx7 {
  constructor(sr) {
    this.sr = sr;
    this.voices = Array.from({ length: MAX_VOICES }, () => new Voice(sr));
    this.patch = null;
    this.algo = null;
    this.order = null;
    this.pending = []; // { at (sample index), midi, vel, id }
    this.clock = 0; // samples rendered so far
    this.lfoPh = 0;
    this.gain = 0.5;
    this.bright = 1;
  }

  setPatch(p) {
    const algo = ALGORITHMS[p.algorithm] || ALGORITHMS[5];
    this.patch = p;
    this.algo = algo;
    this.order = orderOf(algo);
  }

  noteOn(midi, vel, id, atSec) {
    this.pending.push({ at: Math.round((atSec || 0) * this.sr), midi, vel, id, off: false });
  }

  noteOff(id, atSec) {
    this.pending.push({ at: Math.round((atSec || 0) * this.sr), id, off: true });
  }

  allOff() {
    this.pending.length = 0;
    for (const v of this.voices) if (v.active) v.release();
  }

  activeCount() {
    return this.voices.filter((v) => v.active).length;
  }

  trigger(ev) {
    if (ev.off) {
      for (const v of this.voices) if (v.active && v.id === ev.id && !v.released) v.release();
      return;
    }
    let v = this.voices.find((x) => !x.active);
    if (!v) v = this.voices.reduce((a, b) => (b.released && !a.released ? b : b.released === a.released && b.age > a.age ? b : a));
    v.start(this.patch, ev.midi, ev.vel, ev.id, ev.at);
  }

  // render n samples of mono audio into out (added)
  render(out, n) {
    if (!this.patch) { this.clock += n; return; }
    const dt = 1 / this.sr;
    if (this.pending.length > 1) this.pending.sort((a, b) => a.at - b.at);
    const lfoHz = this.patch.lfo ? this.patch.lfo.rate : 0;
    for (let k = 0; k < n; k++) {
      while (this.pending.length && this.pending[0].at <= this.clock + k) this.trigger(this.pending.shift());
      this.lfoPh = (this.lfoPh + lfoHz * dt) % 1;
      const l = this.patch.lfo ? Math.sin(TWO_PI * this.lfoPh) : 0;
      const lfoPitch = this.patch.lfo ? (l * this.patch.lfo.pitch) / 1200 : 0;
      const lfoAmp = this.patch.lfo ? 1 - this.patch.lfo.amp * (0.5 - 0.5 * l) : 1;
      let s = 0;
      for (const v of this.voices) if (v.active) s += v.tick(this.patch, this.algo, this.order, dt, lfoPitch, lfoAmp, this.bright);
      out[k] += Math.tanh(s * this.gain * (this.patch.volume === undefined ? 1 : this.patch.volume) * 2); // soft ceiling: a chord never clips
    }
    this.clock += n;
  }
}

if (typeof registerProcessor === "function") {
  registerProcessor(
    "dx7-processor",
    class extends AudioWorkletProcessor {
      constructor() {
        super();
        this.dx = new Dx7(sampleRate);
        this.port.onmessage = (e) => {
          const m = e.data;
          if (m.type === "patch") this.dx.setPatch(m.patch);
          else if (m.type === "on") this.dx.noteOn(m.midi, m.vel, m.id, m.at);
          else if (m.type === "off") this.dx.noteOff(m.id, m.at);
          else if (m.type === "alloff") this.dx.allOff();
          else if (m.type === "gain") this.dx.gain = m.gain;
          else if (m.type === "bright") this.dx.bright = m.bright;
        };
      }
      process(_inputs, outputs) {
        const out = outputs[0];
        if (!out || !out[0]) return true;
        const block = out[0];
        this.dx.clock = currentFrame; // note times are in context samples
        this.dx.render(block, block.length);
        for (let c = 1; c < out.length; c++) out[c].set(block);
        return true;
      }
    }
  );
} else if (typeof module !== "undefined") {
  module.exports = { Dx7, ALGORITHMS, ALGORITHM_IDS, orderOf, levelToDb, dbToAmp, rateToSpeed, MAX_VOICES };
}
