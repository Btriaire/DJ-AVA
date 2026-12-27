import { type Hit, type HitKind } from "./microStems";
import { SEQ_ROWS, type SeqRow } from "./beatPresets";

export interface DrumEvent {
  pos: number;
  row: SeqRow;
  vel: number;
  hit: number | null;
}

export function rowKind(row: SeqRow): HitKind {
  switch (row) {
    case "kick": return "kick";
    case "snare": return "snare";
    case "clap": return "snare";
    case "hat": return "hat";
    case "open": return "open";
    case "tom": return "perc";
    case "perc": return "perc";
  }
}

export function eventsOfRows(rows: Record<SeqRow, boolean[]>): DrumEvent[] {
  const events: DrumEvent[] = [];
  for (const row of SEQ_ROWS) {
    const cells = rows[row];
    for (let i = 0; i < cells.length; i++) {
      if (cells[i]) {
        events.push({
          pos: i,
          row,
          vel: i % 4 === 0 ? 0.95 : 0.78,
          hit: null
        });
      }
    }
  }
  events.sort((a, b) => {
    if (a.pos !== b.pos) return a.pos - b.pos;
    return SEQ_ROWS.indexOf(a.row) - SEQ_ROWS.indexOf(b.row);
  });
  return events;
}

export function calqueOf(hits: Hit[], bpm: number, offset: number, bar: number, bars: number): DrumEvent[] {
  if (!(bpm > 0) || bars <= 0) return [];
  const barSec = 240 / bpm;
  const step = barSec / 16;
  const t0 = offset + bar * barSec;
  const len = 16 * bars;

  const maxPeaks: Record<HitKind, number> = {
    kick: 0, snare: 0, hat: 0, open: 0, perc: 0
  };
  for (const h of hits) {
    if (h.peak > maxPeaks[h.kind]) {
      maxPeaks[h.kind] = h.peak;
    }
  }

  const events: DrumEvent[] = [];
  for (const h of hits) {
    const pos = (h.start - t0) / step;
    if (pos >= -0.35 && pos < len - 0.35) {
      const maxPeak = maxPeaks[h.kind];
      let vel: number;
      if (maxPeak <= 0) {
        vel = 0.8;
      } else {
        vel = Math.min(1, Math.max(0.35, 0.35 + 0.65 * (h.peak / maxPeak)));
      }
      events.push({
        pos,
        row: h.kind,
        vel,
        hit: h.start
      });
    }
  }
  events.sort((a, b) => a.pos - b.pos);
  return events;
}

export function applyFidelity(events: DrumEvent[], fidelity: number): DrumEvent[] {
  const f = Math.max(0, Math.min(1, fidelity));
  const rows = new Map<DrumEvent["row"], { event: DrumEvent; originalVel: number }[]>();

  for (const event of events) {
    const grid = Math.round(event.pos);
    let pos = grid + (event.pos - grid) * f;
    if (pos === 0) pos = 0;
    const vel = 0.8 + (event.vel - 0.8) * f;
    const item = {
      event: { pos, row: event.row, vel, hit: event.hit },
      originalVel: event.vel,
    };
    const list = rows.get(event.row);
    if (list) list.push(item);
    else rows.set(event.row, [item]);
  }

  const kept: { event: DrumEvent; originalVel: number }[] = [];
  for (const list of rows.values()) {
    list.sort((a, b) => a.event.pos - b.event.pos);
    const rowKept: { event: DrumEvent; originalVel: number }[] = [];
    for (const item of list) {
      const last = rowKept[rowKept.length - 1];
      if (last && Math.abs(item.event.pos - last.event.pos) < 0.01) {
        if (item.originalVel > last.originalVel) {
          rowKept[rowKept.length - 1] = item;
        }
      } else {
        rowKept.push(item);
      }
    }
    kept.push(...rowKept);
  }

  const result = kept.map((item) => item.event);
  result.sort((a, b) => {
    if (a.pos !== b.pos) return a.pos - b.pos;
    return SEQ_ROWS.indexOf(a.row) - SEQ_ROWS.indexOf(b.row);
  });
  return result;
}

export function dueEvents(eventsOfCycle: (cycle: number) => DrumEvent[], loopSteps: number, from: number, to: number): { at: number; ev: DrumEvent }[] {
  if (!(loopSteps > 0) || !(to > from)) return [];
  const startCycle = Math.max(0, Math.floor(from / loopSteps) - 1);
  const endCycle = Math.floor(to / loopSteps) + 1;
  const result: { at: number; ev: DrumEvent }[] = [];
  for (let c = startCycle; c <= endCycle; c++) {
    const evs = eventsOfCycle(c);
    for (const ev of evs) {
      const at = c * loopSteps + ev.pos;
      if (from <= at && at < to) {
        result.push({ at, ev });
      }
    }
  }
  result.sort((a, b) => a.at - b.at);
  return result;
}

export function rollPositions(from: number, to: number, div: number): number[] {
  if (!(div > 0) || !(to > from)) return [];
  const result: number[] = [];
  let p = Math.ceil(from / div) * div;
  if (p < 0) p = 0;
  while (p < to && result.length < 64) {
    result.push(p);
    p += div;
  }
  return result;
}

export interface ChannelSet {
  level: number;
  tune: number;
  decay: number;
  mute: boolean;
}

export type Channels = Record<HitKind, ChannelSet>;

export function defaultChannels(): Channels {
  const ch: Channels = {
    kick: { level: 1, tune: 0, decay: 1, mute: false },
    snare: { level: 1, tune: 0, decay: 1, mute: false },
    hat: { level: 1, tune: 0, decay: 1, mute: false },
    open: { level: 1, tune: 0, decay: 1, mute: false },
    perc: { level: 1, tune: 0, decay: 1, mute: false }
  };
  return ch;
}

export function tuneRate(semis: number): number {
  const s = Math.min(12, Math.max(-12, semis));
  return Math.pow(2, s / 12);
}

export function decayLength(durSec: number, decay: number): number {
  const d = Math.min(1, Math.max(0.05, decay));
  return Math.max(0.012, durSec * d);
}

export interface BusSet {
  punch: number;
  comp: number;
  drive: number;
  filter: number;
  crush: number;
  room: number;
  sub: number;
  swing: number;
  human: number;
}

export function defaultBus(): BusSet {
  return {
    punch: 0,
    comp: 0,
    drive: 0,
    filter: 0,
    crush: 0,
    room: 0,
    sub: 0,
    swing: 0,
    human: 0
  };
}

export function swingEvent(ev: DrumEvent, steps: number): DrumEvent {
  if (Math.abs(Math.round(ev.pos)) % 2 === 1) {
    return { ...ev, pos: ev.pos + steps };
  }
  return ev;
}

function mulberry32(seed: number): () => number {
  let a = seed;
  return function() {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function humanize(ev: DrumEvent, amount: number, seed: number): DrumEvent {
  const a = Math.min(1, Math.max(0, amount));
  if (a === 0) return ev;
  const rand = mulberry32(seed);
  const r1 = rand();
  const r2 = rand();
  const newPos = ev.pos + (r1 * 2 - 1) * 0.12 * a;
  const newVel = Math.min(1, Math.max(0.05, ev.vel + (r2 * 2 - 1) * 0.15 * a));
  return { ...ev, pos: newPos, vel: newVel };
}

export function fillEvents(events: DrumEvent[], loopSteps: number): DrumEvent[] {
  const filtered = events.filter(ev => !(ev.pos >= loopSteps - 4.35 && rowKind(ev.row) !== "kick"));
  const fill: DrumEvent[] = [
    { pos: loopSteps - 4, row: "snare", vel: 0.45, hit: null },
    { pos: loopSteps - 3, row: "snare", vel: 0.56, hit: null },
    { pos: loopSteps - 2, row: "snare", vel: 0.67, hit: null },
    { pos: loopSteps - 1.5, row: "snare", vel: 0.78, hit: null },
    { pos: loopSteps - 1, row: "snare", vel: 0.89, hit: null },
    { pos: loopSteps - 0.5, row: "snare", vel: 1, hit: null }
  ];
  const result = [...filtered, ...fill];
  result.sort((a, b) => a.pos - b.pos);
  return result;
}

export function filterCut(v: number): { lp: number; hp: number } {
  const val = Math.min(1, Math.max(-1, v));
  if (val < 0) {
    return {
      lp: 20000 * Math.pow(200 / 20000, -val),
      hp: 10
    };
  } else if (val > 0) {
    return {
      hp: 20 * Math.pow(6000 / 20, val),
      lp: 20000
    };
  } else {
    return { lp: 20000, hp: 10 };
  }
}

export function driveCurve(amount: number, n?: number): Float32Array<ArrayBuffer> {
  const size = n ?? 1024;
  const arr = new Float32Array(new ArrayBuffer(size * 4));
  const a = Math.min(1, Math.max(0, amount));
  for (let i = 0; i < size; i++) {
    const x = (i / (size - 1)) * 2 - 1;
    if (a === 0) {
      arr[i] = x;
    } else {
      const k = 1 + a * 20;
      arr[i] = Math.tanh(k * x) / Math.tanh(k);
    }
  }
  return arr;
}

export function crushCurve(amount: number, n?: number): Float32Array<ArrayBuffer> {
  const size = n ?? 1024;
  const arr = new Float32Array(new ArrayBuffer(size * 4));
  const a = Math.min(1, Math.max(0, amount));
  for (let i = 0; i < size; i++) {
    const x = (i / (size - 1)) * 2 - 1;
    if (a === 0) {
      arr[i] = x;
    } else {
      const levels = Math.pow(2, 2 + Math.round((1 - a) * 6));
      arr[i] = Math.round(x * levels / 2) / (levels / 2);
    }
  }
  return arr;
}

export function compSettings(amount: number): { threshold: number; ratio: number; makeup: number } {
  const a = Math.min(1, Math.max(0, amount));
  const threshold = a === 0 ? 0 : -36 * a;
  const ratio = 1 + 7 * a;
  const makeup = 1 + 0.8 * a;
  return { threshold, ratio, makeup };
}
