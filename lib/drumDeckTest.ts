import {
  rowKind,
  eventsOfRows,
  calqueOf,
  applyFidelity,
  dueEvents,
  rollPositions,
  defaultChannels,
  tuneRate,
  decayLength,
  defaultBus,
  swingEvent,
  humanize,
  fillEvents,
  filterCut,
  driveCurve,
  crushCurve,
  compSettings,
  type DrumEvent
} from "./drumDeck";
import { peaksOf, playProgress } from "./wavePeaks";
import { type Hit, type HitKind } from "./microStems";
import { SEQ_ROWS, type SeqRow } from "./beatPresets";

export function drumDeckTest(): string[] {
  const failures: string[] = [];
  const check = (ok: boolean, msg: string) => {
    if (!ok) failures.push(msg);
  };
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
  const nearArr = (a: number[], b: number[], tol = 1e-5) => {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (Math.abs(a[i] - b[i]) > tol) return false;
    }
    return true;
  };

  const hit = (start: number, kind: HitKind, peak: number): Hit => ({
    start,
    end: start + 0.1,
    kind,
    peak,
    prominence: 20,
    score: 0.8,
    low: 0,
    mid: 0,
    high: 0,
    centroid: 100,
    decay: 0.1
  });



  // rowKind
  check(rowKind("clap") === "snare", "rowKind clap");
  check(rowKind("tom") === "perc", "rowKind tom");
  check(rowKind("open") === "open", "rowKind open");

  // eventsOfRows
  const rows2 = Object.fromEntries(SEQ_ROWS.map((r) => [r, Array(16).fill(false)])) as unknown as Record<SeqRow, boolean[]>;
  rows2["kick"][0] = true;
  rows2["snare"][4] = true;
  rows2["hat"][2] = true;
  const evs = eventsOfRows(rows2);
  check(evs.length === 3, "eventsOfRows length");
  if (evs.length === 3) {
    check(evs[0].pos === 0 && evs[1].pos === 2 && evs[2].pos === 4, "eventsOfRows pos");
    check(near(evs[0].vel, 0.95) && near(evs[1].vel, 0.78) && near(evs[2].vel, 0.95), "eventsOfRows vel");
    check(evs[0].hit === null && evs[1].hit === null && evs[2].hit === null, "eventsOfRows hit");
  }

  // calqueOf
  const hits = [
    hit(0.99, "kick", 0.5),
    hit(1.26, "hat", 0.2),
    hit(2.0, "snare", 0.9),
    hit(3.0, "kick", 1.0),
    hit(3.5, "hat", 0.4)
  ];
  const c1 = calqueOf(hits, 120, 1, 0, 1);
  check(c1.length === 3, "calqueOf bar0 len");
  if (c1.length === 3) {
    check(near(c1[0].pos, -0.08) && near(c1[1].pos, 2.08) && near(c1[2].pos, 8), "calqueOf bar0 pos");
    check(c1[0].row === "kick" && c1[1].row === "hat" && c1[2].row === "snare", "calqueOf bar0 rows");
    check(near(c1[0].vel, 0.675) && near(c1[1].vel, 0.675) && near(c1[2].vel, 1), "calqueOf bar0 vel");
    check(c1[0].hit !== null && near(c1[0].hit, 0.99), "calqueOf bar0 hit");
  }

  const c2 = calqueOf(hits, 120, 1, 1, 1);
  check(c2.length === 2, "calqueOf bar1 len");
  if (c2.length === 2) {
    check(near(c2[0].pos, 0) && near(c2[1].pos, 4), "calqueOf bar1 pos");
    check(c2[0].row === "kick" && c2[1].row === "hat", "calqueOf bar1 rows");
    check(near(c2[0].vel, 1) && near(c2[1].vel, 1), "calqueOf bar1 vel");
  }

  const c3 = calqueOf(hits, 120, 1, 0, 2);
  check(c3.length === 5, "calqueOf bars2 len");

  const c4 = calqueOf(hits, 0, 1, 0, 1);
  check(c4.length === 0, "calqueOf bpm0");

  // applyFidelity
  const input: DrumEvent[] = [
    { pos: 2.08, row: "hat", vel: 0.4, hit: 1 },
    { pos: -0.08, row: "kick", vel: 1, hit: 0 }
  ];
  const a1 = applyFidelity(input, 1);
  check(a1.length === 2, "applyFidelity 1 len");
  if (a1.length === 2) {
    check(near(a1[0].pos, -0.08) && near(a1[1].pos, 2.08), "applyFidelity 1 pos");
  }

  const a2 = applyFidelity(input, 0);
  check(a2.length === 2, "applyFidelity 0 len");
  if (a2.length === 2) {
    check(near(a2[0].pos, 0) && near(a2[1].pos, 2), "applyFidelity 0 pos");
    check(near(a2[0].vel, 0.8) && near(a2[1].vel, 0.8), "applyFidelity 0 vel");
  }

  const a3 = applyFidelity(input, 0.5);
  check(a3.length === 2, "applyFidelity 0.5 len");
  if (a3.length === 2) {
    check(near(a3[0].pos, -0.04) && near(a3[1].pos, 2.04), "applyFidelity 0.5 pos");
    check(near(a3[0].vel, 0.9) && near(a3[1].vel, 0.6), "applyFidelity 0.5 vel");
  }

  const input2: DrumEvent[] = [
    { pos: 1.9, row: "hat", vel: 0.4, hit: 5 },
    { pos: 2.1, row: "hat", vel: 0.9, hit: 6 }
  ];
  const a4 = applyFidelity(input2, 0);
  check(a4.length === 1, "applyFidelity merge len");
  if (a4.length === 1) {
    check(a4[0].hit === 6, "applyFidelity merge hit");
  }
  check(input2[0].pos === 1.9 && input2[1].pos === 2.1, "applyFidelity input unchanged");

  // dueEvents
  const cycle: DrumEvent[] = [
    { pos: -0.1, row: "kick", vel: 1, hit: null },
    { pos: 4, row: "snare", vel: 1, hit: null }
  ];
  const d1 = dueEvents(() => cycle, 16, 0, 5);
  check(d1.length === 1 && near(d1[0].at, 4), "dueEvents 0-5");

  const d2 = dueEvents(() => cycle, 16, 15, 17);
  check(d2.length === 1 && near(d2[0].at, 15.9), "dueEvents 15-17");

  const d3 = dueEvents(() => cycle, 16, 5, 21);
  check(d3.length === 2 && near(d3[0].at, 15.9) && near(d3[1].at, 20), "dueEvents 5-21");

  const d4 = dueEvents(() => cycle, 0, 0, 5);
  check(d4.length === 0, "dueEvents loop0");

  const d5 = dueEvents(() => cycle, 16, 0, 10);
  const d6 = dueEvents(() => cycle, 16, 10, 22);
  const allAt = [...d5, ...d6].map((e) => e.at);
  const uniqueAt = new Set(allAt.map((p) => Math.round(p * 1000)));
  check(uniqueAt.size === allAt.length, "dueEvents no dup");

  // rollPositions
  check(nearArr(rollPositions(0.5, 3, 1), [1, 2]), "rollPositions 1");
  check(nearArr(rollPositions(0, 1, 0.5), [0, 0.5]), "rollPositions 2");
  check(rollPositions(0, 0, 1).length === 0, "rollPositions div0");

  // defaultChannels
  const ch1 = defaultChannels();
  const ch2 = defaultChannels();
  check(Object.keys(ch1).length === 5, "defaultChannels len");
  check(ch1["kick"].level === 1 && ch1["kick"].mute === false, "defaultChannels kick");
  check(ch1 !== ch2, "defaultChannels distinct");

  // tuneRate
  check(near(tuneRate(12), 2), "tuneRate 12");
  check(near(tuneRate(-12), 0.5), "tuneRate -12");
  check(near(tuneRate(24), 2), "tuneRate 24");
  check(near(tuneRate(0), 1), "tuneRate 0");

  // decayLength
  check(near(decayLength(1, 0.5), 0.5), "decayLength 1");
  check(near(decayLength(1, 0), 0.05), "decayLength 2");
  check(near(decayLength(0.1, 0.01), 0.012), "decayLength 3");

  // defaultBus
  const bus = defaultBus();
  const busVals = Object.values(bus);
  check(busVals.every((v) => v === 0), "defaultBus zeros");

  // swingEvent
  const ev = (pos: number): DrumEvent => ({ pos, row: "hat", vel: 0.8, hit: null });
  check(near(swingEvent(ev(3), 0.2).pos, 3.2), "swingEvent 3");
  check(near(swingEvent(ev(4), 0.2).pos, 4), "swingEvent 4");

  // humanize
  const base = ev(1);
  check(humanize(base, 0, 7) === base, "humanize 0 same");
  const h2 = humanize(base, 0.5, 42);
  const h3 = humanize(base, 0.5, 42);
  check(h2.pos === h3.pos && h2.vel === h3.vel, "humanize seed");
  let anyChange = false;
  let posInRange = true;
  let velInRange = true;
  for (let s = 1; s <= 50; s++) {
    const h = humanize(base, 1, s);
    if (Math.abs(h.pos - 1) > 1e-6) anyChange = true;
    if (h.pos < 0.88 || h.pos > 1.12) posInRange = false;
    if (h.vel < 0.05 || h.vel > 1) velInRange = false;
  }
  check(posInRange, "humanize pos range");
  check(velInRange, "humanize vel range");
  check(anyChange, "humanize change");

  // fillEvents
  const fillInput: DrumEvent[] = [
    { pos: 0, row: "kick", vel: 1, hit: null },
    { pos: 12, row: "snare", vel: 1, hit: null },
    { pos: 13, row: "hat", vel: 1, hit: null },
    { pos: 14, row: "kick", vel: 1, hit: null }
  ];
  const filled = fillEvents(fillInput, 16);
  const kicks = filled.filter((e) => e.row === "kick");
  check(kicks.length === 2 && near(kicks[0].pos, 0) && near(kicks[1].pos, 14), "fillEvents kicks");
  const hats = filled.filter((e) => e.row === "hat");
  check(hats.length === 0, "fillEvents hats removed");
  const snares = filled.filter((e) => e.row === "snare");
  check(snares.length === 6, "fillEvents snares len");
  if (snares.length === 6) {
    check(snares.every((e) => e.hit === null), "fillEvents snares hit");
    check(near(snares[5].pos, 15.5) && near(snares[5].vel, 1), "fillEvents last snare");
  }
  for (let i = 1; i < filled.length; i++) {
    if (filled[i].pos < filled[i - 1].pos) {
      check(false, "fillEvents sorted");
      break;
    }
  }

  // filterCut
  check(near(filterCut(0).lp, 20000) && near(filterCut(0).hp, 10), "filterCut 0");
  check(near(filterCut(-1).lp, 200), "filterCut -1");
  check(near(filterCut(1).hp, 6000), "filterCut 1");

  // driveCurve
  check(nearArr(Array.from(driveCurve(0, 5)), [-1, -0.5, 0, 0.5, 1]), "driveCurve 0");
  check(driveCurve(1, 5)[3] > 0.9, "driveCurve 1");

  // crushCurve
  check(near(crushCurve(0, 5)[1], -0.5), "crushCurve 0");
  const cc = crushCurve(1, 1025);
  const distinct = new Set(cc.map((v) => Math.round(v * 10000)));
  check(distinct.size <= 5, "crushCurve distinct");

  // compSettings
  const cs0 = compSettings(0);
  check(near(cs0.threshold, 0) && near(cs0.ratio, 1) && near(cs0.makeup, 1), "compSettings 0");
  const cs1 = compSettings(1);
  check(near(cs1.threshold, -36) && near(cs1.ratio, 8) && near(cs1.makeup, 1.8), "compSettings 1");

  // peaksOf
  const p1 = peaksOf(new Float32Array([0, 0.5, -1, 0.25]), 0, 4, 2);
  check(nearArr(Array.from(p1), [0, 0.5, -1, 0.25]), "peaksOf basic");
  const p2 = peaksOf(new Float32Array([0, 0.5, -1, 0.25]), 2, 1, 2);
  check(p2.length === 4 && Array.from(p2).every((v) => v === 0), "peaksOf empty");

  // playProgress
  check(playProgress(1, 2, 1, 1, true) === null, "playProgress 1");
  check(near(playProgress(2.5, 2, 1, 1, false) as number, 0.5), "playProgress 2");
  check(near(playProgress(4.25, 2, 1, 1, true) as number, 0.25), "playProgress 3");
  check(playProgress(4, 2, 1, 1, false) === null, "playProgress 4");
  check(near(playProgress(3, 2, 0.5, 1, false) as number, 0.5), "playProgress 5");

  return failures;
}
