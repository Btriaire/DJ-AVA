"use client";
// The floating windows of the studio: an effect of a track, or the instrument that plays it, with its real front panel.
import { loadKept, rebuild, type Recipe } from "@/lib/keptSounds";
import { BANK_NAME, bankOf, songRef, type BankKind } from "@/lib/audio/vstCuts";
import { useCells, useSongs } from "../jam/vstTabs";
import { Glyph } from "../Icons";
import { SHAPES } from "@/lib/vstChords";
import { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { DJEngine } from "@/lib/audio/engine";
import { LOOKAHEAD } from "@/lib/audio/latency";
import { setModulesOpen } from "@/lib/audio/moduleGate";
import { MidiChip, useMidiKeys } from "../jam/midiChip";
import { VstInstance } from "@/lib/audio/vstCore";
import { FX_BY, sayFx, withPreset, type FxChain, type Insert } from "@/lib/fxPlugs";
import { quantized, type Layer, type MidiNoteEvent } from "@/lib/studioVstRender";
import { ALL_VSTS, demoNotes, presetsFor, VST_META, type VstKind } from "@/lib/vstPresets";
import { PIANO_CODES, useHeldKeys } from "../heldKeys";
import { Latency } from "../jam/Latency";
import { Kv, useWholeFront } from "../jam/vstFaceKit";
import { SampleDesk } from "../jam/SampleDesk";
import { VstFace } from "../jam/VstFaces";
import { FxFace } from "./FxFaces";
import { FxProvider } from "./fxKit";

let at = { x: -1, y: 90 }; // where the last window was left
const SIZES = [["0", "Normal"], ["0.5", "Grand"], ["1", "Géant"]] as const; // how far between the first size and the largest that leaves the panel whole on this screen
const shelf = () => document.querySelector(".lg-side")?.getBoundingClientRect().right ?? 0; // the library stays under the hand: the next instrument is one click away
const largest = (room = 0) => Math.max(1, Math.min(2, (innerWidth - 16 - room) / 1120, (innerHeight - 100) / 590));
function Shell({ title, sub, wide, onClose, tools, children }: { title: string; sub: string; wide?: boolean; onClose: () => void; tools: ReactNode; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null), from = useRef<{ x: number; y: number } | null>(null), close = useRef(onClose);
  const [size, setSize] = useState(() => { try { const v = localStorage.getItem("djsynth.plugw.size2"); return SIZES.some(([s]) => s === v) ? v! : "1"; } catch { return "1"; } }), [most, setMost] = useState(() => [largest(shelf()), largest()]), zoom = Math.round((1 + +size * (most[size === "1" ? 1 : 0] - 1)) * 100) / 100;
  useEffect(() => { const fit = () => setMost([largest(shelf()), largest()]); addEventListener("resize", fit); return () => removeEventListener("resize", fit); }, []);
  useEffect(() => { close.current = onClose; });
  const place = (x: number, y: number) => { const el = box.current; if (!el) return; at = { x: Math.max(8 - el.offsetWidth + 120, Math.min(innerWidth - 120, x)), y: Math.max(4, Math.min(innerHeight - 48, y)) }; el.style.translate = `${at.x}px ${at.y}px`; };
  useEffect(() => {
    const el = box.current!; el.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); close.current(); } }; addEventListener("keydown", key, true); return () => removeEventListener("keydown", key, true);
  }, []);
  useLayoutEffect(() => {
    const el = box.current!; place(at.x < 0 ? Math.min(Math.max((innerWidth - el.offsetWidth) / 2, shelf() + 8), innerWidth - el.offsetWidth - 8) : Math.max(8, Math.min(at.x, innerWidth - el.offsetWidth - 8)), Math.max(8, Math.min(at.y, innerHeight - el.offsetHeight - 8)));
  }, [zoom]);
  return createPortal(
    <div ref={box} className="plugw" data-wide={wide || undefined} role="dialog" aria-label={`${title}, ${sub}`} tabIndex={-1} style={{ "--z": zoom } as CSSProperties}>
      <header onPointerDown={(e) => { if ((e.target as Element).closest("button, select, input")) return; e.currentTarget.setPointerCapture(e.pointerId); from.current = { x: e.clientX - at.x, y: e.clientY - at.y }; }} onPointerMove={(e) => { if (from.current) place(e.clientX - from.current.x, e.clientY - from.current.y); }} onPointerUp={() => { from.current = null; }} onPointerCancel={() => { from.current = null; }}>
        <button type="button" className="x" aria-label="Fermer la fenêtre" title="Fermer (Échap)" onClick={onClose}><svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2 2L8 8M8 2L2 8" stroke="currentColor" strokeWidth="1.8" /></svg></button><strong>{title}</strong><span>{sub}</span>
        <div className="plugw-size" role="group" aria-label="Taille de la fenêtre">{SIZES.map(([v, name]) => <button key={v} type="button" aria-pressed={size === v} title={`Taille ${name}`} onClick={() => { setSize(v); try { localStorage.setItem("djsynth.plugw.size2", v); } catch {} }}>{name}</button>)}</div>
      </header>
      <div className="plugw-bar">{tools}</div>
      {children}
    </div>, document.body);
}
const same = (a: Recipe, b: Recipe) => JSON.stringify([a.ref.hash, a.bank, a.cut, a.map, a.cell]) === JSON.stringify([b.ref.hash, b.bank, b.cut, b.map, b.cell]);
const Pick = ({ list, value, name, on }: { list: readonly (readonly [string, string])[]; value: string; name: string; on: (id: string) => void }) => { const i = list.findIndex(([id]) => id === value), go = (d: number) => on(list[((i < 0 ? (d > 0 ? -1 : 0) : i) + d + list.length) % list.length][0]); return <span className="plugw-pick"><button type="button" aria-label={`${name} précédent`} onClick={() => go(-1)}><Glyph k="left" /></button><select value={i < 0 ? "" : value} aria-label={name} onChange={(e) => on(e.target.value)}>{i < 0 && <option value="">Réglage libre</option>}{list.map(([id, t]) => <option key={id} value={id}>{t}</option>)}</select><button type="button" aria-label={`${name} suivant`} onClick={() => go(1)}><Glyph k="right" /></button></span>; };

let kept: Insert | null = null; // what was copied, for another track
export function FxWindow({ x, track, bpm, chain, onChange, onClose }: { x: Insert; track: string; bpm: number; chain: () => FxChain | undefined; onChange: (x: Insert) => void; onClose: () => void }) {
  const d = FX_BY.get(x.id)!, [other, setOther] = useState<Insert>(x), [slot, setSlot] = useState<"A" | "B">("A"), [copied, setCopied] = useState(kept?.id === x.id), live = useRef(x), get = useRef(chain);
  useEffect(() => { live.current = x; get.current = chain; });
  const put = (p: Partial<Insert>) => { const n = { ...live.current, ...p }; live.current = n; onChange(n); };
  const unit = useMemo(() => ({ x, d, bpm, set: (p: Record<string, number>) => put({ p: { ...live.current.p, ...p }, preset: undefined }), read: () => get.current()?.reading.find((r) => r.uid === live.current.uid), spectrum: (b: Uint8Array<ArrayBuffer>) => get.current()?.spectrum(b) ?? 0 }), [x, d, bpm]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Shell title={d.name} sub={track} onClose={onClose} tools={<>
      <button type="button" className="hw-btn plugw-on" aria-pressed={x.on} title="En circuit ou hors circuit" onClick={() => put({ on: !x.on })}><i />{x.on ? "En marche" : "Hors circuit"}</button>
      <Pick list={d.presets.map(([n]) => [n, n])} value={x.preset ?? ""} name="Préréglage" on={(n) => { const w = withPreset(live.current, n); live.current = w; onChange(w); }} />
      <button type="button" className="hw-btn" title="Compare deux réglages" onClick={() => { setOther(x); setSlot(slot === "A" ? "B" : "A"); put({ p: other.p, mix: other.mix, out: other.out, preset: other.preset }); }}>Réglage {slot}</button>
      <button type="button" className="hw-btn" onClick={() => { kept = x; setCopied(true); }}>Copier</button><button type="button" className="hw-btn" disabled={!copied} onClick={() => { if (kept) put({ p: kept.p, mix: kept.mix, out: kept.out, preset: kept.preset }); }}>Coller</button>
    </>}>
      <div className="plugw-face" data-off={!x.on || undefined}><FxProvider value={unit}><FxFace /></FxProvider></div>
      <footer className="vf" style={{ "--dial": "none" } as React.CSSProperties}><p>{d.what}</p><Kv n={x.mix} set={(n) => put({ mix: n })} home={() => put({ mix: d.mix ?? 1 })} say={`${Math.round(x.mix * 100)} %`} fr="Part du son traité" t="DOSAGE" s="s" /><Kv n={(x.out + 24) / 48} set={(n) => put({ out: Math.round((n * 48 - 24) * 10) / 10 })} home={() => put({ out: 0 })} say={sayFx({ k: "", t: "", fr: "", min: 0, max: 0, def: 0, u: "dB" }, x.out)} fr="Niveau à la sortie de l'effet" t="SORTIE" s="s" /></footer>
    </Shell>
  );
}

const GATE = "studiovst", made = new WeakMap<DJEngine, VstInstance>();
const mine = (e: DJEngine, k: VstKind) => { let v = made.get(e); if (!v) made.set(e, (v = new VstInstance(e, k, GATE))); return v; };
export interface Take { at: number; d: number; m: number; v: number } // seconds of the song
const GRID: [number, string][] = [[0, "Libre"], [0.25, "1/16"], [0.5, "1/8"], [1, "1/4"]];
export function VstWindow({ engine, r, track, bpm, playing, into, onLayer, onTake, onRecord, clock, onClose }: {
  engine: DJEngine; r: Layer; track: string; bpm: number; playing: boolean; into: (open: boolean) => AudioNode | null; // where its sound goes: the strip of its track
  onLayer: (r: Layer) => void; onTake: (l: Take[], step: number) => void; onRecord: () => void; clock: () => number; onClose: () => void;
}) {
  const [whole, setWhole] = useWholeFront();
  const [v] = useState(() => mine(engine, r.vst)), [, redo] = useReducer((n: number) => n + 1, 0), [pc, setPc] = useState(true), [rec, setRec] = useState(false), [step, setStep] = useState(0.25), low = useRef(48);
  const sent = useRef(""), wait = useRef<ReturnType<typeof setTimeout> | null>(null), live = useRef({ r, onLayer, into }), notes = useRef<Take[]>([]), down = useRef(new Map<number, Take>());
  useEffect(() => { live.current = { r, onLayer, into }; });
  useEffect(() => { // the panel shows the sound of the track; its keys go through the strip of the track
    setModulesOpen({ [GATE]: true });
    const p = presetsFor(r.vst).find((s) => s.id === r.preset) ?? presetsFor(r.vst)[0], now = JSON.stringify([r.vst, r.preset, r.params, r.sound]);
    if (now === sent.current) return; sent.current = now;
    let gone = false; v.setSync("free"); v.setSound(null); v.wear(p); const own = () => { if (r.params) v.setParams(r.params); redo(); }; own();
    if (r.sound) void rebuild(r.sound).then((s) => { if (!gone && s) { v.setSound(s); own(); } }, () => undefined);
    return () => { gone = true; };
  }, [v, r.vst, r.preset, r.params, r.sound]);
  useEffect(() => { v.setFreeBpm(bpm); }, [v, bpm]);
  useEffect(() => { v.playInto(live.current.into(true)); v.ready(); return () => { if (wait.current) clearTimeout(wait.current); v.stopAll(); v.playInto(null); setModulesOpen({ [GATE]: false }); live.current.into(false); }; }, [v]);
  useEffect(() => { if (playing) v.playInto(live.current.into(true)); }, [v, playing]);
  const changed = () => write(v.sound ? live.current.r.sound : undefined), write = (sound: Recipe | undefined) => { // a knob was turned, a sound chosen: the track is played again shortly after the hand stops
    redo(); const l = live.current.r, own = v.presetId === "custom" ? l.preset : v.presetId, home = presetsFor(v.vst).find((s) => s.id === own), params = v.params, turned = !home || Object.entries(params).some(([k, x]) => k !== "trim" && JSON.stringify(x) !== JSON.stringify((home.params as unknown as Record<string, unknown>)[k]));
    const n: Layer = { ...l, vst: v.vst, preset: own, params: turned ? { ...params } : undefined, sound }, key = JSON.stringify([n.vst, n.preset, n.params, n.sound]); if (key === sent.current) return; sent.current = key;
    if (wait.current) clearTimeout(wait.current); wait.current = setTimeout(() => live.current.onLayer(n), 500);
  };
  const heard = () => clock() - engine.latencyMs() / 1000 - LOOKAHEAD; // the hand follows the song it hears, a little later than the clock
  const on = (m: number, vel = 0.85) => { for (const n of v.press(m, vel)) if (rec) down.current.set(n.m, { at: heard() + n.after, d: 0, m: n.m, v: n.v }); redo(); };
  const close = (m: number) => { const n = down.current.get(m); if (n) { down.current.delete(m); n.d = Math.max(0.05, heard() - n.at); notes.current.push(n); } };
  const off = (m: number) => { for (const n of v.lift(m)) close(n); redo(); };
  useHeldKeys(pc, (e) => { if (e.shiftKey) return; if (e.code === "KeyZ" || e.code === "KeyX") { low.current = Math.max(24, Math.min(72, low.current + (e.code === "KeyZ" ? -12 : 12))); return true; } const i = PIANO_CODES.indexOf(e.code); if (i < 0) return; const m = low.current + i; on(m); return () => off(m); });
  const midi = useMidiKeys(engine, v, { on, off }, changed);
  const wear = (k: VstKind, id: string) => { v.wear(presetsFor(k).find((s) => s.id === id) ?? presetsFor(k)[0]); if (!playing) for (const m of demoNotes(presetsFor(k).find((s) => s.id === id) ?? presetsFor(k)[0])) v.noteOn(m, 0.8, 1.2); changed(); };
  const [kept] = useState(loadKept), cells = useCells(), own = [...kept, ...cells], songs = useSongs(), [cutting, setCutting] = useState(false), [cut, setCut] = useState(false), [said, setSaid] = useState(""), bank = r.sound?.bank ?? (/^Bass|^Sub/.test(presetsFor(r.vst).find((s) => s.id === r.preset)?.category ?? "") ? "bass" : r.play === "chord" ? "held" : "note");
  const feed = async (id: string, kind: BankKind) => { // the notes cut from a song in place of the oscillators
    const s = songs?.songs.find((x) => x.id === id); if (!s) return onLayer({ ...r, sound: undefined, params: undefined });
    setCutting(true); const ref = await songRef(s).catch(() => null), has = ref && (await bankOf(ref, kind).catch(() => null)); setCutting(false);
    if (ref && has) onLayer({ ...r, params: undefined, sound: { ref, bank: kind, morphs: [] } });
  };
  const record = () => { if (!rec) { notes.current = []; down.current.clear(); setRec(true); if (!playing) onRecord(); return; } for (const m of [...down.current.keys()]) close(m); setRec(false); if (notes.current.length) onTake(notes.current, step); };
  return (
    <Shell title={VST_META[r.vst].title.replace(/ ·.*$/, "")} sub={track} wide onClose={() => { if (rec) record(); onClose(); }} tools={<>
      <Pick list={ALL_VSTS.map((k) => [k, VST_META[k].title.replace(/ ·.*$/, "")])} value={v.vst} name="Instrument" on={(k) => wear(k as VstKind, presetsFor(k as VstKind)[0].id)} />
      <Pick list={presetsFor(v.vst).map((s) => [s.id, s.name])} value={v.presetId} name="Son" on={(id) => wear(v.vst, id)} />
      <Pick list={[["", cutting ? "Je découpe ses notes…" : "Son du synthé"], ...(songs?.songs ?? []).map((s): [string, string] => [s.id, s.name.replace(/\.\w{2,4}$/, "")])]} value={r.sound?.ref.id ?? ""} name="Vrais sons d'un morceau" on={(id) => void feed(id, bank)} />
      {!!own.length && <Pick list={[["", "Mes sons de stems"], ...own.map((k): [string, string] => [k.id, `${k.name} · ${k.ref.name}`])]} value={own.find((k) => r.sound && same(k, r.sound))?.id ?? ""} name="Mes sons de stems" on={(id) => { const k = own.find((x) => x.id === id); onLayer({ ...r, params: undefined, sound: k && { ref: k.ref, bank: k.bank, cut: k.cut, map: k.map, cell: k.cell, morphs: k.morphs } }); }} />}
      {r.sound?.bank && <Pick list={(["note", "held", "bass", "voice"] as const).map((k): [string, string] => [k, BANK_NAME[k]])} value={bank} name="Quelle partie du morceau" on={(k) => void feed(r.sound!.ref.id, k as BankKind)} />}
      <button type="button" className="hw-btn plugw-rec" aria-pressed={rec} title="Joue au clavier pendant que le morceau tourne : tes notes sont gardées sur la piste" onClick={record}><i />{rec ? "Garder la prise" : "Enregistrer"}</button>
      <span className="prep-seg" role="group" aria-label="Notes calées sur">{GRID.map(([s, t]) => <button key={t} type="button" aria-pressed={step === s} onClick={() => setStep(s)}>{t}</button>)}</span>
      <button type="button" className="hw-btn" aria-pressed={pc} title="Les lettres jouent, de A à ; · Z et X changent d'octave" onClick={() => setPc(!pc)}>Clavier du Mac</button>{v.vst !== "strings" && <button type="button" className="hw-btn" aria-pressed={whole} title="Tous les réglages de l'instrument, comme sur la vraie machine. Éteint : l'essentiel et un grand clavier" onClick={() => setWhole(!whole)}>Façade entière</button>}<button type="button" className="hw-btn" aria-pressed={cut} title="Voir l'onde du son, la couper, la retourner, la boucler, la transformer" onClick={() => { setSaid(""); setCut(!cut); }}>Échantillon</button><MidiChip midi={midi} engine={engine} /><button type="button" className="hw-btn" onClick={() => { v.stopAll(); redo(); }}>Stop</button><Latency engine={engine} />
    </>}>
      <div className="plugw-face" onPointerDownCapture={midi.touch}><VstFace v={v} redo={changed} on={on} off={off} /></div>
      {cut && <div className="plugw-sample"><SampleDesk v={v} redo={redo} tell={setSaid} changed={write} />{said && <p role="status">{said}</p>}</div>}
      <div className="plugw-hand" role="group" aria-label="Une touche joue"><em>Une touche joue</em>{SHAPES.map(([id, n, say]) => <button key={id} type="button" className="hw-btn" title={say} aria-pressed={v.hand.shape === id} onClick={() => { v.setHand({ shape: id }); redo(); }}>{n}</button>)}<button type="button" className="hw-btn" aria-pressed={v.hand.inKey} title="Une fausse note va sur la note la plus proche de la tonalité" onClick={() => { v.setHand({ inKey: !v.hand.inKey }); redo(); }}>Notes justes</button></div>
    </Shell>
  );
}
export const takeNotes = (l: readonly Take[], start: number, beat: number, step: number): MidiNoteEvent[] => quantized(l.map((n) => ({ startBeat: (n.at - start) / beat, durBeat: n.d / beat, midi: n.m, vel: n.v })), step).filter((n) => n.startBeat >= 0);
