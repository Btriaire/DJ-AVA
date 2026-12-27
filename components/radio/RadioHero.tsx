"use client";
// The header of the Explorer and of the Sets, with the one thing to do now on its round button.
import type { ReactNode } from "react";
import { AmbientHero, PlayDisc } from "../prep/AmbientHero";

export interface RadioHeroProps {
  name: string; artists: number; summary: string; busy: boolean; progress: string; ratio: number; shows: number; facts: string; prepDone: boolean; canSend: boolean; setupVisible: boolean; cover: ReactNode;
  onLaunch: (fresh: boolean) => void; onCancel: () => void; onEdit: () => void; onPlayFirst: () => void; onSeeShows: () => void; onPrepareAll: () => void;
}
const GHOST = "hw-btn prep-tap px-3";

export function RadioHero(p: RadioHeroProps) {
  const say = (t: string) => <span className="text-[14px] text-neutral-100">{t}</span>;
  const edit = !p.setupVisible && <button type="button" className={GHOST} onClick={p.onEdit}>Modifier la radio</button>;
  return (
    <AmbientHero level={1} label="Radio-AVA" overline="Radio-AVA" title={p.name} cover={p.cover}
      subtitle={p.shows ? p.facts : p.artists ? p.summary : "Donne des artistes ou un style : la radio cherche les titres et compose des sets qui s'enchaînent."}
      actions={p.busy ? <>
        <div className="h-2 w-56 overflow-hidden rounded-full bg-black/50" role="progressbar" aria-label="Avancement" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p.ratio * 100)}><div className="h-full rounded-full bg-led" style={{ width: `${Math.max(4, p.ratio * 100)}%` }} /></div>
        {say(p.progress)}<button type="button" className={GHOST} onClick={p.onCancel}>Arrêter la radio</button>
      </> : p.shows ? <>
        <PlayDisc label="Jouer la première émission" onClick={p.onPlayFirst} disabled={!p.canSend} />{say(p.prepDone ? "Jouer : tout est prêt" : "Jouer la première émission")}
        <button type="button" className={GHOST} onClick={p.onSeeShows}>Voir les émissions</button>
        {!p.prepDone && <button type="button" className={GHOST} onClick={p.onPrepareAll} title="Télécharge les titres, fabrique les annonces, prépare les stems : aucun trou au démarrage">Tout préparer</button>}
        {edit}
        <button type="button" className={GHOST} onClick={() => p.onLaunch(false)} title="Recompose avec les titres déjà connus : presque instantané">Relancer</button>
        <button type="button" className={GHOST} onClick={() => p.onLaunch(true)} title="Cherche des titres que tu n'as pas encore">Nouveaux titres</button>
      </> : <>
        <PlayDisc label="Lancer la radio" onClick={() => p.onLaunch(false)} disabled={!p.artists} />{say(p.artists ? "Lancer la radio" : "Ajoute au moins un nom ci-dessous pour la lancer")}{p.artists > 0 && edit}
      </>} />
  );
}
