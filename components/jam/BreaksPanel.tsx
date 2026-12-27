"use client";
import { useEffect, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { BREAK_KNOBS, FILLS, breaks, type BreakKnob } from "@/lib/audio/breaks";
import { DRUM_KITS } from "@/lib/audio/DrumMachine";
import { LANES, STYLES, breakOf, chopped, ofStyle } from "@/lib/breakPatterns";
import { HwDial, HwFrame, HwGroup, HwTop } from "../hw/HwFrame";
import { HwButton } from "../hw/HwButton";
import { hold } from "./hold";
import "./duo.css";
import "./techno.css";

const pct = (v: number) => `${Math.round(v * 100)} %`;

export function BreaksPanel({ engine }: { engine: DJEngine }) {
  const m = breaks(engine);
  const [, setN] = useState(0), bump = () => setN((n) => n + 1), [style, setStyle] = useState(() => breakOf(m.id).style);
  useEffect(() => { const id = setInterval(() => setN((n) => n + 1), 60); return () => clearInterval(id); }, []);
  const now = m.now(), b = breakOf(m.id), song = m.songKit, set = (o: Parameters<typeof m.put>[0]) => { m.put(o); bump(); };
  return (
    <HwFrame label="Breaks">
      <HwTop title="Breaks">
        <HwButton label={m.on ? "Arrêter" : "Lancer"} on={m.on} onClick={() => { if (m.on) m.stop(); else m.start(); bump(); }} />
        <span className="text-[12px] text-ink">Batteries jungle, drum and bass et hardcore, calées sur le morceau</span>
      </HwTop>
      <div className="bk-grid" role="img" aria-label={`Motif ${b.name}`}>
        {LANES.map(([lane, name]) => (
          <div key={lane} className="bk-row" data-off={m.mutes[lane] ? "" : undefined}><b>{name}</b>{Array.from({ length: 32 }, (_, i) => <i key={i} className="hw-step" data-c={b.rows[lane][chopped(m.cut, i)]} data-now={now === i ? "" : undefined} data-beat={i % 4 === 0 ? "" : undefined} />)}</div>
        ))}
      </div>
      <HwGroup title="Style">{STYLES.filter(([s]) => s !== "fill").map(([s, name]) => <HwButton key={s} label={name} on={style === s} onClick={() => { setStyle(s); set({ id: ofStyle(s)[0].id }); }} />)}</HwGroup>
      <HwGroup title="Break">{ofStyle(style).map((x) => <HwButton key={x.id} label={x.name} on={m.id === x.id} onClick={() => set({ id: x.id })} />)}<HwButton label="Enchaîner tout" title="Passe au break suivant du style toutes les deux mesures" on={m.chain} onClick={() => set({ chain: !m.chain })} /></HwGroup>
      <div className="tk-pads duo">
        <button type="button" className="hw-pad" {...hold((on) => set({ roll: on }), m.roll)}><strong>Roulement</strong><span>Tant que tu appuies</span></button>
        <button type="button" className="hw-pad" {...hold((on) => set({ fillNow: on }), m.fillNow)}><strong>Fill</strong><span>Tant que tu appuies</span></button>
        <button type="button" className="hw-pad" onClick={() => { m.hack(); bump(); }}><strong>Hacher</strong><span>Mélange les tranches, comme un sampler</span></button>
        <button type="button" className="hw-pad" disabled={!m.cut} onClick={() => set({ cut: null })}><strong>Remettre droit</strong><span>Le break d&apos;origine</span></button>
      </div>
      <div className="grid gap-2.5 md:grid-cols-2">
        <HwGroup title="Le son">{(Object.keys(BREAK_KNOBS) as BreakKnob[]).map((k) => <HwDial key={k} label={BREAK_KNOBS[k][0]} size={50} value={m.knobs[k]} def={BREAK_KNOBS[k][1]} fmt={k === "pitch" ? (v) => `${((v * 2 - 1) * 12).toFixed(0)} dt` : pct} onChange={(v) => { m.turn(k, v); bump(); }} />)}</HwGroup>
        <HwGroup title="Kit" note={song ? undefined : "Le kit du morceau arrive quand ses stems sont prêts."}><HwButton label="Du morceau" on={m.kit === "song"} disabled={!song} onClick={() => set({ kit: "song" })} />{DRUM_KITS.map((k) => <HwButton key={k.id} label={k.label} on={m.kit === k.id} onClick={() => set({ kit: k.id })} />)}</HwGroup>
        <HwGroup title="Pièces">{LANES.map(([l, name]) => <HwButton key={l} label={name} on={!m.mutes[l]} onClick={() => set({ mutes: { ...m.mutes, [l]: !m.mutes[l] } })} />)}</HwGroup>
        <HwGroup title="Fill automatique">{FILLS.map(([v, name]) => <HwButton key={v} label={name} on={m.fillEvery === v} onClick={() => set({ fillEvery: v })} />)}</HwGroup>
      </div>
      <HwGroup title="Avec le morceau" note={m.replace && !m.hides ? "Pour remplacer la batterie du morceau, prépare et active ses stems." : undefined}>
        <HwButton label="Remplacer sa batterie" on={m.replace} onClick={() => set({ replace: !m.replace })} />
        <HwButton label="Vitesse double" title="Pour poser de la jungle sur un morceau lent (80 à 90 BPM)" on={m.double} onClick={() => set({ double: !m.double })} />
      </HwGroup>
    </HwFrame>
  );
}
