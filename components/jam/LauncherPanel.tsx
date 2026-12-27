"use client";
import { useEffect, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { launcher } from "@/lib/audio/launcher";
import { LAUNCH_LABEL, SOLO_LABEL, type LaunchKind } from "@/lib/launchables";
import { JamHead } from "./JamKit";
import { JamHelp } from "./JamHelp";
import { SamplePadButton } from "./SamplePadButton";

const C = "var(--sk-led)";
const KINDS: LaunchKind[] = ["impact", "riser", "fill", "phrase", "solo"];
const HINT: Record<LaunchKind, string> = {
  impact: "La première mesure d'un drop : un coup net, lancé sur la mesure",
  riser: "Les mesures qui montent vers un drop, sans la basse",
  fill: "Un fill de batterie du morceau, lancé sur le temps",
  phrase: "Une phrase de voix entière, coupée entre deux mots, lancée sur le temps",
  solo: "Un passage où une piste est seule ou manque",
};

// What the song offers to launch, found at preparation: impacts, risers, fills, whole phrases, solo moments. They start on the next beat or bar, cut from the stems.
export function LauncherPanel({ engine }: { engine: DJEngine }) {
  const m = launcher(engine);
  const [, setTick] = useState(0);
  const bump = () => setTick((t) => t + 1);
  useEffect(() => { const id = setInterval(bump, 400); return () => clearInterval(id); }, []);
  const status = m.status === "working" ? "Lecture des stems en cours..." : m.status === "ready" ? `${m.clips.length} éléments prêts à lancer` : m.status === "empty" ? "Rien d'assez net à lancer dans ce morceau" : "Charge et prépare les stems du morceau";

  return (
    <section className="hw-panel flex flex-col gap-3 p-3" aria-label="Lanceur">
      <JamHead title="Lanceur" tag={`les éléments préparés du morceau, à lancer sur le temps · Deck ${m.side}`}>
        <button type="button" className="hw-btn ml-auto px-1.5" onClick={() => { m.setSide(m.side === "A" ? "B" : "A"); bump(); }} title="Change de platine">Platine {m.side}</button>
      </JamHead>
      <JamHelp>À la préparation (Prépa Remix), le morceau est lu en profondeur : les impacts (la première mesure d&apos;un drop), les montées qui y mènent, les fills de batterie, les phrases de voix entières (coupées entre deux mots) et les passages où une piste est seule ou manque. Chaque élément se lance sur le prochain temps ou la prochaine mesure, coupé dans les stems du morceau. Remplace : l&apos;élément prend la place de ses propres pistes (elles baissent le temps qu&apos;il joue, pas de doublon). Solo : tout le reste baisse. Dans le Remix, le bouton Lancer sous une colonne lance la scène à la prochaine mesure et le bouton File d&apos;attente la met après la scène qui joue.</JamHelp>
      <div role="status" className="text-[11px]" style={{ color: m.status === "ready" ? "oklch(0.85 0.1 150)" : "var(--sk-soft)" }}>{status}</div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="hw-cap w-[56px]">Mode</span>
        {([["replace", "Remplace", "L'élément prend la place de ses propres pistes"], ["solo", "Solo", "Tout le reste baisse pendant l'élément"]] as const).map(([id, label, hint]) => (
          <button key={id} type="button" aria-pressed={m.mode === id} onClick={() => { m.setMode(id); bump(); }} className={`hw-btn px-2.5 ${m.mode === id ? "hw-btn-on" : ""}`} title={hint}>{label}</button>
        ))}
        <label className="ml-2 flex items-center gap-1 text-[10px] text-soft">Niveau
          <input type="range" min={0} max={1} step={0.01} defaultValue={m.level} onChange={(e) => m.setLevel(Number(e.target.value))} aria-label="Niveau des éléments lancés" className="w-24" />
        </label>
        <button type="button" onClick={() => { m.stopAll(); bump(); }} className="hw-btn px-2.5">Tout arrêter</button>
      </div>
      {KINDS.map((k) => {
        const list = m.byKind(k);
        if (list.length === 0) return null;
        return (
          <div key={k} className="flex flex-col gap-1.5 rounded-md p-2" style={{ background: "var(--sk-well)", border: "1px solid var(--sk-rim)" }}>
            <div className="flex items-center gap-2">
              <span className="hw-cap">{LAUNCH_LABEL[k]}</span>
              <span className="text-[10px] text-soft">{HINT[k]}</span>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {list.map((c) => {
                const on = m.isPlaying(c.id);
                return (
                  <div key={c.id} style={{ opacity: 0.6 + 0.4 * c.score }}>
                    <SamplePadButton
                      label={c.solo ? SOLO_LABEL[c.solo] + c.label.slice(c.label.indexOf(" ·")) : c.label}
                      info={c.beats === 4 ? "prochaine mesure" : "prochain temps"}
                      kind="shot"
                      color={C}
                      on={on}
                      onPress={(down: boolean) => { if (!down) return; if (on) m.stop(c.id); else m.launch(c.id); bump(); }}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </section>
  );
}
