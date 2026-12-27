"use client";
import { INSTRUMENTS, instrument, type InstrumentFamily } from "@/lib/sampleFont";
import { ownId, useOwnInstruments } from "@/lib/ownInstruments";
import { HwButton } from "../hw/HwButton";

// every instrument that reaches the bass register can play the line, grouped like the Synth's list
export function BassVoicePicker({ value, onChange }: { value: string; onChange: (id: string) => void; color: string }) {
  const QUICK: [string, string][] = [["", "Synthé"], ["orchestra", "Orchestre"], ["electric_bass_finger", "Basse aux doigts"], ["sfz_upright_bass", "Contrebasse"], ["slap_bass_1", "Slap"], ["fretless_bass", "Fretless"], ["mk_synth_bass_1", "Synthé réel"], ["tuba", "Tuba"], ["sfz_steinway", "Piano"]];
  const FAMILIES: InstrumentFamily[] = ["Basses", "Acoustique", "Claviers", "Cordes", "Cuivres", "Orchestre", "Guitares", "Percussions mélodiques", "Vents", "Monde", "Nappes", "Voix"];
  const instruments = INSTRUMENTS.filter(i => i.lo <= 48);
  const n = instruments.length, own = useOwnInstruments();

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap gap-1.5">
        {QUICK.map(([id, label]) => (
          <HwButton key={id} label={label} on={value === id} onClick={() => onChange(id)} />
        ))}
      </div>
      <select
        aria-label="Son de la basse"
        className="hw-btn px-2"
       
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">Synthé (caractère)</option>
        {FAMILIES.map(family => {
          const familyInstruments = instruments.filter(i => i.family === family);
          if (familyInstruments.length === 0) return null;
          return (
            <optgroup key={family} label={family}>
              {familyInstruments.map(i => (
                <option key={i.id} value={i.id}>{i.label}</option>
              ))}
            </optgroup>
          );
        })}
        {!!own?.list.length && <optgroup label="Mes instruments">{own.list.map((i) => <option key={i.id} value={ownId(i)}>{i.label}</option>)}</optgroup>}
      </select>
      <div className="text-[10px] text-soft">
        {`${n} sons qui descendent dans le grave${value ? ` · ${instrument(value)?.label ?? ""}` : ""}`}
      </div>
    </div>
  );
}
