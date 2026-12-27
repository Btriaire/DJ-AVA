// Nuages: the last five seconds of the song, played again as a cloud of grains (Clouds, Mutable Instruments, MIT).
import type { DJEngine } from "./engine";
import { perEngine } from "./perEngine";
import { SongSteps } from "./songSteps";
import { NO_START, closeRig, isFeed, openRig, readKnobs, type FeedId, type Rig } from "./mutable";
import { mod } from "../acidMath";

export const NUAGE_KNOBS = {
  position: ["Dans le passé", 0.1], size: ["Taille des grains", 0.55], density: ["Densité", 0.6], texture: ["Douceur", 0.75], jitter: ["Hasard", 0.15], spread: ["Largeur", 0.6],
  feedback: ["Retour", 0.15], reverb: ["Salle", 0.35], fade: ["Efface le morceau", 0], volume: ["Volume", 0.75],
} as const;
export type NuageKnob = keyof typeof NUAGE_KNOBS;
export const PITCHES = [-12, -7, -5, 0, 5, 7, 12, 19];
export const RATES = [["Pluie", 0], ["Noires", 4], ["Croches", 2], ["Doubles", 1], ["Syncopes", 3]] as const;
type Sky = Partial<Record<NuageKnob, number>> & { pitch?: number; rate?: number };
export const SKIES: { id: string; name: string; what: string; set: Sky }[] = [
  { id: "brume", name: "Brume", what: "Un voile doux derrière le morceau", set: { position: 0.1, size: 0.7, density: 0.7, texture: 0.9, jitter: 0.3, spread: 0.8, feedback: 0.2, reverb: 0.55, fade: 0, pitch: 0, rate: 0 } },
  { id: "pluie", name: "Pluie", what: "Des gouttes fines, à l'octave", set: { position: 0.2, size: 0.15, density: 0.45, texture: 0.6, jitter: 0.6, spread: 1, feedback: 0, reverb: 0.4, fade: 0, pitch: 12, rate: 0 } },
  { id: "begaie", name: "Bégaiement", what: "Le même éclat, sur chaque double", set: { position: 0.05, size: 0.3, density: 0, texture: 0.3, jitter: 0, spread: 0.2, feedback: 0.1, reverb: 0.1, fade: 0.8, pitch: 0, rate: 1 } },
  { id: "cathedrale", name: "Cathédrale", what: "Tout devient orgue", set: { position: 0.3, size: 0.9, density: 0.85, texture: 1, jitter: 0.5, spread: 1, feedback: 0.45, reverb: 0.9, fade: 0.7, pitch: 0, rate: 0 } },
  { id: "abime", name: "Abîme", what: "Une octave plus bas, lent et large", set: { position: 0.2, size: 0.95, density: 0.6, texture: 0.9, jitter: 0.4, spread: 0.7, feedback: 0.35, reverb: 0.6, fade: 0.4, pitch: -12, rate: 0 } },
  { id: "machine", name: "Machine", what: "Des grains secs en contretemps", set: { position: 0.02, size: 0.05, density: 0.2, texture: 0.2, jitter: 0.05, spread: 0.5, feedback: 0, reverb: 0.15, fade: 0, pitch: 7, rate: 3 } },
];
// what a pad does while it is held
export const GESTES = { octave: ["Octave", "Tout monte d'un étage"], rafale: ["Rafale", "Des grains minuscules, serrés"], noyer: ["Noyer", "Le morceau disparaît dans la salle"], reculer: ["Reculer", "Va chercher cinq secondes en arrière"] } as const;
export type Geste = keyof typeof GESTES;
export interface View { peaks: number[]; grains: number[][] }

export class Nuages {
  knobs = Object.fromEntries(Object.entries(NUAGE_KNOBS).map(([k, v]) => [k, v[1]])) as Record<NuageKnob, number>;
  pitch = 0;
  rate = 0;
  source: FeedId = "deck";
  sky: string | null = null;
  freeze = false;
  held: Partial<Record<Geste, boolean>> = {};
  view: View | null = null;
  message = "";
  steps: SongSteps;
  private rig: Rig | null = null;
  private turnNo = 0;
  constructor(private e: DJEngine) { this.steps = new SongSteps(e, "nuages", (n, at) => this.onStep(n, at), () => this.off()); }
  get on(): boolean { return this.steps.on; }

  async start(): Promise<void> {
    if (this.on) return;
    const no = ++this.turnNo; this.message = ""; this.steps.start();
    try { const r = await openRig(this.e, "mutable-clouds", 1); if (no !== this.turnNo) { closeRig(this.e, r); return; } this.rig = r; r.node.port.onmessage = (ev: MessageEvent) => { this.view = ev.data as View; }; this.apply(); }
    catch { if (no === this.turnNo) { this.steps.stop(); this.message = NO_START; } }
  }
  stop(): void { this.steps.stop(); }
  turn(k: NuageKnob, v: number): void { this.knobs[k] = v; this.sky = null; this.apply(); }
  put(o: Partial<Pick<Nuages, "pitch" | "rate" | "source" | "freeze">>): void { Object.assign(this, o); if (o.pitch !== undefined || o.rate !== undefined) this.sky = null; this.apply(); }
  load(id: string): void { const s = SKIES.find((x) => x.id === id); if (!s) return; const { pitch = 0, rate = 0, ...k } = s.set; Object.assign(this.knobs, k); this.pitch = pitch; this.rate = rate; this.sky = id; this.apply(); }
  // the first touch of a pad also starts the module: nothing to understand before playing
  hold(g: Geste, on: boolean): void { this.held[g] = on; if (on) void this.start(); this.apply(); }

  private apply(): void {
    const r = this.rig; if (!r) return;
    const k = { ...this.knobs }, h = this.held;
    if (h.rafale) { k.size = 0.08; k.density = 1; }
    if (h.noyer) { k.reverb = 1; k.feedback = Math.max(k.feedback, 0.5); k.fade = 1; }
    if (h.reculer) k.position = 1;
    const { fade, volume, ...p } = k;
    r.feeds[0].use(this.source);
    r.send({ set: { ...p, pitch: this.pitch + (h.octave ? 12 : 0), freeze: this.freeze, auto: !this.rate || !!h.rafale } });
    r.out.gain.setTargetAtTime(volume * 1.1, this.e.ctx.currentTime, 0.03); this.e.dimDecks("nuages", fade);
  }
  private off(): void { this.turnNo++; this.held = {}; this.freeze = false; this.view = null; this.e.dimDecks("nuages", 0); if (this.rig) { closeRig(this.e, this.rig); this.rig = null; } }
  private onStep(n: number, at: number): void {
    const r = this.rig; if (!r) return;
    r.feeds[0].use(this.source);
    const m = mod(n, 16); // the syncopation is the 3-3-3-3-2-2 of house stabs
    if (this.rate === 3 ? [0, 3, 6, 9, 12, 14].includes(m) : this.rate && m % this.rate === 0) r.send({ trig: at });
  }
  snapshot(): Record<string, unknown> { return { knobs: this.knobs, pitch: this.pitch, rate: this.rate, source: this.source, sky: this.sky }; }
  restore(o: Record<string, unknown> | undefined): void {
    if (!o) return;
    readKnobs(this.knobs, o.knobs);
    if (PITCHES.includes(o.pitch as number)) this.pitch = o.pitch as number;
    if (RATES.some(([, v]) => v === o.rate)) this.rate = o.rate as number;
    if (isFeed(o.source)) this.source = o.source;
    this.sky = SKIES.some((s) => s.id === o.sky) ? (o.sky as string) : null;
  }
}
export const nuages = perEngine((e) => new Nuages(e), "djsynth.nuages.v1");
