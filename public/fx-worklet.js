// The effect plug-ins of AVA Studio: one processor, the same code while playing and in the export.
// An effect: class { constructor(sr) ; run(L, R, n, p, e) } works in place on the two channels. p: its settings, already smoothed. e: { bpm, beat } (beat: place in the song in beats at sample 0, or null). It may leave this.gr (dB of reduction, positive) for the needle.
const TAU = Math.PI * 2, db = (x) => Math.pow(10, x / 20), clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const coef = (sec, sr) => 1 - Math.exp(-1 / (Math.max(1e-5, sec) * sr)); // one pole, per sample
class Bq { // two poles, both channels (RBJ)
  constructor(sr) { this.sr = sr; this.k = ""; this.a = [1, 0, 0, 0, 0]; this.z = new Float64Array(4); }
  set(type, f, q = 0.707, g = 0) {
    const k = type + f + "/" + q + "/" + g; if (k === this.k) return this; this.k = k;
    const w = TAU * clamp(f, 10, this.sr * 0.47) / this.sr, c = Math.cos(w), al = Math.sin(w) / (2 * q), A = Math.pow(10, g / 40), r = 2 * Math.sqrt(A) * al; let b0, b1, b2, a0, a1, a2;
    if (type === "lp") { b0 = b2 = (1 - c) / 2; b1 = 1 - c; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
    else if (type === "hp") { b0 = b2 = (1 + c) / 2; b1 = -1 - c; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
    else if (type === "bp") { b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
    else if (type === "ap") { b0 = 1 - al; b1 = -2 * c; b2 = 1 + al; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
    else if (type === "pk") { b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * c; a2 = 1 - al / A; }
    else if (type === "ls") { b0 = A * (A + 1 - (A - 1) * c + r); b1 = 2 * A * (A - 1 - (A + 1) * c); b2 = A * (A + 1 - (A - 1) * c - r); a0 = A + 1 + (A - 1) * c + r; a1 = -2 * (A - 1 + (A + 1) * c); a2 = A + 1 + (A - 1) * c - r; }
    else { b0 = A * (A + 1 + (A - 1) * c + r); b1 = -2 * A * (A - 1 + (A + 1) * c); b2 = A * (A + 1 + (A - 1) * c - r); a0 = A + 1 - (A - 1) * c + r; a1 = 2 * (A - 1 - (A + 1) * c); a2 = A + 1 - (A - 1) * c - r; }
    this.a = [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0]; return this;
  }
  one(x, ch) { const a = this.a, z = this.z, i = ch * 2, y = a[0] * x + z[i]; z[i] = a[1] * x - a[3] * y + z[i + 1]; z[i + 1] = a[2] * x - a[4] * y; return y; }
  run(L, R, n) { for (let i = 0; i < n; i++) { L[i] = this.one(L[i], 0); R[i] = this.one(R[i], 1); } }
}
class Line { // a delay line read between two samples: push(x) once per sample, then tap(d), d in samples >= 1
  constructor(max) { let s = 2; while (s < max + 4) s *= 2; this.b = new Float32Array(s); this.m = s - 1; this.i = 0; }
  push(x) { this.i = (this.i + 1) & this.m; this.b[this.i] = x; }
  tap(d) { const q = this.i - d + this.m + 1, k = Math.floor(q), f = q - k; return this.b[k & this.m] * (1 - f) + this.b[(k + 1) & this.m] * f; }
}
// times of a note, in beats: the choice "sync" of the timed effects (0: free)
const DIV = [0, 0.25, 1 / 3, 0.5, 2 / 3, 0.75, 1, 1.5, 2, 4, 8, 16];
class Eq8 {
  constructor(sr) {
    this.sr = sr;
    this.hp1 = new Bq(sr); this.hp2 = new Bq(sr);
    this.ls = new Bq(sr);
    this.b1 = new Bq(sr); this.b2 = new Bq(sr); this.b3 = new Bq(sr); this.b4 = new Bq(sr);
    this.hs = new Bq(sr);
    this.hc1 = new Bq(sr); this.hc2 = new Bq(sr);
  }
  run(L, R, n, p, e) {
    const lcOn = p.lcOn, lcF = p.lcF, lsF = p.lsF, lsG = p.lsG;
    const b1F = p.b1F, b1G = p.b1G, b1Q = p.b1Q;
    const b2F = p.b2F, b2G = p.b2G, b2Q = p.b2Q;
    const b3F = p.b3F, b3G = p.b3G, b3Q = p.b3Q;
    const b4F = p.b4F, b4G = p.b4G, b4Q = p.b4Q;
    const hsF = p.hsF, hsG = p.hsG, hcOn = p.hcOn, hcF = p.hcF;

    if (lcOn) { this.hp1.set("hp", lcF, 0.54); this.hp2.set("hp", lcF, 1.31); }
    if (lsG) this.ls.set("ls", lsF, 0.707, lsG);
    if (b1G) this.b1.set("pk", b1F, b1Q, b1G);
    if (b2G) this.b2.set("pk", b2F, b2Q, b2G);
    if (b3G) this.b3.set("pk", b3F, b3Q, b3G);
    if (b4G) this.b4.set("pk", b4F, b4Q, b4G);
    if (hsG) this.hs.set("hs", hsF, 0.707, hsG);
    if (hcOn) { this.hc1.set("lp", hcF, 0.54); this.hc2.set("lp", hcF, 1.31); }

    for (let i = 0; i < n; i++) {
      let l = L[i], r = R[i];
      if (lcOn) { l = this.hp1.one(l, 0); r = this.hp1.one(r, 1); l = this.hp2.one(l, 0); r = this.hp2.one(r, 1); }
      if (lsG) { l = this.ls.one(l, 0); r = this.ls.one(r, 1); }
      if (b1G) { l = this.b1.one(l, 0); r = this.b1.one(r, 1); }
      if (b2G) { l = this.b2.one(l, 0); r = this.b2.one(r, 1); }
      if (b3G) { l = this.b3.one(l, 0); r = this.b3.one(r, 1); }
      if (b4G) { l = this.b4.one(l, 0); r = this.b4.one(r, 1); }
      if (hsG) { l = this.hs.one(l, 0); r = this.hs.one(r, 1); }
      if (hcOn) { l = this.hc1.one(l, 0); r = this.hc1.one(r, 1); l = this.hc2.one(l, 0); r = this.hc2.one(r, 1); }
      L[i] = l; R[i] = r;
    }
  }
}
class Width {
  constructor(sr) {
    this.sr = sr;
    this.hp = new Bq(sr);
    this.ap1 = new Bq(sr); this.ap2 = new Bq(sr); this.ap3 = new Bq(sr);
    this.hpMid = new Bq(sr);
    this.w = 1.3;
    this.wT = 1.3;
    this.spread = 0;
    this.spreadT = 0;
    this.turn = 0;
    this.turnT = 0;
    this.monoF = 0;
    this.monoFT = 0;
  }
  run(L, R, n, p, e) {
    const width = p.width, monoF = p.monoF, spread = p.spread, turn = p.turn;

    this.w += (width - this.w) * 0.001;
    this.spread += (spread - this.spread) * 0.001;
    this.turn += (turn - this.turn) * 0.001;
    this.monoF += (monoF - this.monoF) * 0.001;

    const w = this.w;
    const sp = this.spread;
    const tn = this.turn;
    const mf = this.monoF;

    if (mf >= 20) this.hp.set("hp", mf, 0.707);
    this.hpMid.set("hp", 250, 0.707);
    this.ap1.set("ap", 300, 0.707);
    this.ap2.set("ap", 1200, 0.707);
    this.ap3.set("ap", 4500, 0.707);

    const c = Math.cos(TAU * tn * 0.25);
    const s = Math.sin(TAU * tn * 0.25);

    for (let i = 0; i < n; i++) {
      let l = L[i], r = R[i];
      const mid = (l + r) * 0.5;
      let side = (l - r) * 0.5;

      if (mf >= 20) {
        side = this.hp.one(side, 0);
      }

      let midSp = mid;
      midSp = this.hpMid.one(midSp, 0);
      midSp = this.ap1.one(midSp, 0);
      midSp = this.ap2.one(midSp, 0);
      midSp = this.ap3.one(midSp, 0);

      side += midSp * sp * 0.5;

      const lNew = mid + side * w;
      const rNew = mid - side * w;

      const lOut = lNew * c + rNew * s;
      const rOut = -lNew * s + rNew * c;

      L[i] = lOut;
      R[i] = rOut;
    }
  }
}
class Ladder {
  constructor(sr) {
    this.sr = sr;
    this.s = new Float64Array(8); // 4 states per channel
    this.env = 0;
    this.lfoPh = 0;
    this.g = 0;
    this.cnt = 0;
    this.lc = 123456789; // LCG seed (unused but kept for consistency)
  }
  run(L, R, n, p, e) {
    const sr = this.sr, s = this.s;
    const cut = clamp(p.cutoff, 30, 18000);
    const reso = clamp(p.reso, 0, 1);
    const drive = clamp(p.drive, 0, 1);
    const mode = p.mode | 0;
    const envAmt = clamp(p.envAmt, -1, 1);
    const lfoAmt = clamp(p.lfoAmt, 0, 1);
    const lfoRate = clamp(p.lfoRate, 0.05, 12);
    const sync = p.sync | 0;
    const shape = p.shape | 0;
    const atk = coef(clamp(p.attack, 0.001, 0.2), sr);
    const rel = coef(clamp(p.release, 0.02, 1.5), sr);
    const gain = 1 + 5 * drive;
    const comp = Math.pow(gain, 0.6);
    const k = 4 * reso;
    const bass = 1 + 0.5 * reso;
    const lfoStep = (e && e.bpm) ? (e.bpm / 60) / (DIV[sync] || 1) / sr : lfoRate / sr;
    const lfoBase = (e && e.beat != null) ? (e.beat / (DIV[sync] || 1)) % 1 : 0;
    const sm = coef(0.003, sr);
    let g = this.g, cnt = this.cnt, env = this.env, ph = this.lfoPh;
    for (let i = 0; i < n; i++) {
      const xl = L[i], xr = R[i];
      const al = Math.abs(xl), ar = Math.abs(xr);
      const a = al > ar ? al : ar;
      env += (a - env) * (a > env ? atk : rel);
      if (env < 1e-15) env = 0;
      ph += lfoStep;
      if (ph >= 1) ph -= 1;
      let lf;
      if (shape === 0) lf = Math.sin(TAU * ph);
      else if (shape === 1) lf = 2 * Math.abs(Math.sin(TAU * ph)) - 1;
      else if (shape === 2) lf = 2 * ph - 1;
      else lf = Math.tanh(4 * (2 * ph - 1));
      if (cnt++ >= 16) {
        cnt = 0;
        const fc = clamp(cut * Math.pow(2, 5 * envAmt * Math.min(1, 2 * env) + 4 * lfoAmt * lf), 20, 18000);
        g = Math.tan(Math.PI * fc / (2 * sr));
      }
      const G = g / (1 + g);
      const G2 = G * G, G3 = G2 * G, G4 = G2 * G2;
      const kg = k * G4;
      const den = 1 + kg;
      const num = 1 + 0.5 * k;
      const inv = 1 / (1 + g);
      const G3i = G3 * inv, G2i = G2 * inv, Gi = G * inv, i1 = inv;
      const out = (x, o) => {
        let s1 = s[o], s2 = s[o + 1], s3 = s[o + 2], s4 = s[o + 3];
        let y1, y2, y3, y4, u;
        for (let j = 0; j < 2; j++) {
          const S = G3i * s1 + G2i * s2 + Gi * s3 + i1 * s4;
          u = Math.tanh((x * gain * num - k * S) / den);
          let v = (u - s1) * G; y1 = v + s1; s1 = y1 + v;
          v = (y1 - s2) * G; y2 = v + s2; s2 = y2 + v;
          v = (y2 - s3) * G; y3 = v + s3; s3 = y3 + v;
          v = (y3 - s4) * G; y4 = v + s4; s4 = y4 + v;
        }
        s[o] = s1; s[o + 1] = s2; s[o + 2] = s3; s[o + 3] = s4;
        let r;
        if (mode === 0) r = y4;
        else if (mode === 1) r = y2;
        else if (mode === 2) r = 2 * (y1 - y2);
        else r = u - 4 * y1 + 6 * y2 - 4 * y3 + y4;
        return r / comp * bass;
      };
      L[i] = out(xl, 0);
      R[i] = out(xr, 4);
    }
    this.g = g; this.cnt = cnt; this.env = env; this.lfoPh = ph;
  }
}
class Fet {
  constructor(sr) {
    this.sr = sr;
    this.smoothRed = 0;
    this.gr = 0;
  }
  run(L, R, n, p, e) {
    const sr = this.sr;
    const inputGain = db(p.input - 24);
    const outputGain = db(p.output);
    const ratioIdx = p.ratio;
    const ratio = [4, 8, 12, 20, 100][ratioIdx];
    const slope = 1 - 1 / ratio;
    const knee = ratioIdx < 4 ? 3 - ratioIdx * (2 / 3) : 1;
    const thr = ratioIdx === 4 ? -13 : -10;
    let attackTime = 0.0008 * Math.pow(0.00002 / 0.0008, (p.attack - 1) / 6);
    if (ratioIdx === 4) attackTime += 0.0003;
    const releaseTime = 1.1 * Math.pow(0.05 / 1.1, (p.release - 1) / 6);
    const attackCoef = coef(attackTime, sr);
    const releaseCoef = coef(releaseTime, sr);
    for (let i = 0; i < n; i++) {
      L[i] *= inputGain;
      R[i] *= inputGain;
      const absL = Math.abs(L[i]);
      const absR = Math.abs(R[i]);
      const maxVal = absL > absR ? absL : absR;
      const lev = 20 * Math.log10(maxVal + 1e-9);
      const over = lev - thr;
      let reduction;
      if (over <= -knee / 2) {
        reduction = 0;
      } else if (over <= knee / 2) {
        const t = over + knee / 2;
        reduction = (slope * t * t) / (2 * knee);
      } else {
        reduction = slope * over;
      }
      if (reduction > this.smoothRed) {
        this.smoothRed += (reduction - this.smoothRed) * attackCoef;
      } else {
        this.smoothRed += (reduction - this.smoothRed) * releaseCoef;
      }
      this.gr = this.smoothRed;
      const factor = db(-this.smoothRed);
      L[i] *= factor;
      R[i] *= factor;
      if (ratioIdx === 4) {
        const dL = 0.08 * this.gr * L[i] * L[i] * L[i];
        const dR = 0.08 * this.gr * R[i] * R[i] * R[i];
        L[i] -= dL;
        R[i] -= dR;
      }
      L[i] *= outputGain;
      R[i] *= outputGain;
    }
  }
}
class Opto {
  constructor(sr) {
    this.sr = sr;
    this.sideBq = new Bq(sr);
    this.hpBq = new Bq(sr);
    this.fastEnv = 0;
    this.slowEnv = 0;
    this.mem = 0;
    this.memCoeff = coef(3, sr); // 3 s smoothing for mem
    this.attackCoeffFast = coef(0.01, sr); // 10 ms
    this.releaseCoeffFast = coef(0.06, sr); // 60 ms
    this.attackCoeffSlow = coef(0.06, sr); // 60 ms
    this.gr = 0;
  }
  run(L, R, n, p, e) {
    // side‑chain filter: high‑shelf 2 kHz, up to +10 dB
    this.sideBq.set("hs", 2000, 0.707, p.emph * 10);
    // DC‑removal high‑pass 10 Hz
    this.hpBq.set("hp", 10);
    const thr = - (p.peak / 100) * 40; // dBFS threshold
    const ratio = p.limit === 0 ? 3 : 10;
    const knee = p.limit === 0 ? 12 : 6;
    const slope = 1 - 1 / ratio;
    const outGain = db(p.gain - 10);
    for (let i = 0; i < n; i++) {
      // side‑chain detector (mono)
      let side = (L[i] + R[i]) * 0.5;
      side = this.sideBq.one(side, 0);
      const det = Math.abs(side);
      // fast envelope
      if (det > this.fastEnv) this.fastEnv += (det - this.fastEnv) * this.attackCoeffFast;
      else this.fastEnv += (det - this.fastEnv) * this.releaseCoeffFast;
      // slow envelope
      if (det > this.slowEnv) this.slowEnv += (det - this.slowEnv) * this.attackCoeffSlow;
      else {
        const relTime = 0.5 + 4.5 * this.mem; // seconds
        const relCoeff = coef(relTime, this.sr);
        this.slowEnv += (det - this.slowEnv) * relCoeff;
      }
      // levels in dB
      const levFast = 20 * Math.log10(this.fastEnv + 1e-20);
      const levSlow = 20 * Math.log10(this.slowEnv + 1e-20);
      // reduction calculation
      const computeRed = (lev) => {
        const over = lev - thr;
        if (over <= -knee / 2) return 0;
        if (over < knee / 2) return slope * (over + knee / 2) * (over + knee / 2) / (2 * knee);
        return slope * over;
      };
      const redFast = computeRed(levFast);
      const redSlow = computeRed(levSlow);
      const totalRed = 0.5 * redFast + 0.5 * redSlow;
      // update memory for slow release time
      const targetMem = clamp(totalRed / 15, 0, 1);
      this.mem += (targetMem - this.mem) * this.memCoeff;
      // apply gain and tube harmonic
      const gain = outGain * db(-totalRed);
      let yL = L[i] * gain;
      let yR = R[i] * gain;
      yL = yL + 0.03 * yL * yL;
      yR = yR + 0.03 * yR * yR;
      // DC removal
      yL = this.hpBq.one(yL, 0);
      yR = this.hpBq.one(yR, 1);
      L[i] = yL;
      R[i] = yR;
      this.gr = totalRed;
    }
  }
}
class Vca {
  constructor(sr) {
    this.sr = sr;
    this.hpf = new Bq(sr);
    this.red = 0;          // current gain reduction dB
    this.relFast = 0;      // release follower fast (auto)
    this.relSlow = 0;      // release follower slow (auto)
    this.last = {};        // cache previous params to avoid redundant Bq.set
    this.ratios = [2, 4, 10];
    this.attTimes = [0.0001, 0.0003, 0.001, 0.003, 0.01, 0.03];
    this.relTimes = [0.1, 0.3, 0.6, 1.2, 1.2];
    this.knee = 6;         // fixed knee width in dB
  }
  run(L, R, n, p, e) {
    // unpack parameters
    const thresh = p.thresh;                     // dB
    const ratio = this.ratios[p.ratio] || 2;     // 2,4,10
    const attackSec = this.attTimes[p.attack] || 0.001;
    const releaseSec = this.relTimes[p.release] || 0.3;
    const makeup = p.makeup;                     // dB
    const hpfFreq = p.hpf;                       // Hz
    const auto = !!p.auto;                       // boolean
    const slope = 1 - 1 / ratio;                // compression slope
    const halfKnee = this.knee * 0.5;

    // update side‑chain high‑pass if needed
    if (this.last.hpfFreq !== hpfFreq) {
      this.hpf.set('hp', hpfFreq, 0.707, 0);
      this.last.hpfFreq = hpfFreq;
    }

    // compute smoothing coefficients
    const attCoef = coef(attackSec, this.sr);
    const relCoef = coef(releaseSec, this.sr);
    const relFastCoef = coef(0.1, this.sr);
    const relSlowCoef = coef(1.5, this.sr);

    for (let i = 0; i < n; i++) {
      // side‑chain high‑pass (both channels)
      const scL = this.hpf.one(L[i], 0);
      const scR = this.hpf.one(R[i], 1);
      const x = Math.max(Math.abs(scL), Math.abs(scR));
      const level = 20 * Math.log10(x + 1e-20); // dB

      // gain‑reduction computer (knee)
      const over = level - thresh;
      let target;
      if (over <= -halfKnee) {
        target = 0;
      } else if (over > halfKnee) {
        target = slope * over;
      } else {
        const k = over + halfKnee;
        target = slope * k * k / (2 * this.knee);
      }

      // smoothing of reduction (dB)
      if (target > this.red) {
        // attack – increase reduction
        this.red = (1 - attCoef) * this.red + attCoef * target;
      } else {
        // release – decrease reduction
        if (auto) {
          this.relFast = (1 - relFastCoef) * this.relFast + relFastCoef * target;
          this.relSlow = (1 - relSlowCoef) * this.relSlow + relSlowCoef * target;
          this.red = Math.max(this.relFast, this.relSlow);
        } else {
          this.red = (1 - relCoef) * this.red + relCoef * target;
        }
      }

      // clean tiny values
      if (this.red < 1e-15) this.red = 0;

      // apply makeup and reduction
      const gain = db(-this.red + makeup);
      L[i] *= gain;
      R[i] *= gain;
    }

    // expose reduction for metering
    this.gr = this.red;
  }
}
class Enveloper {
  constructor(sr) {
    this.sr = sr;
    // envelope states (linear)
    this.fastA = 0;
    this.slowA = 0;
    this.relS = 0;
    this.relL = 0;
    // smoothed gain
    this.gain = 1;
    this.smoothCoeff = coef(0.0005, sr); // 0.5 ms smoothing
    // pre‑computed static coeffs
    this.slowA_attack = coef(0.025, sr);
    this.slowA_release = coef(0.06, sr);
    this.relS_attack = coef(0.001, sr);
    this.relS_release = coef(0.06, sr);
    this.relL_attack = coef(0.001, sr);
    this.relL_release = coef(0.6, sr);
    this.minEnv = 1e-15;
  }
  run(L, R, n, p, e) {
    // fast attack time depends on p.speed (0 → 0.5 ms, 1 → 8 ms)
    const fastAttackSec = 0.0005 + p.speed * (0.008 - 0.0005);
    const fastA_attack = coef(fastAttackSec, this.sr);
    const fastA_release = coef(0.06, this.sr); // 60 ms release
    const minEnv = this.minEnv;
    const smoothCoeff = this.smoothCoeff;
    let gain = this.gain;
    for (let i = 0; i < n; i++) {
      const inL = L[i];
      const inR = R[i];
      // louder channel absolute value
      let envIn = Math.abs(inL) > Math.abs(inR) ? Math.abs(inL) : Math.abs(inR);
      // envelope followers
      if (envIn > this.fastA) this.fastA += (envIn - this.fastA) * fastA_attack;
      else this.fastA += (envIn - this.fastA) * fastA_release;
      if (envIn > this.slowA) this.slowA += (envIn - this.slowA) * this.slowA_attack;
      else this.slowA += (envIn - this.slowA) * this.slowA_release;
      if (envIn > this.relS) this.relS += (envIn - this.relS) * this.relS_attack;
      else this.relS += (envIn - this.relS) * this.relS_release;
      if (envIn > this.relL) this.relL += (envIn - this.relL) * this.relL_attack;
      else this.relL += (envIn - this.relL) * this.relL_release;
      // flush tiny values
      if (this.fastA < minEnv) this.fastA = 0;
      if (this.slowA < minEnv) this.slowA = 0;
      if (this.relS < minEnv) this.relS = 0;
      if (this.relL < minEnv) this.relL = 0;
      // dB conversion (avoid -Infinity)
      const fastA_dB = 20 * Math.log10(this.fastA > minEnv ? this.fastA : minEnv);
      const slowA_dB = 20 * Math.log10(this.slowA > minEnv ? this.slowA : minEnv);
      const relS_dB = 20 * Math.log10(this.relS > minEnv ? this.relS : minEnv);
      const relL_dB = 20 * Math.log10(this.relL > minEnv ? this.relL : minEnv);
      // differences (non‑negative)
      const attackDiff = Math.max(0, fastA_dB - slowA_dB);
      const sustainDiff = Math.max(0, relL_dB - relS_dB);
      // gain in dB
      let gainDB = clamp(p.attack * attackDiff * 1.5, -15, 15) + clamp(p.sustain * sustainDiff, -15, 15);
      gainDB = Math.max(gainDB, -70);
      const targetGain = db(gainDB);
      // smooth gain
      gain += (targetGain - gain) * smoothCoeff;
      // apply gain and soft‑clip
      let yL = inL * gain;
      if (Math.abs(yL) > 1.2) yL = Math.tanh(yL);
      let yR = inR * gain;
      if (Math.abs(yR) > 1.2) yR = Math.tanh(yR);
      L[i] = yL;
      R[i] = yR;
    }
    this.gain = gain;
  }
}
class OneKnob {
  constructor(sr) {
    this.sr = sr;
    // Filters
    this.low1 = new Bq(sr); this.low2 = new Bq(sr);
    this.high1 = new Bq(sr); this.high2 = new Bq(sr);
    this.mid1 = new Bq(sr); this.mid2 = new Bq(sr);
    this.highBand1 = new Bq(sr); this.highBand2 = new Bq(sr);
    this.low1.set('lp', 150); this.low2.set('lp', 150);
    this.high1.set('hp', 150); this.high2.set('hp', 150);
    this.mid1.set('lp', 3000); this.mid2.set('lp', 3000);
    this.highBand1.set('hp', 3000); this.highBand2.set('hp', 3000);
    // Envelope coefficients
    this.cFast = coef(0.005, sr);
    this.cSlow = coef(0.12, sr);
    // Envelope states per channel
    this.lowFastL = 0; this.lowSlowL = 0;
    this.midFastL = 0; this.midSlowL = 0;
    this.highFastL = 0; this.highSlowL = 0;
    this.lowFastR = 0; this.lowSlowR = 0;
    this.midFastR = 0; this.midSlowR = 0;
    this.highFastR = 0; this.highSlowR = 0;
    // Gr
    this.grSum = 0; this.grCount = 0;
    this.gr = 0;
  }
  run(L, R, n, p, e) {
    const amount = p.amount;
    const mode = p.mode;
    if (amount === 0) {
      this.gr = 0;
      return;
    }
    const modeGains = [
      [1.5, 0, 0.5],
      [3, -2, 3],
      [0, 1.5, 2],
      [1, 1, 1.5]
    ];
    const side = mode === 3 ? 1.35 : 1;
    const target = -20;
    const depth = 1;
    this.grSum = 0; this.grCount = 0;
    for (let i = 0; i < n; i++) {
      // Left channel
      let xL = L[i];
      let lowL = this.low1.one(xL, 0); lowL = this.low2.one(lowL, 0);
      let highRestL = this.high1.one(xL, 0); highRestL = this.high2.one(highRestL, 0);
      let midL = this.mid1.one(highRestL, 0); midL = this.mid2.one(midL, 0);
      let highBandL = this.highBand1.one(highRestL, 0); highBandL = this.highBand2.one(highBandL, 0);
      // Envelope for low
      let envFast = this.cFast * xL * xL + (1 - this.cFast) * this.lowFastL;
      let envSlow = this.cSlow * xL * xL + (1 - this.cSlow) * this.lowSlowL;
      this.lowFastL = envFast; this.lowSlowL = envSlow;
      let levLow = 20 * Math.log10(Math.sqrt(envSlow) + 1e-15);
      let wantedLow = target + (levLow - target) * 0.45;
      let gainDBLow = (wantedLow - levLow) * depth;
      if (gainDBLow > 9) gainDBLow = 9;
      if (gainDBLow < -14) gainDBLow = -14;
      if (levLow < -45) {
        let f = (levLow + 60) / 15;
        if (f < 0) f = 0; if (f > 1) f = 1;
        gainDBLow *= f;
      }
      let gainLow = Math.pow(10, gainDBLow / 20);
      if (gainDBLow < 0) { this.grSum += -gainDBLow; this.grCount++; }
      let satLow = Math.tanh(lowL * gainLow);
      let outLow = satLow * Math.pow(10, modeGains[mode][0] / 20) * side;
      // Envelope for mid
      envFast = this.cFast * midL * midL + (1 - this.cFast) * this.midFastL;
      envSlow = this.cSlow * midL * midL + (1 - this.cSlow) * this.midSlowL;
      this.midFastL = envFast; this.midSlowL = envSlow;
      let levMid = 20 * Math.log10(Math.sqrt(envSlow) + 1e-15);
      let wantedMid = target + (levMid - target) * 0.45;
      let gainDBMid = (wantedMid - levMid) * depth;
      if (gainDBMid > 9) gainDBMid = 9;
      if (gainDBMid < -14) gainDBMid = -14;
      if (levMid < -45) {
        let f = (levMid + 60) / 15;
        if (f < 0) f = 0; if (f > 1) f = 1;
        gainDBMid *= f;
      }
      let gainMid = Math.pow(10, gainDBMid / 20);
      if (gainDBMid < 0) { this.grSum += -gainDBMid; this.grCount++; }
      let satMid = Math.tanh(midL * gainMid);
      let outMid = satMid * Math.pow(10, modeGains[mode][1] / 20) * side;
      // Envelope for high
      envFast = this.cFast * highBandL * highBandL + (1 - this.cFast) * this.highFastL;
      envSlow = this.cSlow * highBandL * highBandL + (1 - this.cSlow) * this.highSlowL;
      this.highFastL = envFast; this.highSlowL = envSlow;
      let levHigh = 20 * Math.log10(Math.sqrt(envSlow) + 1e-15);
      let wantedHigh = target + (levHigh - target) * 0.45;
      let gainDBHigh = (wantedHigh - levHigh) * depth;
      if (gainDBHigh > 9) gainDBHigh = 9;
      if (gainDBHigh < -14) gainDBHigh = -14;
      if (levHigh < -45) {
        let f = (levHigh + 60) / 15;
        if (f < 0) f = 0; if (f > 1) f = 1;
        gainDBHigh *= f;
      }
      let gainHigh = Math.pow(10, gainDBHigh / 20);
      if (gainDBHigh < 0) { this.grSum += -gainDBHigh; this.grCount++; }
      let satHigh = Math.tanh(highBandL * gainHigh);
      let outHigh = satHigh * Math.pow(10, modeGains[mode][2] / 20) * side;
      let procL = outLow + outMid + outHigh;
      // Right channel
      let xR = R[i];
      let lowR = this.low1.one(xR, 0); lowR = this.low2.one(lowR, 0);
      let highRestR = this.high1.one(xR, 0); highRestR = this.high2.one(highRestR, 0);
      let midR = this.mid1.one(highRestR, 0); midR = this.mid2.one(midR, 0);
      let highBandR = this.highBand1.one(highRestR, 0); highBandR = this.highBand2.one(highBandR, 0);
      // Envelope low R
      envFast = this.cFast * xR * xR + (1 - this.cFast) * this.lowFastR;
      envSlow = this.cSlow * xR * xR + (1 - this.cSlow) * this.lowSlowR;
      this.lowFastR = envFast; this.lowSlowR = envSlow;
      levLow = 20 * Math.log10(Math.sqrt(envSlow) + 1e-15);
      wantedLow = target + (levLow - target) * 0.45;
      gainDBLow = (wantedLow - levLow) * depth;
      if (gainDBLow > 9) gainDBLow = 9;
      if (gainDBLow < -14) gainDBLow = -14;
      if (levLow < -45) {
        let f = (levLow + 60) / 15;
        if (f < 0) f = 0; if (f > 1) f = 1;
        gainDBLow *= f;
      }
      gainLow = Math.pow(10, gainDBLow / 20);
      if (gainDBLow < 0) { this.grSum += -gainDBLow; this.grCount++; }
      satLow = Math.tanh(lowR * gainLow);
      outLow = satLow * Math.pow(10, modeGains[mode][0] / 20) * side;
      // Envelope mid R
      envFast = this.cFast * midR * midR + (1 - this.cFast) * this.midFastR;
      envSlow = this.cSlow * midR * midR + (1 - this.cSlow) * this.midSlowR;
      this.midFastR = envFast; this.midSlowR = envSlow;
      levMid = 20 * Math.log10(Math.sqrt(envSlow) + 1e-15);
      wantedMid = target + (levMid - target) * 0.45;
      gainDBMid = (wantedMid - levMid) * depth;
      if (gainDBMid > 9) gainDBMid = 9;
      if (gainDBMid < -14) gainDBMid = -14;
      if (levMid < -45) {
        let f = (levMid + 60) / 15;
        if (f < 0) f = 0; if (f > 1) f = 1;
        gainDBMid *= f;
      }
      gainMid = Math.pow(10, gainDBMid / 20);
      if (gainDBMid < 0) { this.grSum += -gainDBMid; this.grCount++; }
      satMid = Math.tanh(midR * gainMid);
      outMid = satMid * Math.pow(10, modeGains[mode][1] / 20) * side;
      // Envelope high R
      envFast = this.cFast * highBandR * highBandR + (1 - this.cFast) * this.highFastR;
      envSlow = this.cSlow * highBandR * highBandR + (1 - this.cSlow) * this.highSlowR;
      this.highFastR = envFast; this.highSlowR = envSlow;
      levHigh = 20 * Math.log10(Math.sqrt(envSlow) + 1e-15);
      wantedHigh = target + (levHigh - target) * 0.45;
      gainDBHigh = (wantedHigh - levHigh) * depth;
      if (gainDBHigh > 9) gainDBHigh = 9;
      if (gainDBHigh < -14) gainDBHigh = -14;
      if (levHigh < -45) {
        let f = (levHigh + 60) / 15;
        if (f < 0) f = 0; if (f > 1) f = 1;
        gainDBHigh *= f;
      }
      gainHigh = Math.pow(10, gainDBHigh / 20);
      if (gainDBHigh < 0) { this.grSum += -gainDBHigh; this.grCount++; }
      satHigh = Math.tanh(highBandR * gainHigh);
      outHigh = satHigh * Math.pow(10, modeGains[mode][2] / 20) * side;
      let procR = outLow + outMid + outHigh;
      // Blend
      L[i] = (1 - amount) * L[i] + amount * procL;
      R[i] = (1 - amount) * R[i] + amount * procR;
    }
    this.gr = this.grCount ? this.grSum / this.grCount : 0;
  }
}
class Chorus {
  constructor(sr) {
    this.sr = sr;
    this.delayL = new Line(sr * 0.01);
    this.delayR = new Line(sr * 0.01);
    this.lfoPhase = 0;
    this.curRate = 0.5;
    this.curDepth = 0;
    this.curWidth = 0;
    this.curWarm = 0;
    this.smoothCoeff = coef(0.02, sr); // ~20 ms smoothing
    this.wetLP = new Bq(sr);
    this.modeInfo = [
      { freq: 0.513, min: 1.66, max: 5.35 },
      { freq: 0.863, min: 1.66, max: 5.35 },
      { freq: 9.75,  min: 3.3,  max: 3.7 }
    ];
    this.prevWarm = -1;
  }
  run(L, R, n, p, e) {
    const mode = clamp(p.mode | 0, 0, 2);
    const mi = this.modeInfo[mode];
    const baseFreq = mi.freq;
    const baseMin = mi.min;
    const baseMax = mi.max;
    const baseMid = (baseMin + baseMax) * 0.5;
    const baseRange = (baseMax - baseMin) * 0.5;
    const targetRate = p.rate;
    const targetDepth = p.depth;
    const targetWidth = p.width;
    const targetWarm = p.warm;
    for (let i = 0; i < n; i++) {
      // smooth parameters
      this.curRate += this.smoothCoeff * (targetRate - this.curRate);
      this.curDepth += this.smoothCoeff * (targetDepth - this.curDepth);
      this.curWidth += this.smoothCoeff * (targetWidth - this.curWidth);
      this.curWarm += this.smoothCoeff * (targetWarm - this.curWarm);
      // LFO
      const freq = baseFreq * this.curRate;
      this.lfoPhase += TAU * freq / this.sr;
      if (this.lfoPhase >= TAU) this.lfoPhase -= TAU;
      const tri = 2 * Math.abs(this.lfoPhase / TAU - 0.5) - 1; // -1..1 triangle
      // right LFO with width control
      let rPhase = this.lfoPhase + this.curWidth * Math.PI;
      if (rPhase >= TAU) rPhase -= TAU;
      const triR = 2 * Math.abs(rPhase / TAU - 0.5) - 1;
      // delay times (ms) with depth
      const dLms = baseMid + tri * baseRange * this.curDepth;
      const dRms = baseMid + triR * baseRange * this.curDepth;
      const dL = Math.max(1, Math.round(dLms * this.sr * 0.001));
      const dR = Math.max(1, Math.round(dRms * this.sr * 0.001));
      // push current samples
      this.delayL.push(L[i]);
      this.delayR.push(R[i]);
      // read wet signal
      let wetL = this.delayL.tap(dL);
      let wetR = this.delayR.tap(dR);
      // soft limit
      wetL = Math.tanh(wetL);
      wetR = Math.tanh(wetR);
      // warm low‑pass (update only when needed)
      const cutoff = 12000 - this.curWarm * (12000 - 5000);
      if (Math.abs(cutoff - this.prevWarm) > 1) {
        this.wetLP.set('lp', cutoff);
        this.prevWarm = cutoff;
      }
      wetL = this.wetLP.one(wetL, 0);
      wetR = this.wetLP.one(wetR, 1);
      // mix with dry and apply output gain
      L[i] = 0.72 * (L[i] + wetL);
      R[i] = 0.72 * (R[i] + wetR);
      // flush tiny values
      if (Math.abs(L[i]) < 1e-15) L[i] = 0;
      if (Math.abs(R[i]) < 1e-15) R[i] = 0;
    }
  }
}
class Phaser {
  constructor(sr) {
    this.sr = sr;
    this.stagesL = new Array(12);
    this.stagesR = new Array(12);
    for (let i = 0; i < 12; i++) {
      this.stagesL[i] = { prevX: 0, prevY: 0 };
      this.stagesR[i] = { prevX: 0, prevY: 0 };
    }
    this.stageCount = 4;
    this.aCurrL = 0; this.aTargetL = 0; this.coeffPhaseL = 0;
    this.aCurrR = 0; this.aTargetR = 0; this.coeffPhaseR = 0;
    this.lfoPhase = 0;
    this.beatPos = 0;
    this.fbL = 0; this.fbR = 0;
  }
  run(L, R, n, p, e) {
    const stagesMap = [4, 6, 8, 12];
    this.stageCount = stagesMap[p.stages];
    const rate = p.rate;
    const depth = p.depth;
    const center = p.center;
    const fb = Math.tanh(p.fb);
    const spread = p.spread;
    const sync = p.sync;
    const lfoInc = rate / this.sr;
    const beatInc = e.bpm / 60 / this.sr;
    const offset = spread * 0.5;
    const useSync = sync > 0 && e.beat != null;
    for (let i = 0; i < n; i++) {
      if (e.beat != null) this.beatPos += beatInc;
      let phase;
      if (useSync) {
        phase = (this.beatPos / DIV[sync]) % 1;
      } else {
        phase = this.lfoPhase;
        this.lfoPhase = (this.lfoPhase + lfoInc) % 1;
      }
      const leftPhase = phase;
      let rightPhase = phase + offset;
      if (rightPhase >= 1) rightPhase -= 1;
      const expL = 3 * depth * (2 * leftPhase - 1);
      const fL = clamp(center * Math.pow(2, expL), 10, this.sr * 0.47);
      const expR = 3 * depth * (2 * rightPhase - 1);
      const fR = clamp(center * Math.pow(2, expR), 10, this.sr * 0.47);
      if (this.coeffPhaseL === 0) {
        this.aCurrL = this.aTargetL;
        const wL = Math.PI * fL / this.sr;
        const tL = Math.tan(wL / 2);
        this.aTargetL = (1 - tL) / (1 + tL);
      }
      if (this.coeffPhaseR === 0) {
        this.aCurrR = this.aTargetR;
        const wR = Math.PI * fR / this.sr;
        const tR = Math.tan(wR / 2);
        this.aTargetR = (1 - tR) / (1 + tR);
      }
      const aL = this.aCurrL + (this.aTargetL - this.aCurrL) * (this.coeffPhaseL / 8);
      const aR = this.aCurrR + (this.aTargetR - this.aCurrR) * (this.coeffPhaseR / 8);
      // Left channel
      let xL = L[i] + fb * this.fbL;
      for (let j = 0; j < this.stageCount; j++) {
        const st = this.stagesL[j];
        const y = -aL * xL + st.prevX + aL * st.prevY;
        st.prevX = xL;
        st.prevY = y;
        xL = y;
      }
      this.fbL = xL;
      L[i] = xL * 0.7;
      // Right channel
      let xR = R[i] + fb * this.fbR;
      for (let j = 0; j < this.stageCount; j++) {
        const st = this.stagesR[j];
        const y = -aR * xR + st.prevX + aR * st.prevY;
        st.prevX = xR;
        st.prevY = y;
        xR = y;
      }
      this.fbR = xR;
      R[i] = xR * 0.7;
      this.coeffPhaseL++;
      if (this.coeffPhaseL === 8) this.coeffPhaseL = 0;
      this.coeffPhaseR++;
      if (this.coeffPhaseR === 8) this.coeffPhaseR = 0;
    }
  }
}
class Same { // brings a treated sound back to the level it came in with (300 ms)
  constructor(sr) { this.c = coef(0.3, sr); this.a = this.b = 1e-6; this.g = 1; }
  gain(x, y) { this.a += (x * x - this.a) * this.c; this.b += (y * y - this.b) * this.c; return (this.g += (clamp(Math.sqrt((this.a + 1e-9) / (this.b + 1e-9)), 0.03, 2) - this.g) * 0.002); }
}
class Noise { constructor(s) { this.s = s; } next() { this.s = (this.s * 16807) % 2147483647; return this.s / 1073741823.5 - 1; } }
class Ap { // an allpass around a delay line
  constructor(max) { this.l = new Line(max); }
  run(x, d, g) { const z = this.l.tap(d - 1), v = x - g * z; this.l.push(Math.abs(v) < 1e-15 ? 0 : v); return z + g * v; }
}
class Limit {
  constructor(sr) {
    this.sr = sr; const w = (this.w = Math.round(0.002 * sr)); this.d = [new Line(w), new Line(w)]; this.held = 1; this.n = 0; this.gr = 0;
    this.m = 255; while (this.m < w + 2) this.m = this.m * 2 + 1; this.v = new Float64Array(this.m + 1); this.at = new Float64Array(this.m + 1); this.h = this.t = 0; // the sliding minimum
    this.avg = new Float64Array(w).fill(1); this.k = 0; this.sum = w;
  }
  run(L, R, n, p) {
    const g = db(p.gain), top = db(p.ceil), rel = coef(p.release / 3, this.sr), { w, m, v, at, avg } = this; let low = 1;
    for (let i = 0; i < n; i++) {
      const l = L[i] * g, r = R[i] * g, need = Math.min(1, top / (Math.max(Math.abs(l), Math.abs(r)) + 1e-12)); this.held = Math.min(need, this.held + (1 - this.held) * rel); const now = this.n++;
      while (this.t > this.h && v[(this.t - 1) & m] >= this.held) this.t--; v[this.t & m] = this.held; at[this.t++ & m] = now; while (at[this.h & m] <= now - w) this.h++;
      const min = v[this.h & m]; this.sum += min - avg[this.k]; avg[this.k] = min; if (++this.k === w) { this.k = 0; this.sum = 0; for (let j = 0; j < w; j++) this.sum += avg[j]; }
      const q = this.sum / w; low = Math.min(low, q); this.d[0].push(l); this.d[1].push(r); L[i] = clamp(this.d[0].tap(w - 1) * q, -top, top); R[i] = clamp(this.d[1].tap(w - 1) * q, -top, top);
    }
    this.gr = -20 * Math.log10(low);
  }
}
class Tube {
  constructor(sr) { this.lp = new Bq(sr); this.dc = new Bq(sr).set("hp", 10); this.lo = new Bq(sr); this.hi = new Bq(sr); this.cab = [new Bq(sr).set("hp", 80), new Bq(sr).set("pk", 2500, 1, 4), new Bq(sr).set("lp", 5000)]; this.same = new Same(sr); this.last = [0, 0]; this.env = 0; this.c = coef(0.04, sr); }
  shape(x, kind, b) {
    if (kind === 1) { const c = (v) => { const u = clamp(v, -1, 1); return 1.5 * u - 0.5 * u * u * u; }; return c(x + b * 0.4) - c(b * 0.4); }
    if (kind === 3) return Math.tanh(6 * x + b * 1.5) - Math.tanh(b * 1.5);
    const y = x + b * 0.8, q = Math.tanh(b * 0.8); return (y > 0 ? Math.tanh(y) : Math.tanh(y * 0.8) / 0.8) - q;
  }
  run(L, R, n, p) {
    const pre = db(p.drive * 40), kind = p.kind | 0; this.lp.set("lp", 150); this.lo.set("ls", 1000, 0.5, -6 * p.tone); this.hi.set("hs", 1000, 0.5, 6 * p.tone);
    for (let i = 0; i < n; i++) {
      const a = L[i], b = R[i], y = [a, b]; this.env += (Math.abs(a) + Math.abs(b) - this.env) * this.c; const gate = kind === 3 ? Math.min(1, this.env * 60) : 1;
      for (let c = 0; c < 2; c++) {
        const x = y[c], lo = this.lp.one(x, c) * p.low, h = (x - lo) * pre, was = this.last[c]; this.last[c] = h;
        let v = 0.5 * (this.shape((h + was) / 2, kind, p.bias) + this.shape(h, kind, p.bias)) * gate; v = this.dc.one(v, c);
        if (kind === 2) for (const f of this.cab) v = f.one(v, c);
        y[c] = this.hi.one(this.lo.one(v, c), c); y[c + 2] = lo;
      }
      const g = this.same.gain(Math.abs(a - y[2]) + Math.abs(b - y[3]), Math.abs(y[0]) + Math.abs(y[1])); L[i] = 1.2 * Math.tanh((y[0] * g + y[2]) / 1.2); R[i] = 1.2 * Math.tanh((y[1] * g + y[3]) / 1.2);
    }
  }
}
class Tape {
  constructor(sr) { this.sr = sr; this.d = [new Line(sr * 0.012), new Line(sr * 0.012)]; this.bump = new Bq(sr); this.lp = new Bq(sr); this.nz = new Bq(sr).set("hp", 900); this.dc = new Bq(sr).set("hp", 12); this.same = new Same(sr); this.no = new Noise(4711); this.y = [0, 0]; this.t = 0; this.w = 0; this.env = 0; this.drop = 1; this.to = 1; this.left = 0; }
  run(L, R, n, p) {
    const { sr } = this, k = db(p.drive * 20), sp = p.speed | 0, age = p.age, w1 = coef(0.02, sr), dn = coef(1, sr), sl = coef(0.03, sr);
    this.bump.set("pk", [50, 70, 110][sp], 0.9, 5 * p.bump); this.lp.set("lp", Math.min(20000, 18000 * Math.pow(3500 / 18000, age) * [0.7, 1, 1.3][sp]));
    for (let i = 0; i < n; i++) {
      const s = (this.t += 1 / sr); this.w += (this.no.next() - this.w) * w1 * 0.3; if (--this.left < 0) { this.left = (0.08 + 0.3 * Math.abs(this.no.next())) * sr; this.to = age > 0.5 && this.no.next() > 0.4 ? db(-8 * (age - 0.5) * Math.abs(this.no.next())) : 1; } this.drop += (this.to - this.drop) * sl;
      const at = (4 + p.wow * 1.5 * (Math.sin(TAU * 0.6 * s) + 0.6 * Math.sin(TAU * 1.1 * s + 1)) + p.flutter * (0.09 * Math.sin(TAU * 6 * s) + 0.06 * Math.sin(TAU * 9.3 * s) + 0.6 * this.w)) * 0.001 * sr, x = [L[i], R[i]], a = Math.abs(x[0]) + Math.abs(x[1]); this.env = Math.max(a, this.env * (1 - dn));
      const o = [0, 0]; for (let c = 0; c < 2; c++) { this.d[c].push(x[c]); const v = Math.tanh(this.d[c].tap(at) * k + 0.12 * this.y[c]); this.y[c] = v; o[c] = this.dc.one(v, c); }
      const g = this.same.gain(a, Math.abs(o[0]) + Math.abs(o[1])) * this.drop, h = p.hiss * 0.006 * Math.min(1, this.env * 20);
      L[i] = this.lp.one(this.bump.one(o[0] * g, 0) + this.nz.one(this.no.next(), 0) * h, 0); R[i] = this.lp.one(this.bump.one(o[1] * g, 1) + this.nz.one(this.no.next(), 1) * h, 1);
    }
  }
}
class Crush {
  constructor(sr) { this.sr = sr; this.ph = 1; this.h = [0, 0]; this.lp = new Bq(sr); this.lq = new Bq(sr); }
  run(L, R, n, p) {
    const g = db(p.drive), o = 1 / db(p.drive * 0.6), q = Math.pow(2, p.bits - 1), step = Math.min(1, p.rate / this.sr), clip = p.clip | 0, f = Math.min(20000, 20000 * Math.pow(Math.min(1, p.rate / 40000), p.smooth)), soft = p.smooth > 0.01; if (soft) { this.lp.set("lp", f, 0.54); this.lq.set("lp", f, 1.31); }
    const cut = (x) => (clip === 0 ? Math.sin((x * Math.PI) / 2) / (Math.PI / 2) : clip === 1 ? clamp(x, -1, 1) : x - 2 * Math.floor((x + 1) / 2));
    for (let i = 0; i < n; i++) {
      this.ph += step; if (this.ph >= 1) { this.ph -= 1; this.h[0] = Math.round(cut(L[i] * g) * q) / q; this.h[1] = Math.round(cut(R[i] * g) * q) / q; }
      let l = this.h[0] * o, r = this.h[1] * o; if (soft) { l = this.lq.one(this.lp.one(l, 0), 0); r = this.lq.one(this.lp.one(r, 1), 1); } L[i] = l; R[i] = r;
    }
  }
}
class Flanger {
  constructor(sr) { this.sr = sr; this.d = [new Line(sr * 0.03), new Line(sr * 0.03)]; this.ph = 0; this.lp = [0, 0]; this.at = [0, 0]; }
  run(L, R, n, p, e) {
    const { sr } = this, beats = DIV[p.sync | 0], inc = beats ? e.bpm / 60 / beats / sr : p.rate / sr, c = 1 - Math.exp((-TAU * 9000) / sr), X = [L, R], man = p.manual * 0.001 * sr, hi = man * (1 + p.depth), lo = Math.max(1, man * (1 - 0.95 * p.depth)), base = p.through ? man : 0; if (beats && e.beat !== null) this.ph = (e.beat / beats) % 1;
    for (let i = 0; i < n; i++) {
      this.ph = (this.ph + inc) % 1;
      for (let k = 0; k < 2; k++) {
        const u = 0.5 - 0.5 * Math.cos(TAU * (this.ph + (k ? p.spread * 0.5 : 0))), to = lo * Math.pow(hi / lo, u); this.at[k] = this.at[k] ? this.at[k] + (to - this.at[k]) * 0.002 : to;
        const d = this.d[k], x = X[k][i], w = d.tap(this.at[k]); this.lp[k] += (w - this.lp[k]) * c; const v = x + Math.tanh(this.lp[k] * p.fb); d.push(Math.abs(v) < 1e-15 ? 0 : v); X[k][i] = 0.7 * ((base ? d.tap(base) : x) + w);
      }
    }
  }
}
class BeatCut {
  constructor(sr) {
    this.sr = sr; this.d = [new Line(sr * 7), new Line(sr * 7)]; this.pos = 0; this.a = 0; this.b = 0; this.x = 1; this.g = 1; this.f = 1 / (0.004 * sr); const s = (t) => [...t].map((c) => +c / 9);
    this.V = ["9999999999999999", "9090909090909090", "1479147914791479", "0099009900990099", "9009009090090090", "9909909099099090", "9999999999999090", "9999999900000000", "9393939393939393", "1122334455667789", "9099090990990909", "9999999999990000"].map(s);
    this.T = [() => 0, (x) => ((x % 1) >= 0.5 ? 0.5 : 0), (x) => (x >= 3 ? Math.floor((x - 3) * 4) / 4 : 0), (x) => (x % 2) / 2, (x) => (x >= 3 ? ((x - 3) * (x - 3)) / 2 : 0), (x) => (x >= 3 ? 2 * (x - 3) : 0), (x) => (x >= 3 ? 0.25 * (1 - Math.cos(TAU * 2 * (x - 3))) : 0), (x) => Math.floor(x), (x) => (x >= 2 ? Math.floor((x - 2) * 3) / 3 : 0), (x) => x / 2];
  }
  run(L, R, n, p, e) {
    const inc = e.bpm / 60 / this.sr, spb = 1 / inc, V = this.V[p.vol | 0], T = this.T[p.time | 0], [dl, dr] = this.d, c = coef(0.0006 + 0.012 * p.smooth, this.sr); if (e.beat !== null) this.pos = e.beat % 4;
    for (let i = 0; i < n; i++) {
      const x = this.pos; this.pos = (x + inc) % 4; dl.push(L[i]); dr.push(R[i]);
      const to = Math.min(T(x) * spb, this.sr * 6.9); if (Math.abs(to - this.b) > 40 && this.x >= 1) { this.a = this.b; this.b = to; this.x = 0; } else if (this.x >= 1 || Math.abs(to - this.b) <= 40) this.b = to; // a jump: the two heads cross
      let l = dl.tap(this.b), r = dr.tap(this.b); if (this.x < 1) { this.x = Math.min(1, this.x + this.f); l = l * this.x + dl.tap(this.a) * (1 - this.x); r = r * this.x + dr.tap(this.a) * (1 - this.x); }
      this.g += (1 - p.volAmt + p.volAmt * V[Math.floor(x * 4) & 15] - this.g) * c; L[i] = (L[i] + (l - L[i]) * p.timeAmt) * this.g; R[i] = (R[i] + (r - R[i]) * p.timeAmt) * this.g;
    }
  }
}
class Spring { // at half the rate: a spring has nothing above 5 kHz
  constructor(sr) {
    this.sr = sr / 2; this.odd = 0; this.x = 0; this.o = [0, 0]; this.was = [0, 0]; this.hp = new Bq(sr / 2).set("hp", 100); this.tone = [new Bq(sr / 2), new Bq(sr / 2)]; this.no = new Noise(911); this.t = 0; this.w = 0;
    this.s = [1, 1.19, 0.86].map((k) => ({ k, line: new Line(sr * 0.05), a: new Float32Array(240), i: 0, lp: 0, l2: 0 }));
  }
  run(L, R, n, p) {
    const { sr, s } = this, many = (p.springs | 0) + 1, stages = 40, g = 0.4 + 0.25 * p.drip, c = 1 - Math.exp((-TAU * 4200) / sr), base = 0.028 + 0.027 * (1 - p.tension), k = 1.5 / Math.sqrt(many); this.tone[0].set("ls", 900, 0.5, -7 * p.tone); this.tone[1].set("hs", 900, 0.5, 7 * p.tone);
    for (let i = 0; i < n; i++) {
      this.x += L[i] + R[i];
      if ((this.odd ^= 1) === 0) {
        const x = this.hp.one(this.x * 0.25, 0); this.x = 0; this.t += 1 / sr; this.w += (this.no.next() - this.w) * 0.0006; let l = 0, r = 0;
        for (let j = 0; j < many; j++) {
          const q = s[j], T = base * q.k, at = T * sr * (1 + p.shake * (0.004 * Math.sin(TAU * (0.7 + j * 0.23) * this.t) + 0.1 * this.w)), fb = -Math.pow(10, (-3 * T) / p.decay); let v = x * Math.sqrt(1 - fb * fb) * 1.1 + fb * q.line.tap(at);
          for (let a = q.a, m = 0; m < stages; m++) { const z = m * 4, o = q.i & 1, d = a[z + o], y = d - g * v; a[z + o] = v + g * y; v = y; } q.i++; // stretched allpasses: the highs arrive last
          q.lp += (v - q.lp) * c; q.l2 += (q.lp - q.l2) * c; v = Math.abs(q.l2) < 1e-15 ? 0 : q.l2; q.line.push(v); const u = q.line.tap(at * 0.37); l += j === 1 ? u : v; r += j === 1 ? v : u;
        }
        this.was[0] = this.o[0]; this.was[1] = this.o[1]; this.o[0] = this.tone[1].one(this.tone[0].one(l * k, 0), 0); this.o[1] = this.tone[1].one(this.tone[0].one(r * k, 1), 1); L[i] = (this.o[0] + this.was[0]) / 2; R[i] = (this.o[1] + this.was[1]) / 2;
      } else { L[i] = this.o[0]; R[i] = this.o[1]; }
    }
  }
}
class TapeEcho {
  constructor(sr) { this.sr = sr; this.d = [new Line(sr * 3.8), new Line(sr * 3.8)]; this.hp = new Bq(sr).set("hp", 120); this.lp = new Bq(sr).set("lp", 4000); this.b = new Bq(sr); this.t = new Bq(sr); this.at = 0; this.s = 0; this.w = 0; this.no = new Noise(77); this.sp = new Spring(sr); this.sl = new Float32Array(128); this.sr2 = new Float32Array(128); this.q = { springs: 1, decay: 1.8, tension: 0.4, tone: 0, drip: 0.3, shake: 0.1 }; }
  run(L, R, n, p, e) {
    const { sr } = this, heads = [[1], [2], [3], [2, 3], [1, 2], [1, 3], [1, 2, 3]][p.mode | 0], beats = DIV[p.sync | 0], to = Math.min(1.2, beats ? (beats * 60) / e.bpm : p.time) * sr, c = coef(0.25, sr), X = [L, R], k = 1 + 3 * p.sat, fb = p.fb * 1.08; if (!this.at) this.at = to; this.b.set("ls", 200, 0.7, 10 * p.bass); this.t.set("hs", 2500, 0.7, 10 * p.treble);
    for (let i = 0; i < n; i++) {
      this.at += (to - this.at) * c; this.s += 1 / sr; this.w += (this.no.next() - this.w) * 0.0003; const at = this.at * (1 + p.wow * (0.0022 * Math.sin(TAU * 0.7 * this.s) + 0.0008 * Math.sin(TAU * 5.1 * this.s) + 0.03 * this.w));
      for (let j = 0; j < 2; j++) { let y = 0; for (const h of heads) y += this.d[j].tap(Math.max(1, at * h)); y = this.lp.one(this.hp.one(y / Math.sqrt(heads.length), j), j); const v = Math.tanh(k * (X[j][i] + (y * fb) / Math.sqrt(heads.length))) / k; this.d[j].push(Math.abs(v) < 1e-15 ? 0 : v); X[j][i] = this.t.one(this.b.one(y, j), j); }
    }
    if (p.spring > 0.005) { for (let i = 0; i < n; i++) { this.sl[i] = L[i]; this.sr2[i] = R[i]; } this.sp.run(this.sl, this.sr2, n, this.q); for (let i = 0; i < n; i++) { L[i] += this.sl[i] * p.spring * 1.4; R[i] += this.sr2[i] * p.spring * 1.4; } }
  }
}
class Delay {
  constructor(sr) { this.sr = sr; this.d = [new Line(sr * 4.1), new Line(sr * 4.1)]; this.hp = new Bq(sr); this.lp = new Bq(sr); this.at = [0, 0]; this.s = 0; this.env = 0; this.up = coef(0.005, sr); this.dn = coef(0.25, sr); }
  run(L, R, n, p, e) {
    const { sr, at, d } = this, to = [[p.syncL, p.timeL], [p.syncR, p.timeR]].map(([s, t]) => Math.min(4, DIV[s | 0] ? (DIV[s | 0] * 60) / e.bpm : t) * sr), c = coef(0.08, sr), soft = (x) => (Math.abs(x) < 0.9 ? x : Math.sign(x) * (0.9 + 0.3 * Math.tanh((Math.abs(x) - 0.9) / 0.3))); this.hp.set("hp", p.low); this.lp.set("lp", p.high); if (!at[0]) { at[0] = to[0]; at[1] = to[1]; }
    for (let i = 0; i < n; i++) {
      this.s += 1 / sr; const x = L[i], z = R[i], a = Math.abs(x) + Math.abs(z), y = [0, 0]; this.env += (a - this.env) * (a > this.env ? this.up : this.dn);
      for (let j = 0; j < 2; j++) { at[j] += (to[j] - at[j]) * c; y[j] = this.lp.one(this.hp.one(d[j].tap(Math.max(1, at[j] + p.mod * 0.001 * sr * (1 - Math.cos(TAU * 0.4 * this.s + j * 1.6)))), j), j); }
      const l = soft((p.ping ? (x + z) * 0.5 : x) + p.fb * y[p.ping ? 1 : 0]), r = soft(p.ping ? y[0] : z + p.fb * y[1]); d[0].push(Math.abs(l) < 1e-15 ? 0 : l); d[1].push(Math.abs(r) < 1e-15 ? 0 : r); const g = db(-18 * p.duck * Math.min(1, this.env * 5)); L[i] = y[0] * g; R[i] = y[1] * g;
    }
  }
}
class Plate { // Dattorro 1997
  constructor(sr) { const k = (this.k = sr / 29761), l = (n) => new Line(n * k + 40), a = (n) => new Ap(n * k + 60); this.sr = sr; this.pre = new Line(sr * 0.26); this.hp = new Bq(sr); this.di = [a(142), a(107), a(379), a(277)]; this.t = [{ m: a(672), a: l(4453), d: 0, p: a(1800), b: l(3720) }, { m: a(908), a: l(4217), d: 0, p: a(2656), b: l(3163) }]; this.s = 0; this.at = 0; }
  run(L, R, n, p) {
    const { sr, k, t: [A, B], di } = this, g = Math.sqrt(Math.pow(10, (-3 * 0.35) / p.decay)), c = 1 - Math.exp((-TAU * 16000 * Math.pow(0.125, p.damp)) / sr), inn = 0.75 * Math.sqrt(1 - g * g * g * g), glide = coef(0.05, sr); this.hp.set("hp", p.low); if (!this.at) this.at = p.pre * sr + 1;
    for (let i = 0; i < n; i++) {
      this.s += 1 / sr; this.at += (p.pre * sr + 1 - this.at) * glide; this.pre.push(this.hp.one((L[i] + R[i]) * 0.5, 0) * inn); let x = this.pre.tap(this.at); x = di[1].run(di[0].run(x, 142 * k, 0.75), 107 * k, 0.75); x = di[3].run(di[2].run(x, 379 * k, 0.625), 277 * k, 0.625);
      const ea = A.b.tap(3720 * k - 1), eb = B.b.tap(3163 * k - 1), mo = 12 * p.mod * k; let v = A.m.run(x + eb * g, 672 * k + mo * Math.sin(TAU * 0.9 * this.s), -0.7); A.a.push(v); A.d += (A.a.tap(4453 * k - 1) - A.d) * c; A.b.push(A.p.run(A.d * g, 1800 * k, 0.5) + 1e-20);
      v = B.m.run(x + ea * g, 908 * k + mo * Math.sin(TAU * 0.71 * this.s + 1), -0.7); B.a.push(v); B.d += (B.a.tap(4217 * k - 1) - B.d) * c; B.b.push(B.p.run(B.d * g, 2656 * k, 0.5) + 1e-20);
      const l = B.a.tap(266 * k) + B.a.tap(2974 * k) - B.p.l.tap(1913 * k) + B.b.tap(1996 * k) - A.a.tap(1990 * k) - A.p.l.tap(187 * k) - A.b.tap(1066 * k), r = A.a.tap(353 * k) + A.a.tap(3627 * k) - A.p.l.tap(1228 * k) + A.b.tap(2673 * k) - B.a.tap(2111 * k) - B.p.l.tap(335 * k) - B.b.tap(121 * k), m = (l + r) / 2, s = ((l - r) / 2) * p.width; L[i] = m + s; R[i] = m - s;
    }
  }
}
class Room { // eight lines that feed one another
  constructor(sr) { this.sr = sr; this.N = [1433, 1601, 1867, 2053, 2251, 2399, 2617, 2903]; this.l = this.N.map(() => new Line(sr * 0.21)); this.lp = new Float64Array(8); this.y = new Float64Array(8); this.at = new Float64Array(8); this.pre = new Line(sr * 0.5); this.hp = new Bq(sr); this.di = [113, 241, 397, 619, 131, 263, 421, 587].map((n) => ({ n, a: new Ap(sr * 0.07) })); this.s = 0; this.ee = [0.0043, 0.0215, 0.0225, 0.0268, 0.027, 0.0298, 0.0458, 0.0485, 0.0572, 0.0587, 0.0595, 0.0612, 0.0707, 0.0708, 0.0726, 0.0741]; this.z = 0; this.open = 1; }
  run(L, R, n, p) {
    const { sr, N, l, lp, y, at, di, ee } = this, [scale, mod, early, dark, dif, len] = [[0.35, 1, 1, 1, 0.6, 0.6], [1, 1, 0.7, 1, 0.65, 1], [1.8, 1, 0.35, 1, 0.75, 2], [1.3, 5, 0, 1, 0.8, 4.5], [1, 1, 0.5, 0.35, 0.65, 1], [1.2, 2, 0, 1, 0.85, 3.5]][p.type | 0], k = (sr / 44100) * scale * p.size, ice = p.freeze > 0, fc = 15000 * Math.pow(0.1, p.damp) * dark, c = ice ? 1 : 1 - Math.exp((-TAU * fc) / sr), G = N.map((d) => (ice ? 1 : Math.pow(10, (-3 * d * k) / sr / p.decay))), mean = Math.pow(10, (-3 * 2140 * k) / sr / p.decay), inn = Math.sqrt(1 - mean * mean) * 0.75, slow = coef(0.05, sr), dg = 0.3 + (dif - 0.3) * p.dense, kd = (sr / 44100) * len; this.hp.set("hp", p.low);
    for (let i = 0; i < n; i++) {
      this.s += 1 / sr; this.open += ((ice ? 0 : 1) - this.open) * slow; this.z += (p.pre * sr - this.z) * slow; this.pre.push(this.hp.one((L[i] + R[i]) * 0.5, 0)); const x0 = this.pre.tap(this.z); let el = 0, er = 0;
      if (early) for (let j = 0; j < 16; j += 2) { const g = early * 0.3 * (1 - j / 22); el += this.pre.tap(this.z + ee[j] * sr * Math.min(1, scale) * p.size) * g * (j & 2 ? -1 : 1); er += this.pre.tap(this.z + ee[j + 1] * sr * Math.min(1, scale) * p.size) * g * (j & 4 ? -1 : 1); }
      let a = x0 * this.open * inn, b = a; for (let j = 0; j < 4; j++) { a = di[j].a.run(a, di[j].n * kd, dg); b = di[j + 4].a.run(b, di[j + 4].n * kd, dg); }
      let sum = 0; for (let j = 0; j < 8; j++) { const to = N[j] * k + mod * 6 * Math.sin(TAU * (0.31 + j * 0.07) * this.s + j); at[j] = at[j] ? at[j] + (to - at[j]) * 0.0008 : to; lp[j] += (l[j].tap(at[j]) - lp[j]) * c; y[j] = lp[j] * G[j]; sum += y[j]; } sum *= 0.25;
      for (let j = 0; j < 8; j++) l[j].push(y[j] - sum + (j & 1 ? b : a) * (j & 2 ? -1 : 1) * 0.7 + 1e-20);
      const u = y[0] - y[2] + y[4] - y[6] + el, v = y[1] - y[3] + y[5] - y[7] + er, m = (u + v) / 2, w = ((u - v) / 2) * p.width; L[i] = m + w; R[i] = m - w;
    }
  }
}
// a voice at another pitch: two heads cross on a delay line. Each time a head goes back to the start it lands where the wave is alike, otherwise the two would cancel out
class Pitch {
  constructor(sr, sec = 0.06) { this.W = sec * sr; this.R = Math.round(sr * 0.02); this.ph = 0; this.o = [0, 0]; }
  fit(line, d1, d2) {
    const miss = (o) => { let s = 0; for (let i = 0; i < 512; i += 8) { const x = line.tap(d1 + o + i) - line.tap(d2 + i); s += x * x; } return s; };
    let at = 0, least = Infinity; for (let o = 0; o <= this.R; o += 6) { const m = miss(o); if (m < least) { least = m; at = o; } }
    for (let o = Math.max(0, at - 5), end = at + 5; o <= end; o++) { const m = miss(o); if (m < least) { least = m; at = o; } }
    return at;
  }
  run(line, ratio, at = 0) { // at: samples of delay before it
    const { W, o } = this, was = this.ph; this.ph = (was + (1 - ratio) / W + 1) % 1; let y = 0;
    for (let h = 0; h < 2; h++) {
      const q = (this.ph + h * 0.5) % 1, q0 = (was + h * 0.5) % 1; if (Math.abs(q - q0) > 0.5) o[h] = this.fit(line, at + 2 + q * W, at + 2 + ((q + 0.5) % 1) * W + o[1 - h]);
      const g = Math.sin(Math.PI * q); y += line.tap(at + 2 + q * W + o[h]) * g * g;
    }
    return y;
  }
}
class GateFx {
  constructor(sr) {
    this.sr = sr;
    this.hp = new Bq(sr);
    this.env = 0;
    this.g = 0;
    this.holdT = 0;
    this.open = false;
    this.gr = 0;
  }
  run(L, R, n, p, e) {
    const sr = this.sr, hp = this.hp, dt = 1 / sr;
    const flip = (p.flip | 0) !== 0;
    const thr = db(p.thr), thrLo = db(p.thr - 4), range = p.range, hold = p.hold;
    const cUp = coef(0.001, sr), cDn = coef(0.02, sr);
    const cA = coef(p.attack, sr), cR = coef(p.release, sr);
    hp.set("hp", p.key, 0.707);
    let env = this.env, g = this.g, holdT = this.holdT, open = this.open;
    for (let i = 0; i < n; i++) {
      const a = hp.one(L[i], 0), b = hp.one(R[i], 1);
      const pk = Math.max(a < 0 ? -a : a, b < 0 ? -b : b);
      env += (pk - env) * (pk > env ? cUp : cDn);
      if (env < 1e-15) env = 0;
      if (env > thr) { open = true; holdT = 0; }
      else { if (holdT < 2) holdT += dt; if (open && env < thrLo && holdT >= hold) open = false; }
      const tgt = (open !== flip) ? 0 : range;
      g += (tgt - g) * (open ? cA : cR);
      const gn = db(g);
      let yl = L[i] * gn, yr = R[i] * gn;
      if (yl < 1e-15 && yl > -1e-15) yl = 0;
      if (yr < 1e-15 && yr > -1e-15) yr = 0;
      L[i] = yl; R[i] = yr;
    }
    this.env = env; this.g = g; this.holdT = holdT; this.open = open; this.gr = -g;
  }
}
class TremFx {
  constructor(sr) { this.sr = sr; this.ph = 0; this.wl = 0.5; this.wr = 0.5; }
  wave(x, sh) { return sh === 0 ? 0.5 - 0.5 * Math.cos(TAU * x) : sh === 1 ? (x < 0.5 ? 1 : 0) : sh === 2 ? x : 1 - x; }
  run(L, R, n, p, e) {
    const sr = this.sr, beats = DIV[p.sync | 0] | 0, bpm = e && e.bpm > 0 ? e.bpm : 0,
      inc = beats && bpm > 0 ? bpm / 60 / beats / sr : clamp(p.rate, 0.01, 20) / sr,
      c = clamp(coef(0.0005 + 0.03 * clamp(p.smooth, 0, 1), sr), 0.00001, 1),
      d = clamp(p.depth, 0, 1), pan = clamp(p.pan, 0, 1), sh = clamp(p.shape | 0, 0, 3),
      mk = Math.min(1.58, 1 / Math.sqrt((1 - d / 2) * (1 - d / 2) + d * d / 8)),
      bt = e && e.beat != null ? e.beat : null;
    if (beats && bt !== null && isFinite(bt)) { const q = (bt / beats) % 1; this.ph = q < 0 ? q + 1 : q; }
    let ph = this.ph, wl = this.wl, wr = this.wr, a, b, h, tl, tr;
    for (let i = 0; i < n; i++) {
      ph += inc; if (!(ph >= 0 && ph < 1)) ph -= Math.floor(ph);
      a = this.wave(ph, sh); h = ph + 0.5; if (h >= 1) h -= 1; b = this.wave(h, sh);
      tl = a; tr = a * (1 - pan) + b * pan;
      wl += c * (tl - wl); wr += c * (tr - wr);
      const gl = (1 - d * (1 - wl)) * mk, gr = (1 - d * (1 - wr)) * mk;
      let l = L[i] * gl, r = R[i] * gr;
      if (l < 1e-15 && l > -1e-15) l = 0;
      if (r < 1e-15 && r > -1e-15) r = 0;
      L[i] = l; R[i] = r;
    }
    this.ph = ph; this.wl = wl; this.wr = wr;
  }
}
class RingFx {
  constructor(sr) {
    this.sr = sr;
    this.phL = 0;
    this.phR = 0;
    this.lfoPh = 0;
    this.prevA = [0, 0];
    const mk = () => {
      const A = [0.6923878, 0.9360654322959, 0.9882295226860, 0.9987488452737];
      const B = [0.4021921162426, 0.8561710882420, 0.9722909545651, 0.9952884791278];
      return {
        a: A.map(a => ({ a2: a * a, x1: 0, x2: 0, y1: 0, y2: 0 })),
        b: B.map(a => ({ a2: a * a, x1: 0, x2: 0, y1: 0, y2: 0 }))
      };
    };
    this.ch = [mk(), mk()];
    const d = sr * 0.01;
    this.delay = d;
    this.lines = [new Line(d + 4), new Line(d + 4)];
  }
  run(L, R, n, p, e) {
    const sr = this.sr;
    const freq = p.freq;
    const mode = p.mode | 0;
    const lfo = clamp(p.lfo, 0, 1);
    const rate = p.rate;
    const fb = clamp(p.fb, 0, 0.85);
    const spread = clamp(p.spread, 0, 1);
    const d = this.delay;
    for (let i = 0; i < n; i++) {
      this.lfoPh = (this.lfoPh + rate / sr) % 1;
      const f = freq * Math.pow(2, 2 * lfo * Math.sin(TAU * this.lfoPh));
      this.phL = (this.phL + f * (1 + 0.02 * spread) / sr) % 1;
      this.phR = (this.phR + f * (1 - 0.02 * spread) / sr) % 1;
      const sL = Math.sin(TAU * this.phL);
      const sR = Math.sin(TAU * this.phR);
      const cL = Math.cos(TAU * this.phL);
      const cR = Math.cos(TAU * this.phR);
      for (let k = 0; k < 2; k++) {
        const arr = k ? R : L;
        const line = this.lines[k];
        const tap = line.tap(d);
        const xin = arr[i] + fb * Math.tanh(tap);
        const s = k ? sR : sL;
        const c = k ? cR : cL;
        let y;
        if (mode === 0) {
          y = xin * s * 1.4;
        } else {
          const ch = this.ch[k];
          let xa = xin;
          for (let j = 0; j < 4; j++) {
            const cell = ch.a[j];
            let yy = cell.a2 * (xa + cell.y2) - cell.x2;
            if (Math.abs(yy) < 1e-15) yy = 0;
            cell.x2 = cell.x1;
            cell.x1 = xa;
            cell.y2 = cell.y1;
            cell.y1 = yy;
            xa = yy;
          }
          let xb = xin;
          for (let j = 0; j < 4; j++) {
            const cell = ch.b[j];
            let yy = cell.a2 * (xb + cell.y2) - cell.x2;
            if (Math.abs(yy) < 1e-15) yy = 0;
            cell.x2 = cell.x1;
            cell.x1 = xb;
            cell.y2 = cell.y1;
            cell.y1 = yy;
            xb = yy;
          }
          const I = this.prevA[k];
          this.prevA[k] = xa;
          const Q = xb;
          y = mode === 1 ? I * c + Q * s : I * c - Q * s;
        }
        if (!isFinite(y)) y = 0;
        if (Math.abs(y) < 1e-15) y = 0;
        y = clamp(y, -3.9, 3.9);
        line.push(y);
        arr[i] = y;
      }
    }
  }
}
class VowelFx {
  constructor(sr) { this.sr = sr; this.f = [0, 1].map(() => [0, 1, 2].map(() => new Bq(sr))); this.same = [new Same(sr), new Same(sr)]; this.ph = 0; this.e = 0; this.m = 0; }
  run(L, R, n, p, e) {
    const F = [[730, 1090, 2440], [390, 1990, 2550], [270, 2290, 3010], [570, 840, 2410], [300, 870, 2240]], G = [[1, 0.6, 0.35], [0.6, 1, 0.8], [0.6, 1, 0.8], [1, 0.6, 0.35], [1, 0.6, 0.35]]; // A É I O OU
    const { sr, f } = this, a = Math.round(p.from), b = Math.round(p.to), beats = DIV[p.sync | 0], inc = beats ? e.bpm / 60 / beats / sr : p.rate / sr, X = [L, R], up = coef(0.005, sr), down = coef(0.15, sr); if (beats && e.beat !== null) this.ph = (e.beat / beats) % 1;
    for (let from = 0; from < n; from += 32) {
      const end = Math.min(n, from + 32); this.ph = (this.ph + inc * (end - from)) % 1;
      const m = clamp(p.morph + p.lfo * (0.5 - 0.5 * Math.cos(TAU * this.ph)) * (p.morph > 0.5 ? -1 : 1) + p.env * Math.min(1, 3 * this.e), 0, 1); this.m = m;
      for (let j = 0; j < 3; j++) for (let c = 0; c < 2; c++) f[c][j].set("bp", F[a][j] * (F[b][j] / F[a][j]) ** m * p.size, p.sharp);
      for (let i = from; i < end; i++) {
        const l = Math.max(Math.abs(L[i]), Math.abs(R[i])); this.e += (l - this.e) * (l > this.e ? up : down);
        for (let c = 0; c < 2; c++) { const x = X[c][i]; let y = 0; for (let j = 0; j < 3; j++) y += 8 * f[c][j].one(x, 0) * (G[a][j] + (G[b][j] - G[a][j]) * m); X[c][i] = y * this.same[c].gain(x, y); }
      }
    }
  }
}
class HarmoFx {
  constructor(sr) { this.sr = sr; this.d = [new Line(sr * 0.7), new Line(sr * 0.7)]; this.v = [0, 1, 2, 3].map(() => new Pitch(sr)); this.last = [0, 0]; }
  run(L, R, n, p) {
    const at = p.delay * this.sr, f = 2 ** (p.fine / 1200), a = 2 ** (p.a / 12), b = 2 ** (p.b / 12), k = 1 / Math.max(1, Math.hypot(p.dry, p.lvlA, p.lvlB)), X = [L, R];
    for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) {
      const x = X[c][i], u = c ? 1 / f : f; this.d[c].push(x + Math.tanh(p.fb * this.last[c]));
      let w = 0; if (p.lvlA > 0.001) w += p.lvlA * this.v[c].run(this.d[c], a * u, at); if (p.lvlB > 0.001) w += p.lvlB * this.v[2 + c].run(this.d[c], b * u, at);
      this.last[c] = Math.abs(w) < 1e-15 ? 0 : w; X[c][i] = (x * p.dry + w) * k;
    }
  }
}
class RotaryFx {
  constructor(sr) {
    this.sr = sr;
    this.lp = new Bq(sr).set("lp", 800);
    this.hp = new Bq(sr).set("hp", 800);
    this.lh = new Line(sr * 0.01);
    this.ld = new Line(sr * 0.01);
    this.spH = -1; this.spD = -1; this.phH = 0; this.phD = 0;
  }
  run(L, R, n, p, e) {
    const sr = this.sr, lp = this.lp, hp = this.hp, lh = this.lh, ld = this.ld;
    const si = clamp(p.speed | 0, 0, 2), TH = [0.8, 6.7, 0][si], TD = [0.67, 5.7, 0][si];
    let spH = this.spH, spD = this.spD, phH = this.phH, phD = this.phD;
    if (!(spH >= 0)) { spH = TH; spD = TD; }
    const ac = clamp(p.accel, 0, 1);
    const cH = coef(0.05 + 1.5 * ac, sr), cD = coef(0.15 + 4.5 * ac, sr);
    const horn = p.horn, drum = p.drum, drive = p.drive, spread = p.spread, dop = p.doppler;
    const d1 = sr * 0.0005 * dop, d2 = sr * 0.0003 * dop, mx = sr * 0.009;
    const dg = 1 + 4 * drive, dk = 1 / (1 + 2 * drive), ksp = 0.5 * spread;
    for (let i = 0; i < n; i++) {
      let m = 0.5 * (L[i] + R[i]);
      if (!(Math.abs(m) >= 1e-15)) m = 0;
      m = Math.tanh(m * dg) * dk;
      let lo = lp.one(m, 0), hi = hp.one(m, 0);
      if (!(Math.abs(lo) >= 1e-15)) lo = 0;
      if (!(Math.abs(hi) >= 1e-15)) hi = 0;
      spH += (TH - spH) * cH; spD += (TD - spD) * cD;
      if (!(spH >= 0)) spH = 0;
      if (!(spD >= 0)) spD = 0;
      phH += spH / sr; phD += spD / sr;
      if (phH >= 1) phH -= 1;
      if (phD >= 1) phD -= 1;
      if (!(phH >= 0 && phH < 1)) phH = 0;
      if (!(phD >= 0 && phD < 1)) phD = 0;
      lh.push(hi); ld.push(lo);
      let y0 = 0, y1 = 0;
      for (let k = 0; k < 2; k++) {
        const aH = TAU * (phH + k * ksp), aD = TAU * (phD + k * ksp);
        const cHc = Math.cos(aH), cDc = Math.cos(aD);
        const hs = lh.tap(clamp(2 + d1 * (1 + cHc), 1, mx));
        const ds = ld.tap(clamp(2 + d2 * (1 + cDc), 1, mx));
        const ampH = 1 - 0.6 * (0.5 - 0.5 * cHc), ampD = 1 - 0.35 * (0.5 - 0.5 * cDc);
        const y = 1.3 * (2 * horn * hs * ampH + 1.2 * drum * ds * ampD);
        if (k) y1 = y; else y0 = y;
      }
      L[i] = Math.abs(y0) < 1e-15 ? 0 : y0;
      R[i] = Math.abs(y1) < 1e-15 ? 0 : y1;
    }
    this.spH = spH; this.spD = spD; this.phH = phH; this.phD = phD;
  }
}
class CloudFx {
  constructor(sr) {
    this.sr = sr;
    this.N = Math.max(16, Math.round(sr * 4));
    this.ringL = new Float32Array(this.N);
    this.ringR = new Float32Array(this.N);
    this.w = 0; this.next = 0; this.full = 0; this.lastL = 0; this.lastR = 0;
    this.gOn = new Uint8Array(32);
    this.gPos = new Float64Array(32);
    this.gStep = new Float64Array(32);
    this.gAge = new Float64Array(32);
    this.gLen = new Float64Array(32);
    this.gPanL = new Float32Array(32);
    this.gPanR = new Float32Array(32);
    this.noise = new Noise(123457);
  }
  run(L, R, n, p, e) {
    const sr = this.sr, N = this.N, ringL = this.ringL, ringR = this.ringR, noise = this.noise;
    const gOn = this.gOn, gPos = this.gPos, gStep = this.gStep, gAge = this.gAge, gLen = this.gLen, gPanL = this.gPanL, gPanR = this.gPanR;
    const sizeMs = clamp(p.size, 20, 500), sizeSec = sizeMs / 1000, grainLen = Math.max(2, sizeSec * sr);
    const density = clamp(p.density, 2, 60), overlap = density * sizeSec, norm = 1 / Math.sqrt(Math.max(overlap, 1e-6));
    const spray = clamp(p.spray, 0, 1), pitch = clamp(p.pitch, -24, 24), shine = clamp(p.shine, 0, 1), back = clamp(p.back, 0, 1);
    const width = clamp(p.width, 0, 1), fb = clamp(p.fb, 0, 0.9), frozen = p.freeze > 0.5;
    const baseRatio = Math.pow(2, pitch / 12), spawnBase = sr / density;
    for (let i = 0; i < n; i++) {
      if (!frozen) {
        let l = L[i] + Math.tanh(fb * this.lastL), r = R[i] + Math.tanh(fb * this.lastR);
        if (Math.abs(l) < 1e-15) l = 0;
        if (Math.abs(r) < 1e-15) r = 0;
        ringL[this.w] = l; ringR[this.w] = r;
        this.w++; if (this.w >= N) this.w = 0; if (this.full < N) this.full++;
      }
      this.next -= 1;
      if (this.next <= 0) {
        let slot = -1;
        for (let j = 0; j < 32; j++) if (!gOn[j]) { slot = j; break; }
        const rr = 0.5 + 0.5 * noise.next();
        if (slot >= 0) {
          let ratio = baseRatio;
          if (0.5 + 0.5 * noise.next() < shine) ratio *= 2;
          const step = (0.5 + 0.5 * noise.next() < back) ? -ratio : ratio;
          let len = grainLen;
          let room = 2 + len * Math.max(step - 1, 0);
          if (room > N - 4) room = N - 4;
          let avail = Math.min(N - 4, this.full) - room; if (avail < 0) avail = 0;
          const extra = spray * avail * (0.5 + 0.5 * noise.next());
          const pan = width * noise.next(), ang = (pan + 1) * Math.PI * 0.25;
          gOn[slot] = 1; gPos[slot] = this.w - room - extra; gStep[slot] = step; gAge[slot] = 0; gLen[slot] = len;
          gPanL[slot] = Math.cos(ang); gPanR[slot] = Math.sin(ang);
        }
        this.next = spawnBase * (0.6 + 0.8 * rr);
      }
      let outL = 0, outR = 0;
      for (let j = 0; j < 32; j++) {
        if (!gOn[j]) continue;
        let age = gAge[j], len = gLen[j];
        if (age >= len) { gOn[j] = 0; continue; }
        let pos = gPos[j], ip = Math.floor(pos), fr = pos - ip;
        let i0 = ip % N; if (i0 < 0) i0 += N;
        let i1 = i0 + 1; if (i1 >= N) i1 = 0;
        let vL = ringL[i0] + (ringL[i1] - ringL[i0]) * fr;
        let vR = ringR[i0] + (ringR[i1] - ringR[i0]) * fr;
        if (Math.abs(vL) < 1e-15) vL = 0;
        if (Math.abs(vR) < 1e-15) vR = 0;
        const win = 0.5 - 0.5 * Math.cos(TAU * age / len);
        outL += vL * win * gPanL[j]; outR += vR * win * gPanR[j];
        gPos[j] = pos + gStep[j]; gAge[j] = age + 1;
        if (age + 1 >= len) gOn[j] = 0;
      }
      outL *= norm; outR *= norm;
      outL = 3.5 * Math.tanh(outL / 3.5); outR = 3.5 * Math.tanh(outR / 3.5);
      if (Math.abs(outL) < 1e-15) outL = 0;
      if (Math.abs(outR) < 1e-15) outR = 0;
      L[i] = outL; R[i] = outR;
      this.lastL = outL; this.lastR = outR;
    }
  }
}
class ReverseFx {
  constructor(sr) {
    this.sr = sr;
    this.N = Math.max(16, Math.round(4.4 * sr));
    this.rl = new Float32Array(this.N);
    this.rr = new Float32Array(this.N);
    this.w = 0; this.mark = 0; this.t = 0; this.bar = NaN;
    this.hp = new Bq(sr); this.lp = new Bq(sr);
    this.f = Math.max(1, Math.round(0.01 * sr));
  }
  run(L, R, n, p, e) {
    const sr = this.sr, N = this.N, f = this.f, rl = this.rl, rr = this.rr;
    const beats = DIV[p.sync | 0] || 0, bpm = e && e.bpm > 0 ? e.bpm : 120;
    let T;
    if (beats) {
      T = beats * 60 / bpm * sr;
      if (e && e.beat != null) {
        const bar = Math.floor(e.beat / beats);
        if (bar !== this.bar) { this.bar = bar; this.t = 0; this.mark = this.w; }
      }
    } else T = p.time * sr;
    if (!(T > 0)) T = 0.5 * sr;
    T = clamp(T, 64, 2.1 * sr);
    const fb = clamp(p.fb, 0, 0.85), sw = clamp(p.swell, 0, 1), sg = 1 + 0.5 * sw;
    this.hp.set("hp", clamp(p.low, 20, 1000), 0.707);
    this.lp.set("lp", clamp(p.high, 1000, 18000), 0.707);
    let w = this.w, mark = this.mark, t = this.t;
    for (let i = 0; i < n; i++) {
      if (t >= T) { t = 0; mark = w; }
      let idx = mark - 1 - t; if (idx < 0) idx += N; if (idx < 0) idx += N;
      // turn gain: 10 ms fades and swell ramp
      const g = Math.min(1, t / f, (T - t) / f) * (1 - sw + sw * t / T) * sg;
      let yl = rl[idx] * g, yr = rr[idx] * g;
      // write input plus feedback into the ring
      const wl = L[i] + Math.tanh(fb * yl), wr = R[i] + Math.tanh(fb * yr);
      rl[w] = Math.abs(wl) < 1e-15 ? 0 : wl;
      rr[w] = Math.abs(wr) < 1e-15 ? 0 : wr;
      // filters on the read side, one biquad per function, channels 0 and 1
      yl = this.lp.one(this.hp.one(yl, 0), 0);
      yr = this.lp.one(this.hp.one(yr, 1), 1);
      if (yl > 3.5) yl = 3.5; else if (yl < -3.5) yl = -3.5;
      if (yr > 3.5) yr = 3.5; else if (yr < -3.5) yr = -3.5;
      L[i] = Math.abs(yl) < 1e-15 ? 0 : yl;
      R[i] = Math.abs(yr) < 1e-15 ? 0 : yr;
      w++; if (w >= N) w = 0;
      t++;
      if (t >= T) { t = 0; mark = w; }
    }
    this.w = w; this.mark = mark; this.t = t;
  }
}
class ShimmerFx { // eight delay lines that feed each other without losing anything but what the decay asks; on each turn a part of what they share comes back at another pitch
  constructor(sr) {
    this.sr = sr; this.len = [1433, 1601, 1867, 2053, 2251, 2399, 2617, 2903].map((x) => (x * sr) / 44100); this.d = this.len.map(() => new Line(sr * 0.09)); this.lp = new Float32Array(8); this.v = new Float32Array(8);
    this.pre = [new Line(sr * 0.26), new Line(sr * 0.26)]; this.hp = [new Bq(sr), new Bq(sr)]; this.sum = new Line(sr * 0.12); this.up = new Pitch(sr, 0.08); this.t = 0;
  }
  run(L, R, n, p) {
    const { sr, d, lp, v } = this, shut = 1 - 0.85 * p.damp, at = 1 + p.pre * sr, ratio = [2, 1.5, 0.5][Math.round(p.step)], s = Math.sin(p.shimmer * 1.4), c = Math.cos(p.shimmer * 1.4), out = 1.7 / p.decay ** 0.55, keep = this.len.map((x) => 10 ** ((-3 * x) / (sr * p.decay))); for (const h of this.hp) h.set("hp", p.low, 0.7);
    for (let i = 0; i < n; i++) {
      this.pre[0].push(L[i]); this.pre[1].push(R[i]); const inL = 0.35 * this.hp[0].one(this.pre[0].tap(at), 0), inR = 0.35 * this.hp[1].one(this.pre[1].tap(at), 0); let m = 0, l = 0, r = 0; this.t += 1 / sr;
      for (let k = 0; k < 8; k++) { const y = d[k].tap(this.len[k] + p.mod * 8 * Math.sin(TAU * (0.071 + 0.013 * k) * this.t + k * 0.83)); lp[k] += (y - lp[k]) * shut; if (Math.abs(lp[k]) < 1e-15) lp[k] = 0; v[k] = lp[k] * keep[k]; m += v[k] / 8; if (k & 1) r += y; else l += y; }
      this.sum.push(m); const back = s * this.up.run(this.sum, ratio) - c * m - m;
      for (let k = 0; k < 8; k++) d[k].push((k & 1 ? inR : inL) + v[k] + back);
      const mid = (l + r) / 2, side = ((l - r) / 2) * p.width; L[i] = 2 * Math.tanh((mid + side) * out * 0.5); R[i] = 2 * Math.tanh((mid - side) * out * 0.5);
    }
  }
}
class StutterFx { // lets a slice through while it writes it down, then plays that slice again and again, and gives the live sound back
  constructor(sr) { this.sr = sr; this.b = [new Float32Array(sr * 4), new Float32Array(sr * 4)]; this.m = 0; this.k = -1; this.i = 0; this.own = 0; this.rev = false; this.noise = new Noise(4801); }
  run(L, R, n, p, e) {
    const { sr, b } = this, len = [0.125, 0.25, 1 / 3, 0.5, 1, 2][Math.round(p.len)], times = Math.round(p.times), inc = e.bpm / 60 / sr, X = [L, R], fade = 0.002 * sr, open = 1 - 0.9 * p.gate; if (e.beat !== null) this.own = e.beat;
    const every = Math.round(p.every), all = len * times, bar = [all, 2, 4, 4, 16][every], from = [0, 1, 3, Math.max(0, 4 - all), 8][every], room = every === 4 ? 8 : Math.min(all, bar);
    for (let i = 0; i < n; i++) {
      const at = (((this.own - from) % bar) + bar) % bar, q = every === 4 ? at % all : at, k = at < room - 1e-6 ? Math.floor(q / len + 1e-6) : -1; this.own += inc;
      if (k !== this.k) { if (k <= 0) this.m = 0; this.k = k; this.i = 0; this.rev = k > 0 && 0.5 + 0.5 * this.noise.next() < p.back; }
      if (k === 0) { if (this.m < b[0].length) { b[0][this.m] = L[i]; b[1][this.m++] = R[i]; } }
      else if (k > 0 && this.m > 64) {
        const size = this.m, u = this.i++, end = size * open, z = (u * 2 ** ((p.pitch * k) / 12)) % size, x = this.rev ? size - 1 - z : z, j = Math.floor(x), f = x - j, g = (1 - p.decay) ** k * Math.max(0, Math.min(1, u / fade, (end - u) / fade));
        for (let c = 0; c < 2; c++) X[c][i] = (b[c][j] * (1 - f) + b[c][Math.min(size - 1, j + 1)] * f) * g;
      }
    }
  }
}
// ---------- fourteen more boxes ----------
class MultiFx {
  constructor(sr) {
    this.sr = sr;
    this.lp1 = new Bq(sr); this.lp2 = new Bq(sr);
    this.hp1 = new Bq(sr); this.hp2 = new Bq(sr);
    this.mlp1 = new Bq(sr); this.mlp2 = new Bq(sr);
    this.mhp1 = new Bq(sr); this.mhp2 = new Bq(sr);
    this.env = new Float32Array(3);
    this.gn = new Float32Array(3);
    this.sig = new Float32Array(6);
    this.ts = new Float32Array(3);
    this.mk = new Float32Array(3);
    this.gr = 0;
  }
  run(L, R, n, p, e) {
    const sr = this.sr;
    const lo = p.lo, hi = p.hi;
    const mode = p.multi | 0;
    const ratio = p.ratio, upOn = p.up | 0, speed = p.speed;
    this.ts[0] = p.t1; this.ts[1] = p.t2; this.ts[2] = p.t3;
    this.lp1.set("lp", lo, 0.707); this.lp2.set("lp", lo, 0.707);
    this.hp1.set("hp", lo, 0.707); this.hp2.set("hp", lo, 0.707);
    this.mlp1.set("lp", hi, 0.707); this.mlp2.set("lp", hi, 0.707);
    this.mhp1.set("hp", hi, 0.707); this.mhp2.set("hp", hi, 0.707);
    const cUp = coef(0.003, sr), cDown = coef(speed, sr), cG = coef(0.005, sr);
    const kf = 1 - 1 / ratio, TS = this.ts, MK = this.mk;
    MK[0] = Math.min(9, -TS[0] * kf * 0.35);
    MK[1] = Math.min(9, -TS[1] * kf * 0.35);
    MK[2] = Math.min(9, -TS[2] * kf * 0.35);
    const S = this.sig, E = this.env, G = this.gn;
    let grMax = 0;
    for (let i = 0; i < n; i++) {
      const xL = L[i], xR = R[i];
      let v, r, m, h;
      v = this.lp1.one(xL, 0); v = this.lp2.one(v, 0); if (v < 1e-15 && v > -1e-15) v = 0; S[0] = v;
      v = this.hp1.one(xL, 0); v = this.hp2.one(v, 0); if (v < 1e-15 && v > -1e-15) v = 0; r = v;
      m = this.mlp1.one(r, 0); m = this.mlp2.one(m, 0); if (m < 1e-15 && m > -1e-15) m = 0; S[1] = m;
      h = this.mhp1.one(r, 0); h = this.mhp2.one(h, 0); if (h < 1e-15 && h > -1e-15) h = 0; S[2] = h;
      v = this.lp1.one(xR, 1); v = this.lp2.one(v, 1); if (v < 1e-15 && v > -1e-15) v = 0; S[3] = v;
      v = this.hp1.one(xR, 1); v = this.hp2.one(v, 1); if (v < 1e-15 && v > -1e-15) v = 0; r = v;
      m = this.mlp1.one(r, 1); m = this.mlp2.one(m, 1); if (m < 1e-15 && m > -1e-15) m = 0; S[4] = m;
      h = this.mhp1.one(r, 1); h = this.mhp2.one(h, 1); if (h < 1e-15 && h > -1e-15) h = 0; S[5] = h;
      let oL = 0, oR = 0;
      for (let k = 0; k < 3; k++) {
        const a = S[k], b = S[k + 3];
        let ms = (a * a + b * b) * 0.5;
        let env = E[k];
        env += (ms - env) * (ms > env ? cUp : cDown);
        if (env < 1e-15) env = 0;
        E[k] = env;
        const lev = env > 0 ? 10 * Math.log10(env + 1e-30) : -300;
        const over = lev - TS[k];
        let down = 0, up = 0;
        if (over > 0) down = -over * kf;
        else if (lev > -60) { const bst = -over * kf; if (bst > 0) up = Math.min(12, bst) * upOn; }
        const tgt = down + up + MK[k];
        let gdb = G[k] + (tgt - G[k]) * cG;
        if (gdb > 24) gdb = 24; else if (gdb < -60) gdb = -60;
        G[k] = gdb;
        const g = db(gdb);
        oL += a * g; oR += b * g;
        const d = -down; if (d > grMax) grMax = d;
      }
      if (oL > 3.8) oL = 3.8; else if (oL < -3.8) oL = -3.8;
      if (oR > 3.8) oR = 3.8; else if (oR < -3.8) oR = -3.8;
      if (oL < 1e-15 && oL > -1e-15) oL = 0;
      if (oR < 1e-15 && oR > -1e-15) oR = 0;
      L[i] = oL; R[i] = oR;
    }
    this.gr = grMax;
  }
}
class DeessFx {
  constructor(sr) {
    this.sr = sr;
    this.a = new Bq(sr);
    this.b = new Bq(sr);
    this.sh = new Bq(sr);
    this.sh.set("hs", 6000, 0.707, 0);
    this.cUp = coef(0.0005, sr);
    this.cDn = coef(0.04, sr);
    this.cu = coef(0.002, sr);
    this.cd = coef(0.05, sr);
    this.lev = -120;
    this.cut = 0;
    this.cnt = 0;
    this.gr = 0;
  }
  run(L, R, n, p, e) {
    const freq = clamp(p.freq, 2500, 12000), thr = clamp(p.thr, -60, 0), most = clamp(p.most, 0, 24);
    const split = p.split ? 1 : 0, hear = p.hear ? 1 : 0;
    this.a.set("hp", freq, 0.707);
    this.b.set("hp", freq, 0.707);
    const cUp = this.cUp, cDn = this.cDn, cu = this.cu, cd = this.cd, X = [L, R];
    let lev = this.lev, cut = this.cut, cnt = this.cnt;
    for (let i = 0; i < n; i++) {
      const x0 = L[i], x1 = R[i];
      let peak = 0;
      for (let k = 0; k < 2; k++) {
        const h = this.b.one(this.a.one(k ? x1 : x0, k), k), a = h < 0 ? -h : h;
        if (a > peak) peak = a;
      }
      // detector level in dB, peak of both sides
      const dbv = peak > 1e-9 ? 20 * Math.log10(peak) : -180;
      lev += (dbv - lev) * (dbv > lev ? cUp : cDn);
      if (lev < -180) lev = -180;
      // amount to remove, glided
      const tgt = clamp(lev - thr, 0, most);
      cut += (tgt - cut) * (tgt > cut ? cu : cd);
      if (cut < 1e-9) cut = 0; else if (cut > most) cut = most;
      cnt++;
      if ((cnt & 15) === 0) this.sh.set("hs", freq, 0.707, -cut);
      const g = db(-cut);
      for (let k = 0; k < 2; k++) {
        const v = k ? x1 : x0;
        let y = split ? this.sh.one(v, k) : v * g;
        if (hear) y = v - y;
        if (!(y === y)) y = 0;
        X[k][i] = clamp(y, -3.9, 3.9);
      }
    }
    this.lev = lev; this.cut = cut; this.cnt = cnt; this.gr = cut;
  }
}
class SubFx {
  constructor(sr) {
    this.sr = sr;
    this.l1 = new Bq(sr); this.l2 = new Bq(sr);
    this.a1 = new Bq(sr); this.a2 = new Bq(sr);
    this.b1 = new Bq(sr); this.b2 = new Bq(sr);
    this.s = -1; this.env = 0; this.d1 = 1; this.d2 = 1;
  }
  run(L, R, n, p, e) {
    const sr = this.sr, one = p.one, two = p.two, track = p.track, tone = p.tone, drive = p.drive, dry = p.dry;
    this.l1.set("lp", track); this.l2.set("lp", track);
    this.a1.set("lp", tone); this.a2.set("lp", tone);
    this.b1.set("lp", tone * 0.6); this.b2.set("lp", tone * 0.6);
    const cUp = coef(0.002, sr), cDn = coef(0.12, sr);
    const gDr = 1 + 3 * drive, nDr = 1 / (1 + 1.2 * drive);
    for (let i = 0; i < n; i++) {
      const xl = L[i], xr = R[i], m = (xl + xr) * 0.5;
      const listen = this.l2.one(this.l1.one(m, 0), 0);
      const av = Math.abs(listen);
      this.env += (av - this.env) * (av > this.env ? cUp : cDn);
      if (this.env < 1e-15) this.env = 0;
      const th = 0.02 * this.env + 1e-4;
      if (this.s < 0 && listen > th) {
        this.s = 1; this.d1 = -this.d1;
        if (this.d1 === 1) this.d2 = -this.d2;
      } else if (this.s > 0 && listen < -th) {
        this.s = -1;
      }
      const va = this.a2.one(this.a1.one(this.d1 * this.env, 0), 0);
      const vb = this.b2.one(this.b1.one(this.d2 * this.env, 0), 0);
      let y = 1.6 * (one * va + two * vb);
      y = Math.tanh(y * gDr) * nDr;
      if (Math.abs(y) < 1e-15) y = 0;
      let ol = clamp(xl * dry + y, -3.999, 3.999);
      let or = clamp(xr * dry + y, -3.999, 3.999);
      if (Math.abs(ol) < 1e-15) ol = 0;
      if (Math.abs(or) < 1e-15) or = 0;
      L[i] = ol; R[i] = or;
    }
  }
}
class ExciteFx {
  constructor(sr) {
    this.sr = sr;
    this.hp = new Bq(sr).set("hp", 3500, 0.707);
    this.hp2e = new Bq(sr).set("hp", 3500, 0.707);
    this.hp2o = new Bq(sr).set("hp", 3500, 0.707);
    this.low = new Bq(sr).set("ls", 90, 0.707, 1.2);
    this.air = new Bq(sr).set("hs", 12000, 0.707, 1.6);
    this.env = [0, 0];
    this.mean = [0, 0];
    this.ma = 1 - Math.exp(-1 / (0.03 * sr));
    this.att = 1 - Math.exp(-1 / (0.002 * sr));
    this.rel = 1 - Math.exp(-1 / (0.08 * sr));
  }
  run(L, R, n, p, e) {
    const sr = this.sr, f = clamp(p.freq, 20, sr * 0.45), amount = p.amount, odd = p.odd, low = p.low, air = p.air;
    this.hp.set("hp", f, 0.707);
    this.hp2e.set("hp", f, 0.707);
    this.hp2o.set("hp", f, 0.707);
    this.low.set("ls", 90, 0.707, 6 * low);
    this.air.set("hs", Math.min(12000, sr * 0.45), 0.707, 8 * air);
    const ma = this.ma, att = this.att, rel = this.rel, env = this.env, mean = this.mean;
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 2; k++) {
        const buf = k ? R : L, x = buf[i], h = this.hp.one(x, k), a = Math.abs(h);
        let ev = env[k];
        ev += (a - ev) * (a > ev ? att : rel);
        if (ev < 1e-15) ev = 0;
        env[k] = ev;
        const hh = h * h, d = ev + 0.05, eTerm = (hh - mean[k]) * (3 / d), oTerm = Math.tanh(4 * h / d) * ev - h;
        let m = mean[k];
        m += (hh - m) * ma;
        if (m < 1e-15) m = 0;
        mean[k] = m;
        const e2 = this.hp2e.one(eTerm, k), o2 = this.hp2o.one(oTerm, k), add = amount * 1.2 * ((1 - odd) * e2 * ev + odd * o2);
        let y = this.low.one(x + add, k);
        y = this.air.one(y, k);
        if (!Number.isFinite(y)) y = 0;
        if (y > 3.9) y = 3.9; else if (y < -3.9) y = -3.9;
        if (Math.abs(y) < 1e-15) y = 0;
        buf[i] = y;
      }
    }
  }
}
class FoldFx {
  constructor(sr) {
    this.sr = sr;
    this.ph = 0;
    this.env = [0, 0];
    this.pu = [0, 0];
    this.dcI = [0, 0];
    this.dcO = [0, 0];
    this.bq = new Bq(sr);
    this.same = [new Same(sr), new Same(sr)];
    this.att = 1 - Math.exp(-1 / (0.005 * sr));
    this.rel = 1 - Math.exp(-1 / (0.12 * sr));
  }
  run(L, R, n, p, e) {
    const sr = this.sr;
    const fold = p.fold, bias = p.bias, lfo = p.lfo, rate = p.rate, sync = p.sync | 0, env = p.env, tone = p.tone;
    const beats = DIV[sync] || 0;
    const inc = beats ? e.bpm / 60 / beats / sr : rate / sr;
    if (beats && e.beat !== null) this.ph = (((e.beat / beats) % 1) + 1) % 1;
    this.bq.set("lp", tone);
    for (let i = 0; i < n; i++) {
      this.ph = (this.ph + inc) % 1;
      if (this.ph < 0) this.ph += 1;
      const sw = lfo * 0.5 * Math.sin(TAU * this.ph);
      for (let c = 0; c < 2; c++) {
        const arr = c ? R : L;
        const x = arr[i];
        const a = x < 0 ? -x : x;
        let en = this.env[c];
        en += (a - en) * (a > en ? this.att : this.rel);
        if (en < 1e-15) en = 0;
        this.env[c] = en;
        const lev = clamp(2 * en, 0, 1);
        const k = 1 + 9 * clamp(fold + sw + env * lev, 0, 1);
        let u = x * k * 1.2 + bias * 0.8;
        if (Math.abs(u) < 1e-15) u = 0;
        const mid = 0.5 * (this.pu[c] + u);
        let y = 0.5 * (Math.sin(mid * Math.PI / 2) + Math.sin(u * Math.PI / 2));
        if (Math.abs(y) < 1e-15) y = 0;
        this.pu[c] = u;
        let dc = y - this.dcI[c] + 0.995 * this.dcO[c];
        this.dcI[c] = y;
        if (Math.abs(this.dcI[c]) < 1e-15) this.dcI[c] = 0;
        if (Math.abs(dc) < 1e-15) dc = 0;
        this.dcO[c] = dc;
        let z = this.bq.one(dc, c);
        if (Math.abs(z) < 1e-15) z = 0;
        const g = this.same[c].gain(x, z);
        let o = z * g;
        if (Math.abs(o) < 1e-15) o = 0;
        arr[i] = o;
      }
    }
  }
}
class CombFx {
  constructor(sr) {
    this.sr = sr;
    this.chords = [[0], [0, 7, 12], [0, 3, 7, 12], [0, 4, 7, 12], [0, 5, 10, 12], [0, 12, 24, 36]];
    this.ln = [[], []];
    for (let k = 0; k < 2; k++) for (let j = 0; j < 4; j++) this.ln[k][j] = new Line(sr / 20);
    this.lp = [[0, 0, 0, 0], [0, 0, 0, 0]];
    this.hp = new Bq(sr).set("hp", 40);
    this.same = [new Same(sr), new Same(sr)];
    this.g = [1, 1];
    this.env = [0, 0];
    this.ec = coef(0.005, sr);
  }
  run(L, R, n, p, e) {
    const { sr } = this, X = [L, R];
    const note = clamp(p.note, 24, 72);
    const chord = this.chords[clamp(p.chord | 0, 0, this.chords.length - 1)];
    const m = chord.length;
    const decay = clamp(p.decay, 0.05, 8);
    const damp = clamp(p.damp, 0, 1);
    const spread = clamp(p.spread, 0, 1);
    const dry = clamp(p.dry, 0, 1);
    const alpha = 1 - 0.9 * damp;
    const maxD = sr / 20 - 2;
    const D = [[0, 0, 0, 0], [0, 0, 0, 0]], G = [[0, 0, 0, 0], [0, 0, 0, 0]];
    for (let k = 0; k < 2; k++) {
      const det = k ? Math.pow(2, 3 * spread / 1200) : 1;
      for (let j = 0; j < m; j++) {
        const freq = 440 * Math.pow(2, (note + chord[j] - 69) / 12) * det;
        let d = sr / freq - 0.5;
        d = clamp(d, 1, maxD);
        D[k][j] = d;
        G[k][j] = Math.min(0.9995, Math.pow(10, -3 * d / (sr * decay)));
      }
    }
    const weak = 1 - 0.75 * spread;
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 2; k++) {
        const arr = X[k], x = arr[i];
        this.env[k] += (Math.abs(x) - this.env[k]) * this.ec;
        const xh = this.hp.one(x, k);
        let sum = 0;
        for (let j = 0; j < 4; j++) {
          const line = this.ln[k][j];
          if (j < m) {
            const y = line.tap(D[k][j]);
            let z = this.lp[k][j] + (y - this.lp[k][j]) * alpha;
            if (Math.abs(z) < 1e-15) z = 0;
            this.lp[k][j] = z;
            line.push(xh * 0.25 + G[k][j] * z);
            const pan = (j & 1) === 0 ? (k === 0 ? 1 : weak) : (k === 1 ? 1 : weak);
            sum += y * pan;
          } else {
            line.push(0);
            this.lp[k][j] = 0;
          }
        }
        if (this.env[k] > 0.003) {
          const gg = this.same[k].gain(x, sum);
          if (isFinite(gg)) this.g[k] = clamp(gg, 0, 6);
        }
        let y = x * dry + sum * this.g[k];
        if (Math.abs(y) < 1e-15) y = 0;
        if (y > 3.9) y = 3.9; else if (y < -3.9) y = -3.9;
        arr[i] = y;
      }
    }
  }
}
class VinylFx {
  constructor(sr) {
    this.sr = sr;
    this.dL = new Line(sr * 0.05);
    this.dR = new Line(sr * 0.05);
    this.maxD = sr * 0.05 - 1;
    this.ph1 = 0;
    this.ph2 = 0;
    this.hp = new Bq(sr).set("hp", 20, 0.707);
    this.lp = new Bq(sr).set("lp", Math.min(18000, sr * 0.45), 0.707);
    this.clBq = new Bq(sr).set("hp", Math.min(1200, sr * 0.45), 0.707);
    this.hissBq = new Bq(sr).set("lp", Math.min(7000, sr * 0.45), 0.707);
    this.nHissL = new Noise(101);
    this.nHissR = new Noise(202);
    this.nCrack = new Noise(303);
    this.env = 0;
    this.envC = coef(0.12, sr);
    this.clL = 0;
    this.clR = 0;
    this.clD = 0;
  }
  run(L, R, n, p, e) {
    const sr = this.sr;
    const crackle = clamp(p.crackle != null ? p.crackle : 0.3, 0, 1);
    const hiss = clamp(p.hiss != null ? p.hiss : 0.15, 0, 1);
    const wow = clamp(p.wow != null ? p.wow : 0.25, 0, 1);
    const age = clamp(p.age != null ? p.age : 0.4, 0, 1);
    const mono = clamp(p.mono != null ? p.mono : 0.3, 0, 1);
    const dust = clamp(p.dust != null ? p.dust : 0.2, 0, 1);
    const hpF = 20 * Math.pow(2, 4.5 * age);
    const lpF = 18000 * Math.pow(2, -2.6 * age);
    this.hp.set("hp", Math.min(hpF, sr * 0.45), 0.707);
    this.lp.set("lp", Math.min(lpF, sr * 0.45), 0.707);
    const inc1 = 0.55 / sr;
    const inc2 = 6.1 / sr;
    const prob = (2 + 26 * crackle) / sr;
    const dg = 1 + 4 * dust;
    const dd = 1 + 2 * dust;
    for (let i = 0; i < n; i++) {
      const L0 = L[i], R0 = R[i];
      const inMax = Math.max(Math.abs(L0), Math.abs(R0));
      this.env += this.envC * (Math.min(1, inMax) - this.env);
      if (this.env < 1e-15) this.env = 0;
      const d = sr * 0.012 + sr * 0.006 * wow * Math.sin(TAU * this.ph1) + sr * 0.0006 * wow * Math.sin(TAU * this.ph2);
      const del = Math.max(1, Math.min(this.maxD, d));
      this.dL.push(L0);
      this.dR.push(R0);
      let l = this.dL.tap(del);
      let r = this.dR.tap(del);
      this.ph1 += inc1; if (this.ph1 >= 1) this.ph1 -= 1;
      this.ph2 += inc2; if (this.ph2 >= 1) this.ph2 -= 1;
      l = this.lp.one(this.hp.one(l, 0), 0);
      r = this.lp.one(this.hp.one(r, 1), 1);
      const mid = (l + r) * 0.5;
      const side = (l - r) * 0.5 * (1 - mono);
      l = mid + side;
      r = mid - side;
      l = Math.tanh(l * dg) / dd;
      r = Math.tanh(r * dg) / dd;
      const hAmp = 0.012 * hiss * (0.35 + 0.65 * this.env);
      if (hAmp !== 0) {
        l += this.hissBq.one(this.nHissL.next(), 0) * hAmp;
        r += this.hissBq.one(this.nHissR.next(), 1) * hAmp;
      } else {
        this.hissBq.one(0, 0);
        this.hissBq.one(0, 1);
      }
      const u = 0.5 + 0.5 * this.nCrack.next();
      if (crackle > 0 && u < prob) {
        const u2 = 0.5 + 0.5 * this.nCrack.next();
        const amp = 0.05 + 0.3 * u2 * u2 * u2;
        const pan = 0.5 + 0.5 * this.nCrack.next();
        const panL = Math.sqrt(1 - pan);
        const panR = Math.sqrt(pan);
        const sec = 0.0003 + 0.0012 * (0.5 + 0.5 * this.nCrack.next());
        this.clL = amp * panL;
        this.clR = amp * panR;
        this.clD = 1 - coef(sec, sr);
      }
      const cL = this.clBq.one(this.clL, 0);
      const cR = this.clBq.one(this.clR, 1);
      l += cL * crackle;
      r += cR * crackle;
      this.clL *= this.clD;
      this.clR *= this.clD;
      if (Math.abs(this.clL) < 1e-15) this.clL = 0;
      if (Math.abs(this.clR) < 1e-15) this.clR = 0;
      l = clamp(l, -3.9, 3.9);
      r = clamp(r, -3.9, 3.9);
      if (Math.abs(l) < 1e-15) l = 0;
      if (Math.abs(r) < 1e-15) r = 0;
      L[i] = l;
      R[i] = r;
    }
  }
}
class TapsFx {
  constructor(sr) {
    this.sr = sr;
    this.dl = new Line(sr * 4.2);
    this.hp = new Bq(sr);
    this.lp = new Bq(sr);
    this.gl = coef(0.06, sr);
    this.tS = sr;
    this.fbTap = 0;
    this.PAT = [
      [[0.125, .8, -.6], [0.1875, .5, .6], [0.5, .9, .2], [0.625, .6, -.3]],
      [[0.25, .9, -1], [0.5, .8, 1], [0.75, .7, -1], [1, .6, 1]],
      [[1 / 3, .9, -.7], [2 / 3, .7, .7], [1, .5, 0]],
      [[0.25, .4, -1], [0.5, .6, -.3], [0.75, .8, .3], [1, 1, 1]],
      [[0.0625, .7, .5], [0.1875, .6, -.8], [0.3125, .55, .9], [0.4375, .5, -.4], [0.6875, .45, .7], [0.9375, .4, -.9]],
      [[0.375, .9, -.5], [0.75, .7, .5]]
    ];
  }
  run(L, R, n, p, e) {
    const pat = this.PAT[clamp(p.pattern | 0, 0, this.PAT.length - 1)];
    const fb = clamp(p.fb, 0, 0.9);
    const spread = clamp(p.spread, 0, 1);
    const beats = DIV[p.sync | 0] || 0;
    const bpm = e && e.bpm > 0 ? e.bpm : 0;
    const time = p.time;
    const tsec = Math.min(4, beats && bpm ? beats * 60 / bpm : time);
    const target = Math.max(1, tsec * this.sr);
    this.hp.set("hp", p.low);
    this.lp.set("lp", p.tone);
    for (let i = 0; i < n; i++) {
      this.tS += (target - this.tS) * this.gl;
      if (this.tS < 1) this.tS = 1;
      const T = this.tS;
      const base = 0.5 * (L[i] + R[i]);
      let x = base + Math.tanh(fb * this.fbTap) * 0.9;
      x = this.lp.one(this.hp.one(x, 0), 0);
      if (!(x === x) || Math.abs(x) < 1e-15) x = 0;
      this.dl.push(x);
      let wl = 0, wr = 0;
      for (let j = 0; j < pat.length; j++) {
        const q = pat[j];
        const d = Math.max(1, q[0] * T);
        const tap = this.dl.tap(d);
        const g = q[1] * 1.2;
        wl += tap * g * Math.sqrt((1 - q[2] * spread) * 0.5);
        wr += tap * g * Math.sqrt((1 + q[2] * spread) * 0.5);
      }
      this.fbTap = this.dl.tap(Math.max(1, T - 1));
      if (!(wl === wl) || Math.abs(wl) < 1e-15) wl = 0;
      if (!(wr === wr) || Math.abs(wr) < 1e-15) wr = 0;
      L[i] = clamp(wl, -3.9, 3.9);
      R[i] = clamp(wr, -3.9, 3.9);
    }
  }
}
class FreezeFx {
  constructor(sr) {
    this.sr = sr;
    const Ls = [2111, 2399, 2687, 2969, 3251, 3541, 3833, 4093];
    const Fs = [0.07, 0.11, 0.15, 0.19, 0.23, 0.29, 0.34, 0.4];
    this.base = new Float64Array(8);
    this.ph = new Float64Array(8);
    this.inc = new Float64Array(8);
    this.g = new Float64Array(8);
    this.y = new Float64Array(8); this.o = new Float64Array(8);
    this.line = [];
    for (let k = 0; k < 8; k++) {
      this.base[k] = Math.round(Ls[k] * sr / 44100); // whole samples: a held cloud loses nothing
      this.ph[k] = (k * 0.137) % 1;
      this.inc[k] = Fs[k] / sr;
      this.line.push(new Line(sr * 0.12));
    }
    this.hp = new Bq(sr);
    this.lp = new Bq(sr);
    const a1 = Math.max(1, Math.round(sr * 89 / 44100));
    const a2 = Math.max(1, Math.round(sr * 211 / 44100));
    this.a1 = a1; this.a2 = a2; this.ap = [new Ap(a1), new Ap(a2), new Ap(a1), new Ap(a2)];
    this.gate = 1;
  }
  run(L, R, n, p, e) {
    const sr = this.sr;
    const hold = p.hold > 0.5;
    const size = clamp(p.size, 0.5, 20);
    const smear = clamp(p.smear, 0, 1);
    const move = clamp(p.move, 0, 1);
    const width = clamp(p.width, 0, 1) * 2;
    const low = clamp(p.low, 20, 1500);
    const high = Math.min(clamp(p.high, 800, 18000), sr * 0.45);
    this.hp.set("hp", low);
    this.lp.set("lp", high);
    const g = this.g, y = this.y, o = this.o, base = this.base, ph = this.ph, inc = this.inc, line = this.line;
    if (hold) {
      for (let k = 0; k < 8; k++) g[k] = 1;
    } else {
      for (let k = 0; k < 8; k++) g[k] = Math.pow(10, -3 * base[k] / (sr * size));
    }
    const hp = this.hp, lp = this.lp;
    const moveAmp = hold ? 0 : move * 10; // held, the life comes from the outputs: a moving tap would eat the highs
    const maxD = sr * 0.12 - 1;
    const gateStep = 1 / (0.04 * sr);
    const gateTarget = hold ? 0 : 1;
    let gate = this.gate;
    const gS = 0.05 + 0.75 * smear;
    const ap = this.ap, a1 = this.a1, a2 = this.a2;
    for (let i = 0; i < n; i++) {
      if (gate < gateTarget) {
        gate += gateStep;
        if (gate > gateTarget) gate = gateTarget;
      } else if (gate > gateTarget) {
        gate -= gateStep;
        if (gate < gateTarget) gate = gateTarget;
      }
      let xl = L[i] * gate, xr = R[i] * gate;
      xl = hp.one(xl, 0);
      xr = hp.one(xr, 1);
      if (xl < 1e-15 && xl > -1e-15) xl = 0;
      if (xr < 1e-15 && xr > -1e-15) xr = 0;
      xl = ap[1].run(ap[0].run(xl, a1, gS), a2, gS); xr = ap[3].run(ap[2].run(xr, a1, gS), a2, gS);
      if (xl < 1e-15 && xl > -1e-15) xl = 0;
      if (xr < 1e-15 && xr > -1e-15) xr = 0;
      xl *= 0.35;
      xr *= 0.35;
      for (let k = 0; k < 8; k++) {
        let q = ph[k] + inc[k];
        if (q >= 1) q -= 1;
        ph[k] = q;
        let d = base[k] + moveAmp * Math.sin(TAU * q);
        if (d < 1) d = 1;
        else if (d > maxD) d = maxD;
        let yk = line[k].tap(d);
        if (yk < 1e-15 && yk > -1e-15) yk = 0;
        y[k] = yk; o[k] = yk * (1 + move * 0.5 * Math.sin(TAU * q));
      }
      let s = 0;
      for (let k = 0; k < 8; k++) s += g[k] * y[k];
      s *= 0.25;
      for (let k = 0; k < 8; k++) {
        const inK = (k & 1) ? xr : xl;
        let nv = inK + g[k] * y[k] - s;
        if (nv < 1e-15 && nv > -1e-15) nv = 0;
        line[k].push(nv);
      }
      let sumA = o[0] + o[2] + o[4] + o[6];
      let sumB = o[1] + o[3] + o[5] + o[7];
      sumA = lp.one(sumA, 0);
      sumB = lp.one(sumB, 1);
      const m = (sumA + sumB) * 0.5;
      const sd = (sumA - sumB) * 0.5 * width;
      let oL = (m + sd) * 0.5;
      let oR = (m - sd) * 0.5;
      if (oL < 1e-15 && oL > -1e-15) oL = 0;
      if (oR < 1e-15 && oR > -1e-15) oR = 0;
      if (oL > 3.9) oL = 3.9;
      else if (oL < -3.9) oL = -3.9;
      if (oR > 3.9) oR = 3.9;
      else if (oR < -3.9) oR = -3.9;
      L[i] = oL;
      R[i] = oR;
    }
    this.gate = gate;
  }
}
class GatedFx {
  constructor(sr) {
    this.sr = sr;
    this.hp = new Bq(sr);
    this.lp = new Bq(sr);
    this.lines = [new Line(sr * 1.1), new Line(sr * 1.1)];
    const findBuf = o => {
      for (const k in o) {
        const v = o[k];
        if (v && (ArrayBuffer.isView(v) || Array.isArray(v))) return v;
      }
      return null;
    };
    this.lb = [findBuf(this.lines[0]), findBuf(this.lines[1])];
    if (!this.lb[0]) this.lb[0] = new Float32Array(Math.ceil(sr * 1.1));
    if (!this.lb[1]) this.lb[1] = new Float32Array(Math.ceil(sr * 1.1));
    this.lw = 0;
    this.t = [new Float32Array(48), new Float32Array(48)];
    this.sign = [new Float32Array(48), new Float32Array(48)];
    const nz0 = new Noise(1234567), nz1 = new Noise(7654321);
    for (let k = 0; k < 2; k++) {
      const nz = k ? nz1 : nz0;
      for (let j = 0; j < 48; j++) this.t[k][j] = (nz.next() + 1) * 0.5;
      this.t[k].sort();
      for (let j = 0; j < 48; j++) this.sign[k][j] = nz.next() < 0 ? -1 : 1;
    }
    this.apBase = [113, 337, 551];
    this.apD = new Int32Array(3);
    this.apX = [[], []];
    this.apY = [[], []];
    this.apW = [[0, 0, 0], [0, 0, 0]];
    for (let k = 0; k < 2; k++) {
      for (let s = 0; s < 3; s++) {
        const m = Math.ceil(this.apBase[s] * 1.5) + 2;
        this.apX[k][s] = new Float32Array(m);
        this.apY[k][s] = new Float32Array(m);
      }
    }
    this.pos = [new Int32Array(48), new Int32Array(48)];
    this.wgt = [new Float32Array(48), new Float32Array(48)];
  }

  ap(k, x) {
    if (x < 1e-15 && x > -1e-15) x = 0;
    for (let s = 0; s < 3; s++) {
      const bx = this.apX[k][s], by = this.apY[k][s];
      const Lr = bx.length;
      let w = this.apW[k][s];
      const D = this.apD[s];
      let r = w - D;
      if (r < 0) r += Lr;
      const xD = bx[r], yD = by[r];
      let y = -0.6 * x + xD + 0.6 * yD;
      if (y < 1e-15 && y > -1e-15) y = 0;
      bx[w] = x;
      by[w] = y;
      w++;
      if (w >= Lr) w = 0;
      this.apW[k][s] = w;
      x = y;
    }
    return x;
  }

  run(L, R, n, p, e) {
    const sr = this.sr;
    const length = clamp(p.length, 0.05, 0.8);
    const shape = clamp(p.shape | 0, 0, 2);
    const size = clamp(p.size, 0, 1);
    const density = clamp(p.density, 0, 1);
    const low = clamp(p.low, 20, 1500);
    const high = clamp(p.high, 800, 18000);
    const pre = clamp(p.pre, 0, 0.15);
    const act = clamp(6 + Math.floor(42 * density), 6, 48);
    const fac = 0.4 + 1.1 * size;
    for (let s = 0; s < 3; s++) this.apD[s] = Math.max(1, Math.round(this.apBase[s] * fac));
    this.hp.set("hp", low, 0.707);
    this.lp.set("lp", high, 0.707);
    const roomS = length * sr * (0.35 + 0.65 * size);
    const preS = pre * sr;
    const len = this.lb[0].length;
    const w0 = this.lw;
    const norm = 1.5 / Math.sqrt(act);
    for (let k = 0; k < 2; k++) {
      const tk = this.t[k], sk = this.sign[k], pk = this.pos[k], wk = this.wgt[k];
      for (let j = 0; j < act; j++) {
        const idx = act > 1 ? Math.floor(j * 47 / (act - 1)) : 0;
        const t = tk[idx];
        let d = Math.round(preS + t * roomS);
        if (d < 0) d = 0;
        else if (d >= len) d = len - 1;
        let pos = w0 - d;
        if (pos < 0) pos += len;
        pk[j] = pos;
        const g = shape === 0 ? 1 : shape === 1 ? 0.25 + 0.75 * t : t * t;
        wk[j] = sk[idx] * g * norm;
      }
    }
    const lb0 = this.lb[0], lb1 = this.lb[1];
    for (let i = 0; i < n; i++) {
      let xL = L[i], xR = R[i];
      if (xL < 1e-15 && xL > -1e-15) xL = 0;
      if (xR < 1e-15 && xR > -1e-15) xR = 0;
      xL = this.hp.one(xL, 0);
      xR = this.hp.one(xR, 1);
      xL = this.ap(0, xL);
      xR = this.ap(1, xR);
      let w = w0 + i;
      if (w >= len) w %= len;
      lb0[w] = xL;
      lb1[w] = xR;
      let wetL = 0, wetR = 0;
      const posL = this.pos[0], wgtL = this.wgt[0];
      const posR = this.pos[1], wgtR = this.wgt[1];
      for (let j = 0; j < act; j++) {
        let q = posL[j] + i;
        if (q >= len) q %= len;
        wetL += wgtL[j] * (0.8 * lb0[q] + 0.2 * lb1[q]);
        let r = posR[j] + i;
        if (r >= len) r %= len;
        wetR += wgtR[j] * (0.8 * lb1[r] + 0.2 * lb0[r]);
      }
      wetL = this.lp.one(wetL, 0);
      wetR = this.lp.one(wetR, 1);
      if (wetL < 1e-15 && wetL > -1e-15) wetL = 0;
      if (wetR < 1e-15 && wetR > -1e-15) wetR = 0;
      wetL = clamp(wetL, -3.9, 3.9);
      wetR = clamp(wetR, -3.9, 3.9);
      L[i] = wetL;
      R[i] = wetR;
    }
    this.lw = (w0 + n) % len;
  }
}
class SeqfFx {
  constructor(sr) {
    this.sr = sr;
    this.PAT = [
      [0, .3, .7, 1, .7, .3, .1, .5],
      [0, .14, .29, .43, .57, .71, .86, 1],
      [1, .1, 1, .1, 1, .1, 1, .1],
      [1, .1, .2, .9, .1, .2, 1, .3],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [.1, .2, .3, .5, .7, .8, .9, 1],
      [1, .9, .8, .7, .5, .3, .2, .1],
      [1, .2, .6, .6, 1, .2, .6, .6]
    ];
    this.LEN = [0.125, 0.25, 1 / 3, 0.5, 1, 2];
    this.noise = new Noise(12345);
    this.ic1 = [0, 0];
    this.ic2 = [0, 0];
    this.X = [null, null];
    this.v = 0;
    this.pos = 0;
    this.step = -1;
    this.rv = .5;
    this.g = 0;
    this.a1 = 1;
    this.cnt = 0;
  }
  run(L, R, n, p, e) {
    const sr = this.sr;
    let sy = p.sync | 0;
    if (sy < 0 || sy > 5) sy = 3;
    const len = this.LEN[sy];
    const bpm = e && e.bpm > 0 ? e.bpm : 120;
    const pat = (p.pattern | 0) & 7;
    let mode = p.mode | 0;
    if (mode < 0 || mode > 2) mode = 0;
    const low = p.low > 0 ? p.low : 200;
    const high = p.high > 0 ? p.high : 7000;
    const k = 1 / (p.res > 0.1 ? p.res : 3);
    const kb = 1.4 * Math.pow(k, 0.7);
    let gl = p.glide;
    if (!(gl >= 0)) gl = 0.2;
    let c = coef(0.002 + gl * 0.5 * len * 60 / bpm, sr);
    if (!(c >= 0)) c = 0.01;
    if (c > 1) c = 1;
    const inc = bpm / 60 / sr;
    const gmax = sr * 0.45;
    const X = this.X;
    X[0] = L;
    X[1] = R;
    let pos = e && e.beat !== null && e.beat !== undefined ? e.beat : this.pos;
    let step = this.step, v = this.v, g = this.g, a1 = this.a1;
    let first = this.step < 0;
    for (let i = 0; i < n; i++) {
      const s = ((Math.floor(pos / len) % 8) + 8) % 8;
      if (s !== step) {
        step = s;
        if (pat === 4) this.rv = (this.noise.next() + 1) * 0.5;
      }
      const tgt = pat === 4 ? this.rv : this.PAT[pat][s];
      if (first) { v = tgt; first = false; } else v += (tgt - v) * c;
      if (!(v > 0)) v = 0;
      else if (v > 1) v = 1;
      if ((this.cnt++ & 7) === 0) {
        let fc = low * Math.pow(high / low, v);
        if (!(fc > 10)) fc = 10;
        if (fc > gmax) fc = gmax;
        g = Math.tan(Math.PI * fc / sr);
        a1 = 1 / (1 + g * (g + k));
      }
      for (let ch = 0; ch < 2; ch++) {
        const A = X[ch];
        const x = A[i];
        let ic1 = this.ic1[ch], ic2 = this.ic2[ch];
        const v1 = a1 * (ic1 + g * (x - ic2));
        const v2 = ic2 + g * v1;
        ic1 = 2 * v1 - ic1;
        ic2 = 2 * v2 - ic2;
        let y;
        if (mode === 0) y = v2;
        else if (mode === 1) y = kb * v1; // a narrow band is played louder
        else y = x - k * v1 - v2;
        if (!(y === y)) { y = 0; ic1 = 0; ic2 = 0; }
        if (y > 3.8) y = 3.8; else if (y < -3.8) y = -3.8;
        if (ic1 < 1e-15 && ic1 > -1e-15) ic1 = 0;
        if (ic2 < 1e-15 && ic2 > -1e-15) ic2 = 0;
        this.ic1[ch] = ic1;
        this.ic2[ch] = ic2;
        A[i] = y;
      }
      pos += inc;
    }
    this.pos = pos;
    this.step = step;
    this.v = v;
    this.g = g;
    this.a1 = a1;
  }
}
class DoubleFx {
  constructor(sr) {
    this.sr = sr;
    this.a = new Pitch(sr, 0.05);
    this.b = new Pitch(sr, 0.05);
    this.line = new Line(sr * 0.5);
    this.no = new Noise(12345);
    this.k = coef(0.6, sr);
    this.step = Math.max(1, Math.round(0.4 * sr));
    this.cnt = 0;
    this.cv = 0; this.dv = 0;
    this.tc = 0; this.td = 0;
    this.ready = false;
  }
  run(L, R, n, p, e) {
    const { sr, k, line, no, step } = this;
    const mode = p.double | 0;
    const cents = clamp(p.cents ?? 11, 0, 50);
    const dly = clamp(p.delay ?? 0.018, 0.001, 0.06);
    const lvl = clamp(p.level ?? 0.7, 0, 1);
    const wid = clamp(p.width ?? 1, -1, 1);
    const hum = clamp(p.human ?? 0.3, 0, 1);
    const dry = clamp(p.dry ?? 1, 0, 1);
    if (!this.ready) {
      this.ready = true;
      this.cv = cents; this.dv = dly;
      this.tc = cents; this.td = dly;
      this.cnt = 0;
    }
    const w1 = Math.sqrt((1 + wid) * 0.5);
    const w2 = Math.sqrt((1 - wid) * 0.5);
    for (let i = 0; i < n; i++) {
      if (--this.cnt <= 0) {
        const r1 = no.next(), r2 = no.next();
        this.tc = cents * (1 + 0.8 * hum * r1);
        this.td = dly * (1 + 0.35 * hum * r2);
        this.cnt = step;
      }
      this.cv += (this.tc - this.cv) * k;
      this.dv += (this.td - this.dv) * k;
      if (Math.abs(this.cv) < 1e-15) this.cv = 0;
      if (Math.abs(this.dv) < 1e-15) this.dv = 0;
      const xL = L[i], xR = R[i];
      line.push(0.5 * (xL + xR));
      const c = this.cv, d = this.dv;
      const ratioA = Math.pow(2, c / 1200);
      const ratioB = Math.pow(2, -c / 1200);
      const a = this.a.run(line, ratioA, d * sr);
      const b = this.b.run(line, ratioB, d * sr * 1.37);
      const dl = a * w1 + b * w2;
      const dr = a * w2 + b * w1;
      let yL = xL * dry + lvl * dl * 0.9;
      let yR = xR * dry + lvl * dr * 0.9;
      if (yL !== yL) yL = 0; else if (yL > 3.9) yL = 3.9; else if (yL < -3.9) yL = -3.9; else if (Math.abs(yL) < 1e-15) yL = 0;
      if (yR !== yR) yR = 0; else if (yR > 3.9) yR = 3.9; else if (yR < -3.9) yR = -3.9; else if (Math.abs(yR) < 1e-15) yR = 0;
      L[i] = yL; R[i] = yR;
    }
  }
}
class SheetFx {
  constructor(sr) {
    this.sr = sr;
    this.B = [
      [95, 1, 1.19, 1.43, 1.71, 2.06, 2.44, 2.91, 3.47, 4.13, 5.02, 6.1, 7.4],
      [180, 1, 2.756, 5.404, 8.933, 13.34, 18.64],
      [262, 0.5, 1, 1.2, 1.5, 2, 2.5, 2.67, 3, 4, 5.33, 6.67],
      [130, 1, 1.41, 2.09, 2.83, 3.64, 4.35, 5.87, 7.21, 9.1],
      [620, 1, 2.32, 4.25, 6.63, 9.38, 12.2],
      [70, 1, 1.9, 2.9, 4.1, 5.6, 7.4, 9.3, 11.4, 13.7, 16.2]
    ];
    const M = 12;
    this.M = M;
    this.act = new Uint8Array(M);
    this.b = new Float64Array(M);
    this.a1 = new Float64Array(M);
    this.a2 = new Float64Array(M);
    this.gl = new Float64Array(M);
    this.gr = new Float64Array(M);
    this.y1 = new Float64Array(M);
    this.y2 = new Float64Array(M);
    this.lb = -1;
    this.lt = this.ld = this.ls = NaN;
    this.same = [new Same(sr), new Same(sr)];
    this.gL = 1;
    this.gR = 1;
    this.sUp = coef(0.004, sr);
    this.sDn = coef(0.0004, sr);
    this.pm = 0;
    this.e1 = 0;
    this.e2 = 0;
  }
  num(v, d) { return typeof v === "number" && v === v ? v : d; }
  cfg(body, tune, decay, spread) {
    const sr = this.sr, row = this.B[body], base = row[0], k = Math.pow(2, tune / 12), lim = sr * 0.42, M = this.M;
    for (let j = 0; j < M; j++) {
      if (j + 1 >= row.length) { this.act[j] = 0; continue; }
      const ratio = row[j + 1], f = base * k * ratio;
      if (f > lim) { this.act[j] = 0; continue; }
      const t = decay / Math.pow(ratio, 0.35), r = Math.exp(-6.9 / (t * sr));
      this.act[j] = 1;
      this.a2[j] = r * r;
      this.a1[j] = 2 * r * Math.cos(TAU * f / sr);
      this.b[j] = 1.5 * (1 - r * r);
      // even modes lean left, odd lean right
      this.gl[j] = (j & 1) ? 1 - spread : 1;
      this.gr[j] = (j & 1) ? 1 : 1 - spread;
    }
  }
  run(L, R, n, p, e) {
    const body = clamp(this.num(p.body, 0) | 0, 0, 5), tune = clamp(this.num(p.tune, 0), -48, 48), decay = clamp(this.num(p.decay, 0.8), 0.005, 20), hard = clamp(this.num(p.hard, 0.5), 0, 1), spread = clamp(this.num(p.spread, 0.7), 0, 1), dry = clamp(this.num(p.dry, 0.5), 0, 1);
    if (body !== this.lb || tune !== this.lt || decay !== this.ld || spread !== this.ls) { this.cfg(body, tune, decay, spread); this.lb = body; this.lt = tune; this.ld = decay; this.ls = spread; }
    const M = this.M, act = this.act, b = this.b, a1 = this.a1, a2 = this.a2, gl = this.gl, gr = this.gr, y1 = this.y1, y2 = this.y2, sL = this.same[0], sR = this.same[1], sUp = this.sUp, sDn = this.sDn;
    const klev = 0.35 + 0.65 * hard, hk = 1.5 * hard;
    let pm = this.pm, e1 = this.e1, e2 = this.e2, gL = this.gL, gR = this.gR;
    for (let i = 0; i < n; i++) {
      const l = L[i], r = R[i], xm = 0.5 * (l + r), x = xm + hk * (xm - pm);
      pm = xm;
      const dx = x - e2;
      e2 = e1; e1 = x;
      let wl = 0, wr = 0, lev = 1;
      for (let j = 0; j < M; j++) {
        if (act[j]) {
          let y = b[j] * dx + a1[j] * y1[j] - a2[j] * y2[j];
          if (y < 1e-15 && y > -1e-15) y = 0;
          y2[j] = y1[j]; y1[j] = y;
          const ly = y * lev;
          wl += ly * gl[j]; wr += ly * gr[j];
        }
        lev *= klev;
      }
      // match wet to input, hold gain while input is silent
      if (l > 1e-6 || l < -1e-6) {
        let g = sL.gain(l, wl);
        g = g > 0 ? (g > 8 ? 8 : g) : 0;
        gL += (g - gL) * (g < gL ? sDn : sUp);
      }
      if (r > 1e-6 || r < -1e-6) {
        let g = sR.gain(r, wr);
        g = g > 0 ? (g > 8 ? 8 : g) : 0;
        gR += (g - gR) * (g < gR ? sDn : sUp);
      }
      let oL = wl * gL, oR = wr * gR;
      if (oL > 2.8) oL = 2.8; else if (oL < -2.8) oL = -2.8;
      if (oR > 2.8) oR = 2.8; else if (oR < -2.8) oR = -2.8;
      L[i] = l * dry + oL;
      R[i] = r * dry + oR;
    }
    this.pm = pm; this.e1 = e1; this.e2 = e2; this.gL = gL; this.gR = gR;
  }
}
class SpeakerFx {
  constructor(sr) {
    this.sr = sr;
    this.K = [[320,3300,1500,8],[230,5000,2100,7],[450,4200,1250,12],[500,2800,1800,9],[140,7000,900,5],[80,5200,2600,5]];
    this.hp1 = new Bq(sr); this.hp2 = new Bq(sr); this.pk = new Bq(sr); this.lp1 = new Bq(sr); this.lp2 = new Bq(sr);
    this.noise = [new Noise(13579), new Noise(24680)];
    this.brk = new Noise(97531);
    this.env = [0, 0];
    this.envC = coef(0.01, sr);
    this.same = [new Same(sr), new Same(sr)];
    this.breakGain = 1;
    this.breakTarget = 1;
    this.breakC = coef(0.003, sr);
    this.breakPeriod = sr * 0.06;
    this.breakTimer = this.breakPeriod;
  }
  run(L, R, n, p, e) {
    const sr = this.sr;
    const kind = clamp(p.kind | 0, 0, 5);
    const size = clamp(p.size, 0.5, 2);
    const drive = clamp(p.drive, 0, 1);
    const noiseAmt = clamp(p.noise, 0, 1);
    const breakAmt = clamp(p.break, 0, 1);
    const K = this.K[kind];
    const hpF = clamp(K[0] / size, 20, sr * 0.45);
    const lpF = clamp(K[1] / size, 20, sr * 0.45);
    const pkF = clamp(K[2] / size, 20, sr * 0.45);
    const pkG = K[3];
    this.hp1.set("hp", hpF, 0.707);
    this.hp2.set("hp", hpF, 0.707);
    this.pk.set("pk", pkF, 1, pkG);
    this.lp1.set("lp", lpF, 0.707);
    this.lp2.set("lp", lpF, 0.707);
    const d = 1 + 14 * drive * drive;
    const di = 1 / Math.pow(d, 0.6);
    const stereo = (kind === 4 || kind === 5);
    const hp1 = this.hp1, hp2 = this.hp2, pk = this.pk, lp1 = this.lp1, lp2 = this.lp2;
    const nz0 = this.noise[0], nz1 = this.noise[1];
    const same0 = this.same[0], same1 = this.same[1];
    const envC = this.envC, bC = this.breakC, period = this.breakPeriod;
    for (let i = 0; i < n; i++) {
      this.breakTimer -= 1;
      if (this.breakTimer <= 0) {
        this.breakTimer += period;
        const u = (this.brk.next() + 1) * 0.5;
        this.breakTarget = u < 0.35 * breakAmt ? 0.05 : 1;
      }
      this.breakGain += bC * (this.breakTarget - this.breakGain);
      if (Math.abs(this.breakGain) < 1e-15) this.breakGain = 0;
      if (!stereo) {
        const x = (L[i] + R[i]) * 0.5;
        let ev = this.env[0];
        ev += envC * (Math.abs(x) - ev);
        if (Math.abs(ev) < 1e-15) ev = 0;
        this.env[0] = ev;
        const nz = nz0.next() * 0.25 * noiseAmt * (ev + 0.002);
        let y = x + nz;
        y = hp1.one(y, 0);
        y = Math.tanh(y * d + 0.1) * di;
        y = hp2.one(y, 0);
        y = pk.one(y, 0);
        y = lp1.one(y, 0);
        y = lp2.one(y, 0);
        if (Math.abs(y) < 1e-15) y = 0;
        let g = same0.gain(x, y);
        if (!(g >= 0)) g = 0; else if (g > 8) g = 8;
        let out = y * g * this.breakGain;
        if (!(out === out)) out = 0;
        if (out > 3.9) out = 3.9; else if (out < -3.9) out = -3.9;
        if (Math.abs(out) < 1e-15) out = 0;
        L[i] = out; R[i] = out;
      } else {
        for (let k = 0; k < 2; k++) {
          const arr = k ? R : L;
          const x = arr[i];
          let ev = this.env[k];
          ev += envC * (Math.abs(x) - ev);
          if (Math.abs(ev) < 1e-15) ev = 0;
          this.env[k] = ev;
          const nz = (k ? nz1 : nz0).next() * 0.25 * noiseAmt * (ev + 0.002);
          let y = x + nz;
          y = hp1.one(y, k);
          y = Math.tanh(y * d + 0.1) * di;
          y = hp2.one(y, k);
          y = pk.one(y, k);
          y = lp1.one(y, k);
          y = lp2.one(y, k);
          if (Math.abs(y) < 1e-15) y = 0;
          let g = (k ? same1 : same0).gain(x, y);
          if (!(g >= 0)) g = 0; else if (g > 8) g = 8;
          let out = y * g * this.breakGain;
          if (!(out === out)) out = 0;
          if (out > 3.9) out = 3.9; else if (out < -3.9) out = -3.9;
          if (Math.abs(out) < 1e-15) out = 0;
          arr[i] = out;
        }
      }
    }
  }
}

const KINDS = { eq: Eq8, ladder: Ladder, width: Width, fet: Fet, opto: Opto, vca: Vca, limit: Limit, env: Enveloper, tube: Tube, tape: Tape, crush: Crush, knob: OneKnob, chorus: Chorus, phaser: Phaser, flanger: Flanger, beat: BeatCut, techo: TapeEcho, delay: Delay, plate: Plate, spring: Spring, room: Room, gate: GateFx, trem: TremFx, ring: RingFx, vowel: VowelFx, harmo: HarmoFx, rotary: RotaryFx, cloud: CloudFx, reverse: ReverseFx, shimmer: ShimmerFx, stutter: StutterFx, multi: MultiFx, deess: DeessFx, sub: SubFx, excite: ExciteFx, fold: FoldFx, comb: CombFx, vinyl: VinylFx, taps: TapsFx, freeze: FreezeFx, gated: GatedFx, seqf: SeqfFx, double: DoubleFx, sheet: SheetFx, speaker: SpeakerFx };
const N = 128, FINE = 16, SMOOTH = 0.03; // of the way at every short step: about 12 ms
class Slot {
  constructor(x, sr) { this.uid = x.uid; this.id = x.id; this.sr = sr; this.p = { ...x.p }; this.mix = x.on ? x.mix : 0; this.out = db(x.out); this.fx = null; this.tell(x); this.L = new Float32Array(N); this.R = new Float32Array(N); this.top = 0; this.end = 0; this.e = { bpm: 120, beat: null }; }
  tell(x) { this.x = x; }
  run(L, R, e) {
    const x = this.x, to = x.on ? x.mix : 0, was = this.mix; let m = was + (to - was) * 0.3; if (Math.abs(m - to) < 1e-4) m = to; this.mix = m;
    if (!x.on && was === 0) { this.fx = null; return; } // off: it costs nothing, and starts afresh
    if (!this.fx) this.fx = new KINDS[this.id](this.sr);
    const a = this.out, g = a + (db(x.out) - a) * 0.3; this.out = g;
    let top = 0; for (let i = 0; i < N; i++) { this.L[i] = L[i]; this.R[i] = R[i]; top = Math.max(top, Math.abs(L[i]), Math.abs(R[i])); } this.top = Math.max(top, this.top * 0.96);
    let moves = false; for (const k in x.p) if (this.p[k] !== x.p[k]) { if (x.steps.includes(k)) this.p[k] = x.p[k]; else moves = true; }
    if (!moves) this.fx.run(L, R, N, this.p, e);
    else for (let i = 0; i < N; i += FINE) { // a knob turns: short steps
      for (const k in x.p) { const v = x.p[k], c = this.p[k]; this.p[k] = Math.abs(v - c) < 1e-5 * Math.max(1, Math.abs(v)) ? v : c + (v - c) * SMOOTH; }
      this.e.bpm = e.bpm; this.e.beat = e.beat === null ? null : e.beat + (i / this.sr) * (e.bpm / 60); this.fx.run(L.subarray(i, i + FINE), R.subarray(i, i + FINE), FINE, this.p, this.e);
    }
    const dry = (v) => (x.send ? Math.min(1, 2 - 2 * v) : 1 - v), wet = (v) => (x.send ? Math.min(1, 2 * v) : v), d0 = dry(was), d1 = dry(m), w0 = wet(was) * a, w1 = wet(m) * g;
    let end = 0; for (let i = 0; i < N; i++) {
      const t = i / N, d = d0 + (d1 - d0) * t, w = w0 + (w1 - w0) * t; let l = L[i], r = R[i];
      if (!(Math.abs(l) < 32 && Math.abs(r) < 32)) { l = r = 0; this.fx = null; for (; i < N; i++) { L[i] = this.L[i]; R[i] = this.R[i]; } break; } // it ran away: the direct sound, then a new one
      L[i] = this.L[i] * d * (x.send ? g : 1) + l * w; R[i] = this.R[i] * d * (x.send ? g : 1) + r * w; end = Math.max(end, Math.abs(L[i]), Math.abs(R[i]));
    }
    this.end = Math.max(end, this.end * 0.96);
  }
}
class AvaFx extends AudioWorkletProcessor {
  constructor(o) {
    super(); const q = o.processorOptions; this.slots = []; this.clocks = []; this.now = { at: 0, beat: null, bpm: 120 }; this.watch = q.watch; this.alive = true; this.left = 0; this.duck = 1; this.next = null; this.n = 0; this.e = { bpm: 120, beat: null };
    this.put(q.list); for (const c of q.clocks) this.clocks.push(c);
    this.port.onmessage = ({ data: d }) => {
      if (d.bye) this.alive = false; if (d.clock) this.clocks.push(d.clock); if ("watch" in d) this.watch = d.watch;
      if (d.list) { if (d.list.map((x) => x.uid).join() === this.slots.map((s) => s.uid).join()) { this.next = null; d.list.forEach((x, i) => this.slots[i].tell(x)); } else this.next = d.list; this.left = 0; }
    };
  }
  put(list) { this.slots = list.filter((x) => KINDS[x.id]).map((x) => { const s = this.slots.find((y) => y.uid === x.uid); if (s) { s.tell(x); return s; } return new Slot(x, sampleRate); }); }
  process([input], [out]) {
    if (!this.alive) return false;
    const L = out[0], R = out[1] ?? out[0]; let top = 0;
    if (input.length) { L.set(input[0]); R.set(input[1] ?? input[0]); for (let i = 0; i < N; i += 4) top = Math.max(top, Math.abs(L[i]), Math.abs(R[i])); }
    if (top > 1e-6) this.left = 0; else if (this.left > sampleRate * 3) return true; // nothing comes in and nothing rings any more
    while (this.clocks.length && this.clocks[0].at <= currentTime + 1e-4) this.now = this.clocks.shift();
    this.e.bpm = this.now.bpm; this.e.beat = this.now.beat === null ? null : Math.max(0, this.now.beat + ((currentTime - this.now.at) * this.now.bpm) / 60);
    for (const s of this.slots) s.run(L, R, this.e);
    if (this.next || this.duck < 1) { // an effect comes, goes or moves: a short dip, never a click
      const a = this.duck, to = this.next ? Math.max(0, a - 0.34) : Math.min(1, a + 0.34); for (let i = 0; i < N; i++) { const g = a + ((to - a) * i) / N; L[i] *= g; R[i] *= g; }
      this.duck = to; if (this.next && to === 0) { this.put(this.next); this.next = null; }
    }
    if (top <= 1e-6) { let o = 0; for (let i = 0; i < N; i += 4) o = Math.max(o, Math.abs(L[i])); this.left = o > 1e-5 ? 0 : this.left + N; }
    if (this.watch && ++this.n % 12 === 0) this.port.postMessage(this.slots.map((s) => ({ uid: s.uid, gr: s.x.on && s.fx ? s.fx.gr || 0 : 0, in: s.top, out: s.x.on ? s.end : s.top })));
    return true;
  }
}
registerProcessor("ava-fx", AvaFx);
