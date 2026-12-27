import type { Role } from "./remixStyles";

export interface StemPower {
  hop: number;
  power: Record<string, number[]>;
}

export interface PrepScene {
  role: Role;
  db: number;
}

export const ROLE_DB: Record<Role, number> = {
  intro: -3,
  verse: 0,
  build: 0.5,
  drop: 1.5,
  break: -2.5,
  outro: -3.5
};

export function powerCurve(channels: Float32Array[], hopSamples: number): number[] {
  if (channels.length === 0) return [];
  if (!Number.isFinite(hopSamples)) return [];
  const h = Math.floor(hopSamples);
  if (h <= 0) return [];

  let minLen = Infinity;
  for (const ch of channels) {
    if (ch.length < minLen) minLen = ch.length;
  }
  if (minLen === Infinity || minLen === 0) return [];

  const numHops = Math.ceil(minLen / h);
  const result: number[] = [];

  for (let i = 0; i < numHops; i++) {
    const start = i * h;
    const end = Math.min(start + h, minLen);
    const len = end - start;
    if (len <= 0) break;

    let sumSquares = 0;
    for (const ch of channels) {
      let chSum = 0;
      for (let j = start; j < end; j++) {
        const v = ch[j];
        chSum += v * v;
      }
      sumSquares += chSum / len;
    }
    const meanSquare = sumSquares / channels.length;
    result.push(meanSquare);
  }

  return result;
}

export function scenePowerDb(
  sp: StemPower,
  sc: { start: number; end: number; levels: Record<string, number> }
): number {
  if (!Number.isFinite(sc.start) || !Number.isFinite(sc.end) || sc.end <= sc.start) {
    return -120;
  }

  const hop = sp.hop;
  if (!Number.isFinite(hop) || hop <= 0) {
    return -120;
  }

  let totalPower = 0;
  let hasOverlap = false;

  for (const stemName in sc.levels) {
    const level = sc.levels[stemName];
    const curve = sp.power[stemName];
    if (!curve || curve.length === 0) continue;

    const firstHop = Math.floor(sc.start / hop);
    const lastHop = Math.floor((sc.end - 1e-9) / hop);

    let stemWeightedSum = 0;
    let stemTotalWeight = 0;

    for (let i = firstHop; i <= lastHop; i++) {
      if (i < 0 || i >= curve.length) continue;

      const hopStart = i * hop;
      const hopEnd = (i + 1) * hop;
      const overlapStart = Math.max(sc.start, hopStart);
      const overlapEnd = Math.min(sc.end, hopEnd);
      const overlapLen = overlapEnd - overlapStart;

      if (overlapLen > 0) {
        stemWeightedSum += curve[i] * overlapLen;
        stemTotalWeight += overlapLen;
        hasOverlap = true;
      }
    }

    if (stemTotalWeight > 0) {
      const meanPower = stemWeightedSum / stemTotalWeight;
      totalPower += meanPower * level * level;
    }
  }

  if (!hasOverlap || totalPower <= 1e-12) {
    return -120;
  }

  return 10 * Math.log10(totalPower);
}

export function prepareTrims(plan: PrepScene[]): number[] {
  if (plan.length === 0) return [];

  const n = plan.length;
  const dbValues: number[] = [];
  for (let i = 0; i < n; i++) {
    let db = plan[i].db;
    if (Number.isNaN(db) || db === -Infinity) {
      db = -90;
    }
    if (db < -90) {
      db = -90;
    }
    dbValues.push(db);
  }

  const refCandidates: number[] = [];
  for (let i = 0; i < n; i++) {
    const role = plan[i].role;
    if (role === "verse" || role === "build" || role === "drop") {
      refCandidates.push(dbValues[i]);
    }
  }

  let ref: number;
  if (refCandidates.length > 0) {
    ref = median(refCandidates);
  } else {
    ref = median(dbValues);
  }

  const trims: number[] = [];
  for (let i = 0; i < n; i++) {
    const target = ref + ROLE_DB[plan[i].role];
    let trim = target - dbValues[i];
    trim = clamp(trim, -6, 4);
    trims.push(trim);
  }

  for (let i = 1; i < n; i++) {
    const prevTotal = dbValues[i - 1] + trims[i - 1];
    const total = dbValues[i] + trims[i];
    const limit = (plan[i - 1].role === "build" && plan[i].role === "drop") ? 5 : 3.5;

    if (Math.abs(total - prevTotal) > limit) {
      const sign = total > prevTotal ? 1 : -1;
      const desiredTotal = prevTotal + sign * limit;
      let newTrim = desiredTotal - dbValues[i];
      newTrim = clamp(newTrim, -6, 4);
      trims[i] = newTrim;
    }
  }

  return trims;
}

function median(arr: number[]): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[mid - 1] + sorted[mid]) / 2;
  }
  return sorted[mid];
}

function clamp(v: number, min: number, max: number): number {
  if (v < min) return min;
  if (v > max) return max;
  return v;
}

// How deep the song falls into a hole at the end of [a, b) seconds (at its start with head = true): the quietest 50 ms of the last half second over the mean 50 ms of the whole stretch, all stems together.
// About 1 or more for steady music, near 0 when the song stops just before its next section (a slice that ends there is heard as a dead stop when something else follows).
export function tailDepth(stems: Float32Array[], sr: number, a: number, b: number, head = false): number {
  const win = Math.max(1, Math.round(sr * 0.05));
  const i0 = Math.max(0, Math.round(a * sr));
  const i1 = Math.min(Math.max(...stems.map((s) => s.length), 0), Math.round(b * sr));
  if (i1 - i0 < win * 4) return 1;
  const power = (from: number): number => {
    let sum = 0;
    for (const s of stems) for (let i = from; i < from + win && i < s.length; i += 2) sum += s[i] * s[i];
    return sum;
  };
  let total = 0, count = 0;
  for (let from = i0; from + win <= i1; from += win) { total += power(from); count++; }
  const mean = total / Math.max(1, count);
  if (!(mean > 1e-12)) return 1;
  let lowest = Infinity;
  // the tail looks at the last half second, the head (a slice that opens on a hole, the silence before the song's own drop) at the first quarter second
  const lo = head ? i0 : Math.max(i0, i1 - Math.round(sr * 0.5)), hi = head ? Math.min(i1, i0 + Math.round(sr * 0.25)) : i1;
  for (let from = lo; from + win <= hi; from += win) lowest = Math.min(lowest, power(from));
  return Number.isFinite(lowest) ? Math.sqrt(lowest / mean) : 1;
}
