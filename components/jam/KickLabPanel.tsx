"use client";
import { memo, useEffect, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { LEVELS, kickLab, type LevelId } from "@/lib/audio/kickLab";
import { SHAPES } from "@/lib/acidMath";
import { BEATS, KICKS, KICK_IDS, KICK_KNOBS, NOTE_NAMES } from "@/lib/kickMath";
import { HwDial, HwFrame, HwGroup, HwTop } from "../hw/HwFrame";
import { HwButton } from "../hw/HwButton";
import "./duo.css";
import "./techno.css";

const pct = (v: number) => `${Math.round(v * 100)} %`;

function wavePath(b: AudioBuffer | null): string {
  if (!b) return "";
  const d = b.getChannelData(0), n = 300, up: string[] = [], down: string[] = [];
  for (let i = 0; i < n; i++) {
    let hi = 0, lo = 0;
    for (let k = Math.floor((i / n) * d.length); k < ((i + 1) / n) * d.length; k++) { hi = Math.max(hi, d[k]); lo = Math.min(lo, d[k]); }
    up.push(`${i} ${(50 - hi * 48).toFixed(1)}`); down.unshift(`${i} ${(50 - lo * 48).toFixed(1)}`);
  }
  return `M${up.join("L")}L${down.join("L")}Z`;
}

const Wave = memo(function Wave({ buffer }: { buffer: AudioBuffer | null }) {
  return <svg className="kl-wave" viewBox="0 0 300 100" preserveAspectRatio="none" role="img" aria-label="Forme du kick"><path d="M0 50H300" stroke="currentColor" strokeOpacity={0.35} strokeWidth={0.5} /><path d={wavePath(buffer)} fill="currentColor" /></svg>;
});

export function KickLabPanel({ engine }: { engine: DJEngine }) {
  const m = kickLab(engine);
  const [, setN] = useState(0);
  const bump = () => setN((n) => n + 1);
  useEffect(() => { void m.make(); }, [m]); // so that the drawing is there before the first hit
  useEffect(() => { const id = setInterval(() => setN((n) => n + 1), 60); return () => clearInterval(id); }, []);
  const now = m.now(), buffer = m.buffer, note = m.realNote, beat = m.steps.map((s) => (s ? "x" : ".")).join("");
  const save = () => {
    const w = m.wav(); if (!w) return;
    const a = document.createElement("a"); a.href = URL.createObjectURL(w); a.download = `kick-${m.preset ?? "perso"}-${NOTE_NAMES[note % 12].replace("#", "diese")}.wav`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  return (
    <HwFrame label="Kick Lab">
      <HwTop title="Kick Lab">
        <HwButton label={m.on ? "Arrêter" : "Lancer"} on={m.on} onClick={() => { if (m.on) { m.stop(); bump(); } else void m.start().then(bump); }} />
        <span className="text-[12px] text-ink">Un kick techno sur mesure, accordé au morceau et calé sur ses temps</span>
      </HwTop>
      <div className="kl-top">
        <button type="button" className="hw-pad hw-pad-loaded" onPointerDown={() => void m.tap()} onKeyDown={(e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); void m.tap(); } }}><strong>Écouter</strong><span>un coup</span></button>
        <Wave buffer={buffer} />
        <div className="kl-note"><span>Note</span><strong>{NOTE_NAMES[note % 12]}</strong><span>{buffer ? `${buffer.duration.toFixed(2)} s` : ""}</span></div>
      </div>
      <div className="kl-steps" role="group" aria-label="Seize pas">{m.steps.map((s, i) => <button key={i} type="button" className="hw-step" aria-pressed={s} aria-label={`Pas ${i + 1}`} data-now={now === i ? "" : undefined} data-beat={i % 4 === 0 ? "" : undefined} onClick={() => { m.put({ steps: m.steps.map((x, j) => (j === i ? !x : x)) }); bump(); }}>{i % 4 === 0 ? i / 4 + 1 : ""}</button>)}</div>
      <div className="grid gap-2.5 md:grid-cols-2">
        <HwGroup title="Kicks tout faits">{KICKS.map((k) => <HwButton key={k.id} label={k.name} on={m.preset === k.id} onClick={() => { m.load(k.id); bump(); }} />)}</HwGroup>
        <HwGroup title="Rythme">{BEATS.map(([name, t]) => <HwButton key={name} label={name} on={beat === t} onClick={() => { m.put({ steps: [...t].map((c) => c === "x") }); bump(); }} />)}<HwButton label="Roulement" title="Un roulement à la fin de chaque quatrième mesure" on={m.fill} onClick={() => { m.put({ fill: !m.fill }); bump(); }} /></HwGroup>
      </div>
      <HwGroup title="Le coup">{KICK_IDS.map((k) => <HwDial key={k} label={KICK_KNOBS[k].name} size={50} value={m.knobs[k]} def={KICK_KNOBS[k].def} fmt={(v) => KICK_KNOBS[k].fmt(KICK_KNOBS[k].val(v))} onChange={(v) => { m.turn(k, v); bump(); }} />)}</HwGroup>
      <div className="grid gap-2.5 md:grid-cols-3">
        <HwGroup title="Dans le mix" note="Grondement : le kick dans une salle sombre. Pompe : le morceau s'écarte à chaque coup.">{(Object.keys(LEVELS) as LevelId[]).map((k) => <HwDial key={k} label={LEVELS[k][0]} size={50} value={m[k]} def={LEVELS[k][1]} fmt={pct} onChange={(v) => { m.put({ [k]: v }); bump(); }} />)}</HwGroup>
        <HwGroup title="Avec le morceau" note={m.hide && !m.hides ? "Pour cacher le kick du morceau, prépare et active ses stems." : "La batterie du morceau se tait sur chaque temps, clap compris."}>
          <HwButton label="Cacher son kick" on={m.hide} onClick={() => { m.put({ hide: !m.hide }); bump(); }} />
          <HwButton label="Suivre sa tonalité" on={m.tuned} onClick={() => { m.put({ tuned: !m.tuned }); bump(); }} />
          <HwButton label="Note -" onClick={() => { m.put({ note: Math.max(26, m.note - 1), tuned: false }); bump(); }} /><HwButton label="Note +" onClick={() => { m.put({ note: Math.min(56, m.note + 1), tuned: false }); bump(); }} />
        </HwGroup>
        <HwGroup title="Saturation" note="Le fichier WAV se rejoue dans un sampler ou un autre logiciel.">{SHAPES.map(([id, name]) => <HwButton key={id} label={name} on={m.shape === id} onClick={() => { m.put({ shape: id }); bump(); }} />)}<HwButton label="Garder en WAV" disabled={!buffer} onClick={save} /></HwGroup>
      </div>
    </HwFrame>
  );
}
