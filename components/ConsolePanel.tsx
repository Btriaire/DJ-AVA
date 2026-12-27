"use client";
import { useEffect, useReducer, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { DjConsole, XF_CURVES, djConsole } from "@/lib/audio/djConsole";
import { HwKnob as Knob } from "./hw/HwKnob";

// the club mixer around the crossfader: headphones (CUE), crossfader curve, microphone, set history
export function ConsolePanel({ engine }: { engine: DJEngine }) {
  const c = djConsole(engine);
  const [, bump] = useReducer((x: number) => x + 1, 0);
  const [outs, setOuts] = useState<{ id: string; label: string }[]>([]);
  useEffect(() => {
    void DjConsole.outputs().then(setOuts);
    const t = setInterval(bump, 300); // talkover light and history count
    return () => clearInterval(t);
  }, []);
  const btn = (on = false) => `hw-btn px-2 ${on ? "hw-btn-on" : ""}`;
  const label = "hw-cap";
  const exportHistory = () => {
    const blob = new Blob([`DJSynth — set du ${new Date().toLocaleString("fr-FR")}\n\n${c.historyText()}\n`], { type: "text/plain" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `set-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  return (
    <div className="hw-recess flex w-full flex-col gap-2 p-2">
      <span className={label} title="Écoute un deck au casque avant de le lancer dans la salle">Casque</span>
      <div className="flex flex-wrap items-center gap-1">
        {(["A", "B"] as const).map((s) => (
          <button key={s} type="button" aria-pressed={c.cue[s]} className={btn(c.cue[s])} onClick={() => { c.setCue(s, !c.cue[s]); bump(); }} title={`Le deck ${s} dans le casque, avant son fader`}>
            CUE {s}
          </button>
        ))}
        <button type="button" aria-pressed={c.split} className={btn(c.split)} onClick={() => { c.setSplit(!c.split); bump(); }} title="Oreille gauche : le CUE · oreille droite : la salle">
          Split
        </button>
      </div>
      <select
        aria-label="Sortie du casque"
        className="hw-btn w-full px-1"
        value={c.device}
        onFocus={() => void DjConsole.outputs().then(setOuts)}
        onChange={(e) => { void c.setDevice(e.target.value).then(bump); }}
      >
        <option value="">Casque : choisir la sortie…</option>
        {outs.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
      <div className="flex justify-around">
        <Knob label="CUE / Salle" value={c.cueMix} min={0} max={1} defaultValue={0.3} size={40} format={(v) => (v < 0.05 ? "CUE" : v > 0.95 ? "Salle" : `${Math.round(v * 100)} %`)} onChange={(v) => { c.setCueMix(v); bump(); }} />
        <Knob label="Casque" value={c.cueLevel} min={0} max={1.5} defaultValue={0.8} size={40} format={(v) => `${Math.round(v * 100)} %`} onChange={(v) => { c.setCueLevel(v); bump(); }} />
      </div>

      <span className={label}>Courbe</span>
      <div className="flex flex-wrap gap-1">
        {XF_CURVES.map(([id, name, title]) => (
          <button key={id} type="button" aria-pressed={engine.xfCurve === id} className={btn(engine.xfCurve === id)} onClick={() => { engine.setXfCurve(id); bump(); }} title={title}>
            {name}
          </button>
        ))}
      </div>

      <span className={label}>Micro</span>
      <div className="flex flex-wrap items-center gap-1">
        <button type="button" aria-pressed={c.micOn} className={btn(c.micOn)} onClick={() => { void c.setMic(!c.micOn).then(bump); }} title="Ton micro dans la salle">
          Micro
        </button>
        <button type="button" aria-pressed={c.talkover} className={btn(c.talkover)} onClick={() => { c.setTalkover(!c.talkover); bump(); }} title="La musique baisse de 10 dB quand tu parles, et revient quand tu te tais">
          Talkover
        </button>
        {c.talking && <span className="text-[10px] font-bold" style={{ color: "var(--sk-ok)" }}>tu parles</span>}
      </div>
      {c.micOn && <Knob label="Vol. Micro" value={c.micLevel} min={0} max={2} defaultValue={0.9} size={40} format={(v) => `${Math.round(v * 100)} %`} onChange={(v) => { c.setMicLevel(v); bump(); }} />}
      {c.micError && <span className="text-[10px] text-warn">{c.micError}</span>}

      <span className={label}>Historique du set</span>
      <div className="flex items-center gap-1">
        <span className="text-[10px] text-neutral-300">{c.history.length} morceau{c.history.length > 1 ? "x" : ""} joué{c.history.length > 1 ? "s" : ""}</span>
        <button type="button" disabled={!c.history.length} className={`${btn()} ml-auto`} onClick={exportHistory} title="Télécharge la liste des morceaux joués, avec l'heure, le deck et le tempo">
          Exporter
        </button>
      </div>
    </div>
  );
}
