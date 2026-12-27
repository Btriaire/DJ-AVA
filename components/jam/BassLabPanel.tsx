"use client";
import { useReducer, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { jamModules, type BassLine } from "@/lib/audio/jamModules";
import type { BassCharacter } from "@/lib/audio/jamVoices";
import { stereoMeter } from "@/lib/audio/stereoMeter";
import { instrument } from "@/lib/sampleFont";
import { HwKnob } from "../hw/HwKnob";
import { HwLcd } from "../hw/HwLcd";
import { HwButton } from "../hw/HwButton";
import { VuPair } from "../hw/VuMeter";
import { MiniKeys } from "./MiniKeys";
import { JamPads, JamShell, useJamRefresh, JamSwap } from "./JamKit";
import { NoteLane } from "./NoteLane";
import { KEY_ROWS } from "./jamKeys";
import { JamSlots } from "./JamSlots";
import { BassVoicePicker } from "./BassVoicePicker";

const C = "var(--sk-led)";
const pct = (v: number) => `${Math.round(v * 100)} %`;
const LINES: [BassLine, string][] = [["off", "Off"], ["follow", "Reprise"], ["root", "Racine"], ["offbeat", "Contretemps"], ["octaves", "Octaves"], ["bounce", "Rebond"], ["gallop", "Galop"], ["acid", "Acid"]];
const CHARACTERS: [BassCharacter, string][] = [["acid", "Acid"], ["reese", "Reese"], ["808", "808"], ["funk", "Funk"], ["moog", "Moog"], ["fm", "FM pop"], ["hoover", "Hoover"], ["donk", "Donk"], ["berlin", "Berlin"]];
const ECHO_TIMES: [number, string][] = [[0.1875, "1/16"], [0.25, "1/8 ter."], [0.375, "1/8 point."], [0.5, "1/4"]];

// a titled group on the front panel, with a rule like the printed ones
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

export function BassLabPanel({ engine }: { engine: DJEngine }) {
  const m = jamModules(engine).bass;
  useJamRefresh();
  const [, bump] = useReducer((x: number) => x + 1, 0);
  const levels = stereoMeter(engine).levels;
  const [octave, setOctave] = useState(2); // the octave of the test keyboard (C2 = 36)
  const voiceName = m.lineVoice === "orchestra" ? "ORCHESTRE" : m.lineVoice ? (instrument(m.lineVoice)?.label ?? "BASSE").toUpperCase() : `SYNTHE ${m.character.toUpperCase()}`;
  const lineName = (LINES.find(([id]) => id === m.line)?.[1] ?? "Off").toUpperCase();
  const k = (label: string, value: number, min: number, max: number, def: number, set: (v: number) => void, format = pct) => (
    <HwKnob label={label} skin="black" size={58} value={value} min={min} max={max} defaultValue={def} numbers format={format} onChange={(v) => { set(v); bump(); }} />
  );

  return (
    <JamShell title="Bass Lab" tag="sur le stem basse" color={C} status={m.status()} deckName={m.deck() === engine.deckA ? "A" : "B"} pref={m.pref} onPref={(p) => { m.set("pref", p); bump(); }} lit={() => m.lit()} warning={m.warning()} onReset={() => { m.reset(); bump(); }} stemsOff={m.canEnableStems()} stemsLoading={m.stemsLoading()} onEnableStems={() => { void m.enableStems(); bump(); }}>
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <HwLcd label="Basse en cours" lines={[voiceName.slice(0, 16), `LIGNE ${lineName}`.slice(0, 16)]} />
          <div className="min-w-[200px] flex-1"><NoteLane data={() => m.laneData()} color="oklch(0.74 0.15 300)" accent="oklch(0.88 0.12 85)" label="Notes de basse autour de la tête de lecture" /></div>
          <JamSlots m={m} color={C} />
        </div>

        <Group title="Son">
          <BassVoicePicker value={m.lineVoice} color={C} onChange={(id) => { m.setLineVoice(id); bump(); }} />
          {m.lineVoiceStatus() && <div className="text-[11px] text-soft" aria-live="polite">{m.lineVoiceStatus()}</div>}
          {!m.lineVoice && (
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Caractère du synthé">
              {CHARACTERS.map(([id, label]) => <HwButton key={id} label={label} on={m.character === id} onClick={() => { m.setCharacter(id); bump(); }} />)}
            </div>
          )}
        </Group>

        <Group title="Ligne">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Ligne de basse">
            {LINES.map(([id, label]) => <HwButton key={id} label={label} on={m.line === id} onClick={() => { m.set("line", id); bump(); }} />)}
          </div>
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Relance">
            <span className="hw-cap">Relance</span>
            {([[0, "Off"], [4, "4 mes."], [8, "8 mes."]] as const).map(([v, label]) => <HwButton key={v} label={label} on={m.fillEvery === v} onClick={() => { m.set("fillEvery", v); bump(); }} />)}
          </div>
        </Group>

        <div className="flex flex-wrap gap-x-6 gap-y-3">
          <Group title="Voix">
            <div className="flex gap-2">
              {k("Niveau", m.lineLevel, 0, 1.2, 0.8, (v) => m.setLineLevel(v))}
              {k("Timbre", m.lineTone, 0, 1, 0.3, (v) => m.setLineTone(v))}
              {k("Env", m.lineEnv, 0, 1, 0.5, (v) => m.setLineEnv(v))}
              {k("Sustain", m.lineSustain, 0, 1, 0, (v) => m.setLineSustain(v))}
              {k("Relâche", m.lineRelease, 0, 1, 0, (v) => m.setLineRelease(v))}
            </div>
          </Group>
          <Group title="Effets">
            <p className="max-w-[210px] text-[10px] leading-snug text-soft">{m.line === "off" && m.subLevel <= 0 ? "Rien à colorer : lance une ligne ou monte le Sub." : "Ils colorent la ligne et le Sub, pas la basse d'origine du morceau."}</p>
            <div className="flex items-start gap-2">
              {k("Réverb", m.fxReverb, 0, 1, 0, (v) => m.setReverb(v))}
              {k("Écho", m.fxEcho, 0, 1, 0, (v) => m.setEcho(v))}
              <div className="flex flex-col gap-1 pt-1" role="group" aria-label="Temps de l'écho">
                {ECHO_TIMES.map(([t, label]) => <HwButton key={t} label={label} on={Math.abs(m.fxEchoTime - t) < 0.001} onClick={() => { m.setEchoTime(t); bump(); }} />)}
              </div>
            </div>
          </Group>
          <Group title="Modulation">
            <div className="flex gap-2">
              {k("LFO vitesse", m.lfoRate, 0.1, 12, 2, (v) => m.setLfo(v, m.lfoDepth), (v) => `${v.toFixed(1)} Hz`)}
              {k("LFO prof.", m.lfoDepth, 0, 1, 0, (v) => m.setLfo(m.lfoRate, v))}
              {!m.lineVoice && k("Réso", m.reso, 0, 1, 0.5, (v) => m.setReso(v))}
            </div>
            <p className="max-w-[210px] text-[10px] leading-snug text-soft">{m.lineVoice ? "L'LFO fait un vibrato de hauteur sur le son choisi." : "L'LFO fait osciller le filtre du synthé de basse."}</p>
          </Group>
          <Group title="Clavier d'essai">
            <MiniKeys from={12 * octave + 12} octaves={2} label="Clavier d'essai de la basse" onNote={(n) => { m.previewNote(n); bump(); }} />
            <div className="flex items-center gap-1.5" role="group" aria-label="Octave du clavier d'essai">
              <span className="hw-cap">Octave</span>
              {[1, 2, 3].map((o) => <HwButton key={o} label={`C${o}`} on={octave === o} onClick={() => setOctave(o)} />)}
            </div>
            <p className="max-w-[210px] text-[10px] leading-snug text-soft">Joue une note pour entendre le son avec ses réglages (voix, effets, LFO, sustain), sans lancer le morceau.</p>
          </Group>
          <Group title="Stem">
            <div className="flex gap-2">
              {k("Sub", m.subLevel, 0, 1, 0, (v) => m.setSub(v))}
              {k("Drive", m.drive, 0, 1, 0, (v) => m.setDrive(v))}
              {k("Tone", m.tone, -1, 1, 0, (v) => m.setTone(v), (v) => (v < -0.05 ? "LP" : v > 0.05 ? "HP" : "—"))}
              {k("Wobble", m.wobble, 0, 1, 0, (v) => m.setWobble(v))}
              {k("Pompe", m.pumpDepth, 0.2, 0.97, 0.8, (v) => m.set("pumpDepth", v))}
            </div>
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Cadence du wobble">
              <span className="hw-cap">Wobble</span>
              {([[0.5, "1/2"], [0.25, "1/4"], [0.125, "1/8"], [0.0625, "1/16"]] as const).map(([v, label]) => <HwButton key={v} label={label} on={m.wobbleDiv === v} onClick={() => { m.setWobble(m.wobble, v); bump(); }} />)}
              <span className="hw-cap ml-2">Sub</span>
              {([[-12, "oct. -1"], [0, "unisson"]] as const).map(([v, label]) => <HwButton key={v} label={label} on={m.subOctave === v} onClick={() => { m.set("subOctave", v); bump(); }} />)}
            </div>
          </Group>
          <div className="ml-auto self-end"><VuPair getLevels={levels} width={300} /></div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <JamSwap m={m} what="la basse" onChange={bump} />
        <span className="text-[10px] text-soft">La basse du morceau rejouée note par note, une seule à la fois, sur le son choisi (synthé, basse réelle ou orchestre)</span>
      </div>
      <JamPads m={m} list={m.pads()} color={C} className="grid grid-cols-3 gap-2 sm:grid-cols-6" keys={KEY_ROWS.bass} />
      <p className="text-[10px] text-soft">Sub double les vraies notes de basse du morceau. Reprise rejoue sa partie de basse sur le synthé de basse ; les autres lignes sont tirées de ses accords (Acid glisse et accentue comme une 303). Remplacer (ou Swap) coupe la basse d&apos;origine en une mesure et lance la Reprise, ou la ligne choisie. Pump fait respirer la basse sur chaque kick. Relance joue un petit motif sur le dernier temps de la 4e ou 8e mesure. Scènes garde tout le module en un clic.</p>
    </JamShell>
  );
}
