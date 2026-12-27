"use client";

import { useEffect, useRef } from "react";
import type { Deck } from "../lib/audio/Deck";
import { orbitPosition, type Orbit } from "@/lib/audio/spatial8d";
import { HwKnob as Knob } from "./hw/HwKnob";

export function Stem8DSection({ deck, i, color, rerender }: { deck: Deck; i: number; color: string; rerender: () => void }) {
  const o = deck.stem8D(i);

  const dotRef = useRef<SVGCircleElement | null>(null);
  const optsRef = useRef(o);
  const turnRef = useRef(0);
  const rafRef = useRef(0);


  useEffect(() => {
    optsRef.current = o;
  }, [o]);

  const on = !!o?.on; // the loop only depends on the switch, the rest is read from optsRef
  useEffect(() => {
    if (!on) return;

    const step = () => {
      const cur = optsRef.current;
      if (!cur) return;
      turnRef.current = deck.stem8DTurn(i);
      const radius = 0.6 + cur.width * 3.4;
      const pos = orbitPosition(cur.orbit, turnRef.current, radius, 0, i + 1);
      const dot = dotRef.current;
      if (dot) {
        dot.setAttribute("cx", String(pos.x));
        dot.setAttribute("cy", String(pos.z));
        const r = 0.35 + 0.1 * Math.sin(turnRef.current);
        dot.setAttribute("r", String(r));
      }
      rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafRef.current);
  }, [on, deck, i]);

  if (!o) return null;

  const radius = 0.6 + o.width * 3.4;
  const maxTurn = o.orbit === "aleatoire" ? 4 : o.orbit === "spirale" ? 2 : 1;
  const pts: string[] = [];
  for (let k = 0; k < 120; k++) {
    const p = orbitPosition(o.orbit, (k / 120) * maxTurn, radius, 0, i + 1);
    pts.push(`${p.x},${p.z}`);
  }

  const orbitBtns: { label: string; value: Orbit }[] = [
    { label: "Cercle", value: "cercle" },
    { label: "Huit", value: "huit" },
    { label: "Spirale", value: "spirale" },
    { label: "Aléatoire", value: "aleatoire" },
  ];

  const speedBtns: { label: string; value: number }[] = [
    { label: "1/8", value: 0.125 },
    { label: "1/4", value: 0.25 },
    { label: "1/2", value: 0.5 },
    { label: "1", value: 1 },
    { label: "2", value: 2 },
  ];

  const dim = !o.on ? "opacity-80" : "";

  return (
    <div className="flex flex-col gap-2 border-t border-white/10 pt-2.5">
      <div className="flex items-center gap-2">
        <span className="hw-cap">8D · son ultra-spatial</span>
        <button
          type="button"
          aria-pressed={o.on}
          onClick={() => { deck.setStem8D(i, { on: !o.on }); rerender(); }}
          className={`hw-btn px-2.5 ${o.on ? "hw-btn-on" : ""}`}
          style={{ ["--led" as string]: color }}
        >
          8D
        </button>
      </div>
      <p className="text-[10px] text-neutral-400">Au casque : le son tourne autour de la tête, calé sur les mesures du morceau</p>

      <svg
        viewBox="-5 -5 10 10"
        width={120}
        height={120}
        role="img"
        aria-label="Trajectoire du son autour de la tête"
      >
        <circle cx={0} cy={0} r={0.9} fill="oklch(0.3 0.01 250)" stroke="oklch(0.6 0.01 250)" strokeWidth={0.08} />
        <polygon points="0,-1.15 -0.18,-0.9 0.18,-0.9" fill="oklch(0.6 0.01 250)" />
        <polyline
          points={pts.join(" ")}
          fill="none"
          stroke={color}
          strokeOpacity={0.45}
          strokeWidth={0.08}
        />
        <circle ref={dotRef} cx={0} cy={-radius} r={0.35} fill={color} />
      </svg>

      <div className="flex flex-col gap-1">
        <span className="text-[10px] text-neutral-400">Préréglages</span>
        <div className="flex flex-wrap gap-1">
          <button
            type="button"
            title="Tour lent et régulier autour de la tête, calé sur deux mesures"
            onClick={() => { deck.setStem8D(i, { orbit: "cercle", turnsPerBar: 0.5, width: 0.6, height: 0.2, room: 0.35, mix: 1, on: true }); rerender(); }}
            className="hw-btn px-2"
           
          >
            Classique
          </button>
          <button
            type="button"
            title="Mouvement en huit, très lent, avec une profondeur marquée"
            onClick={() => { deck.setStem8D(i, { orbit: "huit", turnsPerBar: 0.25, width: 0.5, height: 0.4, room: 0.5, mix: 1, on: true }); rerender(); }}
            className="hw-btn px-2"
           
          >
            Hypnotique
          </button>
          <button
            type="button"
            title="Rotation rapide et étroite autour de la tête"
            onClick={() => { deck.setStem8D(i, { orbit: "cercle", turnsPerBar: 2, width: 0.35, height: 0.1, room: 0.2, mix: 1, on: true }); rerender(); }}
            className="hw-btn px-2"
           
          >
            Tourbillon
          </button>
          <button
            type="button"
            title="Dérive aléatoire large et haute, avec une forte sensation d'espace"
            onClick={() => { deck.setStem8D(i, { orbit: "aleatoire", turnsPerBar: 0.125, width: 0.9, height: 0.8, room: 0.7, mix: 0.85, on: true }); rerender(); }}
            className="hw-btn px-2"
           
          >
            Flottant
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-1">
        {orbitBtns.map((b) => (
          <button
            key={b.value}
            type="button"
            aria-pressed={o.orbit === b.value}
            onClick={() => { deck.setStem8D(i, { orbit: b.value }); rerender(); }}
            className={`hw-btn px-2 ${dim}`}
            style={{ ["--led" as string]: color }}
          >
            {b.label}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-1">
        <span className="text-[10px] text-neutral-400">Tours / mesure</span>
        <div className="flex flex-wrap gap-1">
          {speedBtns.map((b) => (
            <button
              key={b.value}
              type="button"
              aria-pressed={o.turnsPerBar === b.value}
              onClick={() => { deck.setStem8D(i, { turnsPerBar: b.value }); rerender(); }}
              className={`hw-btn px-2 ${dim}`}
              style={{ ["--led" as string]: color }}
            >
              {b.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => { deck.setStem8D(i, { dir: o.dir === 1 ? -1 : 1 }); rerender(); }}
            className={`hw-btn px-2 ${dim}`}
          >
            {o.dir === 1 ? "Sens horaire" : "Sens inverse"}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Knob
          label="Largeur"
          value={o.width}
          min={0}
          max={1}
          defaultValue={0.6}
          color={color}
          size={52}
          format={(v: number) => `${Math.round(v * 100)} %`}
          onChange={(v: number) => { deck.setStem8D(i, { width: v }); rerender(); }}
        />
        <Knob
          label="Hauteur"
          value={o.height}
          min={0}
          max={1}
          defaultValue={0.3}
          color={color}
          size={52}
          format={(v: number) => `${Math.round(v * 100)} %`}
          onChange={(v: number) => { deck.setStem8D(i, { height: v }); rerender(); }}
        />
        <Knob
          label="Dosage"
          value={o.mix}
          min={0}
          max={1}
          defaultValue={1}
          color={color}
          size={52}
          format={(v: number) => `${Math.round(v * 100)} %`}
          onChange={(v: number) => { deck.setStem8D(i, { mix: v }); rerender(); }}
        />
        <Knob
          label="Salle"
          value={o.room}
          min={0}
          max={1}
          defaultValue={0.35}
          color={color}
          size={52}
          format={(v: number) => `${Math.round(v * 100)} %`}
          onChange={(v: number) => { deck.setStem8D(i, { room: v }); rerender(); }}
        />
      </div>

      <div className="flex flex-wrap gap-1">
        <button
          type="button"
          title="Chaque stem tourne autour de la tête en partant d'un angle différent"
          onClick={() => {
            deck.setAll8D(true, {
              orbit: o.orbit,
              turnsPerBar: o.turnsPerBar,
              width: o.width,
              height: o.height,
              mix: o.mix,
              dir: o.dir,
              room: o.room,
            });
            rerender();
          }}
          className="hw-btn px-2"
         
        >
          Tous les stems en 8D
        </button>
        <button
          type="button"
          onClick={() => { deck.setAll8D(false); rerender(); }}
          className="hw-btn px-2"
         
        >
          Couper le 8D partout
        </button>
      </div>
    </div>
  );
}