// Takes the real sounds of a song (deck, library, file) and puts them on the keys of any synthesizer of the rack.
// Used by the module « Vrais sons vers VST » and by the sheet of a song in Préparation (VST Prep); the choices are kept song by song.
import type { VstKind } from "../vstPresets";
import { VST_GATE } from "../vstGate";
import type { DJEngine } from "./engine";
import { moduleOpen } from "./moduleGate";
import { bankOf, keysOf, bankCuts, openCut, type BankKind, type Cut, type CutKind, type SongRef, type Sound } from "./vstCuts";
import { vstOf, type StemFollowMode } from "./vstCore";

export interface Choice { on: boolean; vst: VstKind; pick: string } // pick: "" the best, a bank, or one cut
export type Plan = Record<CutKind, Choice>;
export const SLOTS: { id: CutKind; name: string; what: string; vst: VstKind; on: boolean }[] = [
  { id: "pad", name: "Nappes", what: "Ses accords et ses notes tenues", vst: "violator", on: true },
  { id: "note", name: "Mélodie", what: "Ses notes de synthé, de guitare, de piano", vst: "emulator", on: true },
  { id: "bass", name: "Basse", what: "Ses notes de basse", vst: "moog", on: true },
  { id: "voice", name: "Voix", what: "Ses notes chantées", vst: "humana", on: true },
  { id: "riff", name: "Riffs", what: "Ses boucles entières, au tempo du morceau", vst: "nnxt", on: false },
  { id: "fx", name: "Effets", what: "Montées, nuages et impacts faits avec le morceau", vst: "grain", on: false },
  { id: "hit", name: "Batterie", what: "Ses frappes, jouées au clavier", vst: "synclavier", on: false },
];
const cutId = (c: Cut) => `${c.at.toFixed(2)}|${c.label}`;
// what a part of the song offers, the best first
export function offers(cuts: Cut[], slot: CutKind): { id: string; label: string }[] {
  const mine = cuts.filter((c) => c.kind === slot && !c.take), out: { id: string; label: string }[] = [], bank = (k: BankKind, label: string) => { const n = keysOf(bankCuts(cuts, k)); if (n > 1) out.push({ id: k, label: `${label} (${n} vraies notes)` }); };
  if (slot === "pad") { bank("held", "Notes tenues, pour faire des accords"); bank("pad", "Accords tout faits sur le clavier"); } else if (slot === "note" || slot === "bass" || slot === "voice") bank(slot, "Tout l'instrument");
  return [...out, ...mine.map((c) => ({ id: cutId(c), label: `${c.label} · ${Math.floor(c.at / 60)}:${String(Math.floor(c.at % 60)).padStart(2, "0")}` }))];
}
export async function soundOf(s: SongRef, cuts: Cut[], slot: CutKind, pick: string): Promise<Sound | null> {
  const all = offers(cuts, slot), id = (all.find((o) => o.id === pick) ?? all[0])?.id; if (!id) return null;
  const cut = cuts.find((c) => c.kind === slot && cutId(c) === id); return cut ? openCut(s, cut) : bankOf(s, id as BankKind, cuts);
}

// ---- the choices, song by song ----
const KEY = "djsynth.vstfeed.v1", MOST = 300;
const readAll = (): Record<string, Partial<Plan>> => { try { return JSON.parse(localStorage.getItem(KEY) ?? "{}") ?? {}; } catch { return {}; } };
export const planFrom = (kept?: Partial<Plan>): Plan => Object.fromEntries(SLOTS.map((s) => { const k = kept?.[s.id]; return [s.id, { on: k?.on ?? s.on, vst: k && k.vst in VST_GATE ? k.vst : s.vst, pick: k?.pick ?? "" }]; })) as Plan;
export const loadPlan = (hash: string, video = false): Plan => planFrom(readAll()[hash] ?? (video ? { voice: { on: false, vst: "humana", pick: "" } } : undefined)); // in a video the voice is mostly someone talking
export function savePlan(hash: string, p: Plan): void {
  const kept = Object.entries(readAll()).filter(([h]) => h !== hash).slice(-(MOST - 1));
  try { localStorage.setItem(KEY, JSON.stringify({ ...Object.fromEntries(kept), [hash]: p })); } catch { /* storage full: the choice lives until the page closes */ }
}

// ---- into the synthesizer ----
export const openModule = (key: string, go = false) => window.dispatchEvent(new CustomEvent("djsynth:open-module", { detail: { key, go } }));
export async function wakeModule(key: string, go = false): Promise<void> { // a closed module makes no sound
  if (go || !moduleOpen(key)) openModule(key, go);
  for (let i = 0; i < 40 && !moduleOpen(key); i++) await new Promise((ok) => setTimeout(ok, 50));
}
export async function feed(engine: DJEngine, vst: VstKind, sound: Sound, play: boolean): Promise<void> {
  await wakeModule(VST_GATE[vst]);
  const v = vstOf(engine, vst); v.setSound(sound); if (sound.beats && !play) v.setRiff({ on: false });
}
export const ROLE: Partial<Record<CutKind, StemFollowMode>> = { pad: "chords", note: "melody", bass: "bass", voice: "vocals" }; // the part of the song each one plays again
export const isFed = (engine: DJEngine, vst: VstKind, s: SongRef): boolean => !!vstOf(engine, vst).sound?.name.startsWith(`${s.name} · `);

let heard: AudioBufferSourceNode[] = [];
export function hush(): void { for (const n of heard) try { n.stop(); } catch { /* already over */ } heard = []; }
export function listen(engine: DJEngine, s: Sound): number { // an instrument: three of its notes; a cut: itself. Gives its length
  hush(); const c = engine.ctx, all = [s, ...(s.more ?? [])], some = all.length > 2 ? [all[0], all[all.length >> 1], all[all.length - 1]] : all.slice(0, 1); void c.resume(); let t = c.currentTime + 0.03; const from = t;
  for (const z of some) {
    const b = c.createBuffer(2, z.l.length, z.rate), n = c.createBufferSource(), sec = Math.min(b.duration, some.length > 1 ? 1.2 : 6); b.getChannelData(0).set(z.l); b.getChannelData(1).set(z.r);
    const g = c.createGain(); g.gain.setValueAtTime(0.8, t); g.gain.setValueAtTime(0.8, t + sec - 0.05); g.gain.linearRampToValueAtTime(0, t + sec); n.buffer = b; n.connect(g).connect(engine.mixInput); n.start(t); n.stop(t + sec); n.onended = () => g.disconnect(); heard.push(n); t += sec;
  }
  return t - from;
}
// what the cuts are found with: the notes of the stems and the melody of the voice, made once and kept with the stems
export async function readSong(s: { hash: string; model: string; qs: string }): Promise<boolean> {
  const ask = (what: string) => fetch(`/api/stems/${what}?hash=${s.hash}&model=${s.model}${s.qs}`).then((r) => r.json()).catch(() => ({})), { notes } = await ask("notes"); await ask("pitch"); return !!notes; // a song without a voice has no melody of it
}

export function selfTest(): void {
  const ok = (x: boolean, m: string) => { if (!x) throw new Error(`vstFeed: ${m}`); };
  const cuts: Cut[] = [{ kind: "bass", at: 65, sec: 1, m: 33, label: "A1" }, { kind: "bass", at: 9, sec: 1, m: 33, label: "A1", take: 1 }, { kind: "bass", at: 12, sec: 1, m: 40, label: "E2" }, { kind: "hit", at: 3, sec: 0.2, m: 60, label: "Grosse caisse" }];
  ok(offers(cuts, "bass").map((o) => o.label).join() === "Tout l'instrument (2 vraies notes),A1 · 1:05,E2 · 0:12", `the instrument first, then each note once: ${offers(cuts, "bass").map((o) => o.label).join()}`);
  ok(offers(cuts, "hit").length === 1 && !offers(cuts, "voice").length, "a hit alone, no voice");
  const p = planFrom({ bass: { on: false, vst: "gone" as VstKind, pick: "x" } }); ok(!p.bass.on && p.bass.vst === "moog" && p.pad.on && SLOTS.every((s) => p[s.id].vst in VST_GATE), "a synthesizer that no longer exists gives way to the usual one");
}
