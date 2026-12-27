// The Copilote module: starts the other deck at the right moment of the phrase, in tempo and on the beat, and mixes it in.
import type { Deck } from "./Deck";
import type { DJEngine } from "./engine";
import { perEngine, tickEvery } from "./perEngine";
import { moduleOpen, onModuleGate } from "./moduleGate";
import { tryDrawn } from "./drawnPlayer";
import { DRAWN, drawingOf, type DrawnType } from "../drawnTransition";
import { beatOf, gapOf, syncPct, tempoRatio, toNext, PHRASE } from "../duoMath";

export type SideId = "A" | "B";
export const deckOf = (e: DJEngine, s: SideId): Deck => (s === "A" ? e.deckA : e.deckB);
export const otherOf = (s: SideId): SideId => (s === "A" ? "B" : "A");
// the deck the room hears
export function leadSide(e: DJEngine): SideId { const a = e.deckA.playing, b = e.deckB.playing; return a !== b ? (a ? "A" : "B") : e.getCrossfade() <= 0.5 ? "A" : "B"; }

// Seconds left before the next beat / bar / phrase of a playing song; in a loop, which never gets there, the count goes on by the clock
export class Countdown {
  private target: number;
  private fire: number;
  constructor(private e: DJEngine, readonly deck: Deck, private unit: number, private one = 0) {
    const b = beatOf(deck, one);
    this.target = b + toNext(b, unit); this.fire = this.at(b);
  }
  private at(b: number): number { return this.e.ctx.currentTime + ((this.target - b) * 60) / (this.deck.effectiveBPM || 120); }
  left(): number {
    if (!this.deck.loopRange) {
      const b = beatOf(this.deck, this.one);
      if (this.target - b > this.unit + 0.01 || this.target - b < -1) this.target = b + toNext(b, this.unit); // the song was moved by hand
      this.fire = this.at(b);
    }
    return this.fire - this.e.ctx.currentTime;
  }
}
export function matchTempo(lead: Deck, inc: Deck): number { const p = syncPct(lead.effectiveBPM, inc.bpm); if (Math.abs(p) <= 50 && Math.abs(p - inc.pitchPct) > 0.001) inc.setPitch(p); return p; }
// starts a song so that `cue` falls exactly when the count reaches zero; `left` is what remains (a few ms, or a few ms late)
export function startOn(inc: Deck, cue: number, left: number): boolean {
  const pos = cue - left * inc.playbackRate;
  if (pos < 0) return false;
  inc.clearLoop(); inc.seek(pos); inc.play(true);
  return true;
}
export function realign(lead: Deck, inc: Deck, unit: number): void { inc.beatJump(-gapOf(lead, inc, unit) * tempoRatio(lead.effectiveBPM || 120, inc.effectiveBPM || 120)); }

export const WHEN = [[1, "Temps"], [4, "Mesure"], [16, "4 mesures"], [PHRASE, "Phrase"]] as const;
export const ENTRY = [["auto", "Repère 1 ou début"], ["here", "Là où il est"]] as const;
export const LENGTHS = [8, 16, 32, 64];

export class Copilot {
  when = PHRASE;
  entry: (typeof ENTRY)[number][0] = "auto";
  beats = 32;
  style: DrawnType = DRAWN[0];
  message = "";
  armed: { count: Countdown; lead: SideId; mix: boolean; name: string } | null = null;
  blend: { k: number; to: SideId; stop: () => void } | null = null;
  hold = false; // the Échange module is mixing the two decks
  private ones = new Map<string, number>(); // song -> the beat its phrases start from, told by the user

  constructor(readonly engine: DJEngine) {
    onModuleGate("copilot", (open) => { if (!open) this.cancel(); }, engine.lifeSignal);
    tickEvery(engine, 12, () => this.tick());
  }
  put(o: Partial<Pick<Copilot, "when" | "entry" | "beats" | "style">>): void { Object.assign(this, o); }
  oneOf(d: Deck): number { return this.ones.get(d.name) ?? 0; }
  setOne(d: Deck): void { if (!d.name || !d.bpm) return; const b = Math.round(beatOf(d)); this.ones.delete(d.name); this.ones.set(d.name, ((b % PHRASE) + PHRASE) % PHRASE); if (this.ones.size > 300) this.ones.delete(this.ones.keys().next().value!); }
  cancel(): void { this.armed = null; }

  // why it cannot be done, or ""
  why(): string {
    const e = this.engine, lead = deckOf(e, leadSide(e)), inc = deckOf(e, otherOf(leadSide(e)));
    if (this.hold) return "L'échange de stems tient les deux decks : termine-le d'abord.";
    if (!lead.playing) return "Lance d'abord un morceau.";
    if (!inc.name) return `Charge un morceau sur le deck ${otherOf(leadSide(e))}.`;
    if (!lead.bpm || !inc.bpm) return "Le tempo d'un des deux morceaux n'est pas encore connu.";
    return "";
  }
  arm(mix: boolean): boolean {
    if (!moduleOpen("copilot") || this.blend) return false;
    this.message = this.why();
    if (this.message) return false;
    const e = this.engine, side = leadSide(e), lead = deckOf(e, side), inc = deckOf(e, otherOf(side)), p = matchTempo(lead, inc);
    if (Math.abs(p) > 12) this.message = `Attention : ${Math.abs(p).toFixed(0)} % d'écart de tempo, le morceau va sonner déformé.`;
    this.armed = { count: new Countdown(e, lead, this.when, this.oneOf(lead)), lead: side, mix, name: inc.name };
    return true;
  }
  private tick(): void {
    const a = this.armed;
    if (!a) return;
    const e = this.engine, to = otherOf(a.lead), lead = deckOf(e, a.lead), inc = deckOf(e, to);
    if (!lead.playing || inc.name !== a.name) { this.armed = null; this.message = "Départ annulé : le morceau a changé ou s'est arrêté."; return; }
    const left = a.count.left();
    if (left > 0.03) return;
    if (!inc.playing) {
      matchTempo(lead, inc);
      const cue = inc.snapToBeat(this.entry === "here" ? inc.position() : inc.hotCues[0] ?? Math.max(0, inc.beatGridOffset));
      if (!startOn(inc, cue, left)) return; // the song starts right on its first beat: wait for the exact moment
    }
    this.armed = null;
    if (!a.mix) return;
    const r = tryDrawn(e, drawingOf(this.style), (this.beats * 60) / (lead.effectiveBPM || 120), (k) => {
      if (k !== null) { if (this.blend) this.blend.k = k; return; }
      this.blend = null;
      setTimeout(() => { if (!this.blend && e.getCrossfade() === (to === "B" ? 1 : 0)) lead.pause(); }, 150); // the song that left is silent by now
    }, to);
    if (typeof r === "string") this.message = r; else this.blend = { k: 0, to, stop: r };
  }
  fix(): void { const e = this.engine, s = leadSide(e), lead = deckOf(e, s), inc = deckOf(e, otherOf(s)); if (!lead.playing || !inc.playing) return; matchTempo(lead, inc); realign(lead, inc, 4); }

  snapshot(): Record<string, unknown> { return { when: this.when, entry: this.entry, beats: this.beats, style: this.style, ones: [...this.ones] }; }
  restore(o: Record<string, unknown> | undefined): void {
    if (WHEN.some((w) => w[0] === o?.when)) this.when = o!.when as number;
    if (ENTRY.some((x) => x[0] === o?.entry)) this.entry = o!.entry as Copilot["entry"];
    if (LENGTHS.includes(o?.beats as number)) this.beats = o!.beats as number;
    if (DRAWN.includes(o?.style as DrawnType)) this.style = o!.style as DrawnType;
    if (Array.isArray(o?.ones)) for (const x of o.ones) if (Array.isArray(x) && typeof x[0] === "string" && x[1] >= 0 && x[1] < PHRASE) this.ones.set(x[0], x[1]);
  }
}
export const copilot = perEngine((e) => new Copilot(e), "djsynth.copilot.v1");
