"use client";
import { HwKnob as Knob } from "../hw/HwKnob";
import { HwSeg as JamSeg } from "../hw/HwSeg";
import { INSTRUMENTS } from "@/lib/sampleFont";
import { ownId, useOwnInstruments } from "@/lib/ownInstruments";
import type { HarmoSynth } from "@/lib/audio/jamModules";

const pct = (v: number) => `${Math.round(v * 100)} %`;

const QUICK_LABELS: Record<string, string> = {
  sfz_steinway: "Piano réel",
  acoustic_grand_piano: "Piano",
  electric_piano_1: "Rhodes",
  mk_string_ensemble_1: "Orchestre",
  mk_brass_section: "Cuivres",
  synth_brass_1: "Cuivres 80s",
  mk_choir_aahs: "Chœur",
  acoustic_guitar_nylon: "Guitare"
};

export function SynthSound({ m, bump }: { m: HarmoSynth; bump: () => void }) {
  const own = useOwnInstruments();
  return (
    <section className="flex flex-col gap-2" aria-label="Paramètres sonores du synthé">
      <h4 className="hw-cap">Son</h4>
      <div className="flex flex-wrap items-center gap-1.5">
        <select
          aria-label="Son du synthé"
          className="hw-btn px-2"
         
          value={m.voice}
          onChange={(e) => { m.setVoice(e.target.value); bump(); }}
        >
          <optgroup label="Synthés">
            <option value="synth:pluck">Pluck</option>
            <option value="synth:supersaw">Supersaw</option>
            <option value="synth:organ">Orgue (synthé)</option>
            <option value="synth:keys">Keys FM</option>
            <option value="synth:brass">Cuivres (synthé)</option>
          </optgroup>
          {["Acoustique", "Claviers", "Percussions mélodiques", "Cordes", "Cuivres", "Orchestre", "Voix", "Vents", "Monde", "Guitares", "Nappes"].map(family => (
            <optgroup key={family} label={family}>
              {INSTRUMENTS.filter(i => i.family === family).map(i => (
                <option key={i.id} value={`inst:${i.id}`}>{i.label}</option>
              ))}
            </optgroup>
          ))}
          <option value="kontra">Kontra (tout son empilement)</option>
          {!!own?.list.length && <optgroup label="Mes instruments">{own.list.map((i) => <option key={i.id} value={`inst:${ownId(i)}`}>{i.label}</option>)}</optgroup>}
        </select>
        {["acoustic_grand_piano", "electric_piano_1", "mk_string_ensemble_1", "mk_choir_aahs", "mk_brass_section", "synth_brass_1", "acoustic_guitar_nylon"].map(id => (
          <button
            key={id}
            type="button"
            className={`hw-btn px-2 ${m.voice === `inst:${id}` ? "hw-btn-on" : ""}`}
            aria-pressed={m.voice === `inst:${id}`}
           
            onClick={() => { m.setVoice(`inst:${id}`); bump(); }}
          >
            {QUICK_LABELS[id]}
          </button>
        ))}
      </div>
      {m.voiceStatus() && (
        <div className="text-[11px] text-soft" aria-live="polite">
          {m.voiceStatus()}
        </div>
      )}
      <div className="text-[10px] text-soft">
        Instruments réels : soundfonts FluidR3 GM (Frank Wen, CC BY 3.0), Musyng Kite et FatBoy (CC BY-SA 3.0). Acoustique et claviers multi-couches : VCSL (CC0), Splendid Grand Piano (domaine public), E-Pianos de Greg Sullivan (CC BY 3.0), Rhodes jRhodes3d (CC BY-NC, usage non commercial), contrebasse de Dan Smolken (CC0), via danigb/samples. Chargés au premier usage, puis gardés sur le disque.
      </div>
      <div className="flex flex-wrap gap-3">
        <Knob label="Niveau" value={m.level} min={0} max={1.5} defaultValue={1} size={46} format={pct} onChange={(v) => { m.setLevel(v); bump(); }} />
        <Knob label="Timbre" value={m.tone} min={0} max={1} defaultValue={0.55} size={46} format={pct} onChange={(v) => { m.setTone(v); bump(); }} />
        <Knob label="Écho" value={m.echo} min={0} max={1} defaultValue={0} size={46} format={pct} onChange={(v) => { m.setEcho(v); bump(); }} />
        <Knob label="Release" value={m.release} min={0} max={4} defaultValue={0} size={46} format={(v) => (v < 0.01 ? "court" : `+${v.toFixed(1)} s`)} onChange={(v) => { m.set("release", v); bump(); }} />
        <Knob label="Hold" value={m.sustain} min={0} max={1} defaultValue={0} size={46} format={(v) => `×${(1 + 3 * v).toFixed(1)}`} onChange={(v) => { m.set("sustain", v); bump(); }} />
        <Knob label="Balayage" value={m.sweepDepth} min={0} max={1} defaultValue={0} size={46} format={pct} onChange={(v) => { m.setSweep(v); bump(); }} />
        <Knob label="Largeur" value={m.width} min={0} max={1} defaultValue={0} size={46} format={pct} onChange={(v) => { m.setWidth(v); bump(); }} />
        <JamSeg label="Balayage" value={String(m.sweepDiv)} options={[["0.5","1/2 t"],["1","1 temps"],["2","2 temps"],["4","1 mesure"]] as const} onChange={(v) => { m.setSweep(m.sweepDepth, Number(v)); bump(); }} />
      </div>
    </section>
  );
}
