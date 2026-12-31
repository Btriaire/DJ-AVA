"use client";
import { useEffect, useReducer, useRef, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { ACTIONS, djMidi } from "@/lib/audio/djMidi";
import { midiPlay } from "@/lib/audio/midiPlay";
import { openModule } from "@/lib/audio/vstFeed";
import { moduleOpen } from "@/lib/audio/moduleGate";
import type { VstKind } from "@/lib/vstPresets";
import { VST_GATE } from "@/lib/vstGate";
import { MidiKeysDesk } from "./MidiKeysDesk";
import { HwFrame, HwTabs, HwTop } from "../hw/HwFrame";
import { HwButton } from "../hw/HwButton";
import "./scratch.css";

const KEYS = "Clavier", GROUPS = [KEYS, "Mixeur", "Deck A", "Deck B", "Effets A", "Effets B", "Sons d'effet", "VST", "Scratch"].map((g) => [g, g] as const);

export function DjMidiPanel({ engine }: { engine: DJEngine }) {
  const m = djMidi(engine), midi = engine.midi, play = midiPlay(engine);
  const [now, setNow] = useState(0);
  const [picked, setPicked] = useState(KEYS);
  const [, redo] = useReducer((n: number) => n + 1, 0);
  useEffect(() => play.keys.subscribe(redo), [play]);
  const wanted = play.keys.zones.map((z) => z.to).concat(play.keys.pads).join(), asked = useRef(wanted);
  useEffect(() => { // an instrument chosen here opens by itself: a closed module makes no sound
    if (asked.current === wanted) return; asked.current = wanted;
    for (const t of wanted.split(",")) { const key = t === "drum" ? "vstdrum" : t.startsWith("vst:") ? VST_GATE[t.slice(4) as VstKind] : ""; if (key && !moduleOpen(key)) openModule(key); }
  }, [wanted]);
  const [sure, setSure] = useState(false);
  useEffect(() => { const id = setInterval(() => setNow(performance.now()), 120); return () => { clearInterval(id); m.learn(null); }; }, [m]);
  const learning = ACTIONS.find((a) => a.id === m.learning), group = m.guided && learning ? learning.group : picked, count = Object.keys(m.map).length;
  const ask = (id: string | null, guided = false) => { if (id && !midi.state.enabled) void midi.enable(); m.learn(id, guided); setNow(performance.now()); };
  const state = !midi.state.supported ? "Ce navigateur ne sait pas lire le MIDI." : !midi.state.enabled ? "Contrôleur non connecté." : midi.state.devices.length ? midi.state.devices.join(", ") : "Aucun appareil vu : branche-le, il apparaîtra ici.";
  return (
    <HwFrame label="Clavier et contrôleur MIDI">
      <HwTop title="Clavier et contrôleur MIDI"><span className="text-[12px] text-soft">{group === KEYS ? "Joue les VST, la boîte à rythme et les effets" : state}</span></HwTop>
      <HwTabs label="Fonctions" tabs={GROUPS} value={group} onChange={(g) => { if (m.guided) m.learn(null); setPicked(g); }} />
      {group === KEYS ? (
        <MidiKeysDesk m={play.keys} connected={midi.state.enabled} supported={midi.state.supported} devices={midi.state.devices} connect={() => midi.toggle()} targets={play.targets()} nameAt={play.nameAt} knobs={play.knobs()} turn={(i, n) => play.turn(i, n)} />
      ) : <>
      <div role="status" className="hw-screen min-h-[34px] px-3 py-2 text-[13px]">
        {learning
          ? <>Bouge maintenant la commande pour <strong className="text-warn">{learning.name}</strong> ({learning.group}).</>
          : m.last ? `Dernière commande touchée : ${m.last}` : "Clique une fonction, puis bouge le bouton, le fader ou la molette de ton contrôleur."}
      </div>
      <div className="flex flex-wrap gap-2">
        {learning
          ? <>{m.guided && <HwButton label="Passer celle-ci" onClick={() => m.skip()} />}<HwButton label="Arrêter" onClick={() => ask(null)} /></>
          : <HwButton label="Tout apprendre à la suite" title={`Les fonctions défilent à partir de ${group} : tu bouges une commande pour chacune`} onClick={() => ask(ACTIONS.find((a) => a.group === group)?.id ?? null, true)} />}
        <HwButton label="Reprise en douceur" on={m.soft} title="Un fader n'agit qu'une fois arrivé à la valeur affichée : aucun saut de son" onClick={() => { m.put({ soft: !m.soft }); setNow(performance.now()); }} />
        {count > 0 && <HwButton label={sure ? `Oui, oublier les ${count} commandes` : "Tout oublier"} on={sure} color="oklch(0.7 0.18 25)" onClick={() => { if (sure) m.clear(); setSure(!sure); }} />}
      </div>
      <div role="tabpanel" aria-label={group} className="djm-list">
        {ACTIONS.filter((a) => a.group === group).map((a) => {
          const key = m.controlOf(a.id);
          return (
            <div key={a.id} className="djm-row" data-learn={m.learning === a.id} data-lit={now - (m.lit.get(a.id) ?? -1e9) < 250}>
              <button type="button" aria-pressed={m.learning === a.id} onClick={() => ask(m.learning === a.id ? null : a.id)}><span>{a.name}</span><em data-empty={key ? undefined : ""}>{m.wait.has(a.id) ? (m.wait.get(a.id) === "up" ? "monte pour reprendre" : "descends pour reprendre") : key ?? "à apprendre"}</em></button>
              {key && <button type="button" aria-label={`Oublier la commande de ${a.name}`} onClick={() => { m.forget(a.id); setNow(performance.now()); }}>×</button>}
            </div>
          );
        })}
      </div>
      </>}
    </HwFrame>
  );
}
