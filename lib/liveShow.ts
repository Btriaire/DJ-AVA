
import type { Launchable } from "./launchables";

export interface Reading {
  bpm: number;
  offset: number;
  duration: number;
  rests: { start: number; end: number }[];
  strips: Record<string, number[]>;
  launch: Launchable[];
}

export type MoveKind = "throw" | "drumcut" | "rise" | "nobass" | "acapella" | "strip" | "double";

export interface Move {
  id: string;
  kind: MoveKind;
  at: number;
  end: number;
  label: string;
  why: string;
}

export type Force = 1 | 2 | 3;

export const MOVE_FR: Record<MoveKind, string> = {
  throw: "Écho sur le dernier mot",
  drumcut: "Batterie coupée",
  rise: "Montée filtrée",
  nobass: "Basse retirée",
  acapella: "Voix seule",
  strip: "Dépouillé",
  double: "Synthé en renfort",
};

const EPS = 1e-9;

// Positive modulo helper.
const mod = (a: number, n: number): number => ((a % n) + n) % n;

export function planShow(r: Reading, cues: (number | null)[], force: Force): Move[] {
  if (!r || r.bpm <= 0 || !r.strips || Object.keys(r.strips).length === 0) return [];

  const bar = 240 / r.bpm;
  const beat = bar / 4;

  // Stem helpers using threshold definitions.
  const play = (stem: string, k: number): boolean => {
    const arr = r.strips[stem];
    if (!arr) return false;
    const v = arr[k];
    return typeof v === "number" && v > -14;
  };

  const silent = (stem: string, k: number): boolean => {
    const arr = r.strips[stem];
    if (!arr) return true;
    const v = arr[k];
    return typeof v !== "number" || v < -26;
  };

  const allPlay = (stem: string, start: number, count: number): boolean => {
    for (let i = 0; i < count; i++) if (!play(stem, start + i)) return false;
    return true;
  };

  const allSilent = (stem: string, start: number, count: number): boolean => {
    for (let i = 0; i < count; i++) if (!silent(stem, start + i)) return false;
    return true;
  };

  const totalBars = Math.max(0, Math.floor((r.duration - r.offset) / bar));
  const snapBar = (sec: number): number => Math.round((sec - r.offset) / bar);

  // Collect static peaks: Drop cue and launch impacts.
  const staticPeaks: { bar: number; pri: number }[] = [];
  const dropCue = cues.length > 1 ? cues[1] : null;
  if (typeof dropCue === "number") staticPeaks.push({ bar: snapBar(dropCue), pri: 0 });

  for (const l of r.launch) {
    if (l.kind === "impact") staticPeaks.push({ bar: snapBar(l.start), pri: 1 });
  }

  staticPeaks.sort((a, b) => a.bar - b.bar || a.pri - b.pri);

  const peaks: number[] = [];
  const tryAddPeak = (b: number): boolean => {
    for (const p of peaks) if (Math.abs(p - b) < 8) return false;
    peaks.push(b);
    return true;
  };

  for (const s of staticPeaks) tryAddPeak(s.bar);
  peaks.sort((a, b) => a - b);

  // Dynamic peaks: every 4 bars from first peak or 0.
  const anchor4 = peaks.length > 0 ? peaks[0] : 0;
  let first4 = anchor4;
  while (first4 < 0) first4 += 4;

  for (let k = first4; k <= totalBars; k += 4) {
    if (k < 0) continue;
    if (!(play("drums", k) && play("bass", k))) continue;

    let sil = 0;
    for (let d = 1; d <= 4; d++) {
      const j = k - d;
      if (silent("drums", j) || silent("bass", j)) sil++;
    }
    if (sil >= 2) tryAddPeak(k);
  }

  peaks.sort((a, b) => a - b);

  const sortie = cues.length > 3 ? cues[3] : null;
  const maxEnd = typeof sortie === "number" ? sortie : r.duration - 16 * bar;
  const minStart = r.offset + 8 * bar;

  const valid = (at: number, end: number): boolean =>
    at >= minStart - EPS && end <= maxEnd + EPS && end > at + EPS;

  const mk = (kind: MoveKind, startBar: number, endBar: number, why: string): Move => {
    const at = r.offset + startBar * bar;
    const end = r.offset + endBar * bar;
    return { id: `${kind}@${at.toFixed(2)}`, kind, at, end, label: MOVE_FR[kind], why };
  };

  const rises: Move[] = [];
  const nobass: Move[] = [];
  const acapellas: Move[] = [];
  const strips: Move[] = [];
  const drumcuts: Move[] = [];
  const doubles: Move[] = [];
  const throwCands: Move[] = [];

  // Rise: prep bars before each peak when drums play throughout.
  const riseBars = force === 1 ? 2 : force === 3 ? 8 : 4;
  for (const p of peaks) {
    const s = p - riseBars;
    if (allPlay("drums", s, riseBars)) {
      const m = mk("rise", s, p, "avant le drop");
      if (valid(m.at, m.end)) rises.push(m);
    }
  }

  // Nobass: 4 bars before peak when force >= 2 and no rise possible.
  if (force >= 2) {
    for (const p of peaks) {
      if (!allPlay("drums", p - 4, 4) && allPlay("bass", p - 4, 4)) {
        const m = mk("nobass", p - 4, p, "avant le drop");
        if (valid(m.at, m.end)) nobass.push(m);
      }
    }
  }

  // Acapella: vocal-only stretch on 8-bar grid anchored to first peak or 0.
  if (force >= 2) {
    const len = force === 3 ? 4 : 2;
    const anchor8 = peaks.length > 0 ? peaks[0] : 0;

    for (let s = 16; s <= totalBars; s++) {
      if (mod(s - anchor8, 8) !== 0) continue;
      if (!allPlay("vocals", s, len)) continue;

      let nearPeak = false;
      for (const p of peaks) {
        if (!(s + len <= p - 4 || s >= p + 4)) {
          nearPeak = true;
          break;
        }
      }
      if (nearPeak) continue;

      const m = mk("acapella", s, s + len, "le temps de respirer");
      if (valid(m.at, m.end)) acapellas.push(m);
    }
  }

  // Strip: drums and bass only, vocals silent, other plays. Force 3 only.
  if (force === 3) {
    for (let s = 0; s <= totalBars; s += 16) {
      const ok =
        allPlay("drums", s, 4) &&
        allPlay("bass", s, 4) &&
        allSilent("vocals", s, 4) &&
        allPlay("other", s, 4);
      if (!ok) continue;

      const m = mk("strip", s, s + 4, "au refrain");
      if (valid(m.at, m.end)) strips.push(m);
    }
  }

  // Double: synth pad doubles chords for 8 bars from each peak.
  if (force >= 2) {
    for (const p of peaks) {
      const m = mk("double", p, p + 8, "une nappe suit les accords");
      if (valid(m.at, m.end)) doubles.push(m);
    }
  }

  // Drumcut: last bar before each peak, or half bar at force 1.
  const cutBars = force === 1 ? 0.5 : 1;
  for (const p of peaks) {
    if (!play("drums", p - 1)) continue;
    const m = mk("drumcut", p - cutBars, p, "juste avant le drop");
    if (valid(m.at, m.end)) drumcuts.push(m);
  }

  // Throw: echo on long vocal rests, phrase-filtered by force.
  for (const rest of r.rests) {
    if (rest.end - rest.start < 2 * beat - EPS) continue;

    let phraseOk = true;
    if (force === 1 || force === 2) {
      const phraseBars = force === 1 ? 8 : 4;
      const phraseSec = phraseBars * bar;
      const pos = mod(rest.start - r.offset, phraseSec);
      if (pos < phraseSec * 0.75 - EPS) phraseOk = false;
    }
    if (!phraseOk) continue;

    const at = rest.start - 0.25;
    const end = rest.start + beat;
    if (!valid(at, end)) continue;

    throwCands.push({
      id: `throw@${at.toFixed(2)}`,
      kind: "throw",
      at,
      end,
      label: MOVE_FR.throw,
      why: "dans le silence qui suit",
    });
  }

  throwCands.sort((a, b) => a.at - b.at);
  const throws: Move[] = [];
  for (const m of throwCands) {
    const prev = throws.length > 0 ? throws[throws.length - 1] : null;
    if (!prev || m.at - prev.at >= 2 * bar - EPS) throws.push(m);
  }

  // Spacing selection. Preference: rise, nobass, acapella, strip.
  const gapSec = (force === 1 ? 16 : force === 2 ? 8 : 4) * bar;

  const overlap = (a: Move, b: Move): boolean =>
    a.at < b.end - EPS && a.end > b.at + EPS;

  const compatible = (a: Move, b: Move): boolean => {
    if (overlap(a, b)) return false;
    const gap = a.end <= b.at ? b.at - a.end : a.at - b.end;
    return gap >= gapSec - EPS;
  };

  const accepted: Move[] = [];
  const fits = (m: Move): boolean => accepted.every((a) => compatible(m, a));

  const groups: Move[][] = [rises, nobass, acapellas, strips];
  for (const g of groups) {
    g.sort((a, b) => a.at - b.at);
    for (const m of g) if (fits(m)) accepted.push(m);
  }

  // Drumcut allowed overlap only when nested at the end of an accepted rise.
  drumcuts.sort((a, b) => a.at - b.at);
  for (const c of drumcuts) {
    const containingRise = accepted.find(
      (a) => a.kind === "rise" && c.at >= a.at - EPS && c.end <= a.end + EPS
    );

    let ok = true;
    for (const a of accepted) {
      if (containingRise && a.id === containingRise.id) continue;
      if (!compatible(c, a)) {
        ok = false;
        break;
      }
    }
    if (ok) accepted.push(c);
  }

  // Double is spacing-exempt but must not overlap existing non-throw moves.
  doubles.sort((a, b) => a.at - b.at);
  for (const d of doubles) {
    let ok = true;
    for (const a of accepted) {
      if (overlap(d, a)) {
        ok = false;
        break;
      }
    }
    if (ok) accepted.push(d);
  }

  // Throw may overlap anything except drumcut and acapella.
  for (const th of throws) {
    let ok = true;
    for (const a of accepted) {
      if ((a.kind === "drumcut" || a.kind === "acapella") && overlap(th, a)) {
        ok = false;
        break;
      }
    }
    if (ok) accepted.push(th);
  }

  accepted.sort((a, b) => a.at - b.at || a.kind.localeCompare(b.kind));
  return accepted;
}

export function nextMove(
  l: readonly Move[],
  t: number,
  skip: ReadonlySet<string>
): Move | null {
  for (const m of l) {
    if (m.end > t && !skip.has(m.id)) return m;
  }
  return null;
}

export interface Stage {
  levels: Record<string, number>;
  filter: number;
  throw_: boolean;
  double: boolean;
}

export function levelsAt(
  l: readonly Move[],
  t: number,
  skip: ReadonlySet<string>
): Stage {
  const levels: Record<string, number> = {
    vocals: 1,
    drums: 1,
    bass: 1,
    other: 1,
  };
  let filter = 0;
  let throw_ = false;
  let double = false;

  for (const m of l) {
    if (m.at > t || t >= m.end || skip.has(m.id)) {
      continue;
    }

    switch (m.kind) {
      case "rise": {
        const span = m.end - m.at;
        const p = span > 0 ? (t - m.at) / span : 1;
        filter = Math.max(filter, 0.45 * p);
        levels["bass"] = (levels["bass"] ?? 1) * (1 - 0.65 * p);
        break;
      }
      case "drumcut":
        levels["drums"] = (levels["drums"] ?? 1) * 0;
        break;
      case "nobass":
        levels["bass"] = (levels["bass"] ?? 1) * 0;
        break;
      case "acapella":
        levels["drums"] = (levels["drums"] ?? 1) * 0.04;
        levels["bass"] = (levels["bass"] ?? 1) * 0;
        levels["other"] = (levels["other"] ?? 1) * 0.12;
        break;
      case "strip":
        levels["other"] = (levels["other"] ?? 1) * 0.1;
        break;
      case "throw":
        throw_ = true;
        break;
      case "double":
        double = true;
        break;
    }
  }

  return { levels, filter, throw_, double };
}

export type Side = "A" | "B";

export interface Heard {
  gain: number;
  vocals: boolean;
  bass: boolean;
}

export interface Owner {
  bass: Side;
  vocals: Side;
}

export function twoSongs(
  a: Heard,
  b: Heard,
  owner: Owner
): {
  A: { vocals: number; bass: number };
  B: { vocals: number; bass: number };
  owner: Owner;
} {
  const nextOwner: Owner = { bass: owner.bass, vocals: owner.vocals };
  const out: {
    A: { vocals: number; bass: number };
    B: { vocals: number; bass: number };
  } = {
    A: { vocals: 1, bass: 1 },
    B: { vocals: 1, bass: 1 },
  };

  const parts: readonly ("vocals" | "bass")[] = ["vocals", "bass"];

  for (const part of parts) {
    const aHas = a.gain > 0.05 && a[part];
    const bHas = b.gain > 0.05 && b[part];

    if (aHas && bHas) {
      const current = nextOwner[part];
      const ownerGain = current === "A" ? a.gain : b.gain;
      const otherGain = current === "A" ? b.gain : a.gain;
      const ownerSide: Side =
        otherGain - ownerGain > 0.12
          ? current === "A"
            ? "B"
            : "A"
          : current;
      nextOwner[part] = ownerSide;

      const otherSide: Side = ownerSide === "A" ? "B" : "A";

      if (part === "bass") {
        out[ownerSide].bass = 1;
        out[otherSide].bass = 0;
      } else {
        out[ownerSide].vocals = 1;
        out[otherSide].vocals = 0.08;
      }
    } else if (aHas || bHas) {
      const side: Side = aHas ? "A" : "B";
      nextOwner[part] = side;
      out.A[part] = 1;
      out.B[part] = 1;
    } else {
      out.A[part] = 1;
      out.B[part] = 1;
    }
  }

  return { A: out.A, B: out.B, owner: nextOwner };
}

export function selfTest(): string {
  const ok = (cond: boolean, msg: string): void => {
    if (!cond) {
      throw new Error(msg);
    }
  };

  const near = (x: number, y: number, tol: number = 1e-6): boolean =>
    Math.abs(x - y) <= tol;

  const nearInt = (x: number, tol: number = 1e-6): boolean =>
    Math.abs(x - Math.round(x)) <= tol;

  const bars = 96;
  const bpm = 120;
  const offset = 0.5;
  const barSeconds = (60 / bpm) * 4;
  const duration = offset + bars * barSeconds;

  const strips: Record<string, number[]> = {
    drums: Array.from({ length: bars }, (_: unknown, i: number) =>
      i >= 28 && i <= 31 ? -40 : 0
    ),
    bass: Array.from({ length: bars }, (_: unknown, i: number) =>
      i >= 28 && i <= 31 ? -40 : 0
    ),
    vocals: Array.from({ length: bars }, (_: unknown, i: number) =>
      (i >= 8 && i <= 23) || (i >= 40 && i <= 55) ? 0 : -40
    ),
    other: Array.from({ length: bars }, () => 0),
  };

  const rests: { start: number; end: number }[] = [
    {
      start: offset + 15.5 * barSeconds,
      end: offset + 15.5 * barSeconds + 1.5,
    },
    {
      start: offset + 24 * barSeconds,
      end: offset + 40 * barSeconds,
    },
    {
      start: offset + 47.5 * barSeconds,
      end: offset + 47.5 * barSeconds + 1.5,
    },
    {
      start: offset + 56 * barSeconds,
      end: duration,
    },
  ];

  const reading: Reading = {
    bpm,
    offset,
    duration,
    rests,
    strips,
    launch: [],
  };

  const cues: Array<number | null> = [null, 0.5 + 32 * 2, null, null];

  const m1 = planShow(reading, cues, 1);
  const m2 = planShow(reading, cues, 2);
  const m3 = planShow(reading, cues, 3);

  ok(m1.length <= m2.length, "force 1 must not exceed force 2");
  ok(m2.length <= m3.length, "force 2 must not exceed force 3");
  ok(m3.length > 3, "force 3 must produce more than 3 moves");

  const allMoves = [m1, m2, m3];

  for (const moves of allMoves) {
    for (let i = 1; i < moves.length; i += 1) {
      ok(moves[i - 1].at <= moves[i].at, "moves must be sorted by at");
    }

    for (const m of moves) {
      if (m.kind !== "throw") {
        ok(
          nearInt((m.at - offset) / 0.5),
          `move ${m.id} start not on a beat`
        );
        ok(
          nearInt((m.end - offset) / 0.5),
          `move ${m.id} end not on a beat`
        );
      }
    }
  }

  const specialKinds: ReadonlySet<MoveKind> = new Set<MoveKind>([
    "rise",
    "nobass",
    "acapella",
    "strip",
  ]);

  const checkSpacing = (moves: readonly Move[], barsApart: number): void => {
    const special = moves.filter((m) => specialKinds.has(m.kind));
    for (let i = 1; i < special.length; i += 1) {
      ok(
        special[i].at - special[i - 1].at >=
          barsApart * barSeconds - 1e-6,
        `special moves too close for force spacing ${barsApart}`
      );
    }
  };

  checkSpacing(m1, 16);
  checkSpacing(m2, 8);
  checkSpacing(m3, 4);

  const skipNone = new Set<string>();

  const maxEnd = (moves: readonly Move[]): number => {
    let e = 0;
    for (const m of moves) {
      if (m.end > e) {
        e = m.end;
      }
    }
    return e;
  };

  for (const moves of allMoves) {
    if (moves.length === 0) {
      continue;
    }

    const after = maxEnd(moves) + 1e-3;
    const st = levelsAt(moves, after, skipNone);

    ok(near(st.levels["vocals"] ?? 0, 1), "vocals must return to 1");
    ok(near(st.levels["drums"] ?? 0, 1), "drums must return to 1");
    ok(near(st.levels["bass"] ?? 0, 1), "bass must return to 1");
    ok(near(st.levels["other"] ?? 0, 1), "other must return to 1");
    ok(near(st.filter, 0), "filter must return to 0");
  }

  const acapella: Move = {
    id: "self-test-acapella",
    kind: "acapella",
    at: 10,
    end: 14,
    label: "self test acapella",
    why: "selfTest",
  };

  const mid = levelsAt([acapella], 12, skipNone);
  ok(near(mid.levels["bass"] ?? -1, 0), "acapella must mute bass");
  ok(near(mid.levels["vocals"] ?? -1, 1), "acapella must keep vocals");

  const skipped = levelsAt(
    [acapella],
    12,
    new Set<string>([acapella.id])
  );
  ok(near(skipped.levels["bass"] ?? -1, 1), "skipped move must not mute bass");
  ok(near(skipped.levels["vocals"] ?? -1, 1), "skipped move must keep vocals");
  ok(near(skipped.filter, 0), "skipped move must not change filter");

  const zero: Reading = { ...reading, bpm: 0 };
  const zeroMoves = planShow(zero, cues, 1);
  ok(zeroMoves.length === 0, "bpm 0 must produce no moves");

  const ownerA: Owner = { bass: "A", vocals: "A" };

  const r1 = twoSongs(
    { gain: 1, vocals: false, bass: true },
    { gain: 0.5, vocals: false, bass: true },
    ownerA
  );
  ok(near(r1.A.bass, 1), "twoSongs case 1: A bass must be 1");
  ok(near(r1.B.bass, 0), "twoSongs case 1: B bass must be 0");

  const r2 = twoSongs(
    { gain: 0.5, vocals: false, bass: true },
    { gain: 0.58, vocals: false, bass: true },
    ownerA
  );
  ok(r2.owner.bass === "A", "twoSongs case 2: owner must stay A");

  const r3 = twoSongs(
    { gain: 0.5, vocals: false, bass: true },
    { gain: 0.8, vocals: false, bass: true },
    ownerA
  );
  ok(r3.owner.bass === "B", "twoSongs case 3: owner must become B");
  ok(near(r3.A.bass, 0), "twoSongs case 3: A bass must be 0");
  ok(near(r3.B.bass, 1), "twoSongs case 3: B bass must be 1");

  const r4 = twoSongs(
    { gain: 1, vocals: false, bass: true },
    { gain: 0, vocals: false, bass: true },
    ownerA
  );
  ok(
    near(r4.A.bass, 1) && near(r4.B.bass, 1),
    "twoSongs case 4: both bass must be 1 when B silent"
  );

  return "liveShow ok";
}
