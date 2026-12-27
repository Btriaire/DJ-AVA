"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { DJEngine } from "@/lib/audio/engine";
import { SLICE_PRESETS, type SlicePresetId } from "@/lib/audio/Slicer";
import { stereoMeter } from "@/lib/audio/stereoMeter";
import { sliceLabel } from "@/lib/stepGesture";
import { HwKnob } from "./hw/HwKnob";
import { HwLcd } from "./hw/HwLcd";
import { HwButton } from "./hw/HwButton";
import { HwStepKey } from "./hw/HwStepKey";
import { VuPair } from "./hw/VuMeter";
import { SliceMap } from "./SliceMap";

const SOURCE_NAMES: Record<string, string> = { drums: "BATTERIE", bass: "BASSE", other: "AUTRE", vocals: "VOIX" };
const MOTIF_NAMES: Record<SlicePresetId, string> = { orig: "ORIGINAL", rev: "INVERSE", stutter: "BEGAIE", half: "DEMI", double: "DOUBLE", skip: "SAUT", shuffle: "ALEA", gate: "HACHE" };
const ACCENT = "var(--sk-led)";
const pad2 = (n: number) => String(n).padStart(2, "0");

export function SlicerPanel({ engine }: { engine: DJEngine }) {
  const [side, setSide] = useState<"A" | "B">("A");
  const [slot, setSlot] = useState(-1);
  const [, setV] = useState(0);
  const [motif, setMotif] = useState(0); // index in SLICE_PRESETS
  const [custom, setCustom] = useState(false); // a step was edited by hand: the motif is "PERSO"
  const [selected, setSelected] = useState<number | null>(null);
  const [adjust, setAdjust] = useState<{ l1: string; l2: string } | null>(null);
  const adjustTimer = useRef<number | null>(null);
  const lastTap = useRef<{ i: number; t: number }>({ i: -1, t: 0 });
  const force = useCallback(() => setV((n) => n + 1), []);

  const deck = side === "A" ? engine.deckA : engine.deckB;
  const sl = side === "A" ? engine.slicerA : engine.slicerB;
  const levels = stereoMeter(engine).levels;
  const stemsOk = deck.stemsActive && deck.stemReady;

  useEffect(() => {
    sl.listen((n) => setSlot(n));
    return () => { sl.listen(null); };
  }, [sl]);

  // saved settings come back once; the panel refreshes now and then (the deck and the slot move on their own)
  useEffect(() => {
    try {
      const o = JSON.parse(localStorage.getItem("djsynth.slicer.v1") || "{}");
      if (o.A) engine.slicerA.importState(o.A);
      if (o.B) engine.slicerB.importState(o.B);
    } catch { /* first launch or storage blocked: the defaults stay */ }
    const t0 = setTimeout(force, 0);
    const iv = setInterval(force, 400);
    return () => {
      clearTimeout(t0);
      clearInterval(iv);
      for (const s of [engine.slicerA, engine.slicerB]) { s.releaseHold(); s.release(); }
    };
  }, [engine, force]);

  const save = () => {
    try { localStorage.setItem("djsynth.slicer.v1", JSON.stringify({ A: engine.slicerA.exportState(), B: engine.slicerB.exportState() })); } catch { /* storage blocked: the settings last the session */ }
  };
  const touched = (l1: string, l2: string) => {
    setAdjust({ l1, l2 });
    if (adjustTimer.current !== null) window.clearTimeout(adjustTimer.current);
    adjustTimer.current = window.setTimeout(() => setAdjust(null), 2000);
    save();
    force();
  };

  // the three faces of the display: a knob just turned, a step being edited, the module at rest
  const names = ["TOUT", ...deck.stemNames.map((n) => SOURCE_NAMES[n] ?? n.toUpperCase())];
  const source = stemsOk && sl.target >= 0 ? names[sl.target + 1] : "TOUT";
  const motifName = custom ? "PERSO" : MOTIF_NAMES[SLICE_PRESETS[motif].id];
  const playing = slot >= 0 && sl.engaged;
  let lcd: string[];
  if (adjust) lcd = [adjust.l1, adjust.l2];
  else if (selected !== null) lcd = [`PAS${pad2(selected + 1)} > TR${sliceLabel(sl.pattern[selected])}`, `PORTE ${Math.round(sl.len * 100)}% DEC${sl.barShift}`];
  else lcd = [`${source} ${motifName}`.slice(0, 16), sl.engaged ? `${playing ? ">" + pad2(slot + 1) : "  "} TR${playing ? sliceLabel(sl.pattern[slot]) : "--"} DEC${sl.barShift}` : "SLICE OFF"];

  const setStep = (i: number, v: number) => { sl.setStep(i, v); setCustom(true); setSelected(i); save(); force(); };
  const audition = (v: number) => {
    if (v < 0 || !deck.playing) return;
    sl.holdSlice(v);
    window.setTimeout(() => { sl.releaseHold(); force(); }, 250);
  };

  return (
    <div className="hw-panel relative flex flex-col gap-3 p-3">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="ml-auto flex gap-1.5" role="group" aria-label="Platine">
            <HwButton label="Platine A" on={side === "A"} onClick={() => setSide("A")} />
            <HwButton label="Platine B" on={side === "B"} onClick={() => setSide("B")} />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex gap-3">
            <HwKnob label="Source" skin="black" size={58} detents={stemsOk ? names.length : 1} min={0} max={Math.max(1, stemsOk ? names.length - 1 : 1)} value={stemsOk ? sl.target + 1 : 0} defaultValue={0} disabled={!stemsOk} onChange={(v) => { sl.setTarget(Math.round(v) - 1); touched("SOURCE", names[Math.round(v)] ?? "TOUT"); }} />
            <HwKnob label="Décalage" skin="black" size={58} detents={4} min={0} max={3} value={sl.barShift} defaultValue={0} numbers onChange={(v) => { sl.setBarShift(Math.round(v)); touched("DECALAGE", `${Math.round(v)} / 4 DE MESURE`); }} />
          </div>
          <HwLcd label="Slicer" lines={lcd} cursor={!adjust && selected === null && playing ? { line: 1, col: 1 } : null} />
          <div className="flex items-center gap-3">
            <HwKnob label="Motif" skin="chrome" size={58} detents={SLICE_PRESETS.length} min={0} max={SLICE_PRESETS.length - 1} value={motif} defaultValue={0} onChange={(v) => { const i = Math.round(v); if (i === motif && !custom) return; setMotif(i); setCustom(false); sl.applyPreset(SLICE_PRESETS[i].id); if (!sl.engaged) sl.toggle(); touched("MOTIF", MOTIF_NAMES[SLICE_PRESETS[i].id]); }} />
            <HwButton label="Slice" on={sl.engaged} disabled={!deck.playing || !deck.audioBuffer} title={!deck.playing || !deck.audioBuffer ? `Charge et lance un morceau sur la platine ${side}` : "Allume ou éteint le Slicer : éteint, le morceau revient tel quel"} onClick={() => { sl.toggle(); force(); }} />
          </div>
        </div>

        <p className="text-[11px] font-semibold text-soft">Chaque touche joue la tranche écrite dessus. La lumière montre où on en est.</p>
        <SliceMap buffer={sl.sourceBuffer()} pos={deck.position()} gridOffset={deck.beatGridOffset} bpm={deck.bpm ?? 0} shift={sl.barShift} slices={sl.slices} pattern={sl.pattern} playing={sl.engaged ? slot : -1} />

        <div className={`grid gap-1.5 ${sl.slices === 8 ? "grid-cols-8" : "grid-cols-8 sm:grid-cols-16"}`} role="group" aria-label="Pas du Slicer">
          {Array.from({ length: sl.slices }).map((_, i) => (
            <HwStepKey
              key={i}
              index={i}
              position={i + 1}
              value={sl.pattern[i]}
              slices={sl.slices}
              playing={slot === i && sl.engaged}
              selected={selected === i}
              color={ACCENT}
              onChange={(v) => { setStep(i, v); audition(v); }}
              onPaint={(start, to) => { if (sl.pattern[to] !== start) setStep(to, start); }}
              onSelect={() => {
                const now = performance.now();
                if (lastTap.current.i === i && now - lastTap.current.t < 320) { setStep(i, -1); lastTap.current = { i: -1, t: 0 }; return; }
                lastTap.current = { i, t: now };
                setSelected(i);
                audition(sl.pattern[i]);
                force();
              }}
              onHoldStart={() => { sl.holdSlice(sl.pattern[i] >= 0 ? sl.pattern[i] : i); setSelected(i); force(); }}
              onHoldEnd={() => { sl.releaseHold(); force(); }}
            />
          ))}
        </div>
        <p className="text-[10px] text-soft">Glisse une touche vers le haut ou le bas pour changer sa tranche (le bas, c&apos;est le silence), glisse sur la rangée pour recopier, double-clic pour le silence, maintiens pour boucler la tranche.</p>

        <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
          <HwKnob label="Porte" skin="black" size={56} min={0.1} max={1} value={sl.len} defaultValue={1} numbers format={(v) => `${Math.round(v * 100)} %`} onChange={(v) => { sl.setLen(v); touched("PORTE", `${Math.round(v * 100)} % DU PAS`); }} />
          <HwKnob label="Swing" skin="black" size={56} min={0} max={0.25} value={sl.swing} defaultValue={0} format={(v) => `${Math.round(50 + v * 100)} %`} onChange={(v) => { sl.setSwing(v); touched("SWING", `${Math.round(50 + v * 100)} %`); }} />
          <HwKnob label="Trou" skin="black" size={56} min={0} max={1} value={sl.holes} defaultValue={0} format={(v) => `${Math.round(v * 100)} %`} onChange={(v) => { sl.setHoles(v); touched("TROU", `${Math.round(v * 100)} % DE PAS MUETS`); }} />
          <HwKnob label="Hauteur" skin="black" size={56} detents={25} min={-12} max={12} value={sl.pitch} defaultValue={0} format={(v) => `${v > 0 ? "+" : ""}${Math.round(v)} dt`} onChange={(v) => { sl.setPitch(v); touched("HAUTEUR", `${v > 0 ? "+" : ""}${Math.round(v)} DEMI-TONS`); }} />
          <HwKnob label="Douceur" skin="black" size={56} min={0} max={1} value={sl.bed / 0.6} defaultValue={0} format={(v) => (v < 0.02 ? "brut" : `${Math.round(v * 100)} %`)} onChange={(v) => { sl.setBed(v * 0.6); touched("DOUCEUR", v < 0.02 ? "ORIGINAL COUPE" : `${Math.round(v * 60)}% ORIGINAL`); }} />
          <div className="flex flex-col gap-1.5" role="group" aria-label="Nombre de tranches">
            <span className="hw-cap">Tranches</span>
            <div className="flex gap-1.5">
              <HwButton label="8" on={sl.slices === 8} onClick={() => { sl.setSlices(8); setCustom(false); setSelected(null); save(); force(); }} />
              <HwButton label="16" on={sl.slices === 16} onClick={() => { sl.setSlices(16); setCustom(false); setSelected(null); save(); force(); }} />
            </div>
          </div>
          <div className="ml-auto"><VuPair getLevels={levels} width={300} /></div>
        </div>
      </div>
    </div>
  );
}
