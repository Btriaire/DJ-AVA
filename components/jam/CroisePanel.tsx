"use client";
import { useEffect, useRef, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { ALGOS, CROSS_KNOBS, GATES, PAIRS, croise, type CrossKnob } from "@/lib/audio/croise";
import { SIDES } from "@/lib/audio/mutable";
import { HwDial, HwFrame, HwGroup, HwTop } from "../hw/HwFrame";
import { HwButton } from "../hw/HwButton";
import { Field } from "./Field";
import "./duo.css";
import "./techno.css";
import "./mutable.css";

const pct = (v: number) => `${Math.round(v * 100)} %`;

export function CroisePanel({ engine }: { engine: DJEngine }) {
  const m = croise(engine);
  const [, setN] = useState(0), bump = () => setN((n) => n + 1);
  useEffect(() => { const id = setInterval(() => setN((n) => n + 1), 60); return () => clearInterval(id); }, []);
  const wave = useRef(new Float32Array(1024));
  const put = (o: Parameters<typeof m.put>[0]) => { m.put(o); bump(); };
  const near = Math.round(m.algo), why = m.on ? m.why() : "";
  const draw = (c: CanvasRenderingContext2D, w: number, h: number) => {
    const s = w / ALGOS.length;
    ALGOS.forEach(([name], i) => { c.fillStyle = i === near ? "oklch(0.33 0.09 205)" : i % 2 ? "oklch(0.19 0.03 205)" : "oklch(0.22 0.035 205)"; c.fillRect(i * s, 0, s - 1, h); c.fillStyle = "oklch(0.97 0.02 205)"; c.font = "700 13px Helvetica Neue, Arial, sans-serif"; c.textAlign = "center"; c.fillText(name, (i + 0.5) * s, h - 10, s - 6); });
    if (m.scope) { m.scope.getFloatTimeDomainData(wave.current); c.strokeStyle = "oklch(0.88 0.13 205)"; c.lineWidth = 1.5; c.beginPath(); for (let i = 0; i < 512; i++) c.lineTo((i / 511) * w, h / 2 - wave.current[i] * h * 0.45); c.stroke(); }
    c.fillStyle = "oklch(0.98 0 0)"; c.strokeStyle = "oklch(0.15 0.03 205)"; c.lineWidth = 3; c.beginPath(); c.arc((m.algo + 0.5) * s, (1 - m.knobs.timbre) * h, 9, 0, 7); c.fill(); c.stroke();
  };
  return (
    <HwFrame label="Croisement">
      <HwTop title="Croisement">
        <HwButton label={m.on ? "Arrêter" : "Lancer"} on={m.on} onClick={() => { if (m.on) m.stop(); else void m.start(); bump(); }} />
        <span className="text-[12px] text-ink">{ALGOS[near][0]} : {ALGOS[near][1].toLowerCase()}</span>
      </HwTop>
      {(m.message || why) && <p className="mu-say" role="alert">{m.message || why}</p>}
      <div className="mu-cards" role="group" aria-label="Quels sons croiser">{PAIRS.map((p) => { const ok = m.has(p.a) && m.has(p.b); return <button key={p.name} type="button" className="hw-pad" disabled={!ok} aria-pressed={m.a === p.a && m.b === p.b} onClick={() => { put({ a: p.a, b: p.b }); void m.start(); }}><strong>{p.name}</strong><span>{ok ? (p.a === "A" ? "Les deux morceaux en même temps" : "Un seul morceau suffit") : "Il faut les stems du morceau"}</span></button>; })}</div>
      <Field label={`${ALGOS[near][0]}, timbre ${pct(m.knobs.timbre)}. Flèches pour déplacer.`} x={(m.algo + 0.5) / 6} y={m.knobs.timbre} height={190} draw={draw} onMove={(x, y) => { m.turn("timbre", y); put({ algo: Math.max(0, Math.min(5, x * 6 - 0.5)) }); }} />
      <div className="grid gap-2.5 md:grid-cols-2">
        <HwGroup title="Quand" note="Entre deux passages, les decks reviennent.">{GATES.map(([name], i) => <HwButton key={name} label={name} on={m.gate === i} onClick={() => put({ gate: i })} />)}</HwGroup>
        <HwGroup title="Réglages">{(Object.keys(CROSS_KNOBS) as CrossKnob[]).map((k) => <HwDial key={k} label={CROSS_KNOBS[k][0]} size={52} value={m.knobs[k]} def={CROSS_KNOBS[k][1]} fmt={pct} onChange={(v) => { m.turn(k, v); bump(); }} />)}</HwGroup>
        <HwGroup title="Premier son">{SIDES.map(([id, name]) => <HwButton key={id} label={name} on={m.a === id} disabled={!m.has(id)} onClick={() => put({ a: id })} />)}</HwGroup>
        <HwGroup title="Second son">{SIDES.map(([id, name]) => <HwButton key={id} label={name} on={m.b === id} disabled={!m.has(id)} onClick={() => put({ b: id })} />)}</HwGroup>
      </div>
    </HwFrame>
  );
}
