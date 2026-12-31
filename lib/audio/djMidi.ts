// A DJ controller on the decks: any button, fader or wheel of a MIDI device is learned once and remembered.
import type { DJEngine } from "./engine";
import type { Deck } from "./Deck";
import { perEngine } from "./perEngine";
import { moduleOpen } from "./moduleGate";
import { scratch } from "./scratch";
import { copilot } from "./copilot";
import { SFX_LIST } from "./SoundFX";
import { DECK_FX, FX_META, type FxName } from "./fxTypes";
import { TECHNIQUES } from "../scratchMath";

// what a key or a pad does to a deck as long as it is held
export const STEMS = [["drums", "batterie"], ["bass", "basse"], ["vocals", "voix"], ["other", "synthés"], ["guitar", "guitare"], ["piano", "piano"]] as const;
const cuts = new WeakMap<Deck, Map<string, number>>(); // the level each cut stem comes back to
export function holdFx(d: Deck, id: string, down: boolean): void {
  const cut = STEMS.find(([s]) => s === id)?.[0];
  if (!cut) { const m = FX_META.get(id as FxName); if (m) d.fxRack.setWet(m.id, down ? (m.trigger ? 1 : 0.85) : 0); return; }
  const was = cuts.get(d) ?? new Map<string, number>(); cuts.set(d, was);
  if (down && d.stemReady && !d.stemsActive) d.setStemsActive(true);
  const i = d.stemIndex(cut); if (i < 0) return;
  if (down) { if (!was.has(cut)) was.set(cut, d.stemVol[i]); d.setStemVol(i, 0); } else { const v = was.get(cut); was.delete(cut); if (v !== undefined) d.setStemVol(i, v); }
}

export type Kind = "button" | "fader" | "wheel";
export interface Action { id: string; name: string; group: string; kind: Kind }
const DECK: [string, string, Kind][] = [["play", "Lecture", "button"], ["cue", "Cue", "button"], ["setcue", "Poser le cue", "button"], ["sync", "Sync", "button"], ["volume", "Volume", "fader"], ["pitch", "Tempo", "fader"], ["high", "Aigus", "fader"], ["mid", "Médiums", "fader"], ["low", "Basses", "fader"], ["filter", "Filtre", "fader"], ["wheel", "Molette", "wheel"], ["hot0", "Repère 1", "button"], ["hot1", "Repère 2", "button"], ["hot2", "Repère 3", "button"], ["hot3", "Repère 4", "button"], ["loop1", "Boucle 1 temps", "button"], ["loop4", "Boucle 4 temps", "button"], ["loop8", "Boucle 8 temps", "button"], ["unloop", "Sortir de boucle", "button"], ["half", "Boucle divisée par 2", "button"], ["double", "Boucle doublée", "button"], ["jumpb", "Reculer de 4 temps", "button"], ["jumpf", "Avancer de 4 temps", "button"]];
export const ACTIONS: Action[] = [
  { id: "xf", name: "Crossfader", group: "Mixeur", kind: "fader" }, { id: "master", name: "Volume général", group: "Mixeur", kind: "fader" },
  { id: "cpmix", name: "Copilote : mixer vers l'autre deck", group: "Mixeur", kind: "button" }, { id: "cpgo", name: "Copilote : lancer l'autre deck", group: "Mixeur", kind: "button" },
  ...(["A", "B"] as const).flatMap((s) => DECK.map(([id, name, kind]) => ({ id: `${s}.${id}`, name, group: `Deck ${s}`, kind }))),
  ...(["A", "B"] as const).flatMap((s) => [
    ...DECK_FX.map((id): Action => ({ id: `${s}.fx.${id}`, name: FX_META.get(id)!.label, group: `Effets ${s}`, kind: "button" })),
    ...STEMS.map(([id, name]): Action => ({ id: `${s}.cut.${id}`, name: `Couper : ${name}`, group: `Effets ${s}`, kind: "button" })),
  ]),
  ...SFX_LIST.map((x): Action => ({ id: `sfx.${x.id}`, name: x.label, group: "Sons d'effet", kind: "button" })),
  ...([["seq", "Séquence : lancer, arrêter"], ["next", "Son suivant"], ["prev", "Son précédent"], ["hold", "Tenir les notes"], ["stop", "Tout arrêter"]] as const).map(([id, name]): Action => ({ id: `vst.${id}`, name, group: "VST", kind: "button" })),
  { id: "scdeck", name: "Changer de deck", group: "Scratch", kind: "button" },
  ...TECHNIQUES.filter((t) => t.page !== "expert").map((t): Action => ({ id: `sc.${t.id}`, name: t.name, group: "Scratch", kind: "button" })),
];

export interface Touch { key: string; value: number; down: boolean } // value 0..1, raw for a wheel
export function readMidi(d: ArrayLike<number>): (Touch & { raw: number }) | null {
  if (d.length < 2) return null;
  const type = d[0] & 0xf0, ch = (d[0] & 15) + 1, v = d.length > 2 ? d[2] : 0;
  if (type === 0x90 || type === 0x80) { const on = type === 0x90 && v > 0; return { key: `note ${d[1]} · canal ${ch}`, value: on ? v / 127 : 0, down: on, raw: v }; }
  if (type === 0xb0) return { key: `CC ${d[1]} · canal ${ch}`, value: v / 127, down: v >= 64, raw: v };
  if (type === 0xe0) return { key: `pitch bend · canal ${ch}`, value: ((v << 7) | d[1]) / 16383, down: false, raw: v };
  return null;
}
// wheels send steps, around 64 or around 0
export const wheelSteps = (raw: number): number => (raw > 48 && raw < 80 ? raw - 64 : raw < 64 ? raw : raw - 128);
export const eqDbOf = (v: number): number => (Math.abs(v - 0.5) < 0.01 ? 0 : v < 0.5 ? (v * 2 - 1) * 26 : (v - 0.5) * 24);
const middle = (v: number) => (Math.abs(v - 0.5) < 0.012 ? 0 : v * 2 - 1);

export class DjMidi {
  map: Record<string, string> = {}; // control -> action
  vst: ((what: string) => void) | null = null; // the instrument in front (midiPlay.ts)
  learning: string | null = null;
  guided = false; // one control after the other
  last = ""; // the last control touched
  lit = new Map<string, number>(); // action -> when it was last used
  soft = true; // a fader takes over only when it meets the value on screen
  wait = new Map<string, "up" | "down">(); // faders not there yet, and which way to push them
  private hw = new Map<string, { v: number; set: number }>(); // where each fader is, and what it last set
  private held = new Set<string>();
  private bend = new Map<Deck, ReturnType<typeof setTimeout>>();

  constructor(private engine: DJEngine) { engine.midi.intercept = (d) => this.receive(d); }

  learn(id: string | null, guided = false): void { this.learning = id; this.guided = guided && id !== null; }
  skip(): void { const i = ACTIONS.findIndex((a) => a.id === this.learning); this.learn(ACTIONS[i + 1]?.id ?? null, this.guided); }
  controlOf(id: string): string | null { return Object.keys(this.map).find((k) => this.map[k] === id) ?? null; }
  forget(id: string): void { this.map = Object.fromEntries(Object.entries(this.map).filter(([, a]) => a !== id)); }
  put(o: { soft: boolean }): void { this.soft = o.soft; this.wait.clear(); }
  clear(): void { this.map = {}; this.learn(null); }

  // where the setting is now, on the travel of the fader (0..1)
  valueOf(id: string): number {
    const e = this.engine;
    if (id === "xf") return e.getCrossfade();
    if (id === "master") return e.getMaster();
    const d = id[0] === "A" ? e.deckA : e.deckB, what = id.slice(2);
    if (what === "volume") return d.volumeValue;
    if (what === "pitch") return d.pitchPct / 16 + 0.5;
    if (what === "filter") return d.filterPos / 2 + 0.5;
    const db = d.eqDb(what as "low" | "mid" | "high");
    return db < 0 ? 0.5 + db / 52 : 0.5 + db / 24;
  }
  // no jump: the fader must reach or cross the value first; it lets go when something else changes that value
  private caught(id: string, v: number): boolean {
    const now = Math.max(0, Math.min(1, this.valueOf(id))), was = this.hw.get(id);
    const ok = !this.soft || (was && Math.abs(now - was.set) < 0.02) || Math.abs(v - now) < 0.04 || (!!was && (was.v - now) * (v - now) <= 0);
    if (ok) this.wait.delete(id); else { this.wait.set(id, v < now ? "up" : "down"); this.hw.set(id, { v, set: NaN }); }
    return ok;
  }

  // true: the message was for the decks, the synth and the sampler must not play it
  receive(data: ArrayLike<number>): boolean {
    const t = readMidi(data);
    if (!t) return false;
    const again = t.key === this.last;
    this.last = t.key;
    if (this.learning && moduleOpen("djmidi")) {
      const a = ACTIONS.find((x) => x.id === this.learning), press = t.down || (!t.key.startsWith("note") && a?.kind !== "button");
      if (!press || (this.guided && again && this.map[t.key])) return true; // a fader sends many messages: only a new control goes on
      this.forget(this.learning);
      this.map = { ...this.map, [t.key]: this.learning };
      this.lit.set(this.learning, performance.now());
      if (this.guided) this.skip(); else this.learning = null;
      return true;
    }
    const id = this.map[t.key], a = id && ACTIONS.find((x) => x.id === id);
    if (!a) return false;
    if (a.kind === "button") {
      if (t.down === this.held.has(id)) return true;
      if (t.down) this.held.add(id); else this.held.delete(id);
    }
    this.lit.set(id, performance.now());
    if (a.kind === "fader" && !this.caught(id, t.value)) return true;
    this.act(id, t.value, t.down, t.raw);
    if (a.kind === "fader") this.hw.set(id, { v: t.value, set: this.valueOf(id) });
    return true;
  }

  // also used by the phone
  act(id: string, v: number, down: boolean, raw = 0): void {
    const e = this.engine;
    if (id === "xf") return e.setCrossfade(v);
    if (id === "master") return e.setMaster(v);
    if (id === "cpmix" || id === "cpgo") { if (down) { const c = copilot(e); if (c.armed) c.cancel(); else c.arm(id === "cpmix"); } return; }
    if (id === "scdeck") { if (down) scratch(e).put({ side: scratch(e).side === "A" ? "B" : "A" }); return; }
    if (id.startsWith("sc.")) { const s = scratch(e), t = id.slice(3); if (down) s.press(t); else if (s.active === t) s.release(); return; }
    if (id.startsWith("sfx.")) { const x = SFX_LIST.find((s) => s.id === id.slice(4)); if (x && down) e.soundFx.trigger(x.id, 0.35 + 0.65 * v); return; }
    if (id.startsWith("vst.")) { if (down) this.vst?.(id.slice(4)); return; }
    const side = id[0] as "A" | "B", d = side === "A" ? e.deckA : e.deckB, what = id.slice(2);
    if (/^(fx|cut)\./.test(what)) return holdFx(d, what.replace(/^\w+\./, ""), down);
    if (what === "volume") return d.setVolume(v);
    if (what === "pitch") return d.setPitch(Math.round(middle(v) * 80) / 10);
    if (what === "low" || what === "mid" || what === "high") return d.setEQ(what, eqDbOf(v));
    if (what === "filter") return d.setFilter(middle(v));
    if (what === "wheel") return this.wheel(d, wheelSteps(raw));
    if (!down) return;
    if (what === "play") d.toggle();
    else if (what === "cue") d.gotoCue();
    else if (what === "setcue") d.setCue();
    else if (what === "sync") e.sync(side);
    else if (what.startsWith("hot")) { const i = Number(what[3]); if (d.hotCues[i] == null) d.setHotCue(i); else d.gotoHotCue(i); }
    else if (what === "unloop") d.clearLoop();
    else if (what === "half" || what === "double") d.changeLoop({ times: what === "half" ? 0.5 : 2 });
    else if (what === "jumpb" || what === "jumpf") d.beatJump(what === "jumpf" ? 4 : -4);
    else if (what.startsWith("loop")) d.setBeatLoop(Number(what.slice(4)));
  }
  // playing: the wheel pushes or holds back the song to line it up; stopped: it looks for a place
  private wheel(d: Deck, steps: number): void {
    if (!steps) return;
    if (!d.playing) { d.seek(Math.max(0, Math.min(d.duration, d.position() + steps * 0.02))); return; }
    d.scratch(Math.max(-0.15, Math.min(0.15, steps * 0.03)));
    clearTimeout(this.bend.get(d));
    this.bend.set(d, setTimeout(() => d.scratch(0), 120));
  }

  snapshot(): Record<string, unknown> { return { map: this.map, soft: this.soft }; }
  restore(o: Record<string, unknown> | undefined): void {
    if (typeof o?.soft === "boolean") this.soft = o.soft;
    if (o?.map && typeof o.map === "object") this.map = Object.fromEntries(Object.entries(o.map).filter(([, a]) => ACTIONS.some((x) => x.id === a)));
  }
}
export const djMidi = perEngine((engine) => new DjMidi(engine), "djsynth.djmidi.v1");

export function selfTest(): void {
  const must = (ok: boolean, what: string) => { if (!ok) throw new Error(`djMidi: ${what}`); };
  must(new Set(ACTIONS.map((a) => a.id)).size === ACTIONS.length, "two actions share an id");
  must(wheelSteps(1) === 1 && wheelSteps(127) === -1 && wheelSteps(65) === 1 && wheelSteps(63) === -1, "wheel steps");
  must(eqDbOf(0) === -26 && eqDbOf(64 / 127) === 0 && eqDbOf(1) === 12, "equaliser");
  const log: string[] = [], deck = { playing: true, toggle: () => log.push("toggle"), setVolume: (v: number) => log.push(`vol${v.toFixed(1)}`) };
  let xf = 1;
  const e = { midi: {}, deckA: deck, deckB: deck, getCrossfade: () => xf, setCrossfade: (v: number) => { xf = v; log.push(`xf${v}`); } } as unknown as DJEngine, m = new DjMidi(e);
  must(!m.receive([0x90, 60, 100]), "an unknown note goes on to the synth");
  m.learn("xf", true); m.receive([0xb0, 7, 20]); m.receive([0xb0, 7, 21]); // the same fader, still moving
  must(m.map["CC 7 · canal 1"] === "xf" && m.learning === "master", "a moving fader takes one place only");
  m.learn("A.play"); m.receive([0x90, 11, 0]); must(m.learning === "A.play", "a release is not learned");
  m.receive([0x90, 11, 90]); m.receive([0x80, 11, 0]);
  m.receive([0x90, 11, 90]); m.receive([0x80, 11, 0]); m.receive([0xb0, 7, 127]);
  must(log.join() === "toggle,xf1", `actions: ${log.join()}`);
  log.length = 0; xf = 0.5; // moved on screen
  m.receive([0xb0, 7, 120]); must(!log.length && m.wait.get("xf") === "down", "a far fader does not make the sound jump");
  m.receive([0xb0, 7, 30]); m.receive([0xb0, 7, 0]); must(log.length === 2 && xf === 0 && !m.wait.size, "it takes over once it has crossed the value, then follows");
  m.soft = false; xf = 0.9; m.receive([0xb0, 7, 10]); must(log.length === 3, "at once when asked");
  m.forget("A.play"); must(!m.receive([0x90, 11, 90]), "forgotten");
}
