"use client";
// Two short lists, the instrument then its sound: for the places where a whole finder would be too much.
import type { VstInstance } from "@/lib/audio/vstCore";
import { ALL_VSTS, presetsFor, VST_META, type VstKind } from "@/lib/vstPresets";

export function SoundPick({ v, onPick }: { v: VstInstance; onPick: (preset: string) => void }) {
  return (
    <span className="sp-two">
      <select aria-label="Instrument" value={v.vst} onChange={(e) => onPick(presetsFor(e.target.value as VstKind)[0].id)}>{ALL_VSTS.map((k) => <option key={k} value={k}>{VST_META[k].title}</option>)}</select>
      <select aria-label="Son" value={v.presetId} onChange={(e) => onPick(e.target.value)}>{presetsFor(v.vst).map((s) => <option key={s.id} value={s.id}>{s.name.replace(/^(?:ACW|DM) · /, "")}</option>)}</select>
    </span>
  );
}
