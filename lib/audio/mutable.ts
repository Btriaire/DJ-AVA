// What the three modules made from Mutable Instruments share: the worklet, its opening and closing, and the sound they listen to.
import { kontra } from "./kontra";
import type { DJEngine } from "./engine";
import { deckOf, leadSide } from "./copilot";

const loaded = new WeakMap<AudioContext, Promise<void>>();
export const FEEDS = [["deck", "Le morceau"], ["vocals", "La voix"], ["drums", "La batterie"], ["bass", "La basse"], ["other", "Les synthés"], ["kontra", "Kontra"]] as const;
export const SIDES = [["A", "Deck A"], ["B", "Deck B"], ...FEEDS.slice(1)] as const;
export type FeedId = (typeof FEEDS)[number][0] | "A" | "B";
export const isFeed = (x: unknown): x is FeedId => [...FEEDS, ...SIDES].some(([id]) => id === x);

// the output of a deck, or one stem of the song the room hears; nothing when its stems are not there
export function feedNode(e: DJEngine, id: FeedId): AudioNode | null {
  if (id === "A" || id === "B") return deckOf(e, id).output;
  if (id === "kontra") return kontra(e).out;
  const d = deckOf(e, leadSide(e));
  return id === "deck" ? d.output : d.stemsActive && d.stemReady ? d.stemTap(d.stemIndex(id)) : null;
}

// listens to a source and follows it when the song changes deck or its stems arrive; the changes are faded
export class Feed {
  private from: AudioNode | null = null;
  private gate: GainNode | null = null;
  constructor(private e: DJEngine, private to: AudioNode, private input = 0) {}
  use(id: FeedId | null): void {
    const node = id ? feedNode(this.e, id) : null;
    if (node === this.from) return;
    const { from, gate } = this, t = this.e.ctx.currentTime;
    if (from && gate) { gate.gain.setTargetAtTime(0, t, 0.008); setTimeout(() => { try { from.disconnect(gate); } catch { /* already gone */ } gate.disconnect(); }, 80); }
    this.from = node; this.gate = null;
    if (!node) return;
    const g = (this.gate = this.e.ctx.createGain()); g.gain.value = 0; g.gain.setTargetAtTime(1, t, 0.008); node.connect(g); g.connect(this.to, 0, this.input);
  }
}

export interface Rig { node: AudioWorkletNode; out: GainNode; feeds: Feed[]; send(m: object): void }
export async function openRig(e: DJEngine, name: string, inputs: number): Promise<Rig> {
  const c = e.ctx; let p = loaded.get(c);
  if (!p) { p = c.audioWorklet.addModule("/mutable-worklet.js"); loaded.set(c, p); }
  try { await p; } catch (err) { loaded.delete(c); throw err; }
  const node = new AudioWorkletNode(c, name, { numberOfInputs: inputs, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: "explicit" }), out = c.createGain();
  out.gain.value = 0; node.connect(out).connect(e.mixInput);
  return { node, out, feeds: Array.from({ length: inputs }, (_, i) => new Feed(e, node, i)), send: (m) => node.port.postMessage(m) };
}
export function closeRig(e: DJEngine, r: Rig): void {
  const t = e.ctx.currentTime;
  r.out.gain.cancelScheduledValues(t); r.out.gain.setTargetAtTime(0, t, 0.03);
  setTimeout(() => { for (const f of r.feeds) f.use(null); r.send({ stop: true }); r.node.port.onmessage = null; r.node.disconnect(); r.out.disconnect(); }, 300);
}
// the saved knobs, when they are numbers between 0 and 1
export function readKnobs<K extends string>(knobs: Record<K, number>, saved: unknown): void {
  for (const k of Object.keys(knobs) as K[]) { const v = (saved as Record<string, unknown> | undefined)?.[k]; if (typeof v === "number" && v >= 0 && v <= 1) knobs[k] = v; }
}
export const NO_START = "Le son n'a pas pu démarrer : ferme puis rouvre le module.";
