"use client";
// One synthesizer of the rack: its sounds, the instrument itself, then what it does with the song. Drawn again when something changes, never by the clock.
import { useEffect, useReducer, useRef, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { vstOf } from "@/lib/audio/vstCore";
import { cellOf } from "@/lib/vstSeq";
import { demoNotes, loadUserPresets, presetsFor, VST_META, VST_PRESETS, type VstKind } from "@/lib/vstPresets";
import { useFrameLoop } from "../frameLoop";
import { PIANO_CODES, useHeldKeys } from "../heldKeys";
import { HwButton } from "../hw/HwButton";
import { HwArrow, HwFrame, HwTabs, HwTop } from "../hw/HwFrame";
import { VstFace } from "./VstFaces";
import { useMoreButtons, useSlimKeys, useWholeFront } from "./vstFaceKit";
import { Latency } from "./Latency";
import { SoundFinder, type Walk } from "./SoundFinder";
import { ALL, SHORT } from "@/lib/vstSounds";
import { KeyMapDesk } from "./KeyMapDesk";
import { SampleDesk } from "./SampleDesk";
import { SeqDesk } from "./SeqDesk";
import { Effects, Engine, SongSounds, Stems, StopButton, Tempo, Volume } from "./vstTabs";
import "./techno.css";
import { MidiChip, useMidiKeys } from "./midiChip";
import "./vstPanel.css";

const TABS = [["stems", "Stems du morceau"], ["sample", "Échantillon"], ["songs", "Découper un morceau"], ["map", "Clavier de morceaux"], ["core", "Moteur"], ["fx", "Effets et sortie"]] as const;

export function VstSynthPanel({ engine, vst }: { engine: DJEngine; vst: VstKind }) {
  const v = vstOf(engine, vst), meta = VST_META[vst], factory = presetsFor(vst);
  const [, redo] = useReducer((n: number) => n + 1, 0);
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("stems"), [open, setOpen] = useState(false), [mine, setMine] = useState(() => loadUserPresets()), [naming, setNaming] = useState<string | null>(null);
  const [pc, setPc] = useState(false), [low, setLow] = useState(48), [write, setWrite] = useState(-1), [say, setSay] = useState("");
  const [slim, setSlim] = useSlimKeys(), [whole, setWhole] = useWholeFront(), [more, setMore] = useMoreButtons();
  const [dropped, setDropped] = useState<{ file: File; n: number } | null>(null); // a MIDI file let go on the instrument
  const root = useRef<HTMLDivElement>(null), seen = useRef(""), step = useRef(-2), walk = useRef<Walk | null>(null);

  useEffect(() => { // the deck, its song, its stems: looked at twice a second
    const id = setInterval(() => {
      const d = v.activeDeck(), now = [d?.name, d?.playing, d?.stemReady, Math.round(v.bpm() * 10), v.camelot(), v.stemStatus(), v.seqOn, v.stemFollow].join("|");
      if (now !== seen.current) { seen.current = now; redo(); }
    }, 500);
    return () => { clearInterval(id); for (const m of [...v.keys]) v.noteOff(m); };
  }, [v, redo]);
  useFrameLoop(root, () => { const now = v.currentStep; if (now === step.current) return; step.current = now; root.current?.querySelectorAll<HTMLElement>("[data-step]").forEach((el) => el.toggleAttribute("data-now", +el.dataset.step! === now)); }, 24);

  const on = (m: number, vel?: number) => { if (write >= 0) { v.setStep(write, { active: true, ...cellOf(m, v.scaleInfo()) }); setWrite((write + 1) % 16); } v.press(m, vel); redo(); };
  const off = (m: number) => { v.lift(m); redo(); };
  useHeldKeys(pc, (e) => {
    if (e.shiftKey) return;
    if (e.code === "KeyZ" || e.code === "KeyX") { setLow((x) => Math.max(24, Math.min(72, x + (e.code === "KeyZ" ? -12 : 12)))); return true; }
    const i = PIANO_CODES.indexOf(e.code); if (i < 0) return;
    const m = low + i; on(m); return () => off(m);
  });

  const home = [...factory, ...mine.filter((s) => s.vst === vst)], guest = home.some((s) => s.id === v.presetId) ? undefined : [...VST_PRESETS, ...mine].find((s) => s.id === v.presetId); // guest: a sound made for another instrument
  const list = guest ? [guest, ...home] : home, here = list.findIndex((s) => s.id === v.presetId);
  const load = (id: string) => { v.loadPreset(id); if (v.withRiff) v.playRiff(); const s = list.find((x) => x.id === id); if (s && !v.seqOn && v.stemFollow === "off") for (const m of demoNotes(s)) v.noteOn(m, 0.8, 1.2); redo(); };
  const go = (d: 1 | -1) => {
    const w = walk.current, n = w?.list.length; // the finder is open: its list, as it is filtered
    if (w && n) { const at = w.list.findIndex((s) => s.id === v.presetId || s.name === v.sound?.name); w.play(w.list[(at < 0 ? (d > 0 ? 0 : n - 1) : at + d + n) % n]); return; }
    load(list[((here < 0 ? 0 : here + d) + list.length) % list.length].id);
  };
  const keep = () => { const name = naming?.trim(); if (name) { v.savePreset(name); setMine(loadUserPresets()); setSay(`« ${name} » est gardé dans « Les miens ».`); } setNaming(null); };
  const midi = useMidiKeys(engine, v, { on, off, go }, redo);
  const busy = v.stemFollow === "off" ? "" : v.stemStatus();
  return (
    <div ref={root} onPointerDownCapture={midi.touch} onPointerEnter={() => v.ready()} onFocus={() => v.ready()} onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); }} onDrop={(e) => { const file = [...e.dataTransfer.files].find((f) => /\.midi?$/i.test(f.name)); if (file) { e.preventDefault(); e.stopPropagation(); setDropped((d) => ({ file, n: (d?.n ?? 0) + 1 })); } }}>
      <HwFrame label={meta.title}>
        <HwTop title={meta.title}>
          <div className="vx-lib">
            <HwArrow dir={-1} label="Son précédent" onClick={() => go(-1)} />
            <button type="button" className="hw-screen vx-name" aria-expanded={open} title="Ouvre la liste des sons" onClick={() => setOpen(!open)}><span>{v.sound?.name ?? list[here]?.name ?? "Réglage libre"}</span><em>{v.sound ? "vrai son" : guest ? `son du ${SHORT[guest.vst]}` : here < 0 ? "" : `${here + 1} / ${list.length}`}</em></button>
            <HwArrow dir={1} label="Son suivant" onClick={() => go(1)} />
            <button type="button" className="hw-btn hw-go px-4" aria-expanded={open} title="Tous les sons au même endroit : par chanson, par sorte ou par mot" onClick={() => setOpen(!open)}>{open ? "Fermer les sons" : `Choisir un son · ${ALL.length}`}</button>
          </div>
          <Volume v={v} redo={redo} />
          <button type="button" className="hw-btn hw-go px-4" aria-pressed={v.seqOn} onClick={() => { v.toggleSeq(); redo(); }}>{v.seqOn ? "Arrêter la séquence" : "Lancer la séquence"}</button>
          <MidiChip midi={midi} engine={engine} />
          <StopButton stop={() => { v.stopAll(); setSay(""); redo(); }} />
          <HwButton label="Façade entière" title="Tous les réglages de l'instrument, comme sur la vraie machine. Éteint : les réglages utiles et un grand clavier. Vaut pour tous les instruments" on={whole} onClick={() => setWhole(!whole)} />
          <HwButton label="Plus" title="Garder un son, comparer deux réglages, tenir les notes, jouer au clavier de l'ordinateur, tempo, latence" on={more} onClick={() => setMore(!more)} />
        </HwTop>
        {naming !== null && <form className="flex flex-wrap gap-1.5" onSubmit={(e) => { e.preventDefault(); keep(); }}><input autoFocus className="vx-find" value={naming} maxLength={40} placeholder="Nom du son" aria-label="Nom du son" onChange={(e) => setNaming(e.target.value)} /><button type="submit" className="hw-btn px-3">Garder ce son</button></form>}
        {open && <SoundFinder v={v} redo={redo} tell={setSay} say={say} walkRef={walk} own={mine} changed={() => setMine(loadUserPresets())} />}
        {more && <div className="vx-run">
          <HwButton label="Surprise" title="Mélange deux sons de cet instrument" onClick={() => { v.randomizeSound(); redo(); }} />
          <HwButton label="Garder" title="Garde ce réglage dans tes sons" on={naming !== null} onClick={() => setNaming(naming === null ? "" : null)} />
          <HwButton label={`Réglage ${v.abSlot}`} title="Passe de A à B pour comparer deux réglages" onClick={() => { v.toggleAB(); redo(); }} />
          <HwButton label={v.abSlot === "A" ? "Copier vers B" : "Copier vers A"} onClick={() => { v.copyAB(); setSay("Copié : tu peux modifier l'un et comparer."); }} />
          <HwButton label="Tenir" title="Les notes restent tenues, la même touche les relâche" on={v.hold} onClick={() => { v.setHold(!v.hold); redo(); }} />
          <HwButton label="Clavier de l'ordinateur" title="Q S D F… jouent les touches blanches. W et X changent d'octave." on={pc} onClick={() => setPc(!pc)} />
          <HwButton label="Touches fines" title="Touches longues et étroites, avec deux octaves de plus. Vaut pour tous les instruments" on={slim} onClick={() => setSlim(!slim)} />
          <Tempo v={v} redo={redo} />
          <Latency engine={engine} tell={setSay} />
        </div>}

        <VstFace v={v} redo={redo} on={on} off={off} list={list} write={write} setWrite={setWrite} sample={() => { setTab("songs"); root.current?.querySelector("[role=tablist]")?.scrollIntoView({ block: "nearest" }); }} />

        <SeqDesk v={v} engine={engine} redo={redo} pc={pc} tell={setSay} write={write} setWrite={setWrite} dropped={dropped} />

        <HwTabs label={`${meta.title} et le morceau`} tabs={TABS} value={tab} onChange={setTab} />
        {tab === "stems" && <Stems v={v} engine={engine} redo={redo} tell={setSay} />}
        {tab === "sample" && <SampleDesk v={v} redo={redo} tell={setSay} />}
        {tab === "songs" && <SongSounds v={v} engine={engine} redo={redo} tell={setSay} kept={() => setMine(loadUserPresets())} />}
        {tab === "map" && <KeyMapDesk key={v.vst} v={v} redo={redo} tell={setSay} kept={() => setMine(loadUserPresets())} />}
        {tab === "core" && <Engine v={v} redo={redo} tell={setSay} />}
        {tab === "fx" && <Effects v={v} redo={redo} tell={setSay} />}
        <p role="status" className="min-h-[18px] text-[12px] text-ink">{busy || (!open && say)}</p>
      </HwFrame>
    </div>
  );
}
