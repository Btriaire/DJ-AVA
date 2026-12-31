"use client";
// The list of songs of a page: hear, see tempo and key, send to a deck, keep. The whole of it works from the keyboard.
import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { KINDS, tempoGap, type Song } from "@/lib/explore";
import { keyCompat } from "@/lib/camelot";
import { thumbSrc } from "@/lib/thumb";
import { fmtDur } from "../prep/parts";
import { TempoMap } from "./TempoMap";
import type { Fact, Heard } from "./useExplore";

export interface Ref { side: "A" | "B"; bpm: number; camelot: string; name: string }
export interface SongActions { toggle: (s: Song, list: Song[]) => void; keep: (s: Song) => void; deck: (s: Song, side: "A" | "B") => void; near: (s: Song) => void; versions: (s: Song) => void; dig: (l: Song[]) => void; artist: (s: Song) => void; album: (s: Song) => void; learn: (l: Song[]) => void }
type Sort = "found" | "bpm" | "short" | "long";

export function Songs({ songs, facts, heard, inBasket, inLibrary, playing, askDeck, act }: { songs: Song[]; facts: Record<string, Fact>; heard: Heard | null; inBasket: ReadonlySet<string>; inLibrary: ReadonlySet<string>; playing: Ref | null; askDeck: string; act: SongActions }) {
  const [sort, setSort] = useState<Sort>("found"), [fits, setFits] = useState(false), [fresh, setFresh] = useState(false), [more, setMore] = useState(40), [chart, setChart] = useState(false), box = useRef<HTMLUListElement>(null);
  const known = (s: Song) => { const f = facts[s.id]; return typeof f === "object" ? f : null; };
  const goes = (s: Song) => { const f = known(s); if (!playing || !f) return false; const k = keyCompat(playing.camelot, f.camelot).level; return tempoGap(playing.bpm, f.bpm) <= 6 && k !== "clash"; };
  const list = useMemo(() => {
    const l = songs.filter((s) => (!fresh || !inLibrary.has(s.id)) && (!fits || goes(s))), n = (s: Song) => known(s)?.bpm ?? 999;
    return sort === "found" ? l : [...l].sort((a, b) => (sort === "bpm" ? n(a) - n(b) : sort === "short" ? a.duration - b.duration : b.duration - a.duration));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- goes and known only read what is listed
  }, [songs, facts, fits, fresh, sort, inLibrary, playing?.bpm, playing?.camelot]);
  const unknown = list.slice(0, 40).filter((s) => !facts[s.id] || facts[s.id] === "none"), working = songs.some((s) => facts[s.id] === "busy");
  const keys = (e: KeyboardEvent<HTMLLIElement>, s: Song) => {
    if (e.target !== e.currentTarget || e.metaKey || e.ctrlKey || e.altKey) return;
    const li = e.currentTarget, k = e.key.toLowerCase(), move = k === "arrowdown" ? li.nextElementSibling : k === "arrowup" ? li.previousElementSibling : null;
    if (move) (move as HTMLElement).focus(); else if (k === " ") act.toggle(s, list); else if (k === "enter") act.keep(s); else if (k === "a" || k === "b") act.deck(s, k.toUpperCase() as "A" | "B"); else if (k === "p") act.near(s); else if (k === "v") { if (!s.kind) act.versions(s); } else if (!k.startsWith("arrow")) return;
    e.preventDefault(); e.stopPropagation();
  };
  return (
    <section aria-label="Titres">
      <div className="xp-tools">
        <h3>Titres <small>{list.length}</small></h3>
        <button type="button" className="hw-go xp-btn" disabled={!list.length} onClick={() => act.dig(list)} title="Un titre à la fois, en grand : garder ou passer">Fouiller</button>
        <span className="prep-seg xp-two" role="group" aria-label="Présentation"><button type="button" aria-pressed={!chart} onClick={() => setChart(false)}>Liste</button><button type="button" aria-pressed={chart} onClick={() => { setChart(true); if (unknown.length && !working) act.learn(unknown); }} title="Les titres placés selon leur tempo et leur tonalité">Carte des tempos</button></span>
        <button type="button" className="hw-btn xp-btn" disabled={!unknown.length || working} onClick={() => act.learn(unknown)} title="Écoute un extrait de chaque titre affiché pour en lire le tempo et la tonalité">{working ? "Lecture des tempos…" : unknown.length ? "Lire les BPM et tonalités" : "Tempos lus"}</button>
        {playing && <button type="button" className="hw-btn xp-btn" aria-pressed={fits} onClick={() => setFits(!fits)} title={`Tempo à 6 % près et tonalité qui s'accorde avec « ${playing.name} »`}>Va avec le deck {playing.side}</button>}
        <button type="button" className="hw-btn xp-btn" aria-pressed={fresh} onClick={() => setFresh(!fresh)}>Pas encore chez moi</button>
        <label>Trier <select className="prep-input" value={sort} onChange={(e) => setSort(e.target.value as Sort)}><option value="found">par pertinence</option><option value="bpm">par BPM</option><option value="short">du plus court</option><option value="long">du plus long</option></select></label>
      </div>
      {fits && !list.length && <p className="xp-empty">Aucun titre connu ne s&apos;accorde pour l&apos;instant. Retire ce filtre et lis les BPM de la liste.</p>}
      {chart ? <TempoMap songs={list} facts={facts} heard={heard} inBasket={inBasket} playing={playing} working={working} onHear={(s) => act.toggle(s, list)} /> : <ul className="xp-songs" ref={box}>
        {list.slice(0, more).map((s) => {
          const f = facts[s.id], k = known(s), h = heard?.song.id === s.id ? heard.state : null, fit = k && playing ? keyCompat(playing.camelot, k.camelot) : null, on = goes(s), kept = inBasket.has(s.id);
          return (
            <li key={s.id} tabIndex={0} data-on={h ? "" : undefined} data-fit={on ? "" : undefined} onKeyDown={(e) => keys(e, s)} aria-label={`${s.title}, ${s.artist}`}>
              <button type="button" className="xp-play" onClick={() => act.toggle(s, list)} aria-label={h === "playing" ? `Pause : ${s.title}` : `Écouter ${s.title}`}>
                { }
                {s.artwork && <img src={thumbSrc(s.artwork, 56)} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" />}
                <svg viewBox="0 0 24 24" aria-hidden data-spin={h === "loading" ? "" : undefined}>{h === "loading" ? <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="3" strokeDasharray="32 20" /> : <path fill="currentColor" d={h === "playing" ? "M7 5h4v14H7zM13 5h4v14h-4z" : "M8 5l11 7-11 7z"} />}</svg>
              </button>
              <div className="xp-name"><b title={s.title}>{s.title}</b><span>{s.artistId ? <button type="button" onClick={() => act.artist(s)}>{s.artist}</button> : s.artist}{s.album && <> · {s.albumId ? <button type="button" onClick={() => act.album(s)}>{s.album}</button> : s.album}</>}</span>{h === "error" && <em>Extrait introuvable</em>}</div>
              {(s.near ?? 0) > 1 && <span className="xp-tag" title="Il revient autour de plusieurs de tes titres">Proche de {s.near}</span>}
              {s.kind && <span className="xp-tag">{KINDS.find(([k]) => k === s.kind)![1]}</span>}
              {s.from && s.from !== "youtube" && <span className="xp-tag" title={s.from === "both" ? "Donné par spotDL et par Spotify" : "Donné par la recherche de Spotify"}>Spotify</span>}
              {inLibrary.has(s.id) && <span className="xp-tag">Chez moi</span>}
              <span className="xp-fact" data-busy={f === "busy" ? "" : undefined}>{k ? <><b>{k.bpm.toFixed(0)}</b> BPM</> : f === "busy" ? "…" : ""}</span>
              <span className="xp-key" title={fit?.label} data-level={fit?.level}>{k?.camelot}</span>
              <span className="xp-dur">{fmtDur(s.duration)}</span>
              <span className="xp-acts">
                <button type="button" className="hw-btn xp-btn" onClick={() => act.near(s)} title="Cinquante titres dans le même esprit (touche P)">Proches</button>
                {!s.kind && <button type="button" className="hw-btn xp-btn" onClick={() => act.versions(s)} title="Remix, concerts, acoustique, instrumental et autres versions de ce titre (touche V)">Versions</button>}
                {(["A", "B"] as const).map((d) => <button key={d} type="button" className="hw-btn xp-btn xp-deck" data-deck={d} data-ask={askDeck === s.id + d ? "" : undefined} onClick={() => act.deck(s, d)} title={`Charger sur le deck ${d} (touche ${d})`}>{askDeck === s.id + d ? `Remplacer ${d} ?` : d}</button>)}
                <button type="button" className="hw-btn xp-btn xp-keep" aria-pressed={kept} onClick={() => act.keep(s)} title="Mettre dans la sélection (Entrée)">{kept ? "Choisi" : "Choisir"}</button>
              </span>
            </li>);
        })}
      </ul>}
      {!chart && list.length > more && <button type="button" className="hw-btn xp-btn xp-more" onClick={() => setMore(more + 60)}>Voir les {list.length - more} suivants</button>}
    </section>
  );
}
