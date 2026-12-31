// The effect boxes of a deck: on its whole song, or on one of its stems alone. They belong to the deck (DeckFx.tsx), no module has to be open.
import { cleanInserts, newInsert, type FxChain, type Insert } from "../fxPlugs";
import type { DJEngine } from "./engine";
import type { Deck } from "./Deck";

export type Lane = "song" | "drums" | "bass" | "vocals" | "other" | "guitar" | "piano";
export const LANES: readonly [Lane, string][] = [
  ["song", "Morceau entier"],
  ["drums", "Batterie"],
  ["bass", "Basse"],
  ["vocals", "Voix"],
  ["other", "Synthés"],
  ["guitar", "Guitare"],
  ["piano", "Piano"],
];
export type Side = "A" | "B";
export type FxBoard = Record<Side, Partial<Record<Lane, Insert[]>>>;

const LANE_SET = new Set<string>(LANES.map(([l]) => l));
const STORAGE_KEY = "djsynth.vstfx.v1";

export function readBoard(x: unknown): FxBoard {
  const out: FxBoard = { A: {}, B: {} };
  if (!x || typeof x !== "object") return out;
  const obj = x as Record<string, unknown>;
  for (const side of ["A", "B"] as const) {
    const sideObj = obj[side];
    if (!sideObj || typeof sideObj !== "object") continue;
    const s = sideObj as Record<string, unknown>;
    for (const lane of Object.keys(s)) {
      if (!LANE_SET.has(lane)) continue;
      const cleaned = cleanInserts(s[lane]);
      if (cleaned.length > 0) (out[side] as Record<string, Insert[]>)[lane] = cleaned;
    }
  }
  return out;
}

export function laneIndex(lane: Lane, find: (name: string) => number): number | null {
  if (lane === "song") return -1;
  const i = find(lane);
  return i < 0 ? null : i;
}

export class VstFxRack {
  readonly board: FxBoard;
  private plugged: Record<Side, Map<number, FxChain>> = { A: new Map(), B: new Map() };
  private seen: Record<Side, string> = { A: "", B: "" };
  private lastClock: Record<Side, { at: number; beat: number; bpm: number } | null> = { A: null, B: null };
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(private engine: DJEngine) {
    this.board = readBoard(this.loadStorage());
    this.timer = setInterval(() => this.tick(), 120);
    engine.lifeSignal.addEventListener("abort", () => {
      if (this.timer) clearInterval(this.timer);
    });
  }

  private loadStorage(): unknown {
    try {
      if (typeof localStorage !== "undefined") return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    } catch { /* ignore */ }
    return {};
  }

  private saveStorage(): void {
    try {
      if (typeof localStorage !== "undefined") localStorage.setItem(STORAGE_KEY, JSON.stringify(this.board));
    } catch { /* ignore */ }
  }

  list(side: Side, lane: Lane): readonly Insert[] {
    return this.board[side]?.[lane] ?? [];
  }

  set(side: Side, lane: Lane, list: readonly Insert[]): void {
    const cleaned = cleanInserts(list);
    if (cleaned.length > 0) this.board[side][lane] = cleaned;
    else delete this.board[side][lane];
    this.apply(side);
    this.saveStorage();
    if (lane !== "song" && cleaned.length > 0) {
      const deck = this.deck(side);
      if (deck.stemReady && !deck.stemsActive) deck.setStemsActive(true);
    }
  }

  chain(side: Side, lane: Lane): FxChain | undefined {
    const idx = laneIndex(lane, (n) => this.deck(side).stemIndex(n));
    if (idx === null) return undefined;
    return this.plugged[side].get(idx);
  }

  has(side: Side, lane: Lane): boolean {
    const deck = this.deck(side);
    if (lane === "song") return deck.name !== "";
    return deck.stemIndex(lane) >= 0;
  }

  status(side: Side): string {
    const deck = this.deck(side);
    if (!deck.name) return "Charge un morceau sur la platine " + side + ".";
    const lanes = Object.keys(this.board[side] ?? {}) as Lane[];
    const hasStemFx = lanes.some((l) => l !== "song" && (this.board[side]?.[l]?.length ?? 0) > 0);
    if (hasStemFx && !deck.stemReady) {
      if (deck.stemStatus === "working" || deck.stemCached) return "Les stems arrivent…";
      return "Prépare les stems de ce morceau pour traiter un instrument seul.";
    }
    return "";
  }

  clear(side: Side): void {
    this.board[side] = {};
    this.apply(side);
    this.saveStorage();
  }

  private deck(side: Side): Deck {
    return side === "A" ? this.engine.deckA : this.engine.deckB;
  }

  private apply(side: Side): void {
    const deck = this.deck(side);
    const map = this.plugged[side];
    const wanted = new Map<number, Insert[]>();
    for (const lane of Object.keys(this.board[side] ?? {}) as Lane[]) {
      const list = this.board[side]?.[lane] ?? [];
      if (list.length === 0) continue;
      const idx = laneIndex(lane, (n) => deck.stemIndex(n));
      if (idx !== null) wanted.set(idx, list);
    }
    for (const [idx, list] of wanted) {
      const chain = deck.vstFxChain(idx);
      map.set(idx, chain);
      chain.set(list);
    }
    for (const [idx, chain] of map) {
      if (!wanted.has(idx)) {
        chain.set([]);
        map.delete(idx);
      }
    }
  }

  private tick(): void {
    for (const side of ["A", "B"] as const) {
      const deck = this.deck(side);
      const hasFx = Object.values(this.board[side] ?? {}).some((l) => l && l.length > 0);
      if (!hasFx) continue;
      const key = `${deck.stemHash}|${deck.stemReady}|${deck.stemsActive}`;
      if (key !== this.seen[side]) {
        this.seen[side] = key;
        this.apply(side);
        if (deck.name) {
          if (deck.stemReady && !deck.stemsActive) deck.setStemsActive(true);
          if (!deck.stemReady && deck.stemCached && deck.stemStatus !== "working") void deck.ensureStems();
        }
      }
      if (deck.playing && deck.bpm > 0) {
        const at = this.engine.ctx.currentTime;
        const beat = (deck.position() - deck.beatGridOffset) * deck.bpm / 60;
        const last = this.lastClock[side];
        const predicted = last ? last.beat + (at - last.at) * last.bpm / 60 : beat;
        const bpmChanged = last ? Math.abs(deck.effectiveBPM - last.bpm) > 0.05 : true;
        const beatDiff = Math.abs(beat - predicted);
        if (beatDiff > 0.02 || bpmChanged) {
          this.lastClock[side] = { at, beat, bpm: deck.effectiveBPM };
          for (const chain of this.plugged[side].values()) {
            if (chain.empty) continue;
            chain.clock({ at, beat, bpm: deck.effectiveBPM });
          }
        }
      }
    }
  }
}

const rackMap = new WeakMap<DJEngine, VstFxRack>();
export function vstFxRackOf(engine: DJEngine): VstFxRack {
  let r = rackMap.get(engine);
  if (!r) {
    r = new VstFxRack(engine);
    rackMap.set(engine, r);
  }
  return r;
}

export function selfTest(): void {
  const b1 = readBoard(null);
  if (Object.keys(b1.A).length !== 0 || Object.keys(b1.B).length !== 0) throw new Error("vstFxRack: readBoard null");
  const b2 = readBoard("x");
  if (Object.keys(b2.A).length !== 0 || Object.keys(b2.B).length !== 0) throw new Error("vstFxRack: readBoard string");
  const b3 = readBoard({ A: { song: [{ id: "nothing" }], drums: "x", foo: [] } });
  if (Object.keys(b3.A).length !== 0) throw new Error("vstFxRack: readBoard garbage");
  const b4 = readBoard({ A: { song: [{ id: "room", on: true, mix: 1, out: 1, p: {} }] } });
  if (!b4.A.song || b4.A.song.length !== 1 || b4.A.song[0].id !== "room") throw new Error("vstFxRack: readBoard valid");
  if (laneIndex("song", () => 1) !== -1) throw new Error("vstFxRack: laneIndex song");
  if (laneIndex("bass", () => 1) !== 1) throw new Error("vstFxRack: laneIndex bass");
  if (laneIndex("bass", () => -1) !== null) throw new Error("vstFxRack: laneIndex null");

  const ac = new AbortController();
  const calls: number[] = [];
  const fakeChain = { set: () => {}, clock: () => {}, watch: () => {}, empty: false };
  const fakeDeck = {
    name: "test", playing: false, bpm: 120, effectiveBPM: 120, beatGridOffset: 0,
    position: () => 0, stemReady: true, stemsActive: false,
    setStemsActive: () => {}, stemHash: "h", stemCached: true, stemStatus: "ok",
    ensureStems: () => Promise.resolve(),
    stemIndex: (n: string) => n === "bass" ? 1 : -1,
    vstFxChain: (i: number) => { calls.push(i); return fakeChain; },
  } as unknown as Deck;
  const fakeEngine = {
    deckA: fakeDeck, deckB: fakeDeck, ctx: { currentTime: 0 }, lifeSignal: ac.signal,
  } as unknown as DJEngine;
  const rack = new VstFxRack(fakeEngine);
  rack.set("A", "bass", [newInsert("room", "a")]);
  if (calls.length !== 1 || calls[0] !== 1) throw new Error("vstFxRack: set bass");
  rack.set("A", "bass", []);
  if (calls.length !== 1) throw new Error("vstFxRack: clear bass");
  ac.abort();
}
