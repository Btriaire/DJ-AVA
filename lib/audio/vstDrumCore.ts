// The drum machine: eight drums, sixteen or thirty-two steps hung on the beat grid of the deck, ten kits (lib/drumVoices.ts) and an eleventh
// made of the song's own hits. It can also play the drums of the song itself, hit for hit, with its own sounds.
import { readSoundWav } from "../soundBankStore";
import type { DJEngine } from "./engine";
import type { Deck } from "./Deck";
import { onModuleGate } from "./moduleGate";
import { persist } from "./perEngine";
import { onJamTick, songToCtx } from "./stemJam";
import { seamless, VstBase, type SyncSource } from "./vstCore";
import { cutsOf, openCut, refOf, type Sound } from "./vstCuts";
import { DRUM_KITS, DRUM_LEVEL, drumVoice, type DrumKitId } from "../drumVoices";
import { buildReverbImpulse } from "../studioStrip";
import { dipsOf, graft } from "./stemGraft";
import { ALBUM_BPM, DM_BEAT_YEAR, DM_BEATS, dmRows } from "../vstDepeche";
import { addSong, wavOf } from "../studioClient";
import { fetchSample } from "../ownInstruments";
import { backwards, blend, chainAt, euclidRow, FILLS, fillOf, half, humane, midiOf, plays, rollTimes, straight, thicker, thinner, turned, twice, type FillKind, type When } from "../drumTools";
import { between, gridSteps, swingOf } from "../vstSeq";
import { WORLD_BEATS, type WorldBeat } from "../worldBeats";

export { DRUM_KITS } from "../drumVoices";
export type DrumKit = DrumKitId | "song";
export type DrumChannelIdx = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
export interface DrumChannelMeta { idx: DrumChannelIdx; name: string; short: string; color: string; defaultTone: number; defaultDecay: number }
export const DRUM_CHANNELS: readonly DrumChannelMeta[] = [
  { idx: 0, name: "Grosse caisse", short: "BD", color: "oklch(0.74 0.17 25)", defaultTone: 1, defaultDecay: 1 },
  { idx: 1, name: "Caisse claire", short: "SD", color: "oklch(0.8 0.15 52)", defaultTone: 1, defaultDecay: 1 },
  { idx: 2, name: "Clap / Métal", short: "CP", color: "oklch(0.86 0.15 82)", defaultTone: 1, defaultDecay: 1 },
  { idx: 3, name: "Rim / Tuyau", short: "RM", color: "oklch(0.88 0.14 110)", defaultTone: 1, defaultDecay: 1 },
  { idx: 4, name: "Charleston fermé", short: "CH", color: "oklch(0.84 0.13 175)", defaultTone: 1, defaultDecay: 1 },
  { idx: 5, name: "Charleston ouvert", short: "OH", color: "oklch(0.82 0.12 215)", defaultTone: 1, defaultDecay: 1 },
  { idx: 6, name: "Tom / Bidon", short: "TM", color: "oklch(0.8 0.13 285)", defaultTone: 1, defaultDecay: 1 },
  { idx: 7, name: "Cymbale / Tôle", short: "CR", color: "oklch(0.82 0.13 335)", defaultTone: 1, defaultDecay: 1 },
];
// A accent, x hit, . ghost, f two hits, r three
const OWN_PATTERNS = {
  house: { label: "House 4/4", rows: ["A---A---A---A---", "----x-------x---", "----A-------A---", "--.-------.-----", "x-x-x-x-x-x-x-x-", "--A---A---A---A-", "-------.------x-", "x---------------"] },
  techno: { label: "Techno Berlin", rows: ["A---A---A---A---", "----x-------x---", "----A-------A--.", "--.---.---.---.-", "--A---A---A---A-", "--x---x---x---x-", "------.--.----x-", "x---------------"] },
  hiphop: { label: "Boom-bap", rows: ["A------x--A-----", "----A-------A---", "----x-------x---", "--------------.-", "x-.-x-.-x-.-x-f-", "--------------x-", "----------x-----", "x---------------"] },
  electro: { label: "Electro 80", rows: ["A-----A---x-----", "----A-------A---", "----A-------A--.", "--x---x---x---x-", "x-x-x-x-x-x-x-x-", "------x-------x-", "------------f---", "x---------------"] },
  trap: { label: "Trap", rows: ["A-----x---A-----", "--------A-------", "--------A-----.-", "--.-------.-----", "x-x-r-x-x-x-r-f-", "------------x---", "--------------x-", "x---------------"] },
  jungle: { label: "Jungle", rows: ["A-x-------A-----", "----A--.--.--A--", "----x--------x--", "-------.--------", "x-x-x-x-x-x-x-x-", "------x-------x-", "-----------x----", "A---------------"] },
  afro: { label: "Afro house", rows: ["A---A---A---A---", "------x-------x-", "----x-------x---", "x--x--x---x--x--", "--x---x---x---x-", "--------------x-", "---x--.--x--x---", "x---------------"] },
  acid: { label: "Acid rave", rows: ["A---A---A---A-x-", "----A-------A---", "----A--.--.-A---", "--x---.--x----.-", "x-A-x-A-x-A-x-A-", "--x---x---x---x-", "------x-------x-", "x---------------"] },
  cr78: { label: "CR-78 Salon", rows: ["A-----x-A-----x-", "----x-------x---", "--x---x---x---x-", "x--x--x---x--x--", "x-x-x-x-x-x-x-x-", "----------------", "--------------x-", "----------------"] },
  kr55: { label: "KR-55 Synthpop", rows: ["A---A---A---A---", "----A-------A---", "----------------", "--x-----x-x-----", "x.x.x.x.x.x.x.x.", "--------------x-", "----------------", "----------------"] },
  arpkr: { label: "ARP + KR Atelier", rows: ["A---A---A---A-x-", "----A-------A---", "----------x-----", "---x--x----x--x-", "x-x-x-x-x-x-x-x-", "------x---------", "--------------xx", "----------------"] },
  dr55: { label: "DR-55 Première scène", rows: ["A---x---A---x-x-", "----A-------A---", "----------------", "--x---x---x---x-", "xxxxxxxxxxxxxxxx", "----------------", "----------------", "----------------"] },
  tr606: { label: "606 Acide", rows: ["A---A---A---A---", "----x--.----x---", "----------------", "----------------", "A.x.A.x.A.x.A.xx", "--x---x---x---x-", "-----------x-xx-", "----------------"] },
  sdsv: { label: "SDS-V Nouveaux romantiques", rows: ["A-----A-A-------", "----A-------A---", "----------------", "----------------", "x-x-x-x-x-x-x-x-", "--------------x-", "----------x-xxff", "A---------------"] },
  drumulator: { label: "Drumulator 83", rows: ["A---x-A-A---x---", "----A-------A--.", "----x-------x---", "--x---x---x--x--", "x-x-x-x-x-x-x-x-", "------x---------", "-------------x-x", "A---------------"] },
  linn9000: { label: "Linn 9000 Stade", rows: ["A------xA-x-----", "----A-------A---", "----A-------A---", "----------------", "x-x-x-xxx-x-x-xx", "------------x---", "--------------xx", "A---------------"] },
  tr707: { label: "707 New beat", rows: ["A---A---A---A---", "----A-------A---", "------x-----A-x-", "x--x--x--x--x-x-", "--x---x---x---x-", "--A---A---A---A-", "-------x-------x", "x---------------"] },
  tr727: { label: "727 Carnaval", rows: ["x--x---xx--x----", "--x---xf--x---xf", "x---x-x---x-x---", "x-x-xx-x-x-xx-x-", "xxxxxxxxxxxxxxxx", "----x-------x---", "-----x-x-----x-x", "x---------------"] },
  sp12: { label: "SP-1200 New York", rows: ["A--x---x-xA-----", "----A--.----A--.", "------------x---", "----------.-----", "x-x-x-xxx-x-x-x-", "--------------x-", "----------------", "----------------"] },
  r8: { label: "R-8 Studio", rows: ["A-----x-A-x---x-", "----A--.-.--A--.", "------------x---", "--.--.----.--.--", "x.x.x.x.x.x.x.x.", "------x-------x-", "------------.-xx", "A---------------"] },
  speak81: { label: "Basildon 81", dm: true, rows: ["A---x---A---x---", "----A-------A---", "----------------", "--x--x----x--x--", "x-x-x-x-x-x-x-x-", "--------------x-", "------x-------xf", "----------------"] },
  depeche80: { label: "Industriel 83", dm: true, rows: ["A-----x-A-x---.-", "----A-------A--.", "----x-------x-f-", "--x----A--x---A-", "x-x-x-x-x-x-x-x-", "------x-------x-", "-----------x-x-x", "A---------------"] },
  hansa84: { label: "Chantier 84", dm: true, rows: ["A-----A-A-----x-", "----A-------A---", "---x------x-----", "x--x--x---x--x--", "--x---x---x---x-", "--------------x-", "-----------x--xx", "A---------------"] },
  celebration86: { label: "Noir 86", dm: true, rows: ["A-------A-x-----", "----A-------A---", "------------x---", "--x----x--x----x", "x-.-x-.-x-.-x-.-", "------x---------", "---x--x----x--x-", "A---------------"] },
  masses87: { label: "Masses 87", dm: true, rows: ["A---A---A---A---", "----A-------A---", "----x-------x--.", "x-.x--x-x-.x--x-", "--A---A---A---A-", "--------------x-", "----------x---x-", "A---------------"] },
  violator90: { label: "Violator 90", dm: true, rows: ["A---A---A---A--.", "----A-------A---", "----A-------A---", "--x-------x-----", "x-A-x-A-x-A-x-A-", "--x---x---x---x-", "-------x-------x", "x---------------"] },
  devotion93: { label: "Dévotion 93", dm: true, rows: ["A--x--A---x-----", "----A--.-.--A--.", "x---x---x---x---", "----------------", "x-x-x-x-x-x-x-x-", "--------------x-", "-------------xxx", "A---------------"] },
  ultra97: { label: "Ultra 97", dm: true, rows: ["A------x-xA-----", "----A--.----A--.", "------------x---", "---.------.-----", "x.x.x.x.x.x.x.x.", "------x---------", "----------x--x--", "A---------------"] }
} as const satisfies Record<string, { label: string; dm?: boolean; rows: readonly string[] }>;
const PATTERNS: Record<string, { label: string; dm?: boolean; rows: readonly string[] }> = { ...OWN_PATTERNS, ...WORLD_BEATS, ...Object.fromEntries(Object.entries(DM_BEATS).map(([id, [, label, rows]]) => [id, { label, dm: true, rows: dmRows(rows) }])) };
export type DrumPatternId = string;
export const DRUM_ROWS = Object.entries(PATTERNS).map(([id, p]) => ({ id, label: p.label, dm: !!p.dm, rows: p.rows }));
export const DRUM_PATTERNS = Object.entries(PATTERNS).map(([id, p]) => ({ id, label: p.label, dm: !!p.dm, year: DM_BEAT_YEAR[id] ?? 0 })).sort((a, b) => a.year - b.year);

export interface DrumStep { level: 0 | 1 | 2 | 3; flam: 1 | 2 | 3 | 4; prob: number; tune?: number; shift?: number; when?: When } // off, ghost, normal, accent; hits in the step; chance 25..100; semitones; moved, in steps; on which turn
export interface DrumChannelParams { tune: number; decay: number; tone: number; drive: number; level: number; pan: number; reverb: number; filter: number; echo: number; len: number; mute: boolean; solo: boolean } // decay and tone: 1 is the kit as it is; filter -1 dull .. 0 open .. 1 thin; echo 0..1 how much goes to the echo; len 0: as long as the pattern, else 1..32 steps: its own loop
export interface DrumBus { filter: number; crush: number; punch: number; echoBeats: number; echoBack: number; human: number } // filter -1..1, crush 0..1, punch 0..1, echoBeats 0.25|0.5|0.75|1|1.5, echoBack 0..0.85, human 0..1
export const BUS_REST: DrumBus = { filter: 0, crush: 0, punch: 0.35, echoBeats: 0.75, echoBack: 0.35, human: 0 };
export interface Pat { grid: DrumStep[][]; bars: 1 | 2 }
export type VoiceTool = "left" | "right" | "back" | "twice" | "half" | "less" | "more" | "human" | "straight" | "clear";
const mod = (a: number, b: number) => ((a % b) + b) % b;

const empty = (): DrumStep[][] => Array.from({ length: 8 }, () => Array.from({ length: 32 }, (): DrumStep => ({ level: 0, flam: 1, prob: 100 })));
export const buildDrumPattern = (id: DrumPatternId): DrumStep[][] => PATTERNS[id].rows.map((r) => Array.from({ length: 32 }, (_, i): DrumStep => { const c = r[i % 16]; return { level: c === "A" ? 3 : c === "." ? 1 : c === "-" ? 0 : 2, flam: c === "r" ? 3 : c === "f" ? 2 : 1, prob: 100 }; }));

// which of the eight drums plays a hit of the song (0 kick, 1 snare, 2 hat); room: how long before the next hat
const forHit = (kind: number, v: number, room: number, part?: number): [DrumChannelIdx, number][] => (part !== undefined ? [[part as DrumChannelIdx, v]] : kind === 0 ? [[0, v]] : kind === 1 ? (v > 0.8 ? [[1, v], [2, v * 0.6]] : [[1, v]]) : [[room > 0.34 && v > 0.5 ? 5 : 4, v]]);
// one or two bars of the song's drums written in the steps. start: the first beat of the bar, on the beat grid; the busiest bars when nothing plays there
export function transcribeDeckDrumsToGrid(hits: readonly (readonly number[])[], start: number, stepSec: number, steps: 16 | 32 = 16): DrumStep[][] {
  const grid = empty(), long = steps * stepSec, half = stepSec / 2; if (!hits.length) return grid;
  const count = new Map<number, number>(); for (const [t] of hits) { const w = Math.floor((t - start + half) / long); count.set(w, (count.get(w) ?? 0) + 1); }
  const t0 = start + long * (count.has(0) ? 0 : [...count].sort((a, b) => b[1] - a[1])[0][0]), hats = hits.filter((h) => h[2] === 2);
  for (const [t, v = 0.75, kind = 0, part] of hits) {
    const k = Math.round((t - t0) / stepSec); if (k < 0 || k >= steps) continue;
    const room = kind === 2 ? (hats.find((h) => h[0] > t + 0.01)?.[0] ?? t + 1) - t : 1;
    for (const [ch, x] of forHit(kind, v, room, part)) { const level = x > 0.78 ? 3 : x > 0.4 ? 2 : 1; for (let i = k; i < 32; i += steps) if (level > grid[ch][i].level) grid[ch][i] = { level, flam: 1, prob: 100 }; }
  }
  return grid;
}

const lift = (bus: DrumBus) => (1 + 0.35 * bus.punch) / 1.1225; // a harder squeeze is played louder; 1 at rest
const bend = (amount: number) => { const c = new Float32Array(1025), k = 1 + amount * 9, n = Math.tanh(k); for (let i = 0; i < 1025; i++) c[i] = amount < 0.01 ? i / 512 - 1 : Math.tanh((i / 512 - 1) * k) / n; return c; };
// crush: a staircase, odd number of levels, silence stays at zero
const steps = (amount: number) => { const c = new Float32Array(4097), n = Math.round(2 ** (11 - 9 * amount)); for (let i = 0; i < 4097; i++) { const x = i / 2048 - 1; c[i] = amount < 0.01 ? x : Math.round(x * n) / n; } return c; };
// one knob for the filter of a strip or of the whole machine
const tuneFilter = (f: BiquadFilterNode, x: number, now: number) => { let v = 20000; if (x < -0.01) { f.type = "lowpass"; v = 20000 * Math.pow(2, x * 8); } else if (x > 0.01) { f.type = "highpass"; v = 20 * Math.pow(2, x * 9.5); } else f.type = "lowpass"; f.Q.value = 0.9; const hz = Math.min(v, 0.45 * f.context.sampleRate); if (now < 0) f.frequency.value = hz; else f.frequency.setTargetAtTime(hz, now, 0.02); }; // now < 0: at once
// what the desk holds back: two shapers at 2.9 ms and the compressor at 6 ms, measured in Chrome. The machine strikes that much earlier
const DESK_LATE = 0.0118;
// the eight channels, their room, their echo and the glue: the same desk live and in a file
function desk(c: BaseAudioContext, channels: readonly DrumChannelParams[], drive: number, volume: number, bus: DrumBus, bpm: number) {
  const room = c.createGain(), conv = c.createConvolver(), warm = c.createWaveShaper(), glue = c.createDynamicsCompressor(), master = c.createGain(), out = c.createGain();
  conv.buffer = buildReverbImpulse(c, 1.8, 2.5); room.gain.value = 0.65; warm.curve = bend(drive * 0.6); warm.oversample = "2x"; glue.threshold.value = -6 - 18 * bus.punch; glue.ratio.value = 2 + 4 * bus.punch; glue.attack.value = 0.006; glue.release.value = 0.12; master.gain.value = volume * 0.6 * lift(bus);
  room.connect(conv).connect(glue); warm.connect(glue);
  // one echo for the whole machine: input -> delay -> soft -> thin -> back -> delay, and thin -> glue
  const echoIn = c.createGain(), delay = c.createDelay(4), back = c.createGain(), soft = c.createBiquadFilter(), thin = c.createBiquadFilter();
  delay.delayTime.value = Math.min(3.9, bus.echoBeats * 60 / bpm); back.gain.value = bus.echoBack; soft.type = "lowpass"; soft.frequency.value = 3600; thin.type = "highpass"; thin.frequency.value = 180;
  echoIn.connect(delay).connect(soft).connect(thin); thin.connect(back).connect(delay); thin.connect(glue);
  // after the glue: crush, then the filter of the whole machine, then the master
  const crush = c.createWaveShaper(), flt = c.createBiquadFilter();
  crush.curve = steps(bus.crush); tuneFilter(flt, bus.filter, -1); glue.connect(crush).connect(flt).connect(master).connect(out);
  const strips = channels.map((p) => {
    const sat = c.createWaveShaper(), flt = c.createBiquadFilter(), pan = c.createStereoPanner(), level = c.createGain(), send = c.createGain(), echo = c.createGain(); sat.curve = bend(p.drive); sat.oversample = "2x"; tuneFilter(flt, p.filter, -1); pan.pan.value = p.pan; level.gain.value = p.level; send.gain.value = p.reverb * 0.55; echo.gain.value = p.echo * 0.7;
    sat.connect(flt).connect(pan).connect(level).connect(warm); level.connect(send).connect(room); level.connect(echo).connect(echoIn); return { sat, flt, pan, level, send, echo };
  });
  return { strips, warm, glue, crush, flt, delay, back, master, out, open: null as GainNode | null };
}
type Desk = ReturnType<typeof desk>;
export interface Hit { ch: DrumChannelIdx; v: number; at: number; rate?: number }
interface Pack { bars: 1 | 2; steps: [number, number, number, number, number, number, number, When][] } // a pattern as it is saved: only the steps that play
const pack = (p: Pat): Pack => ({ bars: p.bars, steps: p.grid.flatMap((r, ch) => r.flatMap((s, i) => (s.level ? [[ch, i, s.level, s.flam, s.prob, s.tune ?? 0, s.shift ?? 0, s.when ?? ""] as Pack["steps"][number]] : []))) });
function unpack(o: unknown): Pat | null {
  const q = o as Pack | null; if (!q || !Array.isArray(q.steps)) return null; const grid = empty(), num = (x: unknown, a: number, b: number, d: number) => (typeof x === "number" && x >= a && x <= b ? x : d);
  for (const s of q.steps) if (Array.isArray(s) && grid[s[0]]?.[s[1]]) grid[s[0]][s[1]] = { level: Math.round(num(s[2], 0, 3, 0)) as DrumStep["level"], flam: Math.round(num(s[3], 1, 4, 1)) as DrumStep["flam"], prob: num(s[4], 1, 100, 100), tune: num(s[5], -12, 12, 0), shift: num(s[6], -0.45, 0.45, 0), when: typeof s[7] === "string" ? s[7] : "" };
  return { grid, bars: q.bars === 2 ? 2 : 1 };
}

export class VstDrumInstance extends VstBase {
  kit: DrumKit = "909";
  patternId: DrumPatternId = "house";
  playing = false;
  swing = 0.12;
  masterDrive = 0.2;
  masterVolume = 0.9;
  follow = false; // plays the drums of the song, hit for hit
  mix = 0.5; // 0 the drums of the song, 0.5 both, 1 the machine
  replaced: [boolean, boolean, boolean] = [true, true, true]; // kick, snare, hats: those left out stay the ones of the song
  selectedCh: DrumChannelIdx = 0;
  channels: DrumChannelParams[] = DRUM_CHANNELS.map((c) => ({ tune: 0, decay: 1, tone: 1, drive: c.idx === 0 ? 0.12 : 0.04, level: 0.92, pan: [0, 0, 0, 0.1, -0.18, 0.2, -0.25, 0.28][c.idx], reverb: [1, 2, 7].includes(c.idx) ? 0.2 : 0.04, filter: 0, echo: 0, len: 0, mute: false, solo: false }));
  pats: Pat[] = Array.from({ length: 8 }, (_, i): Pat => ({ grid: i ? empty() : buildDrumPattern("house"), bars: 1 })); // A to H
  cur = 0; // the one on screen
  chain: number[] = [];
  chained = false; // plays the chain, else the pattern on screen
  speed: 0.5 | 1 | 2 = 1;
  roll: { ch: number; div: number } | null = null; // held by a hand
  autoFill: 0 | 4 | 8 | 16 = 0; // a break at the end of every so many bars
  fillKind: FillKind = "roll";
  rec = false; // what the hand plays is written
  bus: DrumBus = { ...BUS_REST };
  bank = ""; // the machine recorded in the user's folder that gave its sounds
  from: (string | null)[] = Array(8).fill(null); // where each voice takes its sound: null the kit, "kit:808", "file:<path>"
  private files = new Map<string, Sound | null>(); // null while it is being read
  private reading: Promise<void> | null = null;
  private past: Pat[][] = [];
  private ahead: Pat[][] = [];
  private filled: { bar: number; grid: DrumStep[][]; of: DrumStep[][] } | null = null;
  private lastI = 0;
  private brk = -1; // the bar of the break asked by hand
  private row: DrumStep[] | null = null; // the voice that was copied
  songKit: { name: string; sounds: (Sound | null)[] } | null = null;
  private live: Desk | null = null;
  private to: AudioNode | null = null;
  private home: AudioNode | null = null; // where it plays when it follows no deck, in place of the mixer
  playInto(n: AudioNode | null): void { this.home = n; this.settle(); }
  private made: { key: string; b: AudioBuffer }[] = [];
  private timer: ReturnType<typeof setInterval> | null = null;
  private seen = "";
  private hats: { from: unknown; list: { at: number; v: number; kind: number; part?: number; room: number }[] } | null = null;

  constructor(engine: DJEngine, gate = "vstdrum") {
    super(engine);
    onJamTick(engine, (d, a, b) => { if (!this.closed) this.tick(d, a, b); });
    onModuleGate(gate, (open) => { this.closed = !open; if (!open) this.shut(); }, engine.lifeSignal);
    engine.lifeSignal.addEventListener("abort", () => { this.closed = true; this.shut(); }, { once: true });
  }
  private table(): Desk {
    if (this.live) return this.live; const t = (this.live = desk(this.engine.ctx, this.channels, this.masterDrive, this.masterVolume, this.bus, this.bpm()));
    void this.engine.ctx.resume(); this.listen(t.out); this.to = null; this.settle(); return t;
  }
  stopAll(): void { this.mix = 0.5; this.shut(); } // the Stop of the panel: the rhythm, what still rings, and the drums of the song come back
  private shut(): void {
    this.playing = false; this.follow = false; this.roll = null; this.brk = -1; this.take(null, [], 1); this.wake(); const t = this.live; this.live = null; this.to = null; this.tap = null;
    if (t) { t.out.gain.setTargetAtTime(0, this.engine.ctx.currentTime, 0.03); setTimeout(() => t.out.disconnect(), 300); }
  }

  // ---------- the sounds ----------
  private sound(ch: DrumChannelIdx): AudioBuffer {
    const p = this.channels[ch], f = this.from[ch] ?? null; let own: Sound | null = null, kit: DrumKit = this.kit;
    if (f && f.startsWith("file:")) own = this.files.get(f.slice(5)) ?? null; // a recording of the user's folder
    else if (f && f.startsWith("kit:")) kit = f.slice(4) as DrumKitId; // that voice of another kit
    else if (this.kit === "song") own = this.songKit?.sounds[ch] ?? null; // a hit of the song
    const key = `${f ?? this.kit}${own?.name ?? ""}${own ? own.l.length : 0}|${p.tune}|${p.decay.toFixed(3)}|${p.tone.toFixed(3)}`; if (this.made[ch]?.key === key) return this.made[ch].b;
    const c = this.engine.ctx, sr = own?.rate ?? c.sampleRate; let l: Float32Array, r: Float32Array;
    if (own) { // a hit of the song or a recording: slower or faster, shorter, duller or brighter
      const up = 2 ** (p.tune / 12), n = Math.min(Math.floor(own.l.length / up), Math.round(sr * 4)), end = Math.min(n, Math.round(n * Math.min(1, p.decay))), k = 1 - Math.exp((-2 * Math.PI * 2600) / sr);
      [l, r] = [own.l, own.r].map((x) => { const y = new Float32Array(end); let low = 0; for (let i = 0; i < end; i++) { const t = i * up, j = t | 0, v = x[j] + ((x[j + 1] ?? 0) - x[j]) * (t - j); low += (v - low) * k; y[i] = (low + (v - low) * p.tone) * DRUM_LEVEL[ch] * Math.min(1, (end - 1 - i) / (sr * 0.02)); } return y; }) as [Float32Array, Float32Array];
    } else [l, r] = drumVoice(kit === "song" ? "violator90" : kit, ch, p.tune, p.decay, p.tone, sr);
    const b = c.createBuffer(2, l.length, sr); b.copyToChannel(l as Float32Array<ArrayBuffer>, 0); b.copyToChannel(r as Float32Array<ArrayBuffer>, 1); this.made[ch] = { key, b }; return b;
  }
  private strike(c: BaseAudioContext, t: Desk, h: Hit): void {
    const s = c.createBufferSource(), g = c.createGain(), at = Math.max(c.currentTime, h.at), loose = this.bus.human; s.buffer = this.sound(h.ch);
    s.playbackRate.value = (h.rate ?? 1) * (loose ? 2 ** ((Math.random() - 0.5) * 0.05 * loose) : 1); g.gain.value = h.v * (loose ? 1 - Math.random() * 0.22 * loose : 1); s.connect(g).connect(t.strips[h.ch].sat); s.start(at);
    if (h.ch === 4 || h.ch === 5) { t.open?.gain.setTargetAtTime(0, at, 0.006); t.open = h.ch === 5 ? g : null; } // the closed hat stops the open one
  }
  // the recordings named by the voices that are not in memory yet, four at a time; until then the voice keeps the sound of the kit
  fetchFiles(): Promise<void> {
    const todo = [...new Set(this.from.flatMap((f) => (f?.startsWith("file:") && !this.files.has(f.slice(5)) ? [f.slice(5)] : [])))]; if (!todo.length) return this.reading ?? Promise.resolve();
    for (const f of todo) this.files.set(f, null);
    const one = async () => {
      for (let f = todo.shift(); f; f = todo.shift()) try {
        const b = await this.engine.ctx.decodeAudioData(f.startsWith("cell:") ? (await readSoundWav(f.slice(5))) ?? new ArrayBuffer(0) : await fetchSample(f)), n = Math.min(b.length, Math.round(b.sampleRate * 4)), l = b.getChannelData(0).slice(0, n), r = b.numberOfChannels > 1 ? b.getChannelData(1).slice(0, n) : l;
        let top = 1e-4; for (const x of [l, r]) for (const v of x) if (Math.abs(v) > top) top = Math.abs(v); for (const x of new Set([l, r])) for (let i = 0; i < n; i++) x[i] *= 0.9 / top;
        this.files.set(f, { l, r, rate: b.sampleRate, root: 60, name: f, loop: false } as Sound);
      } catch { this.files.delete(f); this.from = this.from.map((x) => (x === `file:${f}` ? null : x)); }
    };
    return (this.reading = Promise.all([one(), one(), one(), one()]).then(() => {
      this.reading = null; for (const f of this.files.keys()) if (this.files.size > 96 && !this.from.includes(`file:${f}`)) this.files.delete(f);
      this.ready();
    }));
  }
  setSource(ch: DrumChannelIdx, from: string | null): Promise<void> { this.from = this.from.map((f, i) => (i === ch ? from : f)); return this.fetchFiles(); }
  setBank(name: string, files: readonly (string | null)[]): Promise<void> { this.bank = name; this.from = Array.from({ length: 8 }, (_, i) => (files[i] ? `file:${files[i]}` : null)); return this.fetchFiles(); }
  ready(): void { if (this.closed) return; this.table(); void this.fetchFiles(); this.channels.forEach((_, ch) => this.sound(ch as DrumChannelIdx)); } // the hand comes near: the eight sounds are made now, not at the first hit
  hit(ch: DrumChannelIdx, vel = 0.95, when = 0): void {
    if (this.closed) return; this.strike(this.engine.ctx, this.table(), { ch, v: vel, at: when - DESK_LATE });
    if (this.rec && this.playing && !this.chained) this.setStep(ch, Math.floor((this.stepNow(0.125, 32 * this.bars) + 1) / 2) % (16 * this.bars), { level: vel > 0.9 ? 3 : vel > 0.5 ? 2 : 1 }); // written on the nearest step
  }
  setKit(k: DrumKit): void { this.kit = k; this.bank = ""; this.from = Array(8).fill(null); }
  async useSongKit(ref = refOf(this.activeDeck()), wanted = () => true): Promise<string> { // the best hits of a song (the one on the deck), on the eight pads
    if (!ref) return "Charge un morceau dont les stems sont prêts.";
    const cuts = (await cutsOf(ref)).filter((c) => c.kind === "hit"), of = (w: string) => cuts.filter((c) => c.label === w), k = of("Grosse caisse"), s = of("Caisse claire"), h = of("Charleston").sort((a, b) => a.sec - b.sec);
    if (!cuts.length) return "La batterie de ce morceau n'a pas encore été lue.";
    const pick = [k[0], s[0], s[1] ?? s[0], s[2] ?? h[1], h[0], h[h.length - 1], k[1] ?? k[0], h[h.length - 1]], sounds = await Promise.all(pick.map((c) => (c ? openCut(ref, c).catch(() => null) : null)));
    if (!wanted()) return ""; // another kit was chosen in the meantime
    this.songKit = { name: ref.name, sounds: sounds.map((x, i) => x && { ...x, name: `${ref.name}${pick[i]!.at}` }) }; this.setKit("song"); return `Kit fait avec les frappes de « ${ref.name} ».`;
  }

  // ---------- what plays ----------
  get grid(): DrumStep[][] { return this.pats[this.cur].grid; }
  set grid(g: DrumStep[][]) { this.write({ grid: g }); }
  get bars(): 1 | 2 { return this.pats[this.cur].bars; }
  set bars(b: 1 | 2) { this.write({ bars: b }); }
  private write(p: Partial<Pat>, n = this.cur): void { this.past = [...this.past.slice(-79), this.pats]; this.ahead = []; this.pats = this.pats.map((x, i) => (i === n ? { ...x, ...p } : x)); }
  undo(): boolean { const p = this.past.pop(); if (!p) return false; this.ahead.push(this.pats); this.pats = p; return true; }
  redo(): boolean { const p = this.ahead.pop(); if (!p) return false; this.past.push(this.pats); this.pats = p; return true; }
  get canUndo(): boolean { return this.past.length > 0; }
  get canRedo(): boolean { return this.ahead.length > 0; }
  private get song(): boolean { return this.chained && this.chain.length > 1; }
  private placeOf(s: number): { pat: number; step: number; turn: number } { const n = 16 * this.bars; return this.song ? chainAt(s, this.chain, this.pats.map((p) => p.bars)) : { pat: this.cur, step: mod(s, n), turn: Math.floor(s / n) }; }
  private span(): number { return this.song ? this.chain.reduce((n, k) => n + this.pats[k].bars, 0) : this.bars; } // bars before it all starts again

  private stepHits(i: number, at: number, stepSec: number): Hit[] {
    const out: Hit[] = [], solo = this.channels.some((c) => c.solo), sw = swingOf(i, this.swing * 0.94), held = this.roll; this.lastI = i;
    if (held) for (const x of rollTimes(i, held.div)) out.push({ ch: held.ch as DrumChannelIdx, v: 0.85, at: at + x * stepSec });
    const from: [number, number][] = this.speed === 1 ? [[i, 0]] : this.speed === 2 ? [[2 * i, 0], [2 * i + 1, 0.5]] : mod(i, 2) ? [] : [[i / 2, 0]]; // the written steps heard in this one
    for (const [s, off] of from) {
      const where = this.placeOf(s), bar = Math.floor(s / 16), filling = bar === this.brk || (this.autoFill > 0 && mod(bar, this.autoFill) === this.autoFill - 1); let grid = this.pats[where.pat].grid;
      if (filling) { // the bar that plays, its second half made a break: drawn once for each bar
        if (this.filled?.bar !== bar || this.filled.of !== grid) { const a = Math.floor(where.step / 16) * 16; this.filled = { bar, of: grid, grid: fillOf(grid.map((r) => r.slice(a, a + 16)), this.fillKind, 16, 8, Math.random) }; }
        grid = this.filled.grid;
      }
      this.channels.forEach((c, ch) => {
        if (c.mute || (solo && !c.solo) || held?.ch === ch) return; const own = c.len > 0 && !filling, q = grid[ch][own ? mod(s, c.len) : filling ? where.step % 16 : where.step];
        if (!q?.level || (q.prob < 100 && Math.random() * 100 > q.prob) || !plays(q.when, own ? Math.floor(s / c.len) : where.turn, filling)) return;
        for (let f = 0; f < q.flam; f++) out.push({ ch: ch as DrumChannelIdx, v: [0, 0.42, 0.78, 1.05][q.level] * (f ? 0.78 : 1), at: at + (sw + off + (q.shift ?? 0) + f / q.flam / (this.speed === 2 ? 2 : 1)) * stepSec, rate: q.tune ? 2 ** (q.tune / 12) : undefined });
      });
    }
    return out;
  }

  // ---------- patterns, breaks, tools ----------
  fill(kind?: FillKind): void { if (kind) this.fillKind = kind; const s = Math.floor(this.lastI * this.speed); this.filled = null; this.brk = Math.floor(s / 16) + (mod(s, 16) >= 11 ? 1 : 0); } // too late in this bar: the next one
  setRoll(ch: number | null, div = 1): void { this.roll = ch === null ? null : { ch, div }; }
  select(n: number): void { this.cur = mod(n, 8); }
  copyTo(n: number): void { this.write({ ...this.pats[this.cur] }, n); }
  toggleChain(n: number): void { if (this.chain.length < 16) this.chain = [...this.chain, n]; }
  clearChain(): void { this.chain = []; this.chained = false; }
  setChained(on: boolean): void { this.chained = on && this.chain.length > 1; }
  mixWith(n: number, x: number): void { this.grid = blend(this.grid, this.pats[n].grid, x, Math.random); }
  humaneAll(amount: number): void { const n = 16 * this.bars; this.grid = this.grid.map((r) => (amount ? humane(r, n, amount, Math.random) : straight(r, n))); }
  private lenOf(ch: DrumChannelIdx): number { return this.channels[ch].len || 16 * this.bars; }
  private setRow(ch: DrumChannelIdx, r: DrumStep[]): void { const twin = this.bars === 1 && !this.channels[ch].len; this.grid = this.grid.map((x, c) => (c === ch ? r.map((q, i) => (twin && i > 15 ? r[i - 16] : q)) : x)); } // one bar: the second half stays its copy
  tool(ch: DrumChannelIdx, t: VoiceTool): void {
    const r = this.grid[ch], n = this.lenOf(ch), rnd = Math.random;
    this.setRow(ch, t === "left" ? turned(r, -1, n) : t === "right" ? turned(r, 1, n) : t === "back" ? backwards(r, n) : t === "twice" ? twice(r, n) : t === "half" ? half(r, n) : t === "less" ? thinner(r, n, rnd) : t === "more" ? thicker(r, n, rnd) : t === "human" ? humane(r, n, 0.6, rnd) : t === "straight" ? straight(r, n) : empty()[0]);
  }
  euclid(ch: DrumChannelIdx, hits: number, turn = 0): void { this.setRow(ch, euclidRow(this.grid[ch], hits, this.lenOf(ch), turn)); }
  copyRow(ch: DrumChannelIdx): void { this.row = this.grid[ch]; }
  pasteRow(ch: DrumChannelIdx): boolean { if (!this.row) return false; this.setRow(ch, this.row); return true; }
  get canPaste(): boolean { return !!this.row; }
  midi(): Blob { return new Blob([midiOf(this.grid, 16 * this.bars, this.bpm(), this.swing * 0.94) as Uint8Array<ArrayBuffer>], { type: "audio/midi" }); }
  private hitsOf(d: Deck, from: number, to: number): Hit[] { // seconds of the song
    const all = d.stemNotes?.drums ?? []; if (this.hats?.from !== all) { const hats = all.filter((h) => h[2] === 2); let j = 0; this.hats = { from: all, list: all.map(([at, v, kind, part]) => { if (kind !== 2) return { at, v, kind, part, room: 1 }; while (j < hats.length && hats[j][0] <= at + 0.01) j++; return { at, v, kind, part, room: (hats[j]?.[0] ?? at + 1) - at }; }) }; }
    const solo = this.channels.some((c) => c.solo);
    return between(this.hats.list, from, to).filter((h) => this.replaced[h.kind] && (h.v > 0.14 || h.kind < 2)).flatMap((h) => forHit(h.kind, h.v, h.room, h.part).filter(([ch]) => !this.channels[ch].mute && (!solo || this.channels[ch].solo)).map(([ch, v]) => ({ ch, v: 0.4 + 0.65 * v, at: h.at })));
  }
  // early: half a step ahead, so that a step moved forward is still sent in time
  private during(d: Deck, from: number, to: number, early = 0): Hit[] { const u = 15 / d.bpm; return [...(this.playing && d.bpm > 0 ? gridSteps(d.beatGridOffset - early * u, u, from, to).flatMap((i) => this.stepHits(i, d.beatGridOffset + i * u, u)) : []), ...(this.follow ? this.hitsOf(d, from, to) : [])]; }
  private tick(d: Deck, from: number, to: number): void {
    if (this.closed || d !== this.activeDeck() || (!this.playing && !this.follow)) return;
    if (this.seen !== `${d === this.engine.deckA}${d.stemHash}${d.stemReady}`) this.settle();
    const t = this.table(); this.time(t); for (const h of this.during(d, from, to, 0.5)) this.strike(this.engine.ctx, t, { ...h, at: songToCtx(d, h.at) - DESK_LATE });
    if (this.picks()) { const i = d.stemIndex("drums"); for (const x of this.dips(d, from, to)) d.duckStemAt(i, Math.max(this.engine.ctx.currentTime, songToCtx(d, x.at) - 0.004), x.depth, x.sec * 1.4); }
  }
  private picks(): boolean { return this.follow && this.replaced.some((x) => !x); } // only some of the hits: the drums of the song dip just there
  private dips(d: Deck, from: number, to: number) { return dipsOf(between((d.stemNotes?.drums ?? []).map(([at, v, kind]) => ({ at, v, kind })), from, to).filter((h) => this.replaced[h.kind] && (h.v > 0.14 || h.kind < 2)), Math.max(0, Math.min(1, 2 * this.mix - 1))); }
  setReplaced(kind: 0 | 1 | 2, on: boolean): void { const next = [...this.replaced] as typeof this.replaced; next[kind] = on; if (!next.some(Boolean)) return; this.replaced = next; if (!this.follow) this.setFollow(true); this.settle(); }
  async engrave(): Promise<string> { // the machine takes the place of the drums for the whole song, in every module
    const d = this.activeDeck(), i = d?.stemReady ? d.stemIndex("drums") : -1; if (!d || i < 0 || (!this.follow && !this.playing)) return "Lance d'abord un rythme, ou « Sa batterie, mes sons », sur un morceau dont les stems sont prêts.";
    const some = this.picks(), late = DESK_LATE, { s } = await this.print(true), k = Math.round(late * 44100); await graft(d, [i], [s[0].subarray(k), s[1].subarray(k)], some ? 1 : Math.min(1, 2 - 2 * this.mix), Math.min(1, 2 * this.mix), some ? this.dips(d, 0, d.duration) : []);
    this.playing = false; this.setFollow(false); return "C'est gravé : la batterie du morceau est maintenant la tienne dans tous les modules, jusqu'à ce que tu rendes l'original.";
  }
  private wake(): void {
    const need = !this.closed && this.playing;
    if (need && !this.timer) this.timer = setInterval(() => { const d = this.activeDeck(); if (d?.playing && d.bpm > 0) { this.next = 0; return; } const u = 15 / this.bpm(), t = this.table(); this.time(t); for (const { i, at } of this.due(u)) for (const h of this.stepHits(i, at, u)) this.strike(this.engine.ctx, t, h); }, 40);
    else if (!need && this.timer) { clearInterval(this.timer); this.timer = null; }
  }
  private time(t: Desk): void { const v = Math.min(3.9, (this.bus.echoBeats * 60) / this.bpm()); if (Math.abs(t.delay.delayTime.value - v) > 0.002) t.delay.delayTime.setTargetAtTime(v, this.engine.ctx.currentTime, 0.08); } // the echo follows the tempo
  // where it plays, and how much of the song's own drums is left
  private settle(): void {
    const d = this.activeDeck(), i = d?.stemReady ? d.stemIndex("drums") : -1, on = (this.playing || this.follow) && !this.closed, linked = on && i >= 0 && (this.follow || this.mix > 0.5); this.seen = d ? `${d === this.engine.deckA}${d.stemHash}${d.stemReady}` : "";
    if (on && d && !d.stemReady && (this.follow || this.mix > 0.5) && d.stemCached && d.stemStatus !== "working") void d.ensureStems();
    if (linked && !d!.stemsActive) d!.setStemsActive(true);
    this.take(d, linked && !this.picks() ? [i] : [], Math.min(1, 2 - 2 * this.mix)); this.wake(); const t = this.live; if (!t) return;
    const to = (linked ? d!.stemInput(i) : null) ?? this.home ?? this.engine.mixInput; if (to !== this.to) { if (this.to) t.out.disconnect(this.to); t.out.connect(to); this.to = to; }
    this.relevel();
  }
  protected relevel(): void { this.live?.out.gain.setTargetAtTime(Math.min(1, 2 * this.mix) * this.loud, this.engine.ctx.currentTime, 0.03); }
  togglePlay(): void { this.playing = !this.playing; this.next = 0; if (this.playing) this.table(); this.settle(); }
  setFollow(on: boolean): void { this.follow = on; if (on && this.sync === "free") this.sync = "auto"; if (on) { this.playing = false; if (this.mix <= 0.5) this.mix = 1; this.table(); } else this.mix = 0.5; this.settle(); }
  setMix(x: number): void { this.mix = Math.max(0, Math.min(1, x)); this.settle(); }
  setSync(s: SyncSource): void { this.sync = s; if (s === "free") { this.follow = false; this.mix = 0.5; } this.settle(); }
  get head(): { pat: number; step: number } | null { return this.playing ? this.placeOf(Math.floor(this.stepNow(0.25, 32 * this.span()) * this.speed)) : null; } // the pattern and the step heard now
  get currentStep(): number { const h = this.head; return h && h.pat === this.cur ? h.step : -1; }
  status(): string {
    const d = this.activeDeck(); if (!this.follow && this.mix <= 0.5) return ""; if (!d?.name) return "Charge un morceau sur la platine."; if (d.stemStatus === "working") return "Les stems se chargent…"; if (!d.stemReady) return "Ce morceau n'a pas encore de stems : prépare-le dans Préparation.";
    return this.follow && !d.stemNotes?.drums?.length ? "La batterie de ce morceau n'a pas encore été lue." : this.follow && !d.playing ? "Lance la platine : la machine joue sa batterie." : "";
  }
  captureDeckDrums(): string {
    const d = this.activeDeck(), hits = d?.stemNotes?.drums ?? []; if (!d?.name) return "Charge d'abord un morceau sur la platine."; if (!hits.length || !d.bpm) return "La batterie de ce morceau n'a pas encore été lue : prépare ses stems dans Préparation.";
    const u = 15 / d.bpm, bar = 16 * this.bars * u; this.grid = transcribeDeckDrumsToGrid(hits, d.beatGridOffset + Math.floor((d.position() - d.beatGridOffset) / bar) * bar, u, this.bars === 2 ? 32 : 16); this.follow = false; if (!this.playing) this.togglePlay();
    return `${this.bars === 2 ? "Deux mesures" : "Une mesure"} de la batterie du morceau : écrite dans les pas.`;
  }

  // ---------- settings ----------
  setBars(b: 1 | 2): void { this.bars = b; }
  setSwing(v: number): void { this.swing = Math.max(0, Math.min(0.65, v)); }
  setSelectedCh(ch: DrumChannelIdx): void { this.selectedCh = ch; }
  setMasterDrive(v: number): void { this.masterDrive = Math.max(0, Math.min(1, v)); if (this.live) this.live.warm.curve = bend(this.masterDrive * 0.6); }
  setMasterVolume(v: number): void { this.masterVolume = Math.max(0, Math.min(1.3, v)); this.live?.master.gain.setTargetAtTime(this.masterVolume * 0.6 * lift(this.bus), this.engine.ctx.currentTime, 0.02); }
  setBus(patch: Partial<DrumBus>): void {
    this.bus = { ...this.bus, ...patch }; const t = this.live, b = this.bus, now = this.engine.ctx.currentTime; if (!t) return;
    if (patch.filter !== undefined) tuneFilter(t.flt, b.filter, now); if (patch.crush !== undefined) t.crush.curve = steps(b.crush); if (patch.echoBeats !== undefined) this.time(t); if (patch.echoBack !== undefined) t.back.gain.setTargetAtTime(b.echoBack, now, 0.02);
    if (patch.punch !== undefined) { t.glue.threshold.setTargetAtTime(-6 - 18 * b.punch, now, 0.03); t.glue.ratio.setTargetAtTime(2 + 4 * b.punch, now, 0.03); t.master.gain.setTargetAtTime(this.masterVolume * 0.6 * lift(b), now, 0.03); }
  }
  setChannelParam(ch: DrumChannelIdx, patch: Partial<DrumChannelParams>): void {
    const p = { ...this.channels[ch], ...patch }, s = this.live?.strips[ch], now = this.engine.ctx.currentTime; this.channels = this.channels.map((c, i) => (i === ch ? p : c)); if (!s) return;
    if (patch.level !== undefined) s.level.gain.setTargetAtTime(p.level, now, 0.015); if (patch.pan !== undefined) s.pan.pan.setTargetAtTime(p.pan, now, 0.015); if (patch.reverb !== undefined) s.send.gain.setTargetAtTime(p.reverb * 0.55, now, 0.02); if (patch.drive !== undefined) s.sat.curve = bend(p.drive); if (patch.filter !== undefined) tuneFilter(s.flt, p.filter, now); if (patch.echo !== undefined) s.echo.gain.setTargetAtTime(p.echo * 0.7, now, 0.02);
  }
  setStep(ch: DrumChannelIdx, step: number, patch: Partial<DrumStep>): void { this.grid = this.grid.map((r, c) => (c === ch ? r.map((s, i) => (i === step ? { ...s, ...patch } : s)) : r)); }
  cycleStep(ch: DrumChannelIdx, step: number): void { this.setStep(ch, step, { level: ((this.grid[ch][step].level + 1) % 4) as DrumStep["level"] }); }
  // a rhythm of the world comes with its own drums, its tempo and its swing
  playWorld(id: string): void { const w = (WORLD_BEATS as Record<string, WorldBeat>)[id]; if (!w) return; this.setKit(w.kit); this.loadPattern(id); this.setSwing(w.swing); if (this.alone()) this.setFreeBpm(w.bpm); if (!this.playing && !this.follow) this.togglePlay(); }
  loadPattern(id: DrumPatternId): void { const bpm = ALBUM_BPM[DM_BEAT_YEAR[id]]; if (bpm && this.alone()) this.setFreeBpm(bpm); this.patternId = id; this.grid = buildDrumPattern(id); }
  clearAll(): void { this.grid = empty(); }
  inventGroove(): void { // the backbone of one pattern, the ornaments of another
    const ids = Object.keys(PATTERNS) as DrumPatternId[], pick = () => buildDrumPattern(ids[Math.floor(Math.random() * ids.length)]), a = pick(), b = pick();
    this.grid = a.map((r, ch) => (ch < 2 ? r : b[ch]).map((s, i) => (ch > 2 && i % 4 && Math.random() < 0.08 ? { ...s, level: s.level ? 0 : 1 } : s)));
  }

  // ---------- to a file, a deck, the studio ----------
  async renderHits(hits: readonly Hit[], sec: number): Promise<[Float32Array, Float32Array]> { // a whole part, struck by this kit
    await this.fetchFiles(); const sr = 44100, c = new OfflineAudioContext(2, Math.round((sec + 1) * sr), sr), t = desk(c, this.channels, this.masterDrive, this.masterVolume, this.bus, this.bpm()); t.out.connect(c.destination);
    for (const h of [...hits].sort((a, b) => a.at - b.at)) this.strike(c, t, h);
    const b = await c.startRendering(), k = Math.round(DESK_LATE * sr); return [b.getChannelData(0).subarray(k), b.getChannelData(1).subarray(k)];
  }
  private async print(whole = false): Promise<{ s: [Float32Array, Float32Array]; bpm: number }> {
    await this.fetchFiles();
    const d = this.activeDeck(), on = (this.follow || whole) && !!d?.name && d.bpm > 0, bpm = on ? d!.bpm : this.bpm(), u = 15 / bpm, bar = 16 * u, from = !on || whole ? 0 : Math.max(0, d!.beatGridOffset + Math.floor((d!.position() - d!.beatGridOffset) / bar) * bar), sec = on ? (whole ? d!.duration : 4 * bar) : (this.song ? this.span() : 2) * bar, loop = !(on && whole), sr = 44100, n = Math.round(sec * sr), xf = 900, late = Math.round(DESK_LATE * sr);
    const hits = on ? this.during(d!, from, from + sec).map((h) => ({ ...h, at: h.at - from })) : gridSteps(0, u, 0, sec).flatMap((i) => this.stepHits(i, i * u, u)), c = new OfflineAudioContext(2, loop ? 2 * n + xf + late : n + sr, sr), t = desk(c, this.channels, this.masterDrive, this.masterVolume, this.bus, bpm); t.out.connect(c.destination);
    for (const k of loop ? [0, 1, 2] : [0]) for (const h of [...hits].sort((a, b) => a.at - b.at)) if (h.at + k * sec < c.length / sr) this.strike(c, t, { ...h, at: h.at + k * sec });
    const b = await c.startRendering(); return { s: loop ? seamless(b, n + late, n, xf) : [b.getChannelData(0), b.getChannelData(1)], bpm };
  }
  private title(bpm: number): string { return `Batterie ${this.bank ? this.bank : this.kit === "song" ? this.songKit?.name ?? "du morceau" : this.kit} ${Math.round(bpm)} BPM`; }
  async exportWav(whole = false): Promise<Blob> { return wavOf((await this.print(whole)).s, 44100); }
  async sendToDeck(side: "A" | "B"): Promise<void> { const { s, bpm } = await this.print(); await this.engine[side === "A" ? "deckA" : "deckB"].load(await wavOf(s, 44100).arrayBuffer(), this.title(bpm)); }
  async sendToStudio(whole = false): Promise<string> { const { s, bpm } = await this.print(whole), title = this.title(bpm); await addSong(wavOf(s, 44100), { title, op: "stems", bpm: Math.round(bpm) }); return `« ${title} » est dans AVA Music Studio.`; }

  snapshot(): Record<string, unknown> { const { kit, patternId, swing, masterDrive, masterVolume, channels, freeBpm, loud, cur, chain, chained, speed, autoFill, fillKind, bus, bank, from } = this; return { kit: kit === "song" ? "909" : kit, patternId, swing, masterDrive, masterVolume, channels, freeBpm, loud, cur, chain, chained, speed, autoFill, fillKind, bus, bank, from, pats: this.pats.map(pack) }; }
  restore(o: Record<string, unknown> | undefined): void {
    if (!o) return; const grid = o.grid as DrumStep[][] | undefined, ch = o.channels as DrumChannelParams[] | undefined;
    if (DRUM_KITS.some((k) => k.id === o.kit)) this.kit = o.kit as DrumKitId; if (typeof o.patternId === "string" && o.patternId in PATTERNS) this.patternId = o.patternId as DrumPatternId;
    for (const k of ["swing", "masterDrive", "masterVolume", "freeBpm", "loud"] as const) if (typeof o[k] === "number") this[k] = o[k];
    if (Array.isArray(grid) && grid.length === 8 && grid.every((r) => r?.length === 32 && r.every((s) => s && s.level >= 0 && s.level < 4 && s.flam >= 1 && s.flam <= 4 && s.prob > 0))) this.pats = this.pats.map((p, i) => (i ? p : { grid, bars: o.bars === 2 ? 2 : 1 })); // saved before there were eight patterns
    if (Array.isArray(o.pats) && o.pats.length === 8) { const all = o.pats.map(unpack); if (all.every((p) => p !== null)) this.pats = all; }
    const nth = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0 && (x as number) < 8; if (nth(o.cur)) this.cur = o.cur; if (Array.isArray(o.chain)) this.chain = o.chain.filter(nth).slice(0, 16); this.chained = o.chained === true && this.chain.length > 1;
    if (o.speed === 0.5 || o.speed === 2) this.speed = o.speed; if (o.autoFill === 4 || o.autoFill === 8 || o.autoFill === 16) this.autoFill = o.autoFill; if (FILLS.some(([k]) => k === o.fillKind)) this.fillKind = o.fillKind as FillKind;
    if (o.bus && typeof o.bus === "object") for (const k of Object.keys(BUS_REST) as (keyof DrumBus)[]) { const v = (o.bus as Record<string, unknown>)[k]; if (typeof v === "number" && Number.isFinite(v)) this.bus[k] = v; }
    if (typeof o.bank === "string") this.bank = o.bank; if (Array.isArray(o.from) && o.from.length === 8 && o.from.every((f) => f === null || typeof f === "string")) this.from = o.from;
    if (Array.isArray(ch) && ch.length === 8) this.channels = this.channels.map((was, i) => Object.fromEntries(Object.entries(was).map(([k, x]) => { const v = ch[i]?.[k as keyof DrumChannelParams]; return [k, typeof v === typeof x ? v : x]; })) as unknown as DrumChannelParams);
  }
}

const machines = new WeakMap<DJEngine, VstDrumInstance>();
export function drumVstOf(engine: DJEngine): VstDrumInstance {
  let m = machines.get(engine); if (m) return m;
  machines.set(engine, (m = new VstDrumInstance(engine))); persist(m, "djsynth.vst.drums.v2", engine.lifeSignal); return m;
}

export function selfTest(): void {
  { const g = transcribeDeckDrumsToGrid([[0, 0.9, 0, 0], [0.5, 0.9, 1, 2], [1, 0.9, 2, 5], [1.5, 0.9, 1]], 0, 0.125); if (!g[2][4].level || g[1][4].level || !g[5][8].level || !g[1][12].level) throw new Error("a hit goes to its own drum, an older reading to its family"); }
  const ok = (x: boolean, m: string) => { if (!x) throw new Error(`vstDrums: ${m}`); };
  const u = 0.125, start = 0.31 + 2, hits = [[start, 0.9, 0], [start + 4 * u - 0.03, 0.9, 1], [start + 6 * u, 0.6, 2], [start + 8 * u, 0.5, 0]], g = transcribeDeckDrumsToGrid(hits, start, u);
  ok(g[0][0].level === 3 && g[1][4].level === 3 && g[2][4].level === 2 && g[0][8].level === 2 && g[0][24].level === 2 && g[5][6].level === 2, "written on the beat grid, in both bars");
  ok(transcribeDeckDrumsToGrid(hits, start + 16 * u, u)[0][0].level === 3, "the busiest bar when nothing plays there");
  ok(DRUM_PATTERNS.length > 40 && DRUM_PATTERNS.every((p) => PATTERNS[p.id].rows.length === 8 && PATTERNS[p.id].rows.every((r) => /^[Ax.\-fr]{16}$/.test(r))), "patterns");
  // the machine itself, without a sound: patterns, chain, undo, tools, what is saved
  const life = new AbortController(), deaf = { ctx: { currentTime: 0 }, lifeSignal: life.signal } as unknown as DJEngine, make = () => new VstDrumInstance(deaf), a = make(), count = (r: DrumStep[]) => r.filter((s) => s.level).length;
  a.setBars(1); a.clearAll(); a.setStep(0, 0, { level: 3, tune: -5, when: "2:1", shift: 0.2 }); a.euclid(4, 5); ok(count(a.grid[4].slice(0, 16)) === 5, "euclid"); a.undo(); ok(!count(a.grid[4]) && a.canRedo, "undo"); a.redo(); ok(count(a.grid[4]) >= 5, "redo");
  a.copyTo(1); a.select(1); a.tool(4, "clear"); a.select(0); ok(count(a.grid[4]) >= 5 && !count(a.pats[1].grid[4]), "a copy lives its own life");
  a.toggleChain(0); a.setChained(true); ok(!a.chained, "no chain of one"); a.toggleChain(1); a.setChained(true); a.setChannelParam(2, { len: 7 }); a.setBus({ crush: 0.4 }); a.copyRow(4); a.pasteRow(6); ok(count(a.grid[6]) === count(a.grid[4]), "paste");
  const b = make(); b.restore(JSON.parse(JSON.stringify(a.snapshot()))); const q = b.pats[0].grid[0][0];
  ok(q.tune === -5 && q.when === "2:1" && q.shift === 0.2 && b.chained && b.chain.join() === "0,1" && b.channels[2].len === 7 && b.bus.crush === 0.4 && count(b.pats[0].grid[4]) === count(a.pats[0].grid[4]), "saved and read back");
  const old = make(); old.restore({ kit: "808", bars: 2, grid: a.grid.map((r) => r.map(({ level, flam, prob }) => ({ level, flam, prob }))), channels: a.channels.map(({ tune, decay, tone, drive, level, pan, reverb, mute, solo }) => ({ tune, decay, tone, drive, level: level * 0.5, pan, reverb, mute, solo })) });
  ok(old.kit === "808" && old.bars === 2 && count(old.grid[4]) === count(a.grid[4]) && old.channels[0].filter === 0 && old.channels[0].level < a.channels[0].level, "a setting saved before the eight patterns");
  life.abort();
}
