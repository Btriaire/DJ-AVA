// Croisement: two sounds bend each other, the two decks or two parts of the song (Warps, Mutable Instruments, MIT).
import type { DJEngine } from "./engine";
import { perEngine } from "./perEngine";
import { SongSteps } from "./songSteps";
import { NO_START, closeRig, feedNode, isFeed, openRig, readKnobs, type FeedId, type Rig } from "./mutable";
import { mod } from "../acidMath";

export const CROSS_KNOBS = { timbre: ["Timbre", 0.4], a: ["Force du premier", 0.6], b: ["Force du second", 0.6], fade: ["Efface les decks", 0.7], volume: ["Volume", 0.6] } as const;
export type CrossKnob = keyof typeof CROSS_KNOBS;
export const ALGOS = [["Fondu", "Un simple mélange"], ["Repli", "Les deux ondes se replient ensemble"], ["Anneau", "Métal chaud, à diodes"], ["Anneau net", "Cloche et robot"], ["Bits", "Les chiffres de l'un contre l'autre"], ["Duel", "Le plus fort gagne, à chaque instant"]] as const;
export const GATES = [["Continu", ""], ["Croches", "x.x.x.x.x.x.x.x."], ["Contretemps", "..x...x...x...x."], ["Trois sur seize", "x..x..x..x..x.x."], ["Une mesure sur deux", ""]] as const;
export const PAIRS: { name: string; a: FeedId; b: FeedId }[] = [{ name: "Deck A et deck B", a: "A", b: "B" }, { name: "Voix et synthés", a: "vocals", b: "other" }, { name: "Voix et batterie", a: "vocals", b: "drums" }, { name: "Batterie et basse", a: "drums", b: "bass" }];

export class Croise {
  knobs = Object.fromEntries(Object.entries(CROSS_KNOBS).map(([k, v]) => [k, v[1]])) as Record<CrossKnob, number>;
  algo = 2;
  a: FeedId = "A";
  b: FeedId = "B";
  gate = 0;
  message = "";
  steps: SongSteps;
  scope: AnalyserNode | null = null; // what comes out, for the picture
  private rig: Rig | null = null;
  private turnNo = 0;
  private open = true;
  constructor(private e: DJEngine) { this.steps = new SongSteps(e, "croise", (n, at) => this.onStep(n, at), () => this.off()); }
  get on(): boolean { return this.steps.on; }
  has(id: FeedId): boolean { return !!feedNode(this.e, id); }
  // why nothing can be heard, in plain words
  why(): string {
    const quiet = (id: FeedId) => (id === "A" || id === "B" ? !(id === "A" ? this.e.deckA : this.e.deckB).playing : !this.has(id));
    const bad = [this.a, this.b].find(quiet);
    return !bad ? "" : bad === "A" || bad === "B" ? `Le deck ${bad} ne joue pas : il faut les deux sons en même temps.` : "Les stems du morceau ne sont pas prêts : prends « Deck A et deck B », ou prépare les stems.";
  }
  async start(): Promise<void> {
    if (this.on) return;
    const no = ++this.turnNo; this.message = ""; this.open = !GATES[this.gate][1]; this.steps.start();
    try { const r = await openRig(this.e, "mutable-warps", 2); if (no !== this.turnNo) { closeRig(this.e, r); return; } this.rig = r; this.scope = this.e.ctx.createAnalyser(); this.scope.fftSize = 1024; r.out.connect(this.scope); this.apply(); }
    catch { if (no === this.turnNo) { this.steps.stop(); this.message = NO_START; } }
  }
  stop(): void { this.steps.stop(); }
  turn(k: CrossKnob, v: number): void { this.knobs[k] = v; this.apply(); }
  put(o: Partial<Pick<Croise, "algo" | "a" | "b" | "gate">>): void { Object.assign(this, o); if (o.gate !== undefined) this.open = !GATES[this.gate][1]; this.apply(); }

  private apply(at = this.e.ctx.currentTime): void {
    const r = this.rig; if (!r) return;
    r.feeds[0].use(this.a); r.feeds[1].use(this.b);
    r.send({ set: { algo: this.algo, timbre: this.knobs.timbre, a: this.knobs.a, b: this.knobs.b } });
    this.swing(at);
  }
  // the crossing and the decks change places: one comes in as the other goes away; while a sound is missing the decks stay
  private swing(at: number): void { const on = this.open && !this.why(); this.rig?.out.gain.setTargetAtTime(on ? this.knobs.volume * 1.7 : 0, at, 0.004); this.e.dimDecks("croise", on ? this.knobs.fade : 0, at); }
  private off(): void { this.turnNo++; this.e.dimDecks("croise", 0); if (this.rig) { closeRig(this.e, this.rig); this.rig = null; this.scope = null; } }
  private onStep(n: number, at: number): void {
    if (!this.rig) return;
    const steps = GATES[this.gate][1], m = mod(n, 16);
    this.open = steps ? steps[m] === "x" : this.gate === 4 ? mod(n, 32) >= 16 : true;
    if (m % 4 === 0) this.apply(at); else if (steps) this.swing(at);
  }
  snapshot(): Record<string, unknown> { return { knobs: this.knobs, algo: this.algo, a: this.a, b: this.b, gate: this.gate }; }
  restore(o: Record<string, unknown> | undefined): void {
    if (!o) return;
    readKnobs(this.knobs, o.knobs);
    if (typeof o.algo === "number" && o.algo >= 0 && o.algo <= 5) this.algo = o.algo;
    if (isFeed(o.a)) this.a = o.a;
    if (isFeed(o.b)) this.b = o.b;
    if (GATES[o.gate as number]) this.gate = o.gate as number;
  }
}
export const croise = perEngine((e) => new Croise(e), "djsynth.croise.v1");
