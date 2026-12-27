"use client";
// The remix tools: whole recipes made by ACE-Step, and effects in time with the song, at once, on the passage.
import { useState } from "react";
import { FX, type FxKind } from "@/lib/studioFx";
import { minutes, REMAKE_MAX, remakeWait } from "@/lib/musicGenPlan";
import { REMIX } from "../jam/made";
import type { Cycle, Track } from "./StudioTimeline";

const RECIPES: [string, string, string[], number][] = [
  ["Nouveau décor, même voix", "Garde la vraie voix et refait tous les instruments.", ["drums", "bass", "other"], 0.35], ["Nouvelle batterie", "Seule la batterie change.", ["drums"], 0.35], ["Batterie et basse", "Change le socle, garde la mélodie et la voix.", ["drums", "bass"], 0.35], ["Nouvelle mélodie", "Refait les synthés et guitares, garde le rythme.", ["other"], 0.25], ["Tout remixer", "Refait le morceau entier, en restant reconnaissable.", [], 0.5],
];
interface Props { tracks: Track[]; total: number; cycle: Cycle | null; busy: boolean; ace: boolean; canUndo: boolean; onRemake: (style: string, name: string, near: number, parts: string[]) => void; onFx: (kind: FxKind, amount: number, ids: string[]) => void; onUndo: () => void; onTwice: () => void; onWithout: () => void }

export function StudioRemix({ tracks, total, cycle, busy, ace, canUndo, onRemake, onFx, onUndo, onTwice, onWithout }: Props) {
  const [style, setStyle] = useState("techno"), [amount, setAmount] = useState(0.6), [ids, setIds] = useState<string[]>([]), len = Math.min(REMAKE_MAX, Math.floor(cycle ? cycle.b - cycle.a : total)), on = ids.filter((id) => tracks.some((t) => t.id === id));
  return (
    <>
      <h4>Recettes</h4>
      <label className="lg-line">Style <select className="prep-input lg-field" value={style} onChange={(e) => setStyle(e.target.value)}>{REMIX.map(([en, fr]) => <option key={en} value={en}>{fr}</option>)}</select></label>
      <div className="lg-recipes">{RECIPES.map(([name, what, parts, near]) => <button key={name} type="button" className="hw-pad" disabled={busy || !ace || len < 10} onClick={() => onRemake(style, name, near, parts)}><b>{name}</b><small>{what}</small></button>)}</div>
      <p className="lg-note">{len < 10 ? "Choisis un passage d'au moins 10 secondes." : `${cycle ? "Sur le passage choisi" : "Sur tout le morceau"} : environ ${minutes(remakeWait(len))}.${cycle ? "" : " Glisse sur la règle pour ne remixer qu'un passage."}`}</p>
      <h4>Effets en rythme</h4>
      <div className="lg-pick" role="group" aria-label="Piste à transformer"><b>Piste</b><div><button type="button" className="hw-btn" aria-pressed={!on.length} onClick={() => setIds([])}>Toutes</button>{tracks.map((t) => <button key={t.id} type="button" className="hw-btn" aria-pressed={on.includes(t.id)} onClick={() => setIds(on.includes(t.id) ? on.filter((x) => x !== t.id) : [...on, t.id])}>{t.name}</button>)}</div></div>
      <label className="lg-line">Force <input type="range" min={0.1} max={1} step={0.05} value={amount} onChange={(e) => setAmount(+e.target.value)} /></label>
      <div className="lg-pads">{FX.map(([k, name, what]) => <button key={k} type="button" className="hw-pad" title={what} disabled={busy} onClick={() => onFx(k, amount, on)}>{name}</button>)}</div>
      <p className="lg-note">{cycle ? "L'effet s'applique au passage choisi." : "L'effet s'applique à tout le morceau : choisis un passage pour le limiter."} Chaque appui s&apos;ajoute au précédent.</p>
      <button type="button" className="hw-btn lg-key" disabled={!canUndo} onClick={onUndo}>Annuler le dernier changement</button>
      <h4>Structure</h4>
      <div className="lg-row"><button type="button" className="hw-btn lg-key" disabled={busy || !cycle} onClick={onTwice}>Doubler le passage</button><button type="button" className="hw-btn lg-key" disabled={busy || !cycle} onClick={onWithout}>Couper le passage</button></div>
      <p className="lg-note">Le résultat devient une nouvelle chanson ; l&apos;original reste dans la liste.</p>
    </>
  );
}
