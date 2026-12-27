"use client";
import { useEffect, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { SOLO_STEMS, stemSolo } from "@/lib/audio/stemSolo";
import { JamHead } from "./JamKit";
import { JamHelp } from "./JamHelp";
import { HwKnob as Knob } from "../hw/HwKnob";

export function SoloPanel({ engine }: { engine: DJEngine }) {
  const m = stemSolo(engine);
  const [, setTick] = useState(0);
  const bump = () => setTick((t) => t + 1);

  useEffect(() => {
    const interval = setInterval(() => {
      bump();
    }, 300);
    return () => clearInterval(interval);
  }, [m]);

  return (
    <section className="hw-panel flex flex-col gap-3 p-3" aria-label="Solos">
      <JamHead title="Solos" tag={`une piste seule, ou tout sauf elle · Deck ${m.deck() === engine.deckA ? "A" : "B"}`}>
        <button className="hw-btn ml-auto px-1.5" type="button" onClick={() => { m.reset(); bump(); }}>RAZ</button>
      </JamHead>
      <JamHelp>Un clic sur une piste la laisse seule : les autres s&apos;effacent en quelques mesures et une réverbération monte sur elle. « Tout sauf » fait l&apos;inverse, pour faire chanter la salle sans la voix. Tout revient d&apos;un coup sur le prochain temps fort, seul ou avec Retour. « Prochain refrain » attend le refrain repéré dans les paroles minutées : la voix part juste avant et revient à sa fin.</JamHelp>
      <div className="hw-cap">Seule</div>
      <div role="group" aria-label="Piste seule" className="flex flex-wrap gap-1">
        {SOLO_STEMS.map((s) => (
          <button
            key={s.id}
            className={`hw-btn px-2.5 ${m.solo === s.id && !m.invert ? "hw-btn-on" : ""}`}
           
            aria-pressed={m.solo === s.id && !m.invert}
            type="button"
            onClick={() => { if (m.solo === s.id && !m.invert) m.back(); else m.start(s.id, false); bump(); }}
          >
            {s.label}
          </button>
        ))}
      </div>
      <div className="hw-cap">Tout sauf</div>
      <div role="group" aria-label="Tout sauf" className="flex flex-wrap gap-1">
        {SOLO_STEMS.map((s) => (
          <button
            key={s.id}
            className={`hw-btn px-2.5 ${m.solo === s.id && m.invert ? "hw-btn-on" : ""}`}
           
            aria-pressed={m.solo === s.id && m.invert}
            type="button"
            onClick={() => { if (m.solo === s.id && m.invert) m.back(); else m.start(s.id, true); bump(); }}
          >
            {s.label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <div role="group" aria-label="Durée du fondu" className="flex gap-1">
          {[2, 4, 8].map((n) => (
            <button
              key={n}
              className={`hw-btn px-2.5 ${m.bars === n ? "hw-btn-on" : ""}`}
             
              aria-pressed={m.bars === n}
              type="button"
              onClick={() => { m.set("bars", n); bump(); }}
            >
              {n} mes.
            </button>
          ))}
        </div>
        <Knob label="Réverb" value={m.wash} min={0} max={1} defaultValue={0.6} onChange={(v) => { m.set("wash", v); bump(); }} size={46} format={(v: number) => `${Math.round(v * 100)} %`} />
        <button
          className={`hw-btn px-2.5 ${m.autoBack ? "hw-btn-on" : ""}`}
         
          aria-pressed={m.autoBack}
          type="button"
          onClick={() => { m.set("autoBack", !m.autoBack); bump(); }}
        >
          Retour auto
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          className={`hw-btn px-2.5 ${m.running() ? "hw-btn-on" : ""}`}
          aria-pressed={!!(m.running())}
          type="button"
          disabled={!m.running()}
          onClick={() => { m.back(); bump(); }}
        >
          Retour
        </button>
        <button
          className={`hw-btn px-2.5 ${m.waiting ? "hw-btn-on" : ""}`}
         
          aria-pressed={m.waiting}
          type="button"
          onClick={() => { m.arm(!m.waiting); bump(); }}
        >
          Prochain refrain
        </button>
      </div>
      <div role="status" className="text-[10px] text-soft">{m.info()}</div>
    </section>
  );
}
