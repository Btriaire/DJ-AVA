// The Échange module: the drums of one song under the bass of the other. Both decks play in time, and each piece changes hands on the bar.
import type { DJEngine } from "./engine";
import type { XfCurve } from "./djConsole";
import { perEngine, tickEvery } from "./perEngine";
import { moduleOpen, onModuleGate } from "./moduleGate";
import { mashup } from "./mashup";
import { applyMove } from "./harmonyMoves";
import { Countdown, copilot, deckOf, leadSide, matchTempo, otherOf, realign, startOn, type SideId } from "./copilot";
import { ROWS, STEPS, allTo, type Owners, type RowId } from "../duoMath";

export const FADES = [[0, "Net"], [1, "1 temps"], [4, "1 mesure"]] as const;
export const SWAP_WHEN = [[1, "Temps"], [4, "Mesure"], [16, "4 mesures"]] as const;
const SIDES: SideId[] = ["A", "B"];

export class StemSwap {
  on = false;
  busy = false;
  when = 4;
  fade = 0;
  both = false; // a piece may play from the two songs at once
  message = "";
  owners: Owners = allTo("A");
  next: Owners | null = null; // what will play once the count is over
  auto: { steps: RowId[]; to: SideId } | null = null;
  ending: SideId | null = null;
  tuned = 0;
  private count: Countdown | null = null;
  private start0: { count: Countdown; side: SideId } | null = null;
  private saved: { names: string[]; vols: Record<SideId, number[]>; curve: XfCurve; shift: [SideId, number] } | null = null;

  constructor(readonly engine: DJEngine) {
    onModuleGate("stemswap", (open) => { if (!open) this.leave(); }, engine.lifeSignal);
    tickEvery(engine, 12, () => this.tick());
  }
  put(o: Partial<Pick<StemSwap, "when" | "fade" | "both">>): void { Object.assign(this, o); }
  left(): number { return this.count?.left() ?? 0; }

  async start(): Promise<void> {
    const e = this.engine;
    if (this.on || this.busy || !moduleOpen("stemswap")) return;
    if (!e.deckA.name || !e.deckB.name) { this.message = "Charge un morceau sur chaque deck."; return; }
    this.busy = true;
    const names = [e.deckA.name, e.deckB.name];
    try {
      for (const s of SIDES) { const d = deckOf(e, s); if (!d.stemReady) { this.message = `Séparation des pistes du deck ${s}. La musique continue.`; await d.ensureStems(); } }
      if (!moduleOpen("stemswap")) { this.message = ""; return; }
      if (names[0] !== e.deckA.name || names[1] !== e.deckB.name) { this.message = "Un morceau a changé pendant la préparation : relance."; return; }
      if (!e.deckA.stemReady || !e.deckB.stemReady) { this.message = "Les pistes d'un des morceaux n'ont pas pu être séparées."; return; }
      if (!e.deckA.bpm || !e.deckB.bpm) { this.message = "Le tempo d'un des deux morceaux n'est pas encore connu."; return; }
      this.message = "";
      mashup(e).stop(); copilot(e).cancel(); copilot(e).blend?.stop(); copilot(e).hold = true;
      const side = leadSide(e), o = otherOf(side), lead = deckOf(e, side), inc = deckOf(e, o);
      for (const s of SIDES) deckOf(e, s).setStemsActive(true);
      const vols = (s: SideId) => { const d = deckOf(e, s); return d.stemNames.map((_, i) => d.stemSettledVol(i) || 1); };
      this.saved = { names, vols: { A: vols("A"), B: vols("B") }, curve: e.xfCurve, shift: [o, inc.keyShift] };
      inc.stemNames.forEach((_, i) => inc.setStemVol(i, 0));
      if (inc.playing) inc.pause(); // it comes back in time, silent
      if (!lead.playing) lead.play();
      const p = matchTempo(lead, inc);
      if (Math.abs(p) > 12) this.message = `${Math.abs(p).toFixed(0)} % d'écart de tempo : le deck ${o} va sonner déformé.`;
      this.start0 = { count: new Countdown(e, lead, 4), side };
      this.owners = allTo(side); this.next = null; this.auto = null; this.ending = null; this.tuned = 0; this.on = true;
    } catch { this.message = "La séparation des pistes a échoué : réessaie."; } finally { this.busy = false; }
  }
  // the whole piece at once: both faders full, each stem heard from one side only
  private open(): void { const e = this.engine; e.setXfCurve("mix"); e.setCrossfade(0.5); }

  pick(row: RowId, side: SideId): void {
    if (!this.on || this.ending) return;
    this.auto = null;
    const n = (this.next ??= structuredClone(this.owners)), was = n[row];
    n[row] = this.both ? { ...was, [side]: !was[side] } : was[side] && !was[otherOf(side)] ? { A: false, B: false } : { A: side === "A", B: side === "B" };
    this.arm();
  }
  scene(o: Owners): void { if (!this.on || this.ending) return; this.auto = null; this.next = o; this.arm(); }
  private arm(unit = this.when): void { this.count ??= new Countdown(this.engine, deckOf(this.engine, leadSide(this.engine)), unit); }
  finish(to: SideId): void { if (!this.on) return; this.auto = null; this.ending = to; this.next = allTo(to); this.count = null; this.arm(); }
  // piece by piece, every four bars
  travel(): void { if (!this.on || this.ending) return; const to: SideId = ROWS.filter((r) => this.owners[r.id].B).length >= 2 ? "A" : "B"; this.auto = { steps: [...STEPS], to }; this.count = null; this.step(); }
  private step(): void {
    const a = this.auto;
    if (!a) return;
    const row = a.steps.shift();
    if (!row) { this.finish(a.to); return; }
    this.next = { ...structuredClone(this.owners), [row]: { A: a.to === "A", B: a.to === "B" } };
    this.count = null; this.arm(16);
  }
  // the songs in the same key: the one that came in moves, by the shortest way
  tune(): void {
    const s = this.saved;
    if (!s) return;
    const inc = deckOf(this.engine, s.shift[0]), lead = deckOf(this.engine, otherOf(s.shift[0]));
    if (this.tuned) { inc.setKeyShift(s.shift[1]); this.tuned = 0; return; }
    const n = applyMove(inc, lead, "same");
    if (n === null) this.message = "Tonalité inconnue pour un des deux morceaux."; else { this.tuned = n || 0; this.message = n ? "" : "Ils sont déjà dans la même tonalité."; }
  }
  fix(): void { if (this.on && this.saved) realign(deckOf(this.engine, otherOf(this.saved.shift[0])), deckOf(this.engine, this.saved.shift[0]), 4); }

  private apply(o: Owners, sec: number): void {
    const s = this.saved;
    if (!s) return;
    for (const side of SIDES) {
      const d = deckOf(this.engine, side);
      ROWS.forEach((r) => (r.stems as readonly string[]).forEach((name) => { const i = d.stemNames.indexOf(name); if (i >= 0 && o[r.id][side] !== this.owners[r.id][side]) d.rampStemVol(i, o[r.id][side] ? s.vols[side][i] : 0, Math.max(0.03, sec), true); }));
    }
    this.owners = o;
  }
  private tick(): void {
    const s = this.saved, e = this.engine;
    if (!this.on || !s) return;
    if (e.deckA.name !== s.names[0] || e.deckB.name !== s.names[1]) { this.close(leadSide(e), "Un morceau a changé : l'échange est terminé."); return; }
    const from = this.start0;
    if (from) {
      const inc = deckOf(e, otherOf(from.side)), left = from.count.left();
      if (!from.count.deck.playing) { this.close(from.side, "Le morceau s'est arrêté : l'échange est terminé."); return; }
      if (left > 0.03 || !startOn(inc, inc.snapToBeat(inc.hotCues[0] ?? Math.max(0, inc.beatGridOffset)), left)) return;
      this.start0 = null; this.open();
      return;
    }
    if (!this.count || !this.next || this.count.left() > 0.02) return;
    const beat = 60 / (this.count.deck.effectiveBPM || 120), sec = this.fade * beat, o = this.next;
    this.apply(o, sec);
    this.next = null; this.count = null;
    if (this.ending) { const to = this.ending; this.ending = null; setTimeout(() => { if (this.on) this.close(to, ""); }, sec * 1000 + 120); } else this.step();
  }
  // one song goes on alone, exactly as it sounds now; the other stops and gets its levels back
  private close(to: SideId, message: string): void {
    const s = this.saved, e = this.engine;
    if (!s) return;
    copilot(e).hold = false; this.on = false; this.saved = null; this.next = null; this.count = null; this.auto = null; this.ending = null; this.start0 = null; this.message = message;
    e.setCrossfade(to === "B" ? 1 : 0); e.setXfCurve(s.curve);
    for (const side of SIDES) {
      const d = deckOf(e, side), same = d.name === s.names[side === "A" ? 0 : 1];
      if (side !== to && same) d.pause();
      if (same) s.vols[side].forEach((v, i) => d.setStemVol(i, v));
    }
    if (to !== s.shift[0]) deckOf(e, s.shift[0]).setKeyShift(s.shift[1]);
  }
  leave(): void { if (this.on) this.close(ROWS.filter((r) => this.owners[r.id].B).length > 2 || (!this.engine.deckA.playing && this.engine.deckB.playing) ? "B" : "A", ""); }

  snapshot(): Record<string, unknown> { return { when: this.when, fade: this.fade, both: this.both }; }
  restore(o: Record<string, unknown> | undefined): void {
    if (SWAP_WHEN.some((w) => w[0] === o?.when)) this.when = o!.when as number;
    if (FADES.some((f) => f[0] === o?.fade)) this.fade = o!.fade as number;
    if (typeof o?.both === "boolean") this.both = o.both;
  }
}
export const stemSwap = perEngine((e) => new StemSwap(e), "djsynth.stemswap.v1");
