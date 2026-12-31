export interface Beat { bpm: number; beat: number }
export interface Mood {
  bass: number; mid: number; high: number; hit: number;
  beat: number; bar: number; bars: number; bpm: number;
  energy: number; calm: number; build: number; flow: number;
  drop: boolean; quiet: boolean;
}

function clamp01(x: number): number { return x < 0 ? 0 : x > 1 ? 1 : x; }
function modPos(x: number, m: number): number { const r = x % m; return r < 0 ? r + m : r; }
function smooth(cur: number, target: number, dt: number, attack: number, release: number): number {
  const tau = target > cur ? attack : release;
  const k = 1 - Math.exp(-dt / tau);
  return clamp01(cur + (target - cur) * k);
}

export class Sense {
  private lastNow: number | null = null;
  private maxBass = 0.12;
  private maxMid = 0.12;
  private maxHigh = 0.12;
  private bSm = 0;
  private mSm = 0;
  private hSm = 0;
  private hitVal = 0;
  private lastKick = -Infinity;
  private bassHist: { t: number; v: number }[] = [];
  private kickTimes: number[] = [];
  private energyVal = 0;
  private calmVal = 0.5;
  private buildVal = 0;
  private prevMissing = false;
  private flowVal = 0;
  private quietTime = 0;
  private freeBeat = 0;

  private bandMean(bins: Uint8Array, rate: number, lo: number, hi: number): number {
    const n = bins.length;
    if (n === 0 || rate <= 0) return 0;
    const hz = rate / 2 / n;
    let a = Math.ceil(lo / hz);
    let b = Math.floor(hi / hz);
    if (a < 0) a = 0;
    if (b >= n) b = n - 1;
    if (b < a) return 0;
    let s = 0;
    for (let i = a; i <= b; i++) s += bins[i];
    return s / ((b - a + 1) * 255);
  }

  feed(bins: Uint8Array, rate: number, b: Beat | null, now: number): Mood {
    let dt = this.lastNow === null ? 0 : now - this.lastNow;
    this.lastNow = now;
    if (!(dt > 0)) dt = 0;
    if (dt > 0.25) dt = 0.25;

    // beat position and bpm
    let bpm = 60;
    let beatPos = 0;
    if (b !== null) {
      bpm = Number.isFinite(b.bpm) && b.bpm > 0 ? b.bpm : 60;
      beatPos = Number.isFinite(b.beat) ? b.beat : 0;
      this.freeBeat = beatPos;
    } else {
      bpm = 60;
      this.freeBeat += dt;
      beatPos = this.freeBeat;
    }
    const beatFrac = modPos(beatPos, 1);
    const barFrac = modPos(beatPos, 4) / 4;
    const bars = Math.floor(beatPos / 4);

    // raw bands
    const rawBass = this.bandMean(bins, rate, 30, 150);
    const rawMid = this.bandMean(bins, rate, 300, 2500);
    const rawHigh = this.bandMean(bins, rate, 4000, 12000);

    // running maximum with 12 s fall and 0.12 floor
    const mx = Math.exp(-dt / 12);
    this.maxBass = Math.max(0.12, rawBass, this.maxBass * mx);
    this.maxMid = Math.max(0.12, rawMid, this.maxMid * mx);
    this.maxHigh = Math.max(0.12, rawHigh, this.maxHigh * mx);

    const nb = clamp01(rawBass / this.maxBass);
    const nm = clamp01(rawMid / this.maxMid);
    const nh = clamp01(rawHigh / this.maxHigh);
    this.bSm = smooth(this.bSm, nb, dt, 0.03, 0.22);
    this.mSm = smooth(this.mSm, nm, dt, 0.03, 0.22);
    this.hSm = smooth(this.hSm, nh, dt, 0.03, 0.22);

    // kick from bass growth over previous 0.25 s average
    let kick = false;
    if (this.bassHist.length > 0) {
      const cut = now - 0.25;
      while (this.bassHist.length > 0 && this.bassHist[0].t < cut) this.bassHist.shift();
      if (this.bassHist.length > 0) {
        let sum = 0;
        for (const s of this.bassHist) sum += s.v;
        const avg = sum / this.bassHist.length;
        if (rawBass - avg > 0.09 && now - this.lastKick >= 0.18) {
          kick = true;
          this.lastKick = now;
        }
      }
    }
    this.bassHist.push({ t: now, v: rawBass });
    if (this.bassHist.length > 128) this.bassHist.splice(0, this.bassHist.length - 128);

    if (kick) {
      this.hitVal = 1;
    } else {
      const tau = b !== null && bpm > 0 ? (60 / bpm * 0.35) : 0.2;
      this.hitVal *= Math.exp(-dt / (tau > 0 ? tau : 0.2));
    }
    this.hitVal = clamp01(this.hitVal);

    // kick rate over last 2 s
    if (kick) this.kickTimes.push(now);
    const kcut = now - 2;
    while (this.kickTimes.length > 0 && this.kickTimes[0] < kcut) this.kickTimes.shift();
    if (this.kickTimes.length > 256) this.kickTimes.splice(0, this.kickTimes.length - 256);
    const kps = this.kickTimes.length / 2;

    // energy
    const loud = clamp01(((rawBass + rawMid + rawHigh) / 3) / 0.45);
    const targetE = clamp01(0.45 * loud + 0.35 * clamp01(kps / 2.2) + 0.2 * clamp01(rawHigh));
    this.energyVal += (targetE - this.energyVal) * (1 - Math.exp(-dt / 6));
    this.energyVal = clamp01(this.energyVal);

    // calm
    const calmTarget = ((bpm < 100 || kps < 0.8) && this.energyVal < 0.5) ? 1 : 0;
    this.calmVal += (calmTarget - this.calmVal) * (1 - Math.exp(-dt / 5));
    this.calmVal = clamp01(this.calmVal);

    // build and drop
    const support = (rawMid + rawHigh) > 0.15;
    const missing = rawBass < 0.5 * this.maxBass;
    const building = missing && support;
    let drop = false;
    if (this.prevMissing && !missing && this.buildVal > 0.5) drop = true;
    if (building) this.buildVal = Math.min(1, this.buildVal + dt / 4);
    else this.buildVal = Math.max(0, this.buildVal - dt / 0.3);
    this.prevMissing = missing;

    // flow clock
    this.flowVal += dt * (0.25 + 0.75 * this.energyVal + 0.8 * this.hitVal * this.energyVal) * (1 - 0.55 * this.calmVal);

    // quiet after 2 s of all raw bands under 0.02
    if (rawBass < 0.02 && rawMid < 0.02 && rawHigh < 0.02) this.quietTime += dt;
    else this.quietTime = 0;
    const quiet = this.quietTime >= 2;

    return {
      bass: this.bSm, mid: this.mSm, high: this.hSm, hit: this.hitVal,
      beat: beatFrac, bar: barFrac, bars, bpm,
      energy: this.energyVal, calm: this.calmVal, build: this.buildVal,
      flow: this.flowVal, drop, quiet
    };
  }
}

function testFill(bins: Uint8Array, rate: number, lo: number, hi: number, v: number): void {
  const n = bins.length;
  if (n === 0 || rate <= 0) return;
  const hz = rate / 2 / n;
  let a = Math.ceil(lo / hz);
  let b = Math.floor(hi / hz);
  if (a < 0) a = 0;
  if (b >= n) b = n - 1;
  if (b < a) return;
  for (let i = a; i <= b; i++) bins[i] = v;
}

function testCheck(m: Mood): void {
  const keys = ["bass", "mid", "high", "hit", "beat", "bar", "energy", "calm", "build"] as const;
  for (const k of keys) {
    const v = m[k];
    if (!Number.isFinite(v) || v < 0 || v > 1) throw new Error("Mood." + k + " out of range: " + v);
  }
  if (!Number.isFinite(m.flow) || m.flow < 0) throw new Error("flow invalid: " + m.flow);
}

function testAssert(ok: boolean, msg: string): void {
  if (!ok) throw new Error(msg);
}

export function selfTest(): void {
  const rate = 44100;
  const n = 1024;
  const dt = 1 / 60;

  // 128 bpm kick
  {
    const s = new Sense();
    let hits = 0;
    let lastFlow = -1;
    let energy = 0;
    let calm = 0;
    for (let i = 0; i <= 1200; i++) {
      const t = i * dt;
      const bins = new Uint8Array(n);
      testFill(bins, rate, 300, 2500, 90);
      testFill(bins, rate, 4000, 12000, 80);
      const phase = modPos(t * 128 / 60, 1);
      const bassVal = phase < 0.1 * 128 / 60 ? 200 : 60;
      testFill(bins, rate, 30, 150, bassVal);
      const b: Beat = { bpm: 128, beat: t * 128 / 60 };
      const m = s.feed(bins, rate, b, t);
      testCheck(m);
      if (m.flow < lastFlow) throw new Error("flow went back");
      lastFlow = m.flow;
      if (m.hit === 1) hits++;
      energy = m.energy;
      calm = m.calm;
    }
    testAssert(hits >= 40 && hits <= 46, "kick hit count " + hits);
    testAssert(energy > 0.45, "kick energy " + energy);
    testAssert(calm < 0.35, "kick calm " + calm);
  }

  // 75 bpm pad
  {
    const s = new Sense();
    const bins = new Uint8Array(n);
    testFill(bins, rate, 30, 150, 40);
    testFill(bins, rate, 300, 2500, 60);
    testFill(bins, rate, 4000, 12000, 15);
    let lastFlow = -1;
    let calm = 0;
    for (let i = 0; i <= 1200; i++) {
      const t = i * dt;
      const b: Beat = { bpm: 75, beat: t * 75 / 60 };
      const m = s.feed(bins, rate, b, t);
      testCheck(m);
      if (m.flow < lastFlow) throw new Error("flow went back");
      lastFlow = m.flow;
      calm = m.calm;
    }
    testAssert(calm > 0.75, "pad calm " + calm);
  }

  // bass removed 6 s then back
  {
    const s = new Sense();
    let drops = 0;
    let sawBuild = false;
    let lastFlow = -1;
    for (let i = 0; i <= 600; i++) {
      const t = i * dt;
      const bins = new Uint8Array(n);
      testFill(bins, rate, 300, 2500, 90);
      testFill(bins, rate, 4000, 12000, 80);
      const bassVal = t < 2 ? 200 : (t < 8 ? 0 : 200);
      testFill(bins, rate, 30, 150, bassVal);
      const b: Beat = { bpm: 128, beat: t * 128 / 60 };
      const m = s.feed(bins, rate, b, t);
      testCheck(m);
      if (m.flow < lastFlow) throw new Error("flow went back");
      lastFlow = m.flow;
      if (m.build > 0.5) sawBuild = true;
      if (m.drop) drops++;
    }
    testAssert(sawBuild, "build did not rise");
    testAssert(drops === 1, "drop count " + drops);
  }

  // silence
  {
    const s = new Sense();
    const bins = new Uint8Array(n);
    let lastFlow = -1;
    let quiet = false;
    for (let i = 0; i <= 180; i++) {
      const t = i * dt;
      const m = s.feed(bins, rate, null, t);
      testCheck(m);
      if (m.flow < lastFlow) throw new Error("flow went back");
      lastFlow = m.flow;
      quiet = m.quiet;
    }
    testAssert(quiet, "not quiet after silence");
  }
}
