"use client";
import { useReducer } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { solarLab, type DroneWave } from "@/lib/audio/solarLab";
import { HwKnob as Knob } from "../hw/HwKnob";
import { JamPads, JamSeg, JamShell, useJamRefresh, JamSwap } from "./JamKit";
import { JamHelp } from "./JamHelp";
const C = "var(--sk-led)";
const pct = (v: number) => `${Math.round(v * 100)} %`;
const NAMES = ["Do","Do#","Ré","Ré#","Mi","Fa","Fa#","Sol","Sol#","La","La#","Si"];
export function SolarLabPanel({ engine }: { engine: DJEngine }) {
  const m = solarLab(engine);
  useJamRefresh();
  const [, bump] = useReducer((x: number) => x + 1, 0);
  return (
    <JamShell title="Solar 42F" tag="nappe dans la tonalité du morceau" color={C} status={m.status()} deckName={m.deck() === engine.deckA ? "A" : "B"} pref={m.pref} onPref={(p) => { m.set("pref", p); bump(); }} lit={() => m.lit()} warning={m.warning()} onReset={() => { m.reset(); bump(); }} stemsOff={m.canEnableStems()} stemsLoading={m.stemsLoading()} onEnableStems={() => { void m.enableStems(); bump(); }}>
      <JamHelp>Appuie sur Joue : une nappe tenue dans la tonalité du morceau, qui change d&apos;accord avec lui et s&apos;efface quand la voix chante. Gel fige quelques secondes d&apos;un stem en nappe ; Montée et Drop préparent les retours.</JamHelp>
      {m.playing && <p aria-live="polite" className="text-[11px] font-bold" style={{ color: C }}>Joue : {m.drone.notes.map((n: number) => NAMES[((n % 12) + 12) % 12]).join(" · ")}</p>}
      <JamPads m={m} list={m.pads()} color={C} className="grid grid-cols-3 gap-2 sm:grid-cols-5" />
      <div className="flex flex-wrap justify-around gap-2">
        <Knob label="Nappe" value={m.level} min={0} max={1.4} defaultValue={0.8} size={46} format={pct} onChange={(v) => { m.set("level", v); bump(); }} />
        <Knob label="Ouverture" value={m.open} min={0} max={1} defaultValue={0.45} size={46} format={pct} onChange={(v) => { m.set("open", v); bump(); }} />
        <Knob label="Espace" value={m.space} min={0} max={1} defaultValue={0.6} size={46} format={pct} onChange={(v) => { m.set("space", v); bump(); }} />
        <Knob label="Mouvement" value={m.motion} min={0} max={1} defaultValue={0} size={46} format={pct} onChange={(v) => { m.set("motion", v); bump(); }} />
        <Knob label="Brillance" value={m.shine} min={0} max={1} defaultValue={0} size={46} format={pct} onChange={(v) => { m.set("shine", v); bump(); }} />
        <Knob label="Sous la voix" value={m.duck} min={0} max={1} defaultValue={0.5} size={46} format={pct} onChange={(v) => { m.set("duck", v); bump(); }} />
        <Knob label="Largeur" value={m.spread} min={0} max={40} defaultValue={12} size={46} format={(v) => `${Math.round(v)} ct`} onChange={(v) => { m.set("spread", v); bump(); }} />
      </div>
      <div className="flex flex-wrap gap-3">
        <JamSeg label="Suit" value={m.follow} options={[["accords","Les accords"],["tonique","La tonique"]] as const} onChange={(v) => { m.set("follow", v); bump(); }} />
        <JamSeg label="Octave" value={String(m.octave)} options={[["-1","-1"],["0","0"],["1","+1"]] as const} onChange={(v) => { m.set("octave", Number(v)); bump(); }} />
        <JamSeg label="Son" value={m.wave} options={[["pur","Pur"],["chaud","Chaud"],["riche","Riche"]] as const} onChange={(v: DroneWave) => { m.set("wave", v); bump(); }} />
        <JamSeg label="Mouvement" value={String(m.motionDiv)} options={[["1","1 temps"],["2","2 temps"],["4","1 mesure"],["8","2 mesures"]] as const} onChange={(v) => { m.set("motionDiv", Number(v)); m.set("motion", m.motion); bump(); }} />
        <JamSeg label="Gel de" value={m.gelSource} options={[["vocals","Voix"],["other","Autre"],["mix","Mix"]] as const} onChange={(v) => { m.set("gelSource", v); bump(); }} />
        <JamSeg label="Montée" value={String(m.riserBars)} options={[["4","4 mesures"],["8","8 mesures"]] as const} onChange={(v) => { m.set("riserBars", v === "4" ? 4 : 8); bump(); }} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <JamSwap m={m} what="les nappes" onChange={bump} />
        <span className="text-[10px] text-soft">Remplacer : la nappe prend la place du stem « autre »</span>
      </div>
    </JamShell>
  );
}
