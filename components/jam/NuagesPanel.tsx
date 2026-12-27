"use client";
import { useEffect, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { GESTES, NUAGE_KNOBS, PITCHES, RATES, SKIES, nuages, type Geste, type NuageKnob } from "@/lib/audio/nuages";
import { FEEDS, feedNode } from "@/lib/audio/mutable";
import { HwDial, HwFrame, HwGroup, HwTop } from "../hw/HwFrame";
import { HwButton } from "../hw/HwButton";
import { Field } from "./Field";
import { hold } from "./hold";
import "./duo.css";
import "./techno.css";
import "./mutable.css";

const pct = (v: number) => `${Math.round(v * 100)} %`;
const FMT: Partial<Record<NuageKnob, (v: number) => string>> = { position: (v) => `${(v * 5).toFixed(1)} s`, size: (v) => `${Math.round(20 * Math.pow(30, v))} ms` };
const GRAIN: NuageKnob[] = ["position", "size", "density", "texture", "jitter", "spread"], OUT: NuageKnob[] = ["feedback", "reverb", "fade", "volume"];

export function NuagesPanel({ engine }: { engine: DJEngine }) {
  const m = nuages(engine);
  const [, setN] = useState(0), bump = () => setN((n) => n + 1);
  useEffect(() => { const id = setInterval(() => setN((n) => n + 1), 60); return () => clearInterval(id); }, []);
  const put = (o: Parameters<typeof m.put>[0]) => { m.put(o); bump(); };
  const dial = (k: NuageKnob) => <HwDial key={k} label={NUAGE_KNOBS[k][0]} size={52} value={m.knobs[k]} def={NUAGE_KNOBS[k][1]} fmt={FMT[k] ?? pct} onChange={(v) => { m.turn(k, v); bump(); }} />;
  const draw = (c: CanvasRenderingContext2D, w: number, h: number) => {
    const v = m.view, mid = h / 2, x = (1 - m.knobs.position) * w;
    c.fillStyle = m.freeze ? "oklch(0.75 0.08 230)" : "oklch(0.5 0.07 220)";
    v?.peaks.forEach((p, i) => { const a = Math.max(1, Math.min(1, p) * mid * 0.9), s = w / v.peaks.length; c.fillRect(w - (i + 1) * s, mid - a, Math.max(1, s - 1), a * 2); });
    c.strokeStyle = "oklch(0.98 0 0)"; c.lineWidth = 2; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke();
    const y = (1 - m.knobs.size) * h; c.beginPath(); c.arc(x, y, 9, 0, 7); c.stroke();
    for (const [at, pan, e] of v?.grains ?? []) { c.fillStyle = `oklch(0.93 0.13 ${200 + pan * 130} / ${0.25 + e * 0.7})`; c.beginPath(); c.arc((1 - at) * w, (0.1 + pan * 0.8) * h, 3 + m.knobs.size * 13 * e, 0, 7); c.fill(); }
  };
  return (
    <HwFrame label="Nuages">
      <HwTop title="Nuages">
        <HwButton label={m.on ? "Arrêter" : "Lancer"} on={m.on} onClick={() => { if (m.on) m.stop(); else void m.start(); bump(); }} />
        <span className="text-[12px] text-ink">Les cinq dernières secondes du morceau, rejouées en pluie de grains</span>
      </HwTop>
      {m.message && <p className="mu-say" role="alert">{m.message}</p>}
      <div className="mu-cards" role="group" aria-label="Ciels">{SKIES.map((s) => <button key={s.id} type="button" className="hw-pad" aria-pressed={m.sky === s.id} onClick={() => { m.load(s.id); void m.start(); bump(); }}><strong>{s.name}</strong><span>{s.what}</span></button>)}</div>
      <Field label={`Mémoire du morceau : ${FMT.position!(m.knobs.position)} en arrière, grains de ${FMT.size!(m.knobs.size)}. Flèches pour déplacer.`} x={1 - m.knobs.position} y={m.knobs.size} draw={draw} onMove={(x, y) => { m.turn("position", 1 - x); m.turn("size", y); bump(); }} />
      <div className="mu-ends"><span>Il y a 5 s</span><span>Glisse : où prendre le son, et la taille des grains</span><span>Maintenant</span></div>
      <div className="tk-pads" role="group" aria-label="Gestes">
        <button type="button" className="hw-pad" aria-pressed={m.freeze} onClick={() => { if (!m.on) void m.start(); put({ freeze: !m.freeze }); }}><strong>{m.freeze ? "Figé" : "Figer"}</strong><span>{m.freeze ? "Le morceau peut changer, le nuage reste" : "Garde ces cinq secondes"}</span></button>
        {(Object.keys(GESTES) as Geste[]).map((g) => <button key={g} type="button" className="hw-pad" data-hot={g === "noyer" ? "" : undefined} {...hold((on) => { m.hold(g, on); bump(); }, !!m.held[g])}><strong>{GESTES[g][0]}</strong><span>{GESTES[g][1]}</span></button>)}
      </div>
      <div className="grid gap-2.5 md:grid-cols-2">
        <HwGroup title="Quoi">{FEEDS.map(([id, name]) => <HwButton key={id} label={name} on={m.source === id} disabled={!feedNode(engine, id)} title={feedNode(engine, id) ? undefined : "Il faut les stems du morceau"} onClick={() => put({ source: id })} />)}</HwGroup>
        <HwGroup title="Rythme">{RATES.map(([name, v]) => <HwButton key={name} label={name} on={m.rate === v} onClick={() => put({ rate: v })} />)}</HwGroup>
        <HwGroup title="Hauteur" note="En demi-tons : quarte, quinte et octaves restent justes.">{PITCHES.map((p) => <HwButton key={p} label={p > 0 ? `+${p}` : String(p)} on={m.pitch === p} onClick={() => put({ pitch: p })} />)}</HwGroup>
        <HwGroup title="Sortie">{OUT.map(dial)}</HwGroup>
      </div>
      <HwGroup title="Les grains">{GRAIN.map(dial)}</HwGroup>
    </HwFrame>
  );
}
