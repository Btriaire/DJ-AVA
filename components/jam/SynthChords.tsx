"use client";
import { useState } from "react";
import { JamPads } from "./JamKit";
import { HwSeg as JamSeg } from "../hw/HwSeg";
import { KEY_ROWS } from "./jamKeys";
import { degreeNames } from "@/lib/audio/stemJam";
import type { HarmoSynth } from "@/lib/audio/jamModules";

type ProgressionName = "pop" | "dark" | "house" | "jazz" | "epic" | "dream";

export function SynthChords({ m, C, bump }: { m: HarmoSynth; C: string; bump: () => void }) {
  const [riser, setRiser] = useState(false);
  const names = degreeNames(m.deck());

  return (
    <section className="flex flex-col gap-2" aria-label="Accords du synthé">
      <h4 className="hw-cap">Accords</h4>
      <JamPads m={m} list={m.pads(names)} color={C} className="grid grid-cols-7 gap-1.5" keys={KEY_ROWS.synth} />
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => { m.loopButton(); bump(); }}
          aria-pressed={m.loopState !== "off"}
          className="hw-btn px-3" style={{ ["--led" as string]: m.loopState === "play" ? undefined : "var(--sk-bad)" }}
        >
          {m.loopState === "off" ? "Boucle d'accords" : m.loopState === "armed" ? "Prêt · Mesure suivante" : m.loopState === "rec" ? "Enregistre" : "Boucle · Arrêter"}
        </button>
        <span className="flex gap-1">
          {m.loop.map((deg, b) => (
            <span
              key={b}
              className="flex h-6 w-9 items-center justify-center rounded font-mono text-[10px] font-bold"
              style={{
                background: m.loopBar() === b
                  ? "color-mix(in srgb, var(--sk-led) 25%, var(--sk-front))"
                  : "var(--sk-lane)",
                color: deg >= 0 ? "var(--sk-ink)" : "var(--sk-soft)"
              }}
            >
              {deg >= 0 ? names[deg] : "·"}
            </span>
          ))}
        </span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <p className="hw-cap w-full">Progressions</p>
        {(["pop", "dark", "house", "jazz", "epic", "dream"] as ProgressionName[]).map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => { m.loadProgression(id); bump(); }}
            className="hw-btn px-2.5"
           
          >
            {["Pop","Sombre","House","Jazz","Épique","Rêve"][["pop","dark","house","jazz","epic","dream"].indexOf(id)]}
          </button>
        ))}
        <button type="button" disabled={!m.chordView()} onClick={() => { m.captureSong(); bump(); }} className="hw-btn px-2.5" title="Recopie les accords des 4 prochaines mesures du morceau dans la boucle d'accords, qui les rejoue en boucle">
          Accords du morceau
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className={`hw-btn px-4 ${riser ? "hw-btn-on" : ""}`}
         
          aria-pressed={riser}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            setRiser(true);
            m.playRiser(true);
            bump();
          }}
          onPointerUp={() => setRiser(false)}
          onPointerCancel={() => setRiser(false)}
        >
          Riser
        </button>
        <button
          className="hw-btn px-2.5"
         
          onClick={() => { m.playRiser(false); bump(); }}
        >
          Couper
        </button>
        <JamSeg
          label="Durée du riser"
          value={String(m.riserBars)}
          options={[["2","2 mes."],["4","4 mes."],["8","8 mes."]] as const}
          onChange={(v) => {
            m.set("riserBars", v === "2" ? 2 : v === "8" ? 8 : 4);
            bump();
          }}
        />
      </div>
      <p className="text-[10px] text-soft">
        Les accords de la tonalité du morceau : impossible de jouer faux. Sans accord tenu, le synthé suit les accords du morceau, chaque accord placé au plus près du précédent. 7e et 9e ajoutent de la couleur, Écho une répétition à la croche pointée. Riser monte depuis la mesure suivante et retombe pile sur la mesure choisie. Largeur élargit le synthé en stéréo.
      </p>
    </section>
  );
}
