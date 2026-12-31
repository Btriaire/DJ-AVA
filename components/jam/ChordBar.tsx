"use client";
import { useEffect, useRef, useState } from "react";
import { SHAPES, STYLES, PROGRESSIONS } from "@/lib/vstChords";
import { chordPadsForCamelot, type ChordVoicing } from "@/lib/vstPresets";
import type { VstInstance } from "@/lib/audio/vstCore";
import { useHeldKeys } from "../heldKeys";
import { HwButton } from "../hw/HwButton";
import "./vstFx.css";

export function ChordBar({ v, redo, pc, tell }: { v: VstInstance; redo: () => void; pc: boolean; tell: (s: string) => void }) {
  const [lastProg, setLastProg] = useState<string | null>(null);
  const held = useRef<Set<string>>(new Set());
  useEffect(() => { const s = held.current; return () => { for (const id of s) v.padUp(id); s.clear(); }; }, [v]);
  const voicing: ChordVoicing = v.hand.shape === "seventh" ? "seventh" : v.hand.shape === "ninth" ? "ninth" : v.hand.shape === "fifth" ? "power" : v.hand.shape === "octave" ? "octave" : "triad";
  const pads = chordPadsForCamelot(v.camelot(), voicing);
  const label = v.scaleInfo().label;
  const setHand = (p: Parameters<VstInstance["setHand"]>[0]) => { v.setHand(p); redo(); };
  const padDown = (i: number, prefix: string) => { const id = prefix + i; v.padDown(id, pads[i].notes); held.current.add(id); redo(); };
  const padUp = (i: number, prefix: string) => { const id = prefix + i; if (held.current.has(id)) { v.padUp(id); held.current.delete(id); redo(); } };
  useHeldKeys(pc, (e) => {
    if (e.shiftKey) return;
    const m = /^Digit([1-7])$/.exec(e.code);
    if (!m) return;
    const i = +m[1] - 1;
    padDown(i, "d");
    return () => padUp(i, "d");
  });
  return (
    <section className="hw-group vx-chordbar" aria-label="Accords">
      <div className="vx-pick" role="group" aria-label="Une touche joue">
        <em>Une touche joue</em>
        {SHAPES.map(([id, lbl, say]) => <HwButton key={id} label={lbl} title={say} on={v.hand.shape === id} onClick={() => setHand({ shape: id })} />)}
        {v.hand.shape !== "one" && (
          <div className="vx-pick" role="group" aria-label="Manière de jouer">
            <em>Jeu</em>
            {STYLES.map(([id, lbl, say]) => <HwButton key={id} label={lbl} title={say} on={v.hand.style === id} onClick={() => setHand({ style: id })} />)}
          </div>
        )}
        <div className="vx-pick" role="group" aria-label="Aide à la mélodie"><em>Aide</em>
          <HwButton label="Notes justes" title="Une fausse note va sur la note la plus proche de la tonalité : plusieurs touches ensemble sonnent toujours bien" on={v.hand.inKey} onClick={() => setHand({ inKey: !v.hand.inKey })} />
          <HwButton label="Main gauche, main droite" title="Sous le do du milieu les touches jouent des accords, au-dessus une mélodie juste" on={v.hand.split} onClick={() => { const s = !v.hand.split; setHand(s && v.hand.shape === "one" ? { split: s, shape: "triad" } : { split: s }); }} />
        </div>
      </div>
      <div className="vx-chords" role="group" aria-label={`Accords de la tonalité ${label}`}>
        {pads.map((p, i) => (
          <button
            key={p.degree}
            type="button"
            className="hw-pad"
            data-chord={p.degree}
            aria-pressed={p.notes.every(n => v.keys.has(n))}
            aria-label={`Accord ${p.name}`}
            title={`Garde l'accord appuyé, plusieurs à la fois si tu veux. Touche ${i + 1} du clavier de l'ordinateur`}
            onPointerDown={(e) => { if (e.pointerType === "mouse" && e.button !== 0) return; padDown(i, "p"); }}
            onPointerUp={() => padUp(i, "p")}
            onPointerCancel={() => padUp(i, "p")}
            onPointerLeave={() => padUp(i, "p")}
            onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && !e.repeat) { e.preventDefault(); padDown(i, "p"); } }}
            onKeyUp={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); padUp(i, "p"); } }}
            onBlur={() => padUp(i, "p")}
          >
            <b>{p.name}</b><small>{i + 1}</small>
          </button>
        ))}
      </div>
      <div className="vx-pick" role="group" aria-label="Suites d'accords">
        <em>Suites</em>
        {PROGRESSIONS.map((pr) => {
          const chords = pr.degrees.map(d => pads[d]?.name ?? "").join(" · ");
          return <HwButton key={pr.id} label={pr.name} title={chords} on={lastProg === pr.id && v.seqOn} onClick={() => { v.playProgression(pr.degrees); setLastProg(pr.id); tell(`Suite « ${pr.name} » : ${chords}. Une mesure par accord, « Stop » l'arrête.`); redo(); }} />;
        })}
      </div>
    </section>
  );
}
