"use client";
// The parts every drum machine front is built from. A front only says where they go: what they do is written once, here.
import { createContext, useContext, type CSSProperties, type ReactNode } from "react";
import { DRUM_CHANNELS, DRUM_KITS, DRUM_PATTERNS, type DrumChannelIdx, type DrumChannelParams, type VstDrumInstance } from "@/lib/audio/vstDrumCore";
import { Fv, Kv } from "./vstFaceKit";

export interface Machine { m: VstDrumInstance; redo: () => void; set: (c: DrumChannelIdx, p: Partial<DrumChannelParams>) => void; hit: (c: DrumChannelIdx, el?: HTMLElement | null) => void; press: (c: DrumChannelIdx, step: number) => void; names: string[]; from: number }
const Ctx = createContext<Machine | null>(null);
export const MachineProvider = Ctx.Provider;
export const useMachine = () => useContext(Ctx)!;

const pc = (x: number) => `${Math.round(x * 100)} %`;
export type VoiceKey = "level" | "tune" | "decay" | "tone" | "drive" | "pan" | "reverb" | "echo";
const VOICE: Record<VoiceKey, [fr: string, from: number, to: number, rest: number, say: (x: number) => string]> = {
  level: ["niveau", 0, 1.4, 0.92, pc], tune: ["hauteur", -12, 12, 0, (x) => `${x > 0 ? "+" : ""}${x.toFixed(1)} demi-tons`], decay: ["durée", 0.2, 2, 1, pc], tone: ["timbre, sourd ou brillant", 0.25, 2, 1, pc],
  drive: ["chaleur", 0, 1, 0.04, pc], pan: ["gauche-droite", -1, 1, 0, (x) => (Math.abs(x) < 0.02 ? "centre" : `${Math.round(Math.abs(x) * 100)} % ${x < 0 ? "g." : "d."}`)], reverb: ["salle", 0, 1, 0, pc], echo: ["écho", 0, 1, 0, pc],
};
type Look = { t?: ReactNode; s?: "s" | "m" | "l" | "xl"; c?: string };
function useVoice(v: number, k: VoiceKey) {
  const { m, set, names } = useMachine(), c = v as DrumChannelIdx, [fr, a, z, rest, say] = VOICE[k], x = m.channels[c][k];
  return { name: names[c], fr, n: (x - a) / (z - a), say: say(x), home: () => set(c, { [k]: rest }), set: (n: number) => set(c, { [k]: a + n * (z - a) }) };
}
export const VKnob = ({ v, k, ...look }: Look & { v: number; k: VoiceKey }) => <Kv {...useVoice(v, k)} {...look} />; // one knob of one voice
export const VFader = ({ v, k, t, c, h }: Look & { v: number; k: VoiceKey; h?: boolean }) => <Fv {...useVoice(v, k)} t={t} c={c} h={h} />;

export type MainKey = "volume" | "drive" | "swing" | "tempo" | "crush" | "filter" | "punch";
export function Main({ k, h, fader, ...look }: Look & { k: MainKey; fader?: boolean; h?: boolean }) { // the knobs of the whole machine
  const { m, redo } = useMachine(), then = (f: () => void) => () => { f(); redo(); }, bus = (x: "crush" | "filter" | "punch") => (n: number) => { m.setBus({ [x]: x === "filter" ? n * 2 - 1 : n }); redo(); };
  const x = {
    volume: { fr: "volume général", n: m.masterVolume / 1.3, say: pc(m.masterVolume), home: then(() => m.setMasterVolume(0.9)), set: (n: number) => { m.setMasterVolume(n * 1.3); redo(); } },
    drive: { fr: "chaleur de la sortie", n: m.masterDrive, say: pc(m.masterDrive), home: then(() => m.setMasterDrive(0.2)), set: (n: number) => { m.setMasterDrive(n); redo(); } },
    swing: { fr: "balancement", n: m.swing / 0.65, say: pc(m.swing), home: then(() => m.setSwing(0.12)), set: (n: number) => { m.setSwing(n * 0.65); redo(); } },
    tempo: { fr: "tempo", n: Math.max(0, Math.min(1, (m.bpm() - 60) / 120)), say: `${Math.round(m.bpm())} BPM${m.sync === "free" ? "" : ", suit le morceau : le tourner le rend libre"}`, home: then(() => { m.setSync("free"); m.setFreeBpm(124); }), set: (n: number) => { if (m.sync !== "free") m.setSync("free"); m.setFreeBpm(Math.round(60 + n * 120)); redo(); } },
    crush: { fr: "grain, moins de bits", n: m.bus.crush, say: pc(m.bus.crush), home: () => bus("crush")(0), set: bus("crush") },
    filter: { fr: "filtre de la machine", n: (m.bus.filter + 1) / 2, say: Math.abs(m.bus.filter) < 0.02 ? "ouvert" : m.bus.filter < 0 ? "sourd" : "mince", home: () => bus("filter")(0.5), set: bus("filter") },
    punch: { fr: "punch", n: m.bus.punch, say: pc(m.bus.punch), home: () => bus("punch")(0.35), set: bus("punch") },
  }[k];
  return fader ? <Fv {...x} h={h} t={look.t} c={look.c} /> : <Kv {...x} {...look} />;
}

const cls = (...x: (string | undefined)[]) => x.filter(Boolean).join(" ");
type Skin = { c?: string; children?: ReactNode };
export function Pad({ v, c, children }: Skin & { v: number }) { // strikes the voice, and shows its steps
  const { m, hit, names, redo } = useMachine(), ch = v as DrumChannelIdx, go = (el: HTMLElement) => { m.setSelectedCh(ch); hit(ch, el); redo(); };
  return <button type="button" className={cls("df-pad", c)} data-pad={v} aria-label={`Frapper : ${names[v]}`} title={names[v]} style={{ "--c": DRUM_CHANNELS[v].color } as CSSProperties} onPointerDown={(e) => go(e.currentTarget)} onClick={(e) => { if (e.detail === 0) go(e.currentTarget); }}>{children}</button>;
}
export function Pick({ v, c, children }: Skin & { v: number }) { // chooses whose steps the row shows
  const { m, redo, names } = useMachine(), on = m.selectedCh === v;
  return <button type="button" className={cls("df-btn", c)} aria-pressed={on} aria-label={`Montrer les pas : ${names[v]}`} title={`Les pas de ${names[v]}`} onClick={() => { m.setSelectedCh(v as DrumChannelIdx); redo(); }}>{children ?? DRUM_CHANNELS[v].short}</button>;
}
export function Mute({ v, c, children }: Skin & { v: number }) { const { m, set, names } = useMachine(), p = m.channels[v]; return <button type="button" className={cls("df-btn", c)} aria-pressed={p.mute} aria-label={`Couper ${names[v]}`} onClick={() => set(v as DrumChannelIdx, { mute: !p.mute })}>{children ?? "MUTE"}</button>; }
export function Solo({ v, c, children }: Skin & { v: number }) { const { m, set, names } = useMachine(), p = m.channels[v]; return <button type="button" className={cls("df-btn", c)} aria-pressed={p.solo} aria-label={`${names[v]} seul`} onClick={() => set(v as DrumChannelIdx, { solo: !p.solo })}>{children ?? "SOLO"}</button>; }
const HIT = ["silence", "faible", "normal", "fort"];
export function Steps({ c }: { c?: string }) { // the sixteen keys: the chosen voice. data-q: the beat, data-l: how hard, data-now: the one that plays
  const { m, press, names, from } = useMachine(), v = m.selectedCh;
  return <div className={cls("df-steps", c)} role="group" aria-label={`Les pas de ${names[v]}`}>{Array.from({ length: 16 }, (_, k) => { const l = m.grid[v][from + k].level; return <button type="button" key={k} className="df-step" data-step={from + k} data-q={k >> 2} data-l={l} aria-pressed={l > 0} aria-label={`${names[v]}, pas ${k + 1} : ${HIT[l]}`} title={`${names[v]}, pas ${k + 1} : ${HIT[l]}`} onClick={() => press(v, from + k)}><i /><span>{k + 1}</span></button>; })}</div>;
}
export function Matrix({ c }: { c?: string }) { // the little screen where the whole pattern is seen
  const { m, from } = useMachine();
  return <svg className={cls("df-matrix", c)} viewBox="0 0 164 82" role="img" aria-label="Le motif entier">{m.grid.map((r, v) => Array.from({ length: 16 }, (_, k) => { const l = r[from + k].level; return <rect key={`${v}-${k}`} x={k * 10 + 2 + (k >> 2)} y={v * 10 + 2} width="8" height="8" rx="1" opacity={l ? 0.45 + l * 0.18 : 0.13} />; }))}</svg>;
}
export function Run({ c, on = "STOP", off = "START" }: { c?: string; on?: ReactNode; off?: ReactNode }) { const { m, redo } = useMachine(); return <button type="button" className={cls("df-btn df-run", c)} aria-pressed={m.playing} aria-label={m.playing ? "Arrêter le rythme" : "Lancer le rythme"} onClick={() => { m.togglePlay(); redo(); }}>{m.playing ? on : off}</button>; }
export function Fill({ c, children }: Skin) { const { m, redo } = useMachine(); return <button type="button" className={cls("df-btn", c)} aria-label="Une cassure sur la mesure qui joue" onClick={() => { m.fill(); redo(); }}>{children ?? "FILL"}</button>; }
export function Clear({ c, children }: Skin) { const { m, redo } = useMachine(); return <button type="button" className={cls("df-btn", c)} aria-label="Vider le motif" title="Vider le motif (Annuler le rend)" onClick={() => { m.clearAll(); redo(); }}>{children ?? "CLEAR"}</button>; }
export function Pats({ c, n = 8 }: { c?: string; n?: number }) { const { m, redo } = useMachine(); return <div className={cls("df-pats", c)} role="group" aria-label="Motifs">{[..."ABCDEFGH"].slice(0, n).map((l, i) => <button type="button" key={l} className="df-btn" aria-pressed={m.cur === i} aria-label={`Motif ${l}`} onClick={() => { m.select(i); redo(); }}>{l}</button>)}</div>; }
// the rhythms ready to play, on the buttons of the machines that only had those
export function Beats({ ids, c }: { ids: readonly string[]; c?: string }) { const { m, redo } = useMachine(); return <div className={cls("df-beats", c)} role="group" aria-label="Rythmes">{ids.map((id) => { const p = DRUM_PATTERNS.find((x) => x.id === id); return p && <button type="button" key={id} className="df-btn" aria-pressed={m.patternId === id} onClick={() => { m.loadPattern(p.id); if (!m.playing && !m.follow) m.togglePlay(); redo(); }}>{p.label}</button>; })}</div>; }
// what a digital machine writes on its screen
export const useScreen = () => { const { m, names } = useMachine(); return { kit: m.bank || (m.kit === "song" ? m.songKit?.name ?? "MORCEAU" : DRUM_KITS.find((k) => k.id === m.kit)?.label ?? ""), bpm: Math.round(m.bpm()), pattern: "ABCDEFGH"[m.cur], voice: names[m.selectedCh], playing: m.playing }; };
export const VOICES = [0, 1, 2, 3, 4, 5, 6, 7] as const;
