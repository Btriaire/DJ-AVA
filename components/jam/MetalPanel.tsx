"use client";
import { useEffect, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { METAL_KNOBS, metal, type MetalKnob } from "@/lib/audio/metal";
import { DEGREES, MATERIALS, SCENES, spread } from "@/lib/metalMath";
import { mod } from "@/lib/acidMath";
import { HwDial, HwFrame, HwGroup, HwTop } from "../hw/HwFrame";
import { HwButton } from "../hw/HwButton";
import "./duo.css";
import "./techno.css";

const pct = (v: number) => `${Math.round(v * 100)} %`;

export function MetalPanel({ engine }: { engine: DJEngine }) {
  const m = metal(engine);
  const [, setN] = useState(0), bump = () => setN((n) => n + 1);
  useEffect(() => { const id = setInterval(() => setN((n) => n + 1), 60); return () => clearInterval(id); }, []);
  const now = m.steps.now();
  return (
    <HwFrame label="Percussions d'usine">
      <HwTop title="Percussions d'usine">
        <HwButton label={m.on ? "Arrêter" : "Lancer"} on={m.on} onClick={() => { if (m.on) m.stop(); else m.start(); bump(); }} />
        <span className="text-[12px] text-ink">Quatre objets frappés, chacun sur sa propre boucle, accordés au morceau</span>
      </HwTop>
      <div className="duo flex flex-wrap items-center gap-2">
        <button type="button" className="hw-go duo-go" onClick={() => { m.random(); bump(); }}><strong>Autre machine</strong><span>Quatre objets et quatre rythmes au hasard</span></button>
        {SCENES.map((s) => <HwButton key={s.id} label={s.name} on={m.scene === s.id} onClick={() => { m.load(s.id); bump(); }} />)}
      </div>
      <div className="grid gap-2.5 xl:grid-cols-2">
        {m.parts.map((p, i) => {
          const at = now < 0 ? -1 : mod(now, p.len), edit = (o: Partial<typeof p>) => { m.edit(i, o); bump(); };
          return (
            <HwGroup key={i} title={`Objet ${i + 1}`}>
              <div className="mt-steps" role="img" aria-label={`${p.hits} coups sur ${p.len} pas`} data-off={p.mute ? "" : undefined}>{Array.from({ length: p.len }, (_, k) => <i key={k} className="hw-step" data-on={spread(k, p.hits, p.len, p.rot) ? "" : undefined} data-now={at === k ? "" : undefined} />)}</div>
              <span className="flex w-full flex-wrap gap-1"><HwButton label="Écouter" onClick={() => m.tap(i)} />{MATERIALS.map((x) => <HwButton key={x.id} label={x.name} on={p.mat === x.id} onClick={() => edit({ mat: x.id })} />)}<HwButton label="Muet" on={p.mute} onClick={() => edit({ mute: !p.mute })} /></span>
              <HwDial label="Coups" size={44} min={0} max={p.len} detents={p.len + 1} value={p.hits} def={3} fmt={(v) => String(Math.round(v))} onChange={(v) => edit({ hits: Math.round(v) })} />
              <HwDial label="Longueur" size={44} min={3} max={32} detents={30} value={p.len} def={16} fmt={(v) => `${Math.round(v)} pas`} onChange={(v) => edit({ len: Math.round(v) })} />
              <HwDial label="Décalage" size={44} min={0} max={p.len - 1} detents={p.len} value={p.rot} def={0} fmt={(v) => String(Math.round(v))} onChange={(v) => edit({ rot: Math.round(v) })} />
              <HwDial label="Note" size={44} min={0} max={DEGREES.length - 1} detents={DEGREES.length} value={p.note} def={0} fmt={(v) => `+${DEGREES[Math.round(v)]} dt`} onChange={(v) => edit({ note: Math.round(v) })} />
              <HwDial label="Durée" size={44} min={0} max={1} value={Math.log(p.decay / 0.05) / Math.log(50)} def={0.45} fmt={(v) => `${Math.round(0.05 * Math.pow(50, v) * 1000)} ms`} onChange={(v) => edit({ decay: 0.05 * Math.pow(50, v) })} />
              <HwDial label="Étouffé" size={44} value={p.damp} def={0.2} fmt={pct} onChange={(v) => edit({ damp: v })} />
              <HwDial label="Volume" size={44} value={p.vol} def={0.7} fmt={pct} onChange={(v) => edit({ vol: v })} />
            </HwGroup>
          );
        })}
      </div>
      <HwGroup title="La salle" note="Vie : des coups manqués, des coups en plus, jamais deux mesures pareilles.">{(Object.keys(METAL_KNOBS) as MetalKnob[]).map((k) => <HwDial key={k} label={METAL_KNOBS[k][0]} size={52} value={m.knobs[k]} def={METAL_KNOBS[k][1]} fmt={pct} onChange={(v) => { m.turn(k, v); bump(); }} />)}</HwGroup>
    </HwFrame>
  );
}
