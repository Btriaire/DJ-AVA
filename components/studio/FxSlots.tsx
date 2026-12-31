"use client";
// The slots of a console strip: the instrument that plays the track, then its effects, in the order the sound goes through them.
import { useState } from "react";
import "./fxFace.css";
import { chainOf, FAMS, FX, FX_BY, FX_CHAINS, MAX_FX, newInsert, type Insert } from "@/lib/fxPlugs";

export function FxSlots({ name, list, instrument, open, onOpen, onInstrument, onList }: { name: string; list: readonly Insert[]; instrument?: string; open: string | null; onOpen: (uid: string) => void; onInstrument?: () => void; onList: (l: Insert[]) => void }) {
  const [drag, setDrag] = useState<string | null>(null), move = (uid: string, to: number) => { const l = list.filter((x) => x.uid !== uid); l.splice(Math.max(0, Math.min(l.length, to)), 0, list.find((x) => x.uid === uid)!); onList(l); };
  const add = (v: string) => { const got = v.startsWith("+") ? chainOf(v.slice(1)) : [newInsert(v)], l = [...list, ...got].slice(0, MAX_FX); onList(l); if (got.length === 1) onOpen(got[0].uid); };
  return (
    <div className="lg-slots" role="group" aria-label={`Instrument et effets de ${name}`} onClick={(e) => e.stopPropagation()}>
      {instrument && <button type="button" className="lg-slot inst" aria-pressed={open === "vst"} title={`Ouvre l'instrument : ${instrument}`} onClick={onInstrument}><span>{instrument}</span></button>}
      {list.map((x, i) => { const d = FX_BY.get(x.id)!; return (
        <div key={x.uid} className="lg-slot" data-off={!x.on || undefined} data-open={open === x.uid || undefined} data-drag={drag === x.uid || undefined} draggable onDragStart={(e) => { setDrag(x.uid); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", d.name); }} onDragEnd={() => setDrag(null)} onDragOver={(e) => { if (drag) e.preventDefault(); }} onDrop={(e) => { e.preventDefault(); if (drag) move(drag, i); setDrag(null); }}>
          <button type="button" className="on" aria-pressed={x.on} aria-label={`${d.name}, marche`} title={x.on ? "Mettre hors circuit" : "Remettre en circuit"} onClick={() => onList(list.map((y) => (y.uid === x.uid ? { ...y, on: !y.on } : y)))}><i /></button>
          <button type="button" className="go" title={`${d.name} : ouvrir. Glisse, ou Alt + flèches, pour changer l'ordre`} onClick={() => onOpen(x.uid)} onKeyDown={(e) => { const s = e.altKey ? { ArrowUp: -1, ArrowDown: 1 }[e.key] : 0; if (s) { e.preventDefault(); move(x.uid, i + s); } }}>{d.name}</button>
          <button type="button" className="del" aria-label={`Enlever ${d.name}`} title="Enlever" onClick={() => onList(list.filter((y) => y.uid !== x.uid))}><svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2 2L8 8M8 2L2 8" stroke="currentColor" strokeWidth="1.6" /></svg></button>
        </div>
      ); })}
      {list.length < MAX_FX && <select className="lg-slot add" value="" aria-label={`Ajouter un effet à ${name}`} onChange={(e) => add(e.target.value)}><option value="">+ Effet</option><optgroup label="Chaînes prêtes">{FX_CHAINS.map(([n]) => <option key={n} value={`+${n}`}>{n}</option>)}</optgroup>{FAMS.map(([f, t]) => <optgroup key={f} label={t}>{FX.filter((d) => d.fam === f).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</optgroup>)}</select>}
    </div>
  );
}
