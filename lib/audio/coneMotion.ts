export interface Cone {
  fast: number;
  slow: number;
  top: number;
}

export const newCone = (): Cone => ({ fast: 0, slow: 0, top: 0.05 });

export function peakOf(buf: Float32Array, from: number): number {
  let start = Math.floor(from);
  if (!Number.isFinite(start)) {
    start = start === Infinity ? buf.length : 0;
  } else if (start < 0) {
    start = 0;
  }

  let peak = 0;
  for (let i = start; i < buf.length; i++) {
    const v = Math.abs(buf[i]);
    if (v > peak) peak = v;
  }
  return peak;
}

export function moveCone(c: Cone, peak: number, dt: number): number {
  let p = peak;
  if (!Number.isFinite(p) || p < 0) p = 0;

  let d = dt;
  if (Number.isNaN(d)) d = 0;
  d = Math.min(0.1, Math.max(0, d));

  if (p > c.fast) {
    c.fast = p;
  } else {
    c.fast = p + (c.fast - p) * Math.exp(-d / 0.07);
  }

  const slowAlpha = 1 - Math.exp(-d / 0.5);
  c.slow += (c.fast - c.slow) * slowAlpha;

  const decayedTop = c.top * Math.exp(-d / 4);
  c.top = Math.max(0.05, c.fast, decayedTop);

  if (c.fast < 0.002) return 0;

  const out = (c.fast - 0.55 * c.slow) / (0.75 * c.top);
  return Math.min(1, Math.max(0, out));
}

interface LateItem {
  at: number;
  v: number[];
}

export class Late {
  private readonly items: LateItem[] = [];

  push(at: number, v: number[]): void {
    this.items.push({ at, v });
    if (this.items.length > 64) {
      this.items.splice(0, this.items.length - 64);
    }
  }

  read(at: number): number[] | null {
    let best: LateItem | null = null;
    for (const item of this.items) {
      if (item.at <= at) {
        if (best === null || item.at >= best.at) {
          best = item;
        }
      }
    }
    return best === null ? null : best.v;
  }
}

export function selfTest(): void {
  const dt = 1 / 60;
  const periodFrames = 30;
  const totalFrames = 360;

  const cone = newCone();
  const outs: number[] = [];

  for (let i = 0; i < totalFrames; i++) {
    const phase = (i % periodFrames) * dt;
    const peak = Math.exp(-phase * 14) * 0.6;
    outs.push(moveCone(cone, peak, dt));
  }

  for (let beat = 120; beat <= 330; beat += 30) {
    const a = outs[beat] ?? 0;
    const b = outs[beat + 1] ?? 0;
    const c = outs[beat + 2] ?? 0;
    if (!(a >= 0.8 || b >= 0.8 || c >= 0.8)) {
      throw new Error("Le cone n'atteint pas 0.8 apres un coup de grosse caisse");
    }

    const before = outs[beat - 1] ?? 0;
    if (before > 0.2) {
      throw new Error("Le cone reste trop sorti juste avant le coup suivant");
    }

    const beforeNext = outs[beat + 29] ?? 0;
    if (beforeNext > 0.2) {
      throw new Error("Le cone reste trop sorti avant le coup suivant");
    }
  }

  const silent = newCone();
  moveCone(silent, 0.6, dt);
  let reachedZero = false;
  for (let i = 0; i < 60; i++) {
    const out = moveCone(silent, 0, dt);
    if (out === 0) {
      reachedZero = true;
      break;
    }
  }
  if (!reachedZero) {
    throw new Error("Le silence ne ramene pas la sortie a 0 en moins d'une seconde");
  }

  const weakCone = newCone();
  const weak = 0.05 / 20;
  for (let i = 0; i < 120; i++) {
    const out = moveCone(weakCone, weak, dt);
    if (out > 0.1) {
      throw new Error("Un son faible bouge trop le cone");
    }
  }

  const late = new Late();
  late.push(1, [1]);
  late.push(2, [2]);

  if (late.read(0.5) !== null) {
    throw new Error("Late doit rendre null avant la premiere valeur");
  }

  const r1 = late.read(1.5);
  if (r1 === null || r1.length !== 1 || r1[0] !== 1) {
    throw new Error("Late ne rend pas la bonne valeur a 1.5");
  }

  const r2 = late.read(2);
  if (r2 === null || r2.length !== 1 || r2[0] !== 2) {
    throw new Error("Late ne rend pas la bonne valeur a 2");
  }
}
