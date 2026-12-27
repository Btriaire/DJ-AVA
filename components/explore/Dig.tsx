"use client";
// Digging: one song at a time, playing at once. Keep it or pass, from the arrows of the keyboard. What is passed over is not proposed again.
import { useEffect, useRef, useState } from "react";
import { keyCompat } from "@/lib/camelot";
import { tempoGap, type Song } from "@/lib/explore";
import { thumbSrc } from "@/lib/thumb";
import { fmtDur } from "../prep/parts";
import { MatchButton, Wave, type Match } from "./Preview";
import type { Ref } from "./Songs";
import type { Fact, usePreview } from "./useExplore";

const TASTE = 25; // seconds of each song when it goes on by itself

export function Dig({ songs, pre, facts, playing, match, kept, askDeck, onKeep, onPass, onBack, onDeck, onClose }: {
  songs: Song[]; pre: ReturnType<typeof usePreview>; facts: Record<string, Fact>; playing: Ref | null; match: Match | null; kept: ReadonlySet<string>; askDeck: string;
  onKeep: (s: Song) => void; onPass: (s: Song) => void; onBack: (s: Song) => void; onDeck: (s: Song, side: "A" | "B") => void; onClose: () => void;
}) {
  const box = useRef<HTMLDialogElement>(null), [i, setI] = useState(0), [auto, setAuto] = useState(false), s = songs[i] as Song | undefined, f = s && facts[s.id], known = typeof f === "object" ? f : null;
  const to = (n: number) => { setI(n); if (songs[n]) void pre.play(songs[n], songs); else pre.stop(); };
  const choose = (keep: boolean) => { if (!s) return; if (keep) onKeep(s); else if (!kept.has(s.id)) onPass(s); to(i + 1); };
  const back = () => { if (i) { onBack(songs[i - 1]); to(i - 1); } };
  const keys = (e: KeyboardEvent) => {
    const at = e.target as HTMLElement, k = e.key.toLowerCase();
    if (e.metaKey || e.ctrlKey || e.altKey || at.matches('[role="slider"]')) return;
    e.stopPropagation(); // the shortcuts of the console stay out of it
    if (!s || e.repeat) return;
    if (k === "arrowright") choose(true); else if (k === "arrowleft") choose(false); else if (k === "arrowup") back(); else if (k === " " && !at.matches("button")) pre.toggle(s, songs); else if (k === "a" || k === "b") onDeck(s, k.toUpperCase() as "A" | "B"); else return;
    e.preventDefault();
  };
  const now = { choose, keys, clock: pre.clock, start: () => to(0) }, live = useRef(now);
  useEffect(() => { live.current = now; });
  // on the window: a button that goes away takes the focus with it, and the arrows must still work
  useEffect(() => { const on = (e: KeyboardEvent) => live.current.keys(e); window.addEventListener("keydown", on, true); return () => window.removeEventListener("keydown", on, true); }, []);
  useEffect(() => { const d = box.current; d?.showModal(); live.current.start(); return () => d?.close(); }, []);
  const running = auto && pre.heard?.state === "playing";
  useEffect(() => { if (!running) return; const t = setInterval(() => { if (live.current.clock().at > TASTE) live.current.choose(false); }, 300); return () => clearInterval(t); }, [running]);
  const state = pre.heard?.song.id === s?.id ? pre.heard?.state : undefined, fit = known && playing ? keyCompat(playing.camelot, known.camelot) : null, good = !!known && !!playing && tempoGap(playing.bpm, known.bpm) <= 6 && fit?.level !== "clash";
  const n = songs.filter((x) => kept.has(x.id)).length;
  return (
    <dialog ref={box} className="xp-dig" aria-label="Fouille" onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <header><span>{Math.min(i + 1, songs.length)} sur {songs.length}</span><b>{n} gardé{n > 1 ? "s" : ""}</b><button type="button" className="hw-btn xp-btn" aria-pressed={auto} onClick={() => setAuto(!auto)} title={`Passe au suivant après ${TASTE} secondes si tu ne fais rien`}>Avance seul</button><button type="button" className="hw-btn xp-btn" onClick={onClose}>Fermer</button></header>
      {!s ? <div className="xp-end"><h2>Fouille terminée</h2><p>{n ? `${n} titre${n > 1 ? "s" : ""} t'attend${n > 1 ? "ent" : ""} dans la sélection.` : "Rien de gardé cette fois."}</p><button type="button" className="hw-go xp-main" onClick={onClose}>Voir la sélection</button></div> : <>
        <div className="xp-face" data-wait={state === "loading" ? "" : undefined}>
          {songs.slice(i + 1, i + 3).reverse().map((x, j, l) => x.artwork && <img key={x.id} src={thumbSrc(x.artwork, 320)} alt="" data-behind={l.length - j} referrerPolicy="no-referrer" />)}
          {s.artwork ? <img key={s.id} src={thumbSrc(s.artwork, 320)} alt="" referrerPolicy="no-referrer" /> : <i key={s.id}>{s.title.slice(0, 2)}</i>}
        </div>
        <div className="xp-about" aria-live="polite"><h2>{s.title}</h2><p>{s.artist}{s.album && ` · ${s.album}`}</p>
          <p className="xp-facts"><span>{known ? `${Math.round(known.bpm)} BPM, ${known.camelot || "tonalité inconnue"}` : f === "busy" ? "Lecture du tempo…" : state === "error" ? "Extrait introuvable" : state === "loading" ? "L'extrait arrive…" : "Tempo inconnu"}</span><span>{fmtDur(s.duration)}</span>{(s.near ?? 0) > 1 && <span>Proche de {s.near} de tes titres</span>}{good && <span data-good="">Va avec le deck {playing!.side}</span>}</p></div>
        <Wave pre={pre} />
        <div className="xp-choice">
          <button type="button" className="hw-btn" onClick={() => choose(false)}><b>Passer</b><kbd>←</kbd></button>
          <button type="button" className="hw-btn" autoFocus onClick={() => pre.toggle(s, songs)} aria-label={state === "playing" ? "Pause" : "Écouter"}><svg viewBox="0 0 24 24" aria-hidden><path d={state === "playing" ? "M7 5h4v14H7zM13 5h4v14h-4z" : "M8 5l11 7-11 7z"} /></svg></button>
          <button type="button" className="hw-go" onClick={() => choose(true)}><b>Garder</b><kbd>→</kbd></button>
        </div>
        <div className="xp-tools xp-more2">
          <button type="button" className="hw-btn xp-btn" disabled={!i} onClick={back}>Revenir au précédent</button>
          {(["A", "B"] as const).map((d) => <button key={d} type="button" className="hw-btn xp-btn xp-deck" data-deck={d} data-ask={askDeck === s.id + d ? "" : undefined} onClick={() => onDeck(s, d)}>{askDeck === s.id + d ? `Remplacer ${d} ?` : `Deck ${d}`}</button>)}
          <MatchButton match={match} />
        </div>
      </>}
    </dialog>
  );
}
