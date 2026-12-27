"use client";
import { useEffect, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { mashup, type Side } from "@/lib/audio/mashup";
import { JamHead } from "./JamKit";
import { JamHelp } from "./JamHelp";

export function MashupPanel({ engine }: { engine: DJEngine }) {
  const m = mashup(engine);
  const [, setTick] = useState(0);
  const bump = () => setTick((t) => t + 1);

  useEffect(() => {
    const interval = setInterval(bump, 500);
    return () => clearInterval(interval);
  }, [m]);

  const deckLine = (d: typeof engine.deckA, label: string) =>
    `${label} : ${d.name || "vide"}${d.bpm > 0 ? ` · ${d.bpm.toFixed(0)} BPM` : ""}${d.key ? ` · ${d.key.name} (${d.key.camelot})` : ""}`;

  const sideCard = (side: Side) => {
    const c = m.compat(side);
    const why = m.ready(side);
    const other = side === "A" ? "B" : "A";

    return (
      <div key={side} className="flex flex-col gap-1.5 rounded-lg p-3" style={{ border: "1px solid var(--sk-line)", background: "var(--sk-front)" }}>
        <button
          className={`hw-btn px-2.5 ${m.voiceOf === side ? "hw-btn-on" : ""}`}
         
          type="button"
          aria-pressed={m.voiceOf === side}
          disabled={why !== null && m.voiceOf !== side}
          onClick={() => {
            if (m.voiceOf === side) {
              m.stop();
            } else {
              void m.start(side);
            }
            bump();
          }}
        >
          Voix de {side} sur {other}
        </button>
        <div className="text-[10px] text-soft">
          {why ?? `Tempo ${c.tempoPct >= 0 ? "+" : ""}${c.tempoPct.toFixed(1)} % · voix ${c.shift > 0 ? "+" : ""}${c.shift} demi-ton${Math.abs(c.shift) > 1 ? "s" : ""}${c.compat ? ` · ${c.compat.label}` : ""}`}
        </div>
        {c.warnings.map((w) => (
          <div key={w} className="text-[10px]" style={{ color: "oklch(0.85 0.12 70)" }}>
            {w}
          </div>
        ))}
      </div>
    );
  };

  return (
    <section className="hw-panel flex flex-col gap-3 p-3" aria-label="Mashup">
      <JamHead title="Mashup" tag="la voix d'une platine sur l'instrumental de l'autre">
        <button className="hw-btn ml-auto px-1.5" type="button" onClick={() => { m.reset(); bump(); }}>RAZ</button>
      </JamHead>
      <JamHelp>Charge un morceau sur chaque platine, lance les deux, puis choisis quelle voix passe sur quel instrumental. Le tempo de la platine voix se cale sur l&apos;autre, la voix est transposée dans la tonalité de l&apos;instrumental, ses autres pistes se coupent, la voix de l&apos;autre morceau aussi, et le crossfader passe au centre. Recaler remet la voix sur la mesure si elle a glissé. Les deux morceaux doivent avoir leurs stems : ils sont séparés à la demande.</JamHelp>
      <div className="text-[10px] text-soft">{deckLine(engine.deckA, "A")}</div>
      <div className="text-[10px] text-soft">{deckLine(engine.deckB, "B")}</div>
      <div className="grid gap-3 @3xl:grid-cols-2">{sideCard("A")}{sideCard("B")}</div>
      {m.voiceOf !== null && (
        <div className="flex flex-wrap items-center gap-2">
          <button className="hw-go px-2.5" type="button" onClick={() => { m.realign(); bump(); }}>Recaler</button>
          <button className="hw-go px-2.5" type="button" onClick={() => { m.stop(); bump(); }}>Arrêt</button>
          <span className="text-[12px] text-ink">Voix</span>
          <button className="hw-go px-2.5" type="button" onClick={() => { m.setShift(m.shift - 1); bump(); }}>−1</button>
          <span className="text-[12px] text-ink">{m.shift > 0 ? "+" : ""}{m.shift} dt</span>
          <button className="hw-go px-2.5" type="button" onClick={() => { m.setShift(m.shift + 1); bump(); }}>+1</button>
        </div>
      )}
      <div role="status" className="text-[10px] text-soft">{m.info()}</div>
    </section>
  );
}
