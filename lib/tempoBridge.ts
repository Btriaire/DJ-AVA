// Tempo bridge helpers for DJ blends.

export interface Bridge { out: number; inn: number }

const isKnown = (n: number): boolean => n > 0 && Number.isFinite(n);
const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));

export function foldRatio(out: number, inn: number): number {
  if (!isKnown(out) || !isKnown(inn)) return 1;
  if (out === inn) return 1;
  const ratio = inn / out;
  const d1 = Math.abs(Math.log(ratio));
  const d2 = Math.abs(Math.log(ratio / 2));
  const dh = Math.abs(Math.log(ratio * 2));
  if (d1 <= d2 && d1 <= dh) return 1;
  if (d2 <= dh) return 2;
  return 0.5;
}

export function bridgeAt(bpmOut: number, bpmIn: number, k: number, startPct = 0): Bridge {
  if (!isKnown(bpmOut) || !isKnown(bpmIn)) return { out: startPct, inn: 0 };
  const heardOut = bpmOut * (1 + startPct / 100);
  if (!isKnown(heardOut)) return { out: startPct, inn: 0 };

  const r = foldRatio(heardOut, bpmIn);
  const kk = clamp(k, 0, 1);
  let s: number;
  if (kk <= 0.12) s = 0;
  else if (kk >= 0.88) s = 1;
  else {
    const x = (kk - 0.12) / 0.76;
    s = x * x * (3 - 2 * x);
  }

  const target = bpmIn / r;
  let T: number;
  if (s <= 0) T = heardOut;
  else if (s >= 1) T = target;
  else if (heardOut === target) T = heardOut;
  else T = Math.exp((1 - s) * Math.log(heardOut) + s * Math.log(target));

  const outPct = s <= 0 ? startPct : (T / bpmOut - 1) * 100;
  const innPct = s >= 1 ? 0 : (T * r / bpmIn - 1) * 100;
  return { out: outPct, inn: innPct };
}

export function gapPct(bpmOut: number, bpmIn: number): number {
  if (!isKnown(bpmOut) || !isKnown(bpmIn)) return 0;
  const r = foldRatio(bpmOut, bpmIn);
  return Math.abs((bpmIn / (bpmOut * r) - 1) * 100);
}

export function holdFor(gap: number): number {
  if (gap < 6) return 6;
  if (gap < 15) return 10;
  return 14;
}

export const bridged = (bpmOut: number, bpmIn: number): boolean => {
  if (!isKnown(bpmOut) || !isKnown(bpmIn)) return false;
  const g = gapPct(bpmOut, bpmIn);
  return g > 0.3 && g < 42;
};

export function selfTest(): void {
  const close = (a: number, b: number, eps = 1e-6): boolean => Math.abs(a - b) <= eps;
  const check = (cond: boolean, msg: string): void => { if (!cond) throw new Error(msg); };
  const outHeard = (bpmOut: number, b: Bridge): number => bpmOut * (1 + b.out / 100);
  const inHeard = (bpmIn: number, b: Bridge): number => bpmIn * (1 + b.inn / 100);

  const testBridge = (bpmOut: number, bpmIn: number, startPct: number): void => {
    const heard0 = bpmOut * (1 + startPct / 100);
    const r = foldRatio(heard0, bpmIn);

    const b0 = bridgeAt(bpmOut, bpmIn, 0, startPct);
    check(close(outHeard(bpmOut, b0), heard0), "k=0 out heard");
    check(close(inHeard(bpmIn, b0) / r, heard0), "k=0 inn folded");

    const b5 = bridgeAt(bpmOut, bpmIn, 0.5, startPct);
    check(close(outHeard(bpmOut, b5), inHeard(bpmIn, b5) / r), "k=0.5 equal folded");

    const b1 = bridgeAt(bpmOut, bpmIn, 1, startPct);
    check(b1.inn === 0, "k=1 inn exactly 0");
    check(close(outHeard(bpmOut, b1), bpmIn / r), "k=1 out target");
  };

  testBridge(100, 128, 3);
  testBridge(90, 125, 0);
  testBridge(70, 140, 0);
  testBridge(140, 70, 0);

  for (const k of [0, 0.25, 0.5, 0.75, 1]) {
    const a = bridgeAt(70, 140, k, 0);
    const b = bridgeAt(140, 70, k, 0);
    check(a.out === 0 && a.inn === 0, "70/140 needs nothing");
    check(b.out === 0 && b.inn === 0, "140/70 needs nothing");
  }

  const start = bridgeAt(100, 128, 0, 3);
  check(close(start.out, 3), "100->128 startPct at k=0");
  const end = bridgeAt(100, 128, 1, 3);
  check(end.inn === 0, "100->128 end inn 0");
  check(close(outHeard(100, end), 128 / foldRatio(103, 128)), "100->128 end out heard");

  let prev = bridgeAt(90, 125, 0, 0);
  for (let i = 1; i <= 400; i++) {
    const b = bridgeAt(90, 125, i / 400, 0);
    check(Math.abs(b.out - prev.out) <= 0.5, "90->125 out step");
    check(Math.abs(b.inn - prev.inn) <= 0.5, "90->125 inn step");
    check(b.out + 1e-9 >= prev.out, "90->125 out monotone");
    check(b.inn + 1e-9 >= prev.inn, "90->125 inn monotone");
    prev = b;
  }

  check(gapPct(70, 140) === 0, "gap folded zero");
  check(holdFor(5.9) === 6 && holdFor(6) === 10 && holdFor(15) === 14, "holdFor buckets");
  check(!bridged(70, 140) && bridged(100, 128), "bridged predicate");
}
