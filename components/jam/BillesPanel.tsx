"use client";
import { useEffect, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { DIVISIONS, TRACE, billes } from "@/lib/audio/billes";
import { FEEDS, feedNode } from "@/lib/audio/mutable";
import { BILLES_KNOBS, BODY_KNOBS, MATTERS, TUNINGS, dejavuText, type BillesKnob, type BodyKnob } from "@/lib/billesMath";
import { HwDial, HwFrame, HwGroup, HwTop } from "../hw/HwFrame";
import { HwButton } from "../hw/HwButton";
import { Field } from "./Field";
import "./duo.css";
import "./techno.css";
import "./mutable.css";

const BALLS = ["oklch(0.72 0.17 35)", "oklch(0.88 0.15 95)", "oklch(0.86 0.12 200)"], pct = (v: number) => `${Math.round(v * 100)} %`;

export function BillesPanel({ engine }: { engine: DJEngine }) {
  const m = billes(engine);
  const [, setN] = useState(0), bump = () => setN((n) => n + 1);
  useEffect(() => { const id = setInterval(() => setN((n) => n + 1), 60); return () => clearInterval(id); }, []);
  const put = (o: Parameters<typeof m.put>[0]) => { m.put(o); bump(); };
  const now = m.steps.now();
  const draw = (c: CanvasRenderingContext2D, w: number, h: number) => {
    const s = w / TRACE, beat = m.division;
    for (let i = 0; i < TRACE; i++) { const step = now - (TRACE - 1 - i); if (now >= 0 && step % beat === 0) { c.fillStyle = "oklch(0.3 0.02 95)"; c.fillRect(i * s, 0, 1, h); } }
    c.fillStyle = "oklch(0.26 0.02 95)"; for (const n of [0, 12, 24]) c.fillRect(0, h * (1 - (n + 17) / 58), w, 1);
    for (const t of m.trace) {
      const age = now - t.step; if (age < 0 || age >= TRACE) continue;
      t.balls.forEach((b, v) => { if (!b) return; c.globalAlpha = Math.max(0.25, 1 - age / TRACE); c.fillStyle = BALLS[v]; c.beginPath(); c.arc((TRACE - age - 0.5) * s, h * (1 - (b.note + 17) / 58), (3 + b.vel * 6) * (age === 0 ? 1.5 : 1), 0, 7); c.fill(); });
    }
    c.globalAlpha = 1;
  };
  return (
    <HwFrame label="Billes">
      <HwTop title="Billes">
        <HwButton label={m.on ? "Arrêter" : "Lancer"} on={m.on} onClick={() => { if (m.on) m.stop(); else void m.start(); bump(); }} />
        <span className="text-[12px] text-ink">Des mélodies tirées au sort dans la tonalité du morceau, qui savent se répéter</span>
      </HwTop>
      {m.message && <p className="mu-say" role="alert">{m.message}</p>}
      <div className="duo flex flex-wrap items-center gap-2">
        <button type="button" className="hw-go duo-go" onClick={() => { m.renew(); bump(); }}><strong>Autre idée</strong><span>Une nouvelle boucle, tout de suite</span></button>
        <button type="button" className="hw-btn duo-go" aria-pressed={m.kept} onClick={() => { m.keep(); bump(); }}><strong>{m.kept ? "Gardée" : "Garder celle-ci"}</strong><span>{m.kept ? "Clique pour la laisser évoluer" : "La boucle ne change plus"}</span></button>
        {MATTERS.map((x) => <HwButton key={x.id} label={x.name} on={m.matter === x.id} onClick={() => { m.load(x.id); bump(); }} />)}
      </div>
      <Field label="Les notes tombées, la dernière à droite" height={150} draw={draw} />
      <div className="grid gap-2.5 md:grid-cols-2">
        <HwGroup title="Le hasard" note={BILLES_KNOBS.dejavu.hint + "."}>{(Object.keys(BILLES_KNOBS) as BillesKnob[]).map((k) => <span key={k} title={BILLES_KNOBS[k].hint}><HwDial label={BILLES_KNOBS[k].name} size={k === "dejavu" ? 64 : 52} value={m.knobs[k]} def={BILLES_KNOBS[k].def} fmt={k === "dejavu" ? dejavuText : pct} onChange={(v) => { m.turn(k, v); bump(); }} /></span>)}</HwGroup>
        <HwGroup title="Ce qui est frappé">{(Object.keys(BODY_KNOBS) as BodyKnob[]).map((k) => <HwDial key={k} label={BODY_KNOBS[k][0]} size={52} value={m.body[k]} def={BODY_KNOBS[k][1]} fmt={pct} onChange={(v) => { m.turnBody(k, v); bump(); }} />)}</HwGroup>
        <HwGroup title="La boucle">
          <HwButton label="Mélodie" on={m.melody} title="Éteinte, il ne reste que les cordes du morceau" onClick={() => put({ melody: !m.melody })} />
          {DIVISIONS.map(([name, v]) => <HwButton key={name} label={name} on={m.division === v} onClick={() => put({ division: v })} />)}
          <HwDial label="Longueur" size={44} min={1} max={16} detents={16} value={m.length} def={8} fmt={(v) => `${Math.round(v)} pas`} onChange={(v) => put({ length: Math.round(v) })} />
        </HwGroup>
        <HwGroup title="Le morceau dans les cordes" note="Quatre cordes accordées au morceau vibrent avec le son choisi.">
          <HwButton label="Rien" on={!m.source} onClick={() => put({ source: null })} />
          {FEEDS.map(([id, name]) => <HwButton key={id} label={name} on={m.source === id} disabled={!feedNode(engine, id)} title={feedNode(engine, id) ? undefined : "Il faut les stems du morceau"} onClick={() => put({ source: id })} />)}
          {TUNINGS.map((t) => <HwButton key={t.id} label={t.name} on={m.tuning === t.id} onClick={() => put({ tuning: t.id })} />)}
          <HwDial label="Force" size={44} value={m.strings} def={0.6} fmt={pct} onChange={(v) => put({ strings: v })} />
        </HwGroup>
      </div>
    </HwFrame>
  );
}
