"use client";
// The excerpt being heard, at the bottom of the screen: its shape, its tempo, and what to do with it.
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { thumbSrc } from "@/lib/thumb";
import type { Fact, usePreview } from "./useExplore";

type Pre = ReturnType<typeof usePreview>;
export interface Match { on: boolean; side: "A" | "B"; rate: number; set: (on: boolean) => void }

// its shape, and where it is: a click goes there
export function Wave({ pre: { heard, clock, seek } }: { pre: Pre }) {
  const [at, setAt] = useState(0), p = heard?.peaks, live = useRef(clock);
  useEffect(() => { live.current = clock; });
  useEffect(() => { const t = setInterval(() => { const c = live.current(); setAt(c.at / c.of); }, 120); return () => clearInterval(t); }, []);
  const shape = useMemo(() => (p ? Array.from({ length: p.length / 2 }, (_, i) => `M${i + 0.5} ${(20 - p[i * 2 + 1] * 19).toFixed(1)}V${(20 - p[i * 2] * 19).toFixed(1)}`).join("") : ""), [p]);
  return (
    <div className="xp-wave" role="slider" tabIndex={0} aria-label="Position dans l'extrait" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(at * 100)} style={{ "--at": `${at * 100}%` } as CSSProperties}
      onPointerDown={(e) => { const r = e.currentTarget.getBoundingClientRect(); seek((e.clientX - r.left) / r.width); }} onKeyDown={(e) => { const d = e.key === "ArrowRight" ? 0.05 : e.key === "ArrowLeft" ? -0.05 : 0; if (d) { e.preventDefault(); e.stopPropagation(); seek(Math.max(0, Math.min(0.99, at + d))); } }}>
      <svg viewBox="0 0 240 40" preserveAspectRatio="none" aria-hidden><path d={shape} /></svg><svg viewBox="0 0 240 40" preserveAspectRatio="none" aria-hidden className="xp-done"><path d={shape} /></svg>
    </div>
  );
}
// the excerpt at the tempo of the deck, when the two are close enough
export function MatchButton({ match }: { match: Match | null }) {
  if (!match) return null;
  const pc = (match.rate - 1) * 100;
  return <button type="button" className="hw-btn xp-btn" aria-pressed={match.on} onClick={() => match.set(!match.on)} title="Entendre l'extrait au tempo de ce qui joue, sans changer sa tonalité">Au tempo du deck {match.side}{match.on && match.rate !== 1 && ` (${pc > 0 ? "+" : ""}${pc.toFixed(1).replace(".", ",")} %)`}</button>;
}

export function Preview({ pre, fact, kept, onKeep, quiet, match }: { pre: Pre; fact: Fact | undefined; kept: boolean; onKeep: () => void; quiet: boolean; match: Match | null }) {
  const { heard } = pre, s = heard!.song, playing = heard!.state === "playing";
  return (
    <div className="hw-panel xp-bar" role="region" aria-label="Extrait en écoute">
      { }
      {s.artwork && <img src={thumbSrc(s.artwork, 56)} alt="" referrerPolicy="no-referrer" />}
      <div className="xp-name"><b>{s.title}</b><span>{heard!.state === "loading" ? "L'extrait arrive…" : heard!.state === "error" ? "Extrait introuvable" : s.artist}</span></div>
      <div className="xp-trans">
        <button type="button" className="hw-transport" onClick={() => pre.step(-1)} aria-label="Titre précédent"><svg viewBox="0 0 24 24" aria-hidden><path d="M7 5h2v14H7zM19 5v14L10 12z" /></svg></button>
        <button type="button" className="hw-transport hw-transport-play" onClick={() => pre.toggle(s)} aria-label={playing ? "Pause" : "Écouter"}><svg viewBox="0 0 24 24" aria-hidden><path d={playing ? "M7 5h4v14H7zM13 5h4v14h-4z" : "M8 5l11 7-11 7z"} /></svg></button>
        <button type="button" className="hw-transport" onClick={() => pre.step(1)} aria-label="Titre suivant"><svg viewBox="0 0 24 24" aria-hidden><path d="M15 5h2v14h-2zM5 5l9 7-9 7z" /></svg></button>
      </div>
      <Wave pre={pre} />
      <span className="xp-fact">{typeof fact === "object" ? <><b>{fact.bpm.toFixed(0)}</b> BPM {fact.camelot}</> : fact === "busy" ? "Tempo…" : ""}</span>
      <MatchButton match={match} />
      <button type="button" className="hw-btn xp-btn" aria-pressed={pre.chain} onClick={() => pre.setChain(!pre.chain)} title="Vingt secondes de chaque titre de la liste, à la suite">À la suite</button>
      <button type="button" className="hw-btn xp-btn xp-keep" aria-pressed={kept} onClick={onKeep}>{kept ? "Choisi" : "Choisir"}</button>
      <button type="button" className="hw-btn xp-btn" onClick={pre.stop}>Fermer</button>
      <small>{quiet ? "Dans le casque" : "Sur la sortie du Mac"}</small>
    </div>
  );
}
