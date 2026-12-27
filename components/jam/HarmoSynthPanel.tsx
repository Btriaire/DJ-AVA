"use client";
import { useReducer } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { jamModules } from "@/lib/audio/jamModules";
import { JamShell, useJamRefresh } from "./JamKit";
import { ChordStrip } from "./ChordStrip";
import { JamSlots } from "./JamSlots";
import { SynthSound } from "./SynthSound";
import { SynthPlay } from "./SynthPlay";
import { SynthChords } from "./SynthChords";
import { HwLcd } from "../hw/HwLcd";
import { HwKnob } from "../hw/HwKnob";
import { MACRO_DEFAULT, MACRO_DRIVES, MACRO_LABEL, type MacroKind } from "@/lib/synthMacros";
import { VuPair } from "../hw/VuMeter";
import { stereoMeter } from "@/lib/audio/stereoMeter";
import { instrument } from "@/lib/sampleFont";

const MODE_NAME: Record<string, string> = { off: "OFF", replay: "REPRISE", arp: "ARPEGE", stab: "STABS", pad: "NAPPE", comp: "ACCOMP." };
const SYNTH_NAME: Record<string, string> = { pluck: "PLUCK", supersaw: "SUPERSAW", organ: "ORGUE", keys: "KEYS FM", brass: "CUIVRES" };

const C = "var(--sk-led)";

export function HarmoSynthPanel({ engine }: { engine: DJEngine }) {
  const m = jamModules(engine).synth;
  useJamRefresh();
  const [, bump] = useReducer((x: number) => x + 1, 0);
  const levels = stereoMeter(engine).levels;
  const voice = m.voice === "kontra" ? "Kontra" : m.voice.startsWith("inst:") ? (instrument(m.voice.slice(5))?.label ?? "INSTRUMENT") : (SYNTH_NAME[m.voice.replace("synth:", "")] ?? m.voice);

  return (
    <JamShell
      title="Synth"
      tag="dans la tonalité · stem autre"
      color={C}
      status={m.status()}
      deckName={m.deck() === engine.deckA ? "A" : "B"}
      pref={m.pref}
      onPref={(p) => {
        m.set("pref", p);
        bump();
      }}
      lit={() => m.lit()}
      warning={m.warning()}
      onReset={() => {
        m.reset();
        bump();
      }}
      stemsOff={m.canEnableStems()}
      stemsLoading={m.stemsLoading()}
      onEnableStems={() => {
        void m.enableStems();
        bump();
      }}
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <HwLcd label="Synthé" lines={[voice.toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").slice(0, 16), `${MODE_NAME[m.mode] ?? m.mode} OCT${m.octave > 0 ? "+" : ""}${m.octave}`.slice(0, 16)]} />
          <div className="ml-auto"><VuPair getLevels={levels} width={260} /></div>
        </div>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <ChordStrip data={() => m.chordView()} color="oklch(0.80 0.12 180)" />
        </div>
        <JamSlots m={m} color={C} />
      </div>
      <div className="flex flex-wrap items-start gap-6" role="group" aria-label="Macros du synthé">
        {(["timbre", "motion", "space"] as MacroKind[]).map((kind) => (
          <div key={kind} className="flex flex-col items-center gap-1">
            <HwKnob label={MACRO_LABEL[kind]} skin="chrome" size={104} numbers min={0} max={1} value={m.macro[kind]} defaultValue={MACRO_DEFAULT[kind]} format={(v) => `${Math.round(v * 100)}`} onChange={(v) => { m.setMacro(kind, v); bump(); }} />
            <span className="max-w-[150px] text-center text-[10px] leading-snug text-soft">{MACRO_DRIVES[kind]}</span>
          </div>
        ))}
        <p className="max-w-[240px] self-center text-[11px] leading-snug text-soft">Trois gestes pour changer le caractère. Chaque macro règle d&apos;un coup plusieurs potards ci-dessous, que tu peux ensuite retoucher un par un.</p>
      </div>
      <div className="h-px w-full" style={{ background: "oklch(0.4 0.01 250 / 0.5)" }} />
      <SynthSound m={m} bump={bump} />
      <div className="h-px w-full" style={{ background: "oklch(0.4 0.01 250 / 0.5)" }} />
      <SynthPlay m={m} bump={bump} />
      <div className="h-px w-full" style={{ background: "oklch(0.4 0.01 250 / 0.5)" }} />
      <SynthChords m={m} C={C} bump={bump} />
      </div>
    </JamShell>
  );
}
