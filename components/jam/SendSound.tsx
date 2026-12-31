"use client";
// What this instrument plays goes to any other one, in one press; a sound cut in a song is kept under a name.
import { useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { vstOf } from "@/lib/audio/vstCore";
import { wakeModule } from "@/lib/audio/vstFeed";
import { keepSound, type Recipe } from "@/lib/keptSounds";
import { VST_GATE } from "@/lib/vstGate";
import { ALL_VSTS, VST_META, type VstKind } from "@/lib/vstPresets";
import { HwButton } from "../hw/HwButton";
import type { TabProps } from "./vstTabs";

export function SendSound({ v, engine, redo, tell, recipe, kept }: TabProps & { engine: DJEngine; recipe?: Recipe | null; kept?: () => void }) {
  const others = ALL_VSTS.filter((k) => k !== v.vst), [to, setTo] = useState<VstKind>(others[0]), [name, setName] = useState<string | null>(null), role = v.stemFollow, ready = !!v.sound || role !== "off";
  const send = async () => {
    const o = vstOf(engine, to), sound = v.sound, use = v.stemUse, mix = v.stemMix, harmony = v.stemHarmony; v.stopAll(); await wakeModule(VST_GATE[to], true);
    if (sound) o.setSound(sound);
    if (role !== "off") { o.setStemHarmony(harmony); o.setStem(role, use, mix); } else if (sound && !sound.beats) o.noteOn(Math.round(sound.root), 0.9, 2);
    tell(`${role !== "off" ? "Le stem est joué maintenant par" : "Le son est posé dans"} ${VST_META[to].title}.`); redo();
  };
  return (
    <div className="vx-pick vx-send" role="group" aria-label="Envoyer vers un autre instrument"><em>Envoyer vers</em>
      <select value={to} aria-label="Instrument qui reçoit" onChange={(e) => setTo(e.target.value as VstKind)}>{others.map((k) => <option key={k} value={k}>{VST_META[k].title}</option>)}</select>
      <HwButton label="Envoyer" title={ready ? "L'autre instrument s'ouvre et joue à la place de celui-ci" : "Choisis d'abord un stem ou un son"} disabled={!ready} onClick={() => void send()} />
      {recipe !== undefined && (name === null ? <HwButton label="Garder ce son" title="Il se retrouve dans « Choisir un son », « Les miens », sur tous les instruments" disabled={!recipe || !v.sound} onClick={() => setName(v.sound?.name.slice(0, 40) ?? "")} />
        : <form className="flex flex-wrap gap-1.5" onSubmit={(e) => { e.preventDefault(); const n = name.trim(); if (n && recipe) { keepSound(n, recipe); tell(`« ${n} » est gardé dans « Les miens ».`); kept?.(); } setName(null); }}><input autoFocus className="vx-find" value={name} maxLength={40} aria-label="Nom du son" onChange={(e) => setName(e.target.value)} /><button type="submit" className="hw-btn px-3">Garder</button></form>)}
    </div>
  );
}
