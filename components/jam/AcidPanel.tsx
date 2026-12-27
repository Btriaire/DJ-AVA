"use client";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { RENEW, acid } from "@/lib/audio/acid";
import { KNOBS, KNOB_IDS, SHAPES, SLOTS, SOUNDS, TOP } from "@/lib/acidMath";
import { HwDial, HwFrame, HwGroup, HwTop } from "../hw/HwFrame";
import { HwButton } from "../hw/HwButton";
import "./duo.css";
import "./techno.css";

const WILD = [[0.5, "Sage"], [1, "Normal"], [2.2, "Fou"]] as const;

export function AcidPanel({ engine }: { engine: DJEngine }) {
  const m = acid(engine);
  const [, setN] = useState(0);
  const bump = () => setN((n) => n + 1);
  const drag = useRef<{ i: number; note: number; off: boolean } | null>(null);
  useEffect(() => { const id = setInterval(() => setN((n) => n + 1), 50); return () => clearInterval(id); }, []);
  const now = m.now(), p = m.pattern;
  const noteAt = (e: PointerEvent<HTMLElement>) => { const r = e.currentTarget.getBoundingClientRect(); return Math.max(0, Math.min(TOP, Math.floor((1 - (e.clientY - r.top) / r.height) * (TOP + 1)))); };
  return (
    <HwFrame label="Acid 303">
      <HwTop title="Acid 303">
        <HwButton label={m.on ? "Arrêter" : "Lancer"} on={m.on} onClick={() => { if (m.on) m.stop(); else m.start(); bump(); }} />
        <span className="text-[12px] text-ink">{m.keyName ? `Suit le tempo et la tonalité du morceau (${m.keyName})` : "Joue seule en la, et suit le morceau dès qu'il est analysé"}</span>
      </HwTop>
      <div className="ac-grid" role="group" aria-label="Motif de 16 pas">
        {p.map((s, i) => (
          <div key={i} className="ac-col" data-now={now === i ? "" : undefined} data-beat={i % 4 === 0 ? "" : undefined}>
            <div className="ac-lane" role="slider" tabIndex={0} aria-label={`Pas ${i + 1}`} aria-valuemin={0} aria-valuemax={TOP} aria-valuenow={s.note} aria-valuetext={s.gate ? `${s.note} demi-tons au-dessus de la fondamentale` : "silence"}
              onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); const n = noteAt(e); drag.current = { i, note: n, off: s.gate && s.note === n }; m.edit(i, { note: n, gate: true }); bump(); }}
              onPointerMove={(e) => { const d = drag.current; if (!d) return; const n = noteAt(e); if (n !== d.note) { drag.current = { i, note: n, off: false }; m.edit(i, { note: n }); bump(); } }}
              onPointerUp={() => { if (drag.current?.off) m.edit(i, { gate: false }); drag.current = null; bump(); }}
              onPointerCancel={() => { drag.current = null; }}
              onKeyDown={(e) => {
                const d = e.key === "ArrowUp" ? 1 : e.key === "ArrowDown" ? -1 : 0;
                if (d) m.edit(i, { note: Math.max(0, Math.min(TOP, s.note + d)), gate: true }); else if (e.key === " " || e.key === "Enter") m.edit(i, { gate: !s.gate }); else if (e.key === "Delete" || e.key === "Backspace") m.edit(i, { gate: false }); else return;
                e.preventDefault(); bump();
              }}>
              {s.gate && <i data-acc={s.acc ? "" : undefined} data-slide={s.slide ? "" : undefined} style={{ bottom: `${(s.note / (TOP + 1)) * 100}%` }} />}
            </div>
            <button type="button" className="hw-btn" aria-pressed={s.acc} aria-label={`Accent, pas ${i + 1}`} disabled={!s.gate} onClick={() => { m.edit(i, { acc: !s.acc }); bump(); }}>A</button>
            <button type="button" className="hw-btn" aria-pressed={s.slide} aria-label={`Glissé vers le pas suivant, pas ${i + 1}`} disabled={!s.gate} onClick={() => { m.edit(i, { slide: !s.slide }); bump(); }}>G</button>
            <button type="button" className="hw-btn" aria-pressed={s.oct !== 0} aria-label={`Octave du pas ${i + 1} : ${s.oct > 0 ? "au-dessus" : s.oct < 0 ? "en dessous" : "normale"}`} disabled={!s.gate} onClick={() => { m.edit(i, { oct: s.oct === 0 ? 1 : s.oct === 1 ? -1 : 0 }); bump(); }}>{s.oct > 0 ? "+8" : s.oct < 0 ? "-8" : "8"}</button>
          </div>
        ))}
      </div>
      <div role="status" className="min-h-[16px] text-[12px] text-warn">{m.message || "Glisse dans une colonne pour choisir la note, touche la note pour l'enlever. A : accent, G : glissé, 8 : octave."}</div>
      <div className="duo flex flex-wrap items-center gap-2">
        <button type="button" className="hw-go duo-go" onClick={() => void m.invent().then(bump)}><strong>Inventer un motif</strong><span>Un nouveau à chaque clic, dans la tonalité</span></button>
        <HwButton label="Varier" title="Change trois pas du motif" onClick={() => { m.vary(); bump(); }} />
        <HwButton label="Vider" onClick={() => { m.clear(); bump(); }} />
        <span className="flex flex-wrap gap-1" role="group" aria-label="Mémoires de motifs">{Array.from({ length: SLOTS }, (_, i) => <HwButton key={i} label={String(i + 1)} title={`Motif ${i + 1}`} on={m.slot === i} onClick={() => { m.put({ slot: i }); bump(); }} />)}</span>
      </div>
      <HwGroup title="Le son">{KNOB_IDS.map((k) => <HwDial key={k} label={KNOBS[k].name} size={52} value={m.knobs[k]} def={KNOBS[k].def} fmt={(v) => KNOBS[k].fmt(KNOBS[k].val(v))} onChange={(v) => { m.turn(k, v); bump(); }} />)}</HwGroup>
      <div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-4">
        <HwGroup title="Sons tout faits">{SOUNDS.map((s) => <HwButton key={s.id} label={s.name} on={m.sound === s.id} onClick={() => { m.load(s.id); bump(); }} />)}</HwGroup>
        <HwGroup title="Onde et saturation">
          <HwButton label="Scie" on={m.wave === "sawtooth"} onClick={() => { m.put({ wave: "sawtooth" }); bump(); }} /><HwButton label="Carrée" on={m.wave === "square"} onClick={() => { m.put({ wave: "square" }); bump(); }} />
          {SHAPES.map(([id, name]) => <HwButton key={id} label={name} on={m.shape === id} title="Forme de la saturation" onClick={() => { m.put({ shape: id }); bump(); }} />)}
          {([[-1, "Octave -"], [1, "Octave +"]] as const).map(([o, name]) => <HwButton key={o} label={name} on={m.oct === o} onClick={() => { m.put({ oct: m.oct === o ? 0 : o }); bump(); }} />)}
        </HwGroup>
        <HwGroup title="Invention">
          {WILD.map(([v, name]) => <HwButton key={v} label={name} on={m.wild === v} onClick={() => { m.put({ wild: v }); bump(); }} />)}
          <HwButton label="Dans la gamme" on={m.inKey} title="Sans elle, les notes étrangères de l'acid restent" onClick={() => { m.put({ inKey: !m.inKey }); bump(); }} />
        </HwGroup>
        <HwGroup title="Nouveau motif tout seul" note="Remplace le motif de la mémoire en cours.">{RENEW.map(([v, name]) => <HwButton key={v} label={name} on={m.renew === v} onClick={() => { m.put({ renew: v }); bump(); }} />)}</HwGroup>
      </div>
    </HwFrame>
  );
}
