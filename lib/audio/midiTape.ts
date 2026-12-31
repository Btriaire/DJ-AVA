import type { VstInstance } from "./vstCore";
import { scoreOfMidi, type Score, type ScoreTrack } from "./songMachine";

export type Play = ScoreTrack["plays"][number];

const BASS: readonly string[] = ["moog", "tb303", "gtrbass", "sh101"];
const GTR: readonly string[] = ["gtrelec", "gtrfolk"];
const VOICE: readonly string[] = ["humana", "vp330", "violator"];

export function pull(plays: readonly Play[], from: number, to: number): Play[] {
  if (!(to > from)) return [];
  let lo = 0;
  let hi = plays.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    const p = plays[mid];
    if (p !== undefined && p.at < from) lo = mid + 1;
    else hi = mid;
  }
  const out: Play[] = [];
  for (let i = lo; i < plays.length; i++) {
    const p = plays[i];
    if (p === undefined || p.at >= to) break;
    out.push(p);
  }
  return out;
}

function mostNonDrum(s: Score): ScoreTrack | undefined {
  let best: ScoreTrack | undefined;
  let max = -1;
  for (const t of s.tracks) {
    if (t.role === "drums") continue;
    if (t.plays.length > max) {
      max = t.plays.length;
      best = t;
    }
  }
  return best;
}

export function partFor(s: Score, vst: string): string {
  const v = vst;
  let roles: ScoreTrack["role"][];
  if (BASS.includes(v)) roles = ["bass"];
  else if (GTR.includes(v)) roles = ["guitar"];
  else if (v === "stage73") roles = ["piano", "chords"];
  else if (VOICE.includes(v)) roles = ["voice", "chords"];
  else roles = ["melody", "chords"];

  for (const role of roles) {
    const t = s.tracks.find((x) => x.role === role);
    if (t) return t.id;
  }
  const best = mostNonDrum(s);
  if (best) return best.id;
  const first = s.tracks[0];
  return first ? first.id : "";
}

export function nextBeat(pos: number, grid: number, bpm: number, ahead: number): number {
  const target = pos + ahead;
  if (!(bpm > 0) || !Number.isFinite(grid) || !Number.isFinite(target)) return target;
  const step = 60 / bpm;
  if (!(step > 0) || !Number.isFinite(step)) return target;
  const k = Math.ceil((target - grid) / step - 1e-9);
  return grid + k * step;
}

export function window_(
  plays: readonly Play[],
  done: number,
  upto: number,
  sec: number,
  loop: boolean,
): { n: Play; at: number }[] {
  const out: { n: Play; at: number }[] = [];
  if (!(upto > done)) return out;
  if (!loop || !(sec > 0) || !Number.isFinite(sec)) {
    for (const n of pull(plays, done, upto)) out.push({ n, at: n.at });
    return out;
  }
  const k0 = Math.floor(done / sec);
  const k1 = Math.floor(upto / sec) + 1;
  for (let k = k0; k <= k1; k++) {
    const off = k * sec;
    const found = pull(plays, done - off, upto - off);
    for (const n of found) out.push({ n, at: n.at + off });
  }
  out.sort((a, b) => a.at - b.at);
  return out;
}

type Anchor = { ctx: number; file: number; rate: number };
export class MidiTape {
  private readonly v: VstInstance;
  score: Score | null = null;
  part = "";
  playing = false;
  loop = true;
  semis = 0;
  own = false;

  private timer: ReturnType<typeof setInterval> | null = null;
  private anchor: Anchor | null = null;
  private done = 0;
  private paused = 0;

  constructor(v: VstInstance) {
    this.v = v;
  }

  private clearTimer(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private loopSec(): number {
    const s = this.score;
    if (!s) return 0;
    const base = s.sec;
    if (!(base > 0) || !Number.isFinite(base)) return 0;
    if (!this.loop) return base;
    if (s.bpm > 0 && Number.isFinite(s.bpm)) {
      const bar = 240 / s.bpm;
      if (bar > 0 && Number.isFinite(bar)) {
        const n = Math.max(1, Math.ceil(base / bar - 1e-9));
        const end = n * bar;
        if (Number.isFinite(end)) return Math.max(end, base);
      }
    }
    return base;
  }

  private norm(at: number): number {
    const s = this.score;
    let x = Number.isFinite(at) ? at : 0;
    if (!s) return Math.max(0, x);
    if (this.loop) {
      const p = this.loopSec();
      if (p > 0) {
        x %= p;
        if (x < 0) x += p;
        return x;
      }
    }
    if (!(s.sec > 0)) return 0;
    if (x < 0) return 0;
    return x > s.sec ? s.sec : x;
  }

  private rawNow(): number {
    const a = this.anchor;
    if (this.playing && a) {
      return a.file + (this.v.now() - a.ctx) * a.rate;
    }
    return this.paused;
  }

  private wrapPos(raw: number, s: Score): number {
    const end = s.sec;
    if (!(end > 0) || !Number.isFinite(end)) return 0;
    if (!(raw > 0) || !Number.isFinite(raw)) return 0;
    if (!this.loop) return raw >= end ? end : raw;
    const period = this.loopSec();
    if (!(period > 0) || !Number.isFinite(period)) return raw >= end ? end : raw;
    let p = raw % period;
    if (p < 0) p += period;
    return p > end ? end : p;
  }

  get pos(): number {
    const s = this.score;
    if (!s) return 0;
    return this.wrapPos(this.rawNow(), s);
  }

  get track(): ScoreTrack | undefined {
    const s = this.score;
    if (!s) return undefined;
    return s.tracks.find((t) => t.id === this.part);
  }

  rate(): number {
    if (this.own) return 1;
    const s = this.score;
    if (!s) return 1;
    const b = this.v.bpm();
    if (!(b > 0) || !(s.bpm > 0)) return 1;
    const r = b / s.bpm;
    if (Number.isNaN(r)) return 1;
    return Math.min(4, Math.max(0.25, r));
  }

  setScore(s: Score): void {
    this.halt();
    this.v.allNotesOff();
    this.score = s;
    this.part = partFor(s, this.v.vst);
    this.paused = 0;
    this.done = 0;
    this.anchor = null;
  }

  load(name: string, data: ArrayBuffer): void {
    this.halt();
    this.setScore(scoreOfMidi(name, data));
  }

  choose(id: string): void {
    if (this.part === id) {
      this.v.allNotesOff();
      return;
    }
    this.part = id;
    this.v.allNotesOff();
    if (this.playing && this.anchor) {
      const now = this.v.now();
      const a = this.anchor;
      const raw = a.file + (now - a.ctx) * a.rate;
      this.anchor = { ctx: now, file: raw, rate: a.rate };
      this.done = raw;
      this.paused = raw;
    }
  }

  play(at = 0): void {
    const s = this.score;
    if (!s) return;
    this.halt();
    if (this.own && s.bpm > 0 && this.v.alone()) this.v.setFreeBpm(s.bpm);
    const start = this.norm(at);
    const now = this.v.now();
    let startCtx = now + 0.05;
    if (!this.own) {
      const d = this.v.activeDeck();
      if (d && d.playing && d.bpm > 0 && d.playbackRate > 0) {
        const beat = nextBeat(d.position(), d.beatGridOffset, d.bpm, 0.05);
        startCtx = now + (beat - d.position()) / d.playbackRate;
      }
    }
    this.anchor = { ctx: startCtx, file: start, rate: this.rate() };
    this.done = start;
    this.paused = start;
    this.playing = true;
    this.v.tape = this;
    this.clearTimer();
    this.timer = setInterval(() => this.tick(), 40);
    this.tick();
  }

  set(p: Partial<Pick<MidiTape, "loop" | "own" | "semis">>): void { Object.assign(this, p); }

  halt(): void {
    if (this.playing) this.paused = this.rawNow();
    this.playing = false;
    this.clearTimer();
    this.anchor = null;
  }

  toggle(): void {
    if (this.playing) {
      this.halt();
      this.v.allNotesOff();
    } else this.play(this.pos);
  }

  seek(sec: number): void {
    const s = this.score;
    if (!s) return;
    const p = this.norm(sec);
    this.paused = p;
    if (this.playing && this.anchor) {
      const now = this.v.now();
      this.anchor = { ctx: now, file: p, rate: this.rate() };
      this.done = p;
    }
  }

  private tick = (): void => {
    if (!this.playing) return;
    const s = this.score;
    const tr = this.track;
    const turn = this.loop ? this.loopSec() : 0;
    if (this.anchor && turn > 0 && this.done >= turn && this.rawNow() >= turn) { // a turn is over: counted from its own start, the loop can be let go at any moment
      const k = Math.floor(Math.min(this.done, this.rawNow()) / turn) * turn;
      this.anchor = { ...this.anchor, file: this.anchor.file - k };
      this.done -= k;
    }
    const a0 = this.anchor;
    if (!s || !tr || !a0) return;

    const ctx = this.v.now();
    const r = this.rate();
    let a: Anchor = a0;

    if (Math.abs(r - a0.rate) > 0.0005) {
      const tFront = a0.ctx + (this.done - a0.file) / a0.rate;
      a = { ctx: tFront, file: this.done, rate: r };
      this.anchor = a;
    }

    const nowFile = a.file + (ctx - a.ctx) * a.rate;
    const tDone = a.ctx + (this.done - a.file) / a.rate;

    if (ctx - tDone > 0.3) {
      this.done = nowFile;
      a = { ctx, file: nowFile, rate: a.rate };
      this.anchor = a;
    }

    const end = s.sec;
    if (!(end > 0) || !Number.isFinite(end)) {
      this.halt();
      return;
    }
    if (!this.loop && nowFile >= end) {
      this.halt();
      return;
    }

    const upto = nowFile + 0.16 * a.rate;
    if (!(upto > this.done)) return;

    const period = this.loop ? this.loopSec() : end;
    if (!(period > 0) || !Number.isFinite(period)) {
      this.halt();
      return;
    }

    const wins = window_(tr.plays, this.done, upto, period, this.loop);
    for (const w of wins) {
      const n = w.n;
      const m = n.m + this.semis + (tr.role === "drums" ? 48 : 0); // a drum part holds pads 0 to 7
      if (m < 0 || m > 127) continue;
      const at = a.ctx + (w.at - a.file) / a.rate;
      const d = n.d / a.rate;
      this.v.playAt({ at, m, v: n.v, d });
    }
    this.done = upto;
  };
}

const tapes = new WeakMap<VstInstance, MidiTape>();

export const tapeOf = (v: VstInstance): MidiTape => {
  let t = tapes.get(v);
  if (!t) {
    t = new MidiTape(v);
    tapes.set(v, t);
  }
  return t;
};

export function selfTest(): string {
  const plays: Play[] = [
    { at: 0, d: 0.2, m: 60, v: 100 },
    { at: 0.4, d: 0.1, m: 62, v: 90 },
    { at: 1.1, d: 0.3, m: 64, v: 80 },
    { at: 2.9, d: 0.2, m: 65, v: 70 },
    { at: 3.7, d: 0.1, m: 67, v: 60 },
  ];

  const p = pull(plays, 0.4, 2.9);
  if (p.length !== 2 || p[0]?.at !== 0.4 || p[1]?.at !== 1.1) throw new Error("pull");

  if (Math.abs(nextBeat(1, 0.1, 120, 0) - 1.1) > 1e-9) throw new Error("nextBeat");
  if (Math.abs(nextBeat(1.1, 0.1, 120, 0) - 1.1) > 1e-9) throw new Error("nextBeat grid");
  if (Math.abs(nextBeat(0, 0, 60, 0.5) - 1) > 1e-9) throw new Error("nextBeat ahead");

  const sec = 4;
  const total = 3 * sec;
  let seed = 123456789;
  const rnd = (): number => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  let done = 0;
  const counts = new Map<Play, number>();
  const seen = new Set<number>();
  let totalSeen = 0;
  while (done < total) {
    let upto = done + 0.03 + rnd() * 0.47;
    if (upto > total) upto = total;
    const w = window_(plays, done, upto, sec, true);
    for (const e of w) {
      const key = Math.round(e.at * 1e6);
      if (seen.has(key)) throw new Error("window_ duplicate");
      seen.add(key);
      if (e.at < -1e-9 || e.at >= total - 1e-9) throw new Error("window_ range");
      counts.set(e.n, (counts.get(e.n) ?? 0) + 1);
      totalSeen++;
    }
    done = upto;
  }
  if (totalSeen !== plays.length * 3) throw new Error("window_ count");
  for (const n of plays) {
    if (counts.get(n) !== 3) throw new Error("window_ turns");
  }

  const tr = (id: string, role: ScoreTrack["role"], n: number): ScoreTrack => ({
    id,
    role,
    name: id,
    plays: Array.from({ length: n }, (_, i) => ({ at: i * 0.1, d: 0.1, m: 60, v: 100 })),
  });
  const sc = (tracks: ScoreTrack[]): Score => ({ name: "t", bpm: 120, grid: 4, sec: 2, key: null, year: 0, from: "midi", tracks });
  const same = (got: string, want: string, msg: string): void => {
    if (got !== want) throw new Error(msg);
  };

  const s = sc([
    tr("dr", "drums", 10),
    tr("ba", "bass", 4),
    tr("gu", "guitar", 3),
    tr("pi", "piano", 2),
    tr("ch", "chords", 5),
    tr("vo", "voice", 1),
    tr("me", "melody", 6),
  ]);
  same(partFor(s, "moog"), "ba", "part moog");
  same(partFor(s, "tb303"), "ba", "part tb303");
  same(partFor(s, "gtrbass"), "ba", "part gtrbass");
  same(partFor(s, "sh101"), "ba", "part sh101");
  same(partFor(s, "gtrelec"), "gu", "part gtrelec");
  same(partFor(s, "gtrfolk"), "gu", "part gtrfolk");
  same(partFor(s, "stage73"), "pi", "part stage73");
  same(partFor(s, "humana"), "vo", "part humana");
  same(partFor(s, "vp330"), "vo", "part vp330");
  same(partFor(s, "violator"), "vo", "part violator");
  same(partFor(s, "zzz"), "me", "part melody");

  const s2 = sc([tr("dr", "drums", 10), tr("ch", "chords", 3), tr("ba", "bass", 4), tr("se", "seq", 7)]);
  same(partFor(s2, "stage73"), "ch", "part chords piano");
  same(partFor(s2, "humana"), "ch", "part chords voice");
  same(partFor(s2, "zzz"), "ch", "part chords other");

  const s3 = sc([tr("dr", "drums", 20), tr("ba", "bass", 4), tr("se", "seq", 7)]);
  same(partFor(s3, "zzz"), "se", "part most notes");

  const s4 = sc([tr("drm", "drums", 10)]);
  same(partFor(s4, "zzz"), "drm", "part only drums");
  same(partFor(s4, "moog"), "drm", "part only drums bass");

  const s5 = sc([tr("drm", "drums", 50), tr("ba", "bass", 1)]);
  same(partFor(s5, "zzz"), "ba", "part never drums");

  return "midiTape ok";
}
