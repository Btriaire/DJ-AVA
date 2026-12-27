"use client";
import { useReducer } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { jamModules } from "@/lib/audio/jamModules";
import { HwKnob as Knob } from "../hw/HwKnob";
import { JamPads, JamSeg, JamShell, useJamRefresh, JamSwap } from "./JamKit";
import { KEY_ROWS } from "./jamKeys";
import { NoteLane } from "./NoteLane";
import { instrumentsOf } from "@/lib/sampleFont";

const C = "var(--sk-led)";
const pct = (v: number) => `${Math.round(v * 100)} %`;

// VOX FX: throws held on the vocal stem, space, radio filter, a sung harmony in key and the voice lane
export function VoxFxPanel({ engine }: { engine: DJEngine }) {
  const m = jamModules(engine).vox;
  useJamRefresh();
  const [, bump] = useReducer((x: number) => x + 1, 0);

  return (
    <JamShell title="Vox FX" tag="sur le stem voix" color={C} status={m.status()} deckName={m.deck() === engine.deckA ? "A" : "B"} pref={m.pref} onPref={(p) => { m.set("pref", p); bump(); }} lit={() => m.lit()} warning={m.warning()} onReset={() => { m.reset(); bump(); }} stemsOff={m.canEnableStems()} stemsLoading={m.stemsLoading()} onEnableStems={() => { void m.enableStems(); bump(); }}>
      <NoteLane
        data={() => m.laneData()}
        color="oklch(0.80 0.15 82)"
        accent="oklch(0.92 0.05 240)"
        label="Mélodie chantée et notes de l'harmonie autour de la tête de lecture"
        legend={["voix chantée", "harmonie"]}
      />
      <div className="flex flex-wrap justify-around gap-2">
        <Knob label="Voix" value={m.level} min={0} max={1.4} defaultValue={1} size={46} format={pct} onChange={(v) => { m.setLevel(v); bump(); }} />
        <Knob label="Espace" value={m.space} min={0} max={1} defaultValue={0} size={46} format={pct} onChange={(v) => { m.setSpace(v); bump(); }} />
        <Knob label="Écho" value={m.echo} min={0} max={1} defaultValue={0} size={46} format={pct} onChange={(v) => { m.setEcho(v); bump(); }} />
        <Knob label="Radio" value={m.radio} min={0} max={1} defaultValue={0} size={46} format={pct} onChange={(v) => { m.setRadio(v); bump(); }} />
        <Knob label="Harmonie" value={m.harmonyLevel} min={0} max={2} defaultValue={1} size={46} format={pct} onChange={(v) => { m.setHarmonyLevel(v); bump(); }} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          aria-pressed={m.harmony}
          onClick={() => {
            m.set("harmony", !m.harmony);
            bump();
          }}
          className="hw-btn px-3"
          title="La chorale chante avec la voix, dans la tonalité"
        >
          Harmonie
        </button>
        <JamSeg
          label="Harmonie"
          value={m.harmonyMode}
          options={[["unison", "Unisson"], ["third", "Tierce"], ["fifth", "Quinte"], ["chord", "Accord"], ["low", "Dessous"]]}
          onChange={(v) => {
            m.set("harmonyMode", v);
            m.set("harmony", true);
            bump();
          }}
        />
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex w-full flex-col gap-1.5">
          <div className="hw-cap">
            Voix de l&apos;harmonie
          </div>
          <div className="flex flex-wrap gap-1">
            {[...instrumentsOf("Voix"), { id: "", label: "Synthèse" }].map(({ id, label }) => (
              <button
                key={id}
                type="button"
                className={`hw-btn px-2 ${m.harmonyVoice === id ? "hw-btn-on" : ""}`}
                aria-pressed={m.harmonyVoice === id}
               
                onClick={() => {
                  m.setHarmonyVoice(id);
                  m.set("harmony", true);
                  bump();
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <span className="text-[11px] text-soft" aria-live="polite">
          {m.harmony
            ? `${m.nextPhrase() ?? "Harmonie prête : elle chante dès que la voix chante"}${m.harmonyStatus() ? ` · ${m.harmonyStatus()}` : ""}`
            : "Harmonie éteinte : appuie sur Harmonie (ou choisis une voix)"
          }
        </span>
      </div>
      
      <div className="flex flex-wrap items-center gap-3">
        <JamSwap m={m} what="la voix" onChange={bump} />
        <span className="text-[10px] text-soft">La chorale chante la mélodie à la place de la voix</span>
      </div>
      <JamPads m={m} list={m.pads()} color={C} className="grid grid-cols-4 gap-2 sm:grid-cols-8" keys={KEY_ROWS.vox} />
      {/* CHOPS: the bars just sung become 8 slices to replay in time (Shift + the same keys) */}
      <div className="flex flex-wrap items-end gap-3 rounded-lg bg-black/25 p-2">
        <button type="button" onClick={() => m.capture()} className="hw-btn px-3" title="Prend les dernières mesures de la voix et les découpe en 8 morceaux">
          Capturer la voix
        </button>
        <JamSeg label="Longueur" value={String(m.chopBeats)} options={[["2", "2 temps"], ["4", "1 mesure"], ["8", "2 mesures"]] as const} onChange={(v) => { m.set("chopBeats", v === "2" ? 2 : v === "8" ? 8 : 4); bump(); }} />
        <JamSeg label="Jeu" value={m.chopMode} options={[["slices", "Tranches"], ["melody", "Mélodie"]] as const} onChange={(v) => { m.setChopMode(v); bump(); }} />
        <span className="text-[10px] text-soft">{m.chop ? `Phrase de ${m.chop.beats} temps prise à ${Math.floor(m.chop.start / 60)}:${String(Math.floor(m.chop.start % 60)).padStart(2, "0")}` : "Aucune phrase capturée"}</span>
      </div>
      <JamPads m={m} list={m.chopPads()} color={C} className="grid grid-cols-8 gap-1.5" keys={KEY_ROWS.vox.map((k) => `maj ${k}`)} />
      <p className="text-[10px] text-soft">Maintiens un jet : il part en rythme et s&apos;arrête au relâché. Capturer prend les dernières mesures chantées : rejoue-les en morceaux, toujours en rythme ; en Mélodie, le dernier morceau joué chante sur les 8 notes de la gamme. Harmonie (bouton ou pad) chante une tierce, une quinte, un accord complet ou en dessous de la voix, dans la tonalité, dès que la voix chante ; choisir une voix l’allume aussi.</p>
    </JamShell>
  );
}
