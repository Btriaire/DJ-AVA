export type Orbit = "cercle" | "huit" | "spirale" | "aleatoire";
export interface Spatial8DOpts {
  on: boolean;
  orbit: Orbit;
  turnsPerBar: number;
  width: number;
  height: number;
  mix: number;
  dir: 1 | -1;
  phase: number;
  room: number;
}

export const DEFAULT_8D: Spatial8DOpts = {
  on: false,
  orbit: "cercle",
  turnsPerBar: 0.5,
  width: 0.6,
  height: 0.3,
  mix: 1,
  dir: 1,
  phase: 0,
  room: 0.35,
};

export function orbitPosition(
  orbit: Orbit,
  turn: number,
  radius: number,
  height: number,
  seed = 1
): { x: number; y: number; z: number } {
  if (!Number.isFinite(turn) || !Number.isFinite(radius) || !Number.isFinite(height)) {
    return { x: 0, y: 0, z: 0 };
  }

  const a = 2 * Math.PI * turn;
  let x = 0;
  let y = 0;
  let z = 0;

  switch (orbit) {
    case "cercle":
      x = radius * Math.sin(a);
      z = -radius * Math.cos(a);
      y = height * Math.sin(2 * a);
      break;
    case "huit":
      x = radius * Math.sin(a);
      z = -radius * Math.sin(2 * a) * 0.6;
      y = height * Math.cos(a);
      break;
    case "spirale": {
      const r = radius * (0.675 + 0.325 * Math.sin(a * 0.5));
      x = r * Math.sin(a);
      z = -r * Math.cos(a);
      y = height * Math.sin(a * 0.5);
      break;
    }
    case "aleatoire":
      x = radius * (0.6 * Math.sin(a + seed) + 0.4 * Math.sin(2.3 * a + 2 * seed));
      z = -radius * (0.6 * Math.cos(1.3 * a + seed) + 0.4 * Math.cos(0.7 * a + 3 * seed));
      y = height * Math.sin(1.7 * a + seed);
      break;
  }

  if (!Number.isFinite(x)) x = 0;
  if (!Number.isFinite(y)) y = 0;
  if (!Number.isFinite(z)) z = 0;

  return { x, y, z };
}

export function equalPower(mix: number): { dry: number; wet: number } {
  const m = Math.max(0, Math.min(1, mix));
  const dry = Math.cos((m * Math.PI) / 2);
  const wet = Math.sin((m * Math.PI) / 2);
  return { dry, wet };
}

export function headShadowHz(z: number, radius: number): number {
  if (!Number.isFinite(radius) || radius <= 0) return 18000;
  if (!Number.isFinite(z)) return 18000;
  if (z <= -radius) return 18000;
  if (z >= radius) return 4500;
  const t = (z + radius) / (2 * radius);
  return 18000 * Math.pow(4500 / 18000, t);
}

export function roomSend(dist: number, maxDist: number, room: number): number {
  if (!Number.isFinite(maxDist) || maxDist <= 0) return 0;
  if (!Number.isFinite(dist)) return 0;
  const r = Math.max(0, Math.min(1, room));
  const d = Math.max(0, Math.min(1, dist / maxDist));
  return r * (0.25 + 0.75 * d) * 0.6;
}

export class Spatial8D {
  readonly input: GainNode;
  readonly output: GainNode;

  private ctx: BaseAudioContext;
  private getBpm: () => number;
  private getBeat: () => number | null;
  private seed: number;
  private _opts: Spatial8DOpts;
  private dryGain: GainNode;
  private wetGain: GainNode | null = null;
  private panner: PannerNode | null = null;
  private shadow: BiquadFilterNode | null = null;
  private roomGain: GainNode | null = null;
  private convolver: ConvolverNode | null = null;
  private irBuffer: AudioBuffer | null = null;
  private timer: number | null = null;
  private turn: number = 0;
  private lastTime: number = 0;
  private lastBeat: number | null = null;
  private turnOffset: number = 0;

  constructor(ctx: BaseAudioContext, getBpm: () => number, seed = 1, getBeat: () => number | null = () => null) {
    this.ctx = ctx;
    this.getBpm = getBpm;
    this.getBeat = getBeat;
    this.seed = seed;
    this._opts = { ...DEFAULT_8D };

    this.input = ctx.createGain();
    this.output = ctx.createGain();
    this.dryGain = ctx.createGain();

    this.input.connect(this.dryGain);
    this.dryGain.connect(this.output);
  }

  get opts(): Spatial8DOpts {
    return { ...this._opts };
  }
  // current orbit position (turn + phase), so the UI draws the dot where the sound really is
  get turnNow(): number {
    return this.turn + this._opts.phase;
  }

  set(p: Partial<Spatial8DOpts>): void {
    const wasOn = this._opts.on;
    const newOpts: Spatial8DOpts = {
      on: p.on ?? this._opts.on,
      orbit: p.orbit ?? this._opts.orbit,
      turnsPerBar: Math.max(0.125, Math.min(2, p.turnsPerBar ?? this._opts.turnsPerBar)),
      width: Math.max(0, Math.min(1, p.width ?? this._opts.width)),
      height: Math.max(0, Math.min(1, p.height ?? this._opts.height)),
      mix: Math.max(0, Math.min(1, p.mix ?? this._opts.mix)),
      dir: p.dir ?? this._opts.dir,
      phase: Math.max(0, Math.min(1, p.phase ?? this._opts.phase)),
      room: Math.max(0, Math.min(1, p.room ?? this._opts.room)),
    };

    if (this.lastBeat !== null) {
      const oldTurn = this.turn;
      const newTurn = (this.lastBeat / 4) * newOpts.turnsPerBar * newOpts.dir;
      this.turnOffset = oldTurn - newTurn;
    }

    this._opts = newOpts;

    if (newOpts.on && !wasOn) {
      this.build8DPath();
      this.startTimer();
    } else if (!newOpts.on && wasOn) {
      this.teardown8DPath();
    } else if (newOpts.on) {
      const { dry, wet } = equalPower(newOpts.mix);
      this.dryGain.gain.setTargetAtTime(dry, this.ctx.currentTime, 0.03);
      if (this.wetGain) {
        this.wetGain.gain.setTargetAtTime(wet, this.ctx.currentTime, 0.03);
      }
    }
  }

  dispose(): void {
    this.stopTimer();
    this.teardown8DPath();
    this.input.disconnect();
    this.dryGain.disconnect();
    this.output.disconnect();
  }

  private makeIR(): AudioBuffer {
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * 1.6);
    const buffer = this.ctx.createBuffer(2, length, sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-3 * (i / length));
      }
    }
    return buffer;
  }

  private build8DPath(): void {
    this.wetGain = this.ctx.createGain();
    this.panner = this.ctx.createPanner();
    this.shadow = this.ctx.createBiquadFilter();
    this.roomGain = this.ctx.createGain();
    this.convolver = this.ctx.createConvolver();

    this.panner.panningModel = "HRTF";
    this.panner.distanceModel = "inverse";
    this.panner.refDistance = 1;
    this.panner.rolloffFactor = 0.6;
    this.panner.coneInnerAngle = 360;

    this.shadow.type = "lowpass";
    this.shadow.Q.value = 0.5;
    this.shadow.frequency.value = 18000;

    if (!this.irBuffer) {
      this.irBuffer = this.makeIR();
    }
    this.convolver.buffer = this.irBuffer;
    this.roomGain.gain.value = 0;

    this.input.connect(this.panner);
    this.panner.connect(this.shadow);
    this.shadow.connect(this.wetGain);
    this.shadow.connect(this.roomGain);
    this.roomGain.connect(this.convolver);
    this.convolver.connect(this.wetGain);
    this.wetGain.connect(this.output);

    const { dry, wet } = equalPower(this._opts.mix);
    this.dryGain.gain.setTargetAtTime(dry, this.ctx.currentTime, 0.03);
    this.wetGain.gain.setTargetAtTime(wet, this.ctx.currentTime, 0.03);

    this.turn = 0;
    this.lastTime = performance.now();
  }

  private teardown8DPath(): void {
    const { dry, wet } = equalPower(0);
    this.dryGain.gain.setTargetAtTime(dry, this.ctx.currentTime, 0.03);

    const currentPanner = this.panner;
    const currentWetGain = this.wetGain;
    const currentShadow = this.shadow;
    const currentRoomGain = this.roomGain;
    const currentConvolver = this.convolver;

    if (currentWetGain) {
      currentWetGain.gain.setTargetAtTime(wet, this.ctx.currentTime, 0.03);
    }

    this.panner = null;
    this.wetGain = null;
    this.shadow = null;
    this.roomGain = null;
    this.convolver = null;

    setTimeout(() => {
      if (currentPanner) {
        currentPanner.disconnect();
      }
      if (currentWetGain) {
        currentWetGain.disconnect();
      }
      if (currentShadow) {
        currentShadow.disconnect();
      }
      if (currentRoomGain) {
        currentRoomGain.disconnect();
      }
      if (currentConvolver) {
        currentConvolver.disconnect();
      }
    }, 150);

    this.stopTimer();
  }

  private startTimer(): void {
    this.lastTime = performance.now();
    this.timer = window.setInterval(() => {
      const now = performance.now();
      const dt = (now - this.lastTime) / 1000;
      this.lastTime = now;

      const beat = this.getBeat();
      if (beat !== null && Number.isFinite(beat)) {
        this.lastBeat = beat;
        this.turn = (beat / 4) * this._opts.turnsPerBar * this._opts.dir + this.turnOffset;
      } else {
        this.lastBeat = null;
        const bpm = this.getBpm();
        const effectiveBpm = bpm > 0 ? bpm : 120;
        const deltaTurn = dt * (effectiveBpm / 240) * this._opts.turnsPerBar * this._opts.dir;
        this.turn += deltaTurn;
      }

      if (this.panner) {
        const radius = 0.6 + this._opts.width * 3.4;
        const height = this._opts.height * 1.5;
        const pos = orbitPosition(
          this._opts.orbit,
          this.turn + this._opts.phase,
          radius,
          height,
          this.seed
        );

        const t = this.ctx.currentTime + 0.035;
        this.panner.positionX.linearRampToValueAtTime(pos.x, t);
        this.panner.positionY.linearRampToValueAtTime(pos.y, t);
        this.panner.positionZ.linearRampToValueAtTime(pos.z, t);

        if (this.shadow) {
          this.shadow.frequency.linearRampToValueAtTime(headShadowHz(pos.z, radius), t);
        }

        if (this.roomGain) {
          const dist = Math.sqrt(pos.x * pos.x + pos.y * pos.y + pos.z * pos.z);
          const maxDist = 0.6 + 3.4 + 1.5;
          this.roomGain.gain.linearRampToValueAtTime(roomSend(dist, maxDist, this._opts.room), t);
        }
      }
    }, 30);
  }

  private stopTimer(): void {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }
}

export function spatial8dTest(): string[] {
  const failures: string[] = [];

  // cercle: distance in x/z plane equals radius
  const radius = 2.0;
  const turns = [0, 0.13, 0.5, 2.7];
  for (const t of turns) {
    const p = orbitPosition("cercle", t, radius, 0.5);
    const dist = Math.sqrt(p.x * p.x + p.z * p.z);
    if (Math.abs(dist - radius) > 1e-9) {
      failures.push(`cercle distance mismatch at turn ${t}: ${dist} != ${radius}`);
    }
  }

  // cercle turn 0 -> x 0, z -radius
  const p0 = orbitPosition("cercle", 0, radius, 0.5);
  if (Math.abs(p0.x) > 1e-9 || Math.abs(p0.z + radius) > 1e-9) {
    failures.push(`cercle turn 0 position wrong: x=${p0.x}, z=${p0.z}`);
  }

  // cercle turn 0.25 -> x = radius
  const p25 = orbitPosition("cercle", 0.25, radius, 0.5);
  if (Math.abs(p25.x - radius) > 1e-9) {
    failures.push(`cercle turn 0.25 x wrong: ${p25.x}`);
  }

  // huit passes through x = 0 at turn 0.5
  const p5 = orbitPosition("huit", 0.5, radius, 0.5);
  if (Math.abs(p5.x) > 1e-9) {
    failures.push(`huit turn 0.5 x not 0: ${p5.x}`);
  }

  // huit |z| <= 0.6*radius everywhere on 100 samples
  for (let i = 0; i < 100; i++) {
    const t = i / 100;
    const p = orbitPosition("huit", t, radius, 0.5);
    if (Math.abs(p.z) > 0.6 * radius + 1e-9) {
      failures.push(`huit z out of bounds at turn ${t}: ${p.z}`);
      break;
    }
  }

  // spirale radius in x/z plane stays within [0.35*radius, radius]
  for (let i = 0; i < 100; i++) {
    const t = i / 100;
    const p = orbitPosition("spirale", t, radius, 0.5);
    const dist = Math.sqrt(p.x * p.x + p.z * p.z);
    if (dist < 0.35 * radius - 1e-9 || dist > radius + 1e-9) {
      failures.push(`spirale radius out of bounds at turn ${t}: ${dist}`);
      break;
    }
  }

  // aleatoire never NaN and stays within 1.0001*radius on x
  for (let i = 0; i < 200; i++) {
    const t = i / 200;
    const p = orbitPosition("aleatoire", t, radius, 0.5, 1);
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z)) {
      failures.push(`aleatoire NaN at turn ${t}`);
      break;
    }
    if (Math.abs(p.x) > 1.0001 * radius) {
      failures.push(`aleatoire x out of bounds at turn ${t}: ${p.x}`);
      break;
    }
  }

  // orbitPosition with NaN turn gives finite values
  const pNaN = orbitPosition("cercle", NaN, radius, 0.5);
  if (!Number.isFinite(pNaN.x) || !Number.isFinite(pNaN.y) || !Number.isFinite(pNaN.z)) {
    failures.push("orbitPosition NaN turn not finite");
  }

  // equalPower checks
  const ep0 = equalPower(0);
  if (Math.abs(ep0.dry - 1) > 1e-9 || Math.abs(ep0.wet) > 1e-9) {
    failures.push(`equalPower(0) wrong: ${JSON.stringify(ep0)}`);
  }

  const ep1 = equalPower(1);
  if (Math.abs(ep1.wet - 1) > 1e-9 || Math.abs(ep1.dry) > 1e-9) {
    failures.push(`equalPower(1) wrong: ${JSON.stringify(ep1)}`);
  }

  const ep03 = equalPower(0.3);
  const sumSq = ep03.dry * ep03.dry + ep03.wet * ep03.wet;
  if (Math.abs(sumSq - 1) > 1e-9) {
    failures.push(`equalPower(0.3) dry^2 + wet^2 != 1: ${sumSq}`);
  }

  // DEFAULT_8D.on === false
  if (DEFAULT_8D.on !== false) {
    failures.push("DEFAULT_8D.on is not false");
  }

  // headShadowHz tests
  if (headShadowHz(-2, 2) !== 18000) {
    failures.push(`headShadowHz(-2,2) != 18000: ${headShadowHz(-2, 2)}`);
  }
  if (headShadowHz(2, 2) !== 4500) {
    failures.push(`headShadowHz(2,2) != 4500: ${headShadowHz(2, 2)}`);
  }
  const hz0 = headShadowHz(0, 2);
  if (hz0 < 8000 || hz0 > 9500) {
    failures.push(`headShadowHz(0,2) out of range: ${hz0}`);
  }
  let prevHz = Infinity;
  for (let z = -2; z <= 2; z += 0.5) {
    const hz = headShadowHz(z, 2);
    if (hz > prevHz + 1e-9) {
      failures.push(`headShadowHz not monotonic decreasing at z=${z}: ${hz} > ${prevHz}`);
      break;
    }
    prevHz = hz;
  }

  // roomSend tests
  if (roomSend(0, 5, 0) !== 0) {
    failures.push(`roomSend(0,5,0) != 0: ${roomSend(0, 5, 0)}`);
  }
  if (Math.abs(roomSend(5, 5, 1) - 0.6) > 1e-9) {
    failures.push(`roomSend(5,5,1) != 0.6: ${roomSend(5, 5, 1)}`);
  }
  if (Math.abs(roomSend(0, 5, 1) - 0.15) > 1e-9) {
    failures.push(`roomSend(0,5,1) != 0.15: ${roomSend(0, 5, 1)}`);
  }
  const rs0 = roomSend(0, 5, 1);
  const rs1 = roomSend(1, 5, 1);
  const rs2 = roomSend(2, 5, 1);
  const rs3 = roomSend(3, 5, 1);
  const rs4 = roomSend(4, 5, 1);
  const rs5 = roomSend(5, 5, 1);
  if (!(rs0 < rs1 && rs1 < rs2 && rs2 < rs3 && rs3 < rs4 && rs4 < rs5)) {
    failures.push(`roomSend does not grow with dist: ${rs0}, ${rs1}, ${rs2}, ${rs3}, ${rs4}, ${rs5}`);
  }

  return failures;
}
