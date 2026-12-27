"use client";
import { useEffect, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { microStems } from "@/lib/audio/microStems";
import { jamModules } from "@/lib/audio/jamModules";
import { JamHead } from "./JamKit";
import { JamHelp } from "./JamHelp";
import { DrumDeck } from "./DrumDeck";
import { DrumStrips } from "./DrumStrips";
import { MicroAmbiences } from "./MicroAmbiences";


// Micro-stems: the smallest pieces of the song's stems, rebuilt into rhythms and ambiences that every tool can use
export function MicroStemsPanel({ engine }: { engine: DJEngine }) {
  const m = microStems(engine);
  const [, setTick] = useState(0);
  const bump = () => setTick((t) => t + 1);
  useEffect(() => { const id = setInterval(bump, 500); return () => clearInterval(id); }, []);

  const beat = jamModules(engine).beat;
  const status = m.status === "working" ? "Analyse des pistes en cours..." : m.status === "ready" ? "Prêt" : m.status === "empty" ? "Rien d'assez net trouvé dans ce morceau" : "Charge et prépare les stems du morceau";
  const kitOn = beat.kitSound === "song";

  return (
    <section className="hw-panel flex flex-col gap-3 p-3" aria-label="Micro-stems">
      <JamHead title="Micro-stems" tag={`les plus petites pièces du morceau · Deck ${m.side}`}>
        <button type="button" className="hw-btn ml-auto px-1.5" onClick={() => { m.setSide(m.side === "A" ? "B" : "A"); bump(); }} title="Change de platine">Platine {m.side}</button>
      </JamHead>
      <JamHelp>Micro-stems découpe la batterie du morceau en ses coups. Calque du morceau rejoue les vrais coups à leur vraie place, avec le potard Fidélité : à gauche, recale sur la grille ; à droite, le jeu d&apos;origine. Choisis une longueur de 1, 2 ou 4 mesures ; Suivre le morceau prend la mesure en cours. Grooves et Humeurs rejouent un rythme réécrit avec le kit du morceau. Chaque voix dispose de Niveau, Accord, Longueur et Muet. Les effets batterie sont Punch, Compression, Saturation, Filtre, Lo-fi, Pièce, Sub, Swing et Humaniser. Règle un Fill toutes les 4 ou 8 mesures et un Roll à tenir. Les ambiances proposent les boucles des pistes Reste, Voix et Basse, avec les potards Niveau, Reverb, Filtre et Echo.</JamHelp>
      <div role="status" className="text-[11px]" style={{ color: m.status === "ready" ? "oklch(0.85 0.1 150)" : "var(--sk-soft)" }}>{status}</div>

      <DrumDeck m={m} bump={bump} />
      <DrumStrips m={m} bump={bump} />
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={!m.kitReady()} onClick={() => { m.recreateRhythm(); bump(); }} className="hw-go px-3" title="Écrit ce rythme dans le Beat Lab, joué avec les coups du morceau">Envoyer au Beat Lab</button>
        <button type="button" disabled={!m.kitReady()} aria-pressed={kitOn} onClick={() => { if (kitOn) beat.setKitSound(""); else m.useKit(); bump(); }} className={`hw-btn px-3 ${kitOn ? "hw-btn-on" : ""}`} title="Le Beat Lab joue avec les coups du morceau">Kit du morceau</button>
        <button type="button" onClick={() => { m.giveBackBeat(); bump(); }} className="hw-btn px-3" title="Rend au Beat Lab son kit et son motif d'avant">Rendre le Beat Lab</button>
      </div>
      <MicroAmbiences m={m} bump={bump} />
    </section>
  );
}
