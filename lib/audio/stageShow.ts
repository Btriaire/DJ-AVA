import type { DJEngine } from "./engine";
import type { Deck } from "./Deck";
import { perEngine, tickEvery } from "./perEngine";
import { getMemLevel } from "../memoryGovernor";
import { ensurePrep } from "./remixPrepStore";
import { planShow, nextMove, levelsAt, twoSongs } from "../liveShow";
import type { Move, Force, Owner, Reading } from "../liveShow";

export type SideId = "A" | "B";
export interface SideState { on: boolean; force: Force; moves: Move[]; state: "off" | "wait" | "reading" | "ready" | "nostems" | "empty"; skip: Set<string>; }
type Role = "vocals" | "drums" | "bass" | "other";
interface Held { base: number; set: number; f: number; }
interface Fx { held: Map<number, Held>; left: Map<number, number>; filters: Map<number, number>; throwOn: boolean; doubleMove: Move | null; activated: boolean; }
interface Want { levels: Record<string, number>; filter: number; throw_: boolean; double: boolean; }
interface Persisted { onA: boolean; onB: boolean; forceA: Force; forceB: Force; clean: boolean; }
const SIDES: readonly SideId[] = ["A", "B"];
const KEY = "djsynth.stage.v1";
function hasKey(o: object, k: string): o is object & Record<string, unknown> { return k in o; }
function readForce(v: unknown): Force { return v === 1 || v === 2 || v === 3 ? v : 2; }
function roleOf(name: string): Role { const n = name.toLowerCase(); if (n.includes("vocal")) return "vocals"; if (n.includes("drum")) return "drums"; if (n.includes("bass")) return "bass"; return "other"; }
function defaults(): Persisted { return { onA: false, onB: false, forceA: 2, forceB: 2, clean: false }; }
function load(): Persisted {
  const d = defaults();
  try {
    if (typeof localStorage === "undefined") return d;
    const raw = localStorage.getItem(KEY); if (!raw) return d;
    const parsed: unknown = JSON.parse(raw); if (typeof parsed !== "object" || parsed === null) return d;
    if (hasKey(parsed, "onA") && typeof parsed["onA"] === "boolean") d.onA = parsed["onA"];
    if (hasKey(parsed, "onB") && typeof parsed["onB"] === "boolean") d.onB = parsed["onB"];
    if (hasKey(parsed, "forceA")) d.forceA = readForce(parsed["forceA"]);
    if (hasKey(parsed, "forceB")) d.forceB = readForce(parsed["forceB"]);
    if (hasKey(parsed, "clean") && typeof parsed["clean"] === "boolean") d.clean = parsed["clean"];
  } catch { return defaults(); }
  return d;
}
function flat(): Want { return { levels: { vocals: 1, drums: 1, bass: 1, other: 1 }, filter: 0, throw_: false, double: false }; }
function newFx(): Fx { return { held: new Map<number, Held>(), left: new Map<number, number>(), filters: new Map<number, number>(), throwOn: false, doubleMove: null, activated: false }; }
export class StageShow {
  readonly sides: Record<SideId, SideState>;
  clean = false; // asked for by a click: the automatic mixes already share the bass their own way
  version = 0;
  onDouble: ((side: SideId, m: Move, on: boolean) => void) | null = null;
  private owner: Owner = { bass: "A", vocals: "A" };
  private readonly readings: Record<SideId, Reading | null> = { A: null, B: null };
  private readonly keys: Record<SideId, string> = { A: "", B: "" };
  private readonly asked: Record<SideId, string> = { A: "", B: "" }; // the song whose stems were asked for, once
  private readonly planKeys: Record<SideId, string> = { A: "", B: "" };
  private readonly fx: Record<SideId, Fx>;
  constructor(private readonly engine: DJEngine) {
    const p = load();
    this.clean = p.clean;
    this.sides = {
      A: { on: p.onA, force: p.forceA, moves: [], state: p.onA ? "wait" : "off", skip: new Set<string>() },
      B: { on: p.onB, force: p.forceB, moves: [], state: p.onB ? "wait" : "off", skip: new Set<string>() },
    };
    this.fx = { A: newFx(), B: newFx() };
    tickEvery(this.engine, 50, () => this.tick());
  }
  setOn(side: SideId, on: boolean): void {
    const s = this.sides[side];
    if (s.on === on) return;
    s.on = on; s.state = on ? "wait" : "off"; this.planKeys[side] = ""; if (!on) this.giveBack(side); this.save(); this.version++;
  }
  setForce(side: SideId, force: Force): void {
    const s = this.sides[side]; if (s.force === force) return; s.force = force; this.save(); this.version++;
  }
  setClean(clean: boolean): void { if (this.clean !== clean) { this.clean = clean; this.save(); this.version++; } }
  toggleSkip(side: SideId, id: string): void { const s = this.sides[side]; if (s.skip.has(id)) s.skip.delete(id); else s.skip.add(id); this.version++; }
  next(side: SideId): Move | null { const s = this.sides[side]; return s.state === "ready" ? nextMove(s.moves, this.deck(side).position(), s.skip) : null; }
  now(side: SideId): Move | null {
    const d = this.deck(side), s = this.sides[side], t = d.position(); if (!s.on || !d.playing) return null;
    for (const m of s.moves) if (m.at <= t && t < m.end && !s.skip.has(m.id)) return m; return null;
  }
  private deck(side: SideId): Deck { return side === "A" ? this.engine.deckA : this.engine.deckB; }
  private save(): void {
    try {
      if (typeof localStorage === "undefined") return;
      const data: Persisted = { onA: this.sides.A.on, onB: this.sides.B.on, forceA: this.sides.A.force, forceB: this.sides.B.force, clean: this.clean };
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch { }
  }
  private plan(side: SideId): void {
    const s = this.sides[side], d = this.deck(side);
    if (!s.on) { if (s.state !== "off") { this.giveBack(side); s.state = "off"; this.version++; } return; }
    const key = `${d.stemHash || d.name}${d.bpm}`;
    if (this.keys[side] !== key) { this.giveBack(side); s.skip.clear(); s.moves = []; this.readings[side] = null; this.keys[side] = key; this.planKeys[side] = ""; this.version++; }
    if (!d.name) { this.planKeys[side] = ""; if (s.state !== "wait") { s.state = "wait"; this.version++; } return; }
    if (!d.stemReady) { // prepared songs bring their stems by themselves; nothing is ever separated from here
      this.planKeys[side] = ""; const has = d.stemCached && d.stemStatus !== "error" && getMemLevel() !== "critical", state = has ? "reading" : "nostems";
      if (has && d.stemStatus !== "working" && this.asked[side] !== key) { this.asked[side] = key; void d.ensureStems().catch(() => undefined); }
      if (s.state !== state) { s.state = state; this.version++; } return;
    }
    const planKey = `${key}|${s.force}|${d.hotCues.join("|")}`; if (this.planKeys[side] === planKey) return;
    this.planKeys[side] = planKey; s.state = "reading"; this.version++;
    ensurePrep(d).then((reading) => {
      if (this.keys[side] !== key) return;
      if (!reading) { this.readings[side] = null; s.moves = []; s.state = "empty"; this.version++; return; }
      this.readings[side] = reading; s.moves = planShow(reading, d.hotCues, s.force); s.state = s.moves.length > 0 ? "ready" : "empty"; this.planKeys[side] = `${key}|${s.force}|${d.hotCues.join("|")}`; this.version++;
    }).catch(() => { if (this.keys[side] !== key) return; s.moves = []; s.state = "empty"; this.version++; });
  }
  private tick(): void {
    for (const side of SIDES) this.plan(side);
    const wants: Record<SideId, Want> = { A: flat(), B: flat() };
    for (const side of SIDES) { const s = this.sides[side], d = this.deck(side); if (s.on && d.playing && d.stemReady) wants[side] = levelsAt(s.moves, d.position(), s.skip); }
    if (this.clean) {
      const a = this.engine.deckA, b = this.engine.deckB;
      if (a.playing && b.playing && a.stemReady && b.stemReady) {
        const xf = this.engine.getCrossfade(), ta = a.position(), tb = b.position();
        const ga = a.volumeValue * Math.cos(xf * Math.PI / 2), gb = b.volumeValue * Math.sin(xf * Math.PI / 2);
        const r = twoSongs({ gain: ga, vocals: this.hasVoice(a, "A", "vocals", ta), bass: this.hasVoice(a, "A", "bass", ta) }, { gain: gb, vocals: this.hasVoice(b, "B", "vocals", tb), bass: this.hasVoice(b, "B", "bass", tb) }, this.owner);
        this.owner = r.owner;
        wants.A.levels["vocals"] = (wants.A.levels["vocals"] ?? 1) * r.A.vocals; wants.A.levels["bass"] = (wants.A.levels["bass"] ?? 1) * r.A.bass;
        wants.B.levels["vocals"] = (wants.B.levels["vocals"] ?? 1) * r.B.vocals; wants.B.levels["bass"] = (wants.B.levels["bass"] ?? 1) * r.B.bass;
      }
    }
    for (const side of SIDES) { const fx = this.fx[side]; if (this.deck(side).playing) this.apply(side, wants[side]); else if (fx.held.size || fx.activated || fx.filters.size || fx.throwOn || fx.doubleMove) this.giveBack(side); }
  }
  private hasVoice(deck: Deck, side: SideId, role: "vocals" | "bass", t: number): boolean {
    if (!deck.stemNames.some((n) => roleOf(n) === role)) return false;
    const r = this.readings[side]; if (!r) return true;
    const arr = r.strips[role]; if (!arr) return false;
    const v = arr[Math.floor((t - r.offset) * r.bpm / 240)]; return v !== undefined && v > -26;
  }
  private apply(side: SideId, w: Want): void {
    const s = this.sides[side], d = this.deck(side), fx = this.fx[side];
    const t = d.position(), dbl = s.on && d.playing && d.stemReady ? s.moves.find((x) => x.kind === "double" && x.at - 3 <= t && t < x.end && !s.skip.has(x.id)) ?? null : null; // told three seconds ahead: the synthesizer has its part to make
    if (dbl?.id !== fx.doubleMove?.id) { if (fx.doubleMove) this.onDouble?.(side, fx.doubleMove, false); fx.doubleMove = dbl; if (dbl) this.onDouble?.(side, dbl, true); }
    const soon = s.on && d.playing && d.stemReady ? nextMove(s.moves, t, s.skip) : null, needs = (!!soon && soon.at - t < 2) || w.filter > 0 || w.throw_ || ["vocals", "drums", "bass", "other"].some((k) => Math.abs((w.levels[k] ?? 1) - 1) > 0.02);
    if (!d.stemsActive && needs && !fx.activated) { d.setStemsActive(true); fx.activated = true; }
    const bothPlay = this.engine.deckA.playing && this.engine.deckB.playing;
    for (let i = 0; i < d.stemNames.length; i++) {
      const role = roleOf(d.stemNames[i] ?? ""), f = w.levels[role] ?? 1;
      this.applyStem(d, fx, i, role, f, bothPlay);
      if (role === "other" || role === "drums") {
        if (w.filter > 0) { let own = fx.filters.get(i); if (own === undefined) { own = d.stemFilterX[i] ?? 0; fx.filters.set(i, own); } d.setStemFilter(i, Math.max(own, w.filter)); }
        else { const own = fx.filters.get(i); if (own !== undefined) { d.setStemFilter(i, own); fx.filters.delete(i); } }
      }
    }
    if (w.throw_ && !fx.throwOn) {
      const bpm = d.bpm > 0 ? d.bpm : 120, rate = d.playbackRate > 0 ? d.playbackRate : 1;
      d.setStemDelayTime(0.75 * 60 / bpm / rate); d.setStemDelayFeedback(0.55);
      for (let i = 0; i < d.stemNames.length; i++) if (roleOf(d.stemNames[i] ?? "") === "vocals") d.setStemDelaySend(i, 0.85);
      fx.throwOn = true;
    } else if (!w.throw_ && fx.throwOn) {
      for (let i = 0; i < d.stemNames.length; i++) if (roleOf(d.stemNames[i] ?? "") === "vocals") d.setStemDelaySend(i, 0);
      fx.throwOn = false;
    }
  }
  private applyStem(d: Deck, fx: Fx, i: number, role: Role, f: number, bothPlay: boolean): void {
    const cur = d.stemSettledVol(i), e = fx.held.get(i);
    const sec = Math.abs(f - 1) <= 0.02 || (role === "drums" && f <= 0.02) ? 0.03 : (role === "bass" || role === "vocals") && bothPlay ? 0.25 : 0.08;
    if (e) {
      if (Math.abs(cur - e.set) > 0.02) { fx.held.delete(i); fx.left.set(i, f); return; }
      if (Math.abs(f - e.f) <= 0.02) return;
      d.rampStemVol(i, e.base * f, sec, true); if (Math.abs(f - 1) <= 0.02) fx.held.delete(i); else { e.f = f; e.set = e.base * f; } return;
    }
    const left = fx.left.get(i); if (left !== undefined) { if (Math.abs(f - left) <= 0.02) return; fx.left.delete(i); }
    if (Math.abs(f - 1) <= 0.02) return; fx.held.set(i, { base: cur, set: cur * f, f }); d.rampStemVol(i, cur * f, sec, true);
  }
  private giveBack(side: SideId): void {
    const d = this.deck(side), fx = this.fx[side];
    for (const [i, e] of fx.held) if (Math.abs(d.stemSettledVol(i) - e.set) <= 0.02) d.rampStemVol(i, e.base, 0.03, true); // a fader moved by hand since stays where it was put
    fx.held.clear(); fx.left.clear();
    for (const [i, own] of fx.filters) d.setStemFilter(i, own); fx.filters.clear();
    if (fx.throwOn) for (let i = 0; i < d.stemNames.length; i++) if (roleOf(d.stemNames[i] ?? "") === "vocals") d.setStemDelaySend(i, 0);
    fx.throwOn = false; if (fx.doubleMove) this.onDouble?.(side, fx.doubleMove, false); fx.doubleMove = null;
    if (fx.activated) d.setStemsActive(false); fx.activated = false;
  }
}
export const stageShow = perEngine((e: DJEngine) => new StageShow(e));
