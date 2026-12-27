"use client"

import { useEffect, useReducer, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import type { VocoderNotes } from "@/lib/audio/jamVocoder";
import { vocoderLab, nextVariant } from "@/lib/audio/vocoderLab";
import { VOCODER_VARIANTS } from "@/lib/audio/jamVocoder";
import { stereoMeter } from "@/lib/audio/stereoMeter";
import { HwKnob } from "../hw/HwKnob";
import { HwLcd } from "../hw/HwLcd";
import { HwButton } from "../hw/HwButton";
import { VuPair } from "../hw/VuMeter";
import { JamShell, useJamRefresh, JamSwap } from "./JamKit";
import { JamHelp } from "./JamHelp";

const C = "var(--sk-led)";
const pct = (v: number) => `${Math.round(v * 100)} %`;

// a titled group on the front panel
function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="hw-cap flex items-center gap-2">
        <span>{title}</span>
        <span aria-hidden="true" className="h-px flex-1" style={{ background: "oklch(0.5 0.01 250 / 0.6)" }} />
      </div>
      {children}
    </div>
  );
}

export function VocoderPanel({ engine }: { engine: DJEngine }) {
  const m = vocoderLab(engine);
  useJamRefresh();
  const [, bump] = useReducer((x: number) => x + 1, 0);
  const [now, setNow] = useState<string | null>(null);
  const levels = stereoMeter(engine).levels;
  useEffect(() => {
    const id = setInterval(() => setNow(m.now()), 300);
    return () => clearInterval(id);
  }, [m]);
  const k = (label: string, value: number, min: number, max: number, def: number, set: (v: number) => void, format = pct) => (
    <HwKnob label={label} skin="black" size={58} value={value} min={min} max={max} defaultValue={def} numbers format={format} onChange={(v) => { set(v); bump(); }} />
  );
  const variantLabel = VOCODER_VARIANTS.find((v) => v.id === m.variant)?.label ?? m.variant;
  const notesLabel = m.source === "chord" ? "ACCORD" : m.source === "melody" ? "MELODIE" : "ACCORD+MEL.";

  return (
    <JamShell
      title="Vocodeur"
      tag="la voix fait parler un accord du morceau"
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
      <JamHelp>
        Allume le vocodeur : la voix du morceau fait parler un accord de synthé qui suit les accords du morceau. Choisis une variante : elle règle aussi les boutons, que tu peux retoucher ensuite. Remplacer coupe la voix d&apos;origine pour n&apos;entendre que le vocodeur. Il faut les stems du morceau. Accord suit les accords du morceau, Mélodie chante les notes de la voix, Les deux pose la mélodie sur l&apos;accord.
      </JamHelp>
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <HwLcd label="Vocodeur" lines={[`${m.on ? "ON " : "OFF"} ${variantLabel.toUpperCase()}`.slice(0, 16), `${notesLabel} ${m.on && now ? now.replace(/[^A-Za-z0-9#b/ -]/g, "").slice(0, 8) : ""}`.slice(0, 16)]} />
          <HwButton label={m.on ? "Allumé" : "Allumer"} on={m.on} title="La voix fait parler un accord de synthé qui suit les accords du morceau" onClick={() => { m.setOn(!m.on); bump(); }} />
          <div className="flex items-center gap-2"><JamSwap m={m} what="la voix" onChange={bump} /></div>
        </div>

        <Group title="Variante">
          <div role="group" aria-label="Variante" className="flex flex-wrap items-center gap-1.5">
            <HwButton label="‹" on={false} onClick={() => { m.setVariant(nextVariant(m.variant, -1)); bump(); }} title="Variante précédente" />
            {VOCODER_VARIANTS.map((v) => <HwButton key={v.id} label={v.label} on={m.variant === v.id} onClick={() => { m.setVariant(v.id); bump(); }} />)}
            <HwButton label="›" on={false} onClick={() => { m.setVariant(nextVariant(m.variant, 1)); bump(); }} title="Variante suivante" />
          </div>
          <p className="text-[11px] text-soft">{m.variantInfo().hint}</p>
        </Group>

        <Group title="Notes jouées">
          <div role="group" aria-label="Notes jouées" className="flex flex-wrap gap-1.5">
            {([["chord", "Accord"], ["melody", "Mélodie"], ["both", "Les deux"]] as [VocoderNotes, string][]).map(([id, label]) => <HwButton key={id} label={label} on={m.source === id} onClick={() => { m.setSource(id); bump(); }} />)}
          </div>
        </Group>

        <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
          <Group title="Voix">
            <div className="flex gap-2">
              {k("Niveau", m.level, 0, 1.5, 0.8, (v) => m.setLevel(v))}
              {k("Timbre", m.params.formant, -12, 12, 0, (v) => m.setParam("formant", v), (v) => `${v > 0 ? "+" : ""}${Math.round(v)} dt`)}
              {k("Largeur", m.params.spread, 0, 1, 0.6, (v) => m.setParam("spread", v))}
            </div>
          </Group>
          <Group title="Souffle et porte">
            <div className="flex gap-2">
              {k("Souffle", m.params.noise, 0, 1, 0.5, (v) => m.setParam("noise", v))}
              {k("Seuil", m.params.gate, -80, -20, -55, (v) => m.setParam("gate", v), (v) => `${Math.round(v)} dB`)}
              {k("Relâche", m.params.release, 0.01, 0.4, 0.06, (v) => m.setParam("release", v), (v) => `${Math.round(v * 1000)} ms`)}
            </div>
          </Group>
          <div className="ml-auto self-end"><VuPair getLevels={levels} width={300} /></div>
        </div>
      </div>
    </JamShell>
  );
}
