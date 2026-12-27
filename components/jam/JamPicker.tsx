"use client";
import { useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { jamModules } from "@/lib/audio/jamModules";
import { applyJam, recallScene, SCENE_IDS } from "@/lib/audio/jamApply";
import { JAMS, surpriseJam, type Jam } from "@/lib/jamPresets";
import { ModuleHelp } from "../ModuleHelp";
import { useJamRefresh } from "./JamKit";

export function JamPicker({ engine }: { engine: DJEngine }) {
  const [current, setCurrent] = useState<Jam | null>(null);
  useJamRefresh(); // the open or closed state of the instruments changes from the module picker

  return (
    <section className="hw-panel flex flex-wrap items-center gap-3 p-3" aria-label="Jams prêts à jouer">
      <h3 className="text-[14px] font-bold">Jams</h3>
      <div className="text-[12px] text-soft">rythme, basse, synthé et voix d&apos;un coup</div>
      <ModuleHelp id="jam" inline />
      <p className="w-full text-[11px] text-soft">1. Charge un morceau et active ses stems. 2. Clique un jam : la batterie, la basse, le synthé et la voix sont réglés d&apos;un coup. 3. Joue les scènes A à D (intro, groove, drop, break) : elles changent à la mesure suivante.</p>
      <div className="flex w-full flex-wrap items-center gap-2 text-[10px]" aria-label="État des instruments du jam">
        {([["Beat Lab", jamModules(engine).beat.active], ["Bass Lab", jamModules(engine).bass.active], ["Synth", jamModules(engine).synth.active], ["Vox FX", jamModules(engine).vox.active]] as const).map(([name, open]) => (
          <span key={name} className="flex items-center gap-1.5 text-[12px]"><i className="hw-lamp" data-on={open || undefined} />
            {name} : {open ? "ouvert" : "fermé, ouvre-le dans le sélecteur de modules"}
          </span>
        ))}
      </div>
      {JAMS.map((jam) => (
        <button
          key={jam.id}
          type="button"
          aria-pressed={current?.id === jam.id}
          title={jam.hint}
          onClick={() => {
            applyJam(jamModules(engine), jam);
            setCurrent(jam);
          }}
          className="hw-btn px-3 py-1 text-left"
        >
          {jam.label}
          <span className="block text-[10px] font-normal">{`${jam.bpm} BPM`}</span>
        </button>
      ))}
      <button
        type="button"
        className="hw-go px-4"
        title="Tire au sort un genre cohérent : rythme, basse, synthé et voix"
        onClick={() => {
          const j = surpriseJam(Math.random);
          applyJam(jamModules(engine), j);
          setCurrent(j);
        }}
      >
        Surprends-moi
      </button>
      {current && (
        <>
          <div className="flex w-full flex-wrap items-center gap-2 text-[10px] text-soft">
            {`${current.label} : ${current.hint}`} &bull; {`Tempo conseillé ${current.bpm} BPM`}
          </div>
          <div className="flex w-full flex-wrap items-center gap-2">
            {SCENE_IDS.map((id, i) => (
              <button
                key={id}
                type="button"
                className="hw-btn px-3"
               
                title={i === 0 ? "A : intro, kick et charleston" : i === 1 ? "B : le groove" : i === 2 ? "C : le drop, la voix chante" : "D : le break, sans grosse caisse"}
                onClick={() => recallScene(jamModules(engine), i)}
              >
                {id}
                <span className="block text-[10px] font-normal">
                  {i === 0 ? "intro" : i === 1 ? "groove" : i === 2 ? "drop" : "break"}
                </span>
              </button>
            ))}
          </div>
          {jamModules(engine).beat.status() === "nostems" && (
            <div className="w-full text-[10px] text-warn">
              Aucun stem sur ce morceau : les jams jouent sur les stems. Active les stems du morceau (bouton STEMS du deck).
            </div>
          )}
        </>
      )}
    </section>
  );
}
