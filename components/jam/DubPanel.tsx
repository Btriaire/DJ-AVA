"use client";
import { useEffect, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { SOURCES, dub } from "@/lib/audio/dub";
import { CHORDS, CHORD_KNOBS, DUB_KNOBS, ECHO_KNOBS, MOVES, RIFFS, TIMES, type DubKnob } from "@/lib/dubMath";
import { mod } from "@/lib/acidMath";
import { HwDial, HwFrame, HwGroup, HwTop } from "../hw/HwFrame";
import { HwButton } from "../hw/HwButton";
import { hold } from "./hold";
import "./duo.css";
import "./techno.css";


export function DubPanel({ engine }: { engine: DJEngine }) {
  const m = dub(engine);
  const [, setN] = useState(0), bump = () => setN((n) => n + 1);
  useEffect(() => { const id = setInterval(() => setN((n) => n + 1), 60); return () => clearInterval(id); }, []);
  const n = m.steps.now(), now = n < 0 ? -1 : mod(n, 16), set = (o: Parameters<typeof m.put>[0]) => { m.put(o); bump(); }, riff = m.riff.join("");
  const dial = (k: DubKnob) => <HwDial key={k} label={DUB_KNOBS[k].name} size={52} value={m.knobs[k]} def={DUB_KNOBS[k].def} fmt={(v) => DUB_KNOBS[k].fmt(DUB_KNOBS[k].val(v))} onChange={(v) => { m.turn(k, v); bump(); }} />;
  return (
    <HwFrame label="Dub Techno">
      <HwTop title="Dub Techno">
        <HwButton label={m.on ? "Arrêter" : "Lancer"} on={m.on} onClick={() => { if (m.on) m.stop(); else m.start(); bump(); }} />
        <span className="text-[12px] text-ink">Un accord dans la tonalité du morceau, et un écho à bande où tu jettes le son</span>
      </HwTop>
      <div className="tk-pads" role="group" aria-label="Jeter dans l'écho">
        {SOURCES.map(([s, name]) => <button key={s} type="button" className="hw-pad" disabled={!m.has(s)} {...(s === "kontra" ? { "aria-pressed": !!m.held[s], onClick: () => { m.throwIn(s, !m.held[s]); bump(); } } : hold((on) => { m.throwIn(s, on); bump(); }, !!m.held[s]))}><strong>{name}</strong><span>{s === "kontra" ? (m.held[s] ? "Branché dans l'écho" : "Brancher dans l'écho") : m.has(s) ? "Jeter dans l'écho" : "Il faut les stems"}</span></button>)}
        <button type="button" className="hw-pad" data-hot {...hold((on) => { m.setRunaway(on); bump(); }, m.runaway)}><strong>Emballer</strong><span>L&apos;écho se nourrit de lui-même</span></button>
        <button type="button" className="hw-pad" onClick={() => { m.kill(); bump(); }}><strong>Couper l&apos;écho</strong><span>Silence net</span></button>
      </div>
      <div className="kl-steps" role="group" aria-label="Seize pas">{m.riff.map((c, i) => <button key={i} type="button" className="hw-step" aria-pressed={c !== "."} aria-label={`Pas ${i + 1} : ${c === "X" ? "fort" : c === "x" ? "doux" : "silence"}`} data-soft={c === "x" ? "" : undefined} data-now={now === i ? "" : undefined} data-beat={i % 4 === 0 ? "" : undefined} onClick={() => set({ riff: m.riff.map((x, j) => (j === i ? (x === "." ? "X" : x === "X" ? "x" : ".") : x)) })}>{i % 4 === 0 ? i / 4 + 1 : ""}</button>)}</div>
      <div className="grid gap-2.5 md:grid-cols-2">
        <HwGroup title="Rythme">{RIFFS.map((r) => <HwButton key={r.name} label={r.name} on={riff === r.steps.join("")} onClick={() => set({ riff: [...r.steps] })} />)}</HwGroup>
        <HwGroup title="Accord">{CHORDS.map((c) => <HwButton key={c.id} label={c.name} on={m.chord === c.id} onClick={() => set({ chord: c.id })} />)}<HwButton label="Jouer l'accord" title="Éteint, il ne reste que l'écho pour le morceau" on={m.chords} onClick={() => set({ chords: !m.chords })} /></HwGroup>
        <HwGroup title="Mouvement" note="Un pas toutes les deux mesures.">{MOVES.map((x, i) => <HwButton key={x.name} label={x.name} on={m.move === i} onClick={() => set({ move: i })} />)}</HwGroup>
        <HwGroup title="Temps de l'écho">{TIMES.map(([, name], i) => <HwButton key={name} label={name} on={m.time === i} onClick={() => set({ time: i })} />)}</HwGroup>
        <HwGroup title="L'accord">{CHORD_KNOBS.map(dial)}</HwGroup>
        <HwGroup title="L'écho à bande">{ECHO_KNOBS.map(dial)}</HwGroup>
      </div>
    </HwFrame>
  );
}
