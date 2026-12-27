"use client";
import { useReducer } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { jamModules, type HatMode } from "@/lib/audio/jamModules";
import { HwKnob as Knob } from "../hw/HwKnob";
import { JamPads, JamSeg, JamShell, useJamRefresh, JamSwap } from "./JamKit";
import { KEY_ROWS } from "./jamKeys";
import { StepGrid } from "./StepGrid";
import { DRUM_KITS } from "@/lib/drumKits";
import { SEQ_LABELS } from "@/lib/beatPresets";
import { microStems } from "@/lib/audio/microStems";

const C = "var(--sk-led)";
const pct = (v: number) => `${Math.round(v * 100)} %`;

export function BeatLabPanel({ engine }: { engine: DJEngine }) {
  const m = jamModules(engine).beat;
  const micro = microStems(engine);
  useJamRefresh();
  const [, bump] = useReducer((x: number) => x + 1, 0);

  return (
    <JamShell title="Beat Lab" tag="sur le stem batterie" color={C} status={m.status()} deckName={m.deck() === engine.deckA ? "A" : "B"} pref={m.pref} onPref={(p) => { m.set("pref", p); bump(); }} lit={() => m.lit()} warning={m.warning()} onReset={() => { m.reset(); bump(); }} stemsOff={m.canEnableStems()} stemsLoading={m.stemsLoading()} onEnableStems={() => { void m.enableStems(); bump(); }}>
      <div className="flex flex-wrap justify-around gap-2">
        <Knob label="Kick+" value={m.kick} min={0} max={1} defaultValue={0} size={46} format={pct} onChange={(v) => { m.set("kick", v); bump(); }} />
        <Knob label="Clap+" value={m.clap} min={0} max={1} defaultValue={0} size={46} format={pct} onChange={(v) => { m.set("clap", v); bump(); }} />
        <Knob label="Hats" value={m.hatLevel} min={0} max={1} defaultValue={0.7} size={46} format={pct} onChange={(v) => { m.set("hatLevel", v); bump(); }} />
        <Knob label="Swing" value={m.swing} min={0} max={0.5} defaultValue={0} size={46} format={(v) => `${Math.round(v * 200)} %`} onChange={(v) => { m.set("swing", v); bump(); }} />
        <Knob label="Batterie" value={m.level} min={0} max={1.4} defaultValue={1} size={46} format={pct} onChange={(v) => { m.setLevel(v); bump(); }} />
      </div>
      <div className="flex flex-col gap-1.5">
        <div className="hw-cap">
          Son de batterie
        </div>
        <div className="flex flex-wrap gap-1">
          {[{ id: "", label: "Synthé", style: "synthèse" }, ...(micro.kitReady() ? [{ id: "song", label: "Kit du morceau", style: "ses propres coups" }] : []), ...DRUM_KITS].map(({ id, label, style }) => (
            <button
              key={id}
              type="button"
              aria-pressed={m.kitSound === id}
              onClick={() => {
                if (id === "song") micro.useKit();
                else m.setKitSound(id);
                bump();
              }}
              className="hw-btn px-2 py-1 text-left"
              style={{ ["--led" as string]: C }}
            >
              <div className="text-[11px] font-bold">{label}</div>
              <div className="text-[10px]" style={{ color: m.kitSound === id ? "var(--sk-ink)" : "var(--sk-soft)" }}>
                {style}
              </div>
            </button>
          ))}
        </div>
        {m.kitStatus() && (
          <div className="text-[11px] text-soft" aria-live="polite">
            {m.kitStatus()}
          </div>
        )}
        <div className="text-[10px] text-soft">
          Boîtes à rythmes réelles : collection smpldsnds/drum-machines (domaine public). Batteries acoustiques et percussions : VCSL (CC0), plusieurs couches de force et plusieurs prises par élément. Chargées au premier usage, puis gardées sur le disque.
        </div>
      </div>
      <div className="flex flex-col gap-2 rounded-md p-2" style={{ background: "var(--sk-well)", border: "1px solid var(--sk-rim)" }} role="group" aria-label="Rythme de la batterie du morceau">
        <div className="hw-cap">Depuis la batterie du morceau</div>
        {micro.sections.length === 0 && <div className="text-[11px] text-soft">{micro.status === "working" ? "Analyse de la batterie en cours..." : "Prépare les stems du morceau : le rythme joué par sa batterie est détecté ici, avec son swing, puis proposé en motif."}</div>}
        {micro.sections.map((sec, i) => {
          const rows = micro.groovePreview(i);
          return (
            <div key={i} className="flex flex-col gap-1.5 rounded p-1.5" style={{ background: "var(--sk-front)" }}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-black text-ink">{sec.whole ? "Rythme du morceau" : `Variante ${i}`}</span>
                <span className="text-[10px] text-soft">{sec.whole ? "ce que sa batterie joue le plus" : `jouée sur ${Math.round(sec.share * 100)} % du morceau`} · swing {Math.round(micro.swing * 200)} %</span>
                <button type="button" onClick={() => { micro.fitSong(i); bump(); }} className="hw-go px-2" title="Écrit ce rythme et son swing dans le séquenceur">Caler</button>
                <button type="button" disabled={!micro.kitReady()} onClick={() => { micro.fitSong(i, true); bump(); }} className="hw-btn px-2" title="Le même, joué avec les coups du morceau">Caler + kit du morceau</button>
              </div>
              {rows && (
                <div role="img" aria-label={`Aperçu du rythme ${i + 1}`} className="flex flex-col gap-[2px]">
                  {(["kick", "snare", "hat"] as const).map((r) => (
                    <div key={r} className="flex items-center gap-[2px]">
                      <span className="w-[40px] text-[11px] font-bold">{r}</span>
                      {rows[r].map((on, k) => <span key={k} className="h-[8px] flex-1 rounded-[1px]" style={{ background: on ? C : k % 4 === 0 ? "var(--sk-lane)" : "var(--sk-group)" }} />)}
                    </div>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-1">
                <span className="hw-cap">Les plus proches</span>
                {micro.matchesOf(i, 5).map((mt) => (
                  <button key={mt.name} type="button" onClick={() => { m.setPreset(mt.name); bump(); }} className="hw-btn px-2" title={`Motif ${SEQ_LABELS[mt.name]} : ressemble à ${Math.round(mt.score * 100)} % à ce rythme`}>{SEQ_LABELS[mt.name]} {Math.round(mt.score * 100)} %</button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <details className="rounded-md p-2" style={{ background: "var(--sk-well)", border: "1px solid var(--sk-rim)" }}>
        <summary className="hw-cap cursor-pointer">Mélange · un kit différent pour chaque pièce</summary>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {(["kick", "snare", "clap", "hat", "open", "tom", "perc"] as const).map((part) => (
            <label key={part} className="hw-cap flex flex-col gap-0.5">
              {({ kick: "Grosse caisse", snare: "Caisse claire", clap: "Clap", hat: "Charley", open: "Charley ouvert", tom: "Tom", perc: "Percussion" })[part]}
              <select value={m.partKit[part] ?? ""} onChange={(e) => { if (e.target.value === "song") micro.ensureKit(); m.setPartKit(part, e.target.value); bump(); }} className="hw-btn px-1 normal-case">
                <option value="">Kit principal</option>
                {micro.kitReady() && <option value="song">Kit du morceau</option>}
                {DRUM_KITS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
              </select>
            </label>
          ))}
        </div>
      </details>
      <div className="flex flex-wrap items-center gap-3">
        <JamSwap m={m} what="la batterie" onChange={bump} />
        <span className="text-[10px] text-soft">Chaque coup du morceau rejoué sur la boîte choisie</span>
        {m.swapped && m.soft && <Knob label="Originale" value={m.bed} min={0} max={0.8} defaultValue={0.35} size={46} format={pct} onChange={(v) => { m.setBed(v); bump(); }} />}
      </div>
      <JamSeg label="Charleston" value={m.hats} options={[["off", "Off"], ["8", "Contretemps"], ["16", "Doubles"]] as const} onChange={(v: HatMode) => { m.set("hats", v); bump(); }} />
      <JamPads m={m} list={m.pads()} color={C} className="grid grid-cols-4 gap-2 sm:grid-cols-8" keys={KEY_ROWS.beat} />
      <StepGrid beat={m} color={C} />
      <p className="text-[10px] text-soft">Kick+ et Clap+ renforcent les coups du morceau, exactement sur ses temps. Le séquenceur ajoute ton propre motif par-dessus, calé sur la mesure.</p>
    </JamShell>
  );
}
