"use client";
import { HwKnob as Knob } from "../hw/HwKnob";
import { JamSwap } from "./JamKit";
import { HwSeg as JamSeg } from "../hw/HwSeg";
import type { HarmoSynth } from "@/lib/audio/jamModules";

const pct = (v: number) => `${Math.round(v * 100)} %`;

export function SynthPlay({ m, bump }: { m: HarmoSynth; bump: () => void }) {
  return (
    <section className="flex flex-col gap-2" aria-label="Contrôles de jeu du synthé">
      <h4 className="hw-cap">Jeu</h4>
      <div className="flex flex-wrap items-end gap-4">
        <JamSeg label="Jeu" value={m.mode} options={[["off","Off"],["replay","Reprise"],["arp","Arpège"],["stab","Stabs"],["pad","Nappe"],["comp","Accompagnement"]] as const} onChange={(v) => { m.set("mode", v); bump(); }} />
        {m.mode === "replay" && <JamSeg label="Reprise" value={m.replayStyle} options={[["chords", "Accords du morceau"], ["notes", "Notes du morceau"]] as const} onChange={(v) => { m.set("replayStyle", v); bump(); }} />}
        <JamSwap m={m} what="la partie" onChange={bump} />
        {m.mode === "comp" && (
          <JamSeg label="Rythme" value={m.comp} options={[["charleston","Charleston"],["bossa","Bossa"],["skank","Skank reggae"],["ballad","Ballade"],["pulse","Croches"],["strum","Grattage"]] as const} onChange={(v) => { m.set("comp", v); bump(); }} />
        )}
        <JamSeg label="Forme" value={m.shape} options={[["up","Montant"],["down","Descendant"],["updown","Aller-retour"],["converge","Convergent"],["pinky","Pinky"],["random","Hasard"],["gate","Gate trance"]] as const} onChange={(v) => { m.set("shape", v); bump(); }} />
        <JamSeg label="Étendue" value={String(m.arpOctaves)} options={[["1","1 octave"],["2","2 octaves"]] as const} onChange={(v) => { m.set("arpOctaves", v === "2" ? 2 : 1); bump(); }} />
        <JamSeg label="Pas" value={String(m.rate)} options={[["0.5","1/8"],["0.25","1/16"]] as const} onChange={(v) => { m.set("rate", v === "0.5" ? 0.5 : 0.25); bump(); }} />
        <JamSeg label="Octave" value={String(m.octave)} options={[["-2","-2"],["-1","-1"],["0","0"],["1","+1"],["2","+2"]] as const} onChange={(v) => { m.set("octave", Number(v)); bump(); }} />
        <JamSeg label="Couleur" value={m.color} options={[["triad","Triade"],["seventh","7e"],["ninth","9e"]] as const} onChange={(v) => { m.set("color", v); bump(); }} />
        <JamSeg label="Pompe" value={m.pumpOn ? "on" : "off"} options={[["off","Off"],["on","Sur les kicks"]] as const} onChange={(v) => { m.set("pumpOn", v === "on"); bump(); }} />
      </div>
      <div className="flex flex-wrap gap-4">
        <Knob label="Gate" value={m.gateLen} min={0.2} max={1} defaultValue={0.9} size={42} format={pct} onChange={(v) => { m.set("gateLen", v); bump(); }} />
        <Knob label="Humain" value={m.human} min={0} max={1} defaultValue={0.35} size={42} format={pct} onChange={(v) => { m.set("human", v); bump(); }} />
        <Knob label="Original" value={m.otherLevel} min={0} max={1.4} defaultValue={1} size={42} format={pct} onChange={(v) => { m.setOtherLevel(v); bump(); }} />
      </div>
      <div className="text-[10px] text-soft">
        Accompagnement : le synthé ou l&apos;instrument réel joue un rythme d&apos;accompagnement sur les accords du morceau. Humain décale un peu les notes et leur force, comme un musicien.
      </div>
    </section>
  );
}
