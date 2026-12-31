"use client";
// The top of the sets: say what you want to hear (or press a tile), choose a length, the playlist is there, ready to play or to keep.
import { useId, useMemo, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import type { Song } from "@/lib/explore";
import type { LibTrack } from "@/lib/library";
import { pickOneClick } from "@/lib/oneClick";
import { AMBIANCES, lengthName, readWish, type Art } from "@/lib/wishes";
import { SongRow } from "../OneClick";
import { PlayDisc } from "../prep/AmbientHero";
import { fmtDur, Mosaic } from "../prep/parts";
import { useCatalogSet } from "../useCatalogSet";

export interface WishMade { name: string; tracks: LibTrack[]; songs: Song[]; soft: boolean }
const LENGTHS = [30, 60, 120, 180];
const secOf = (t: LibTrack) => t.durationSec || 240;

function ArtOf({ art }: { art: Art }) {
  const raw = useId();
  const maskId = `wm-sun-${raw.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  let shapes: ReactNode = null;

  switch (String(art)) {
    case "sun":
      shapes = (
        <g>
          <defs>
            <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="120" height="80">
              <rect x="0" y="0" width="120" height="80" fill="#fff" />
              <rect x="0" y="33" width="120" height="5" fill="#000" />
              <rect x="0" y="44" width="120" height="4" fill="#000" />
              <rect x="0" y="54" width="120" height="3" fill="#000" />
              <rect x="0" y="60" width="120" height="20" fill="#000" />
            </mask>
          </defs>
          <circle cx="60" cy="44" r="27" fill="currentColor" opacity="0.92" mask={`url(#${maskId})`} />
          <rect x="16" y="63" width="88" height="2.4" rx="1.2" fill="currentColor" opacity="0.5" />
          <rect x="28" y="69.5" width="64" height="2" rx="1" fill="currentColor" opacity="0.3" />
          <rect x="40" y="75" width="40" height="1.6" rx="0.8" fill="currentColor" opacity="0.18" />
        </g>
      );
      break;
    case "ripple":
      shapes = (
        <g fill="none" stroke="currentColor" strokeLinecap="round">
          <circle cx="60" cy="40" r="7" strokeWidth="3.2" opacity="0.92" />
          <circle cx="60" cy="40" r="16" strokeWidth="2.4" opacity="0.62" />
          <circle cx="60" cy="40" r="25" strokeWidth="1.8" opacity="0.4" />
          <circle cx="60" cy="40" r="34" strokeWidth="1.3" opacity="0.22" />
          <circle cx="60" cy="40" r="2.2" fill="currentColor" stroke="none" opacity="0.9" />
        </g>
      );
      break;
    case "disc":
      shapes = (
        <g>
          <circle cx="60" cy="40" r="27" fill="currentColor" opacity="0.14" />
          <circle cx="60" cy="40" r="27" fill="none" stroke="currentColor" strokeWidth="2.6" opacity="0.88" />
          <circle cx="60" cy="40" r="21" fill="none" stroke="currentColor" strokeWidth="1.3" opacity="0.45" />
          <circle cx="60" cy="40" r="16" fill="none" stroke="currentColor" strokeWidth="1.3" opacity="0.32" />
          <circle cx="60" cy="40" r="9" fill="none" stroke="currentColor" strokeWidth="4" opacity="0.75" />
          <circle cx="60" cy="40" r="2.6" fill="currentColor" opacity="0.9" />
          <path d="M60 13 A27 27 0 0 1 79 21" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" opacity="0.55" />
        </g>
      );
      break;
    case "bars":
      shapes = (
        <g fill="currentColor">
          <rect x="14" y="38" width="8" height="26" rx="4" opacity="0.45" />
          <rect x="27" y="24" width="8" height="40" rx="4" opacity="0.7" />
          <rect x="40" y="12" width="8" height="52" rx="4" opacity="0.95" />
          <rect x="53" y="30" width="8" height="34" rx="4" opacity="0.6" />
          <rect x="66" y="18" width="8" height="46" rx="4" opacity="0.85" />
          <rect x="79" y="32" width="8" height="32" rx="4" opacity="0.55" />
          <rect x="92" y="22" width="8" height="42" rx="4" opacity="0.75" />
          <rect x="14" y="68" width="86" height="2" rx="1" opacity="0.28" />
        </g>
      );
      break;
    case "wave":
      shapes = (
        <g fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
          <path d="M8 26 C 26 10, 44 42, 62 26 S 98 14, 112 30" opacity="0.86" />
          <path d="M8 42 C 26 26, 44 58, 62 42 S 98 30, 112 46" opacity="0.58" />
          <path d="M8 58 C 26 42, 44 74, 62 58 S 98 46, 112 62" opacity="0.34" />
        </g>
      );
      break;
    case "keys":
      shapes = (
        <g>
          <rect x="16" y="18" width="88" height="44" rx="5" fill="none" stroke="currentColor" strokeWidth="2.2" opacity="0.68" />
          <g stroke="currentColor" strokeWidth="1.6" opacity="0.45">
            <line x1="33.6" y1="18" x2="33.6" y2="62" />
            <line x1="51.2" y1="18" x2="51.2" y2="62" />
            <line x1="68.8" y1="18" x2="68.8" y2="62" />
            <line x1="86.4" y1="18" x2="86.4" y2="62" />
          </g>
          <g fill="currentColor" opacity="0.9">
            <rect x="29.1" y="18" width="9" height="27" rx="2" />
            <rect x="46.7" y="18" width="9" height="27" rx="2" />
            <rect x="81.9" y="18" width="9" height="27" rx="2" />
          </g>
        </g>
      );
      break;
    default:
      shapes = (
        <g fill="none" stroke="currentColor">
          <circle cx="60" cy="40" r="11" strokeWidth="3" opacity="0.85" />
          <circle cx="60" cy="40" r="24" strokeWidth="2" opacity="0.4" />
        </g>
      );
  }

  return (
    <svg
      className="wm-art"
      viewBox="0 0 120 80"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      {shapes}
    </svg>
  );
}

export function WishMaker({ known, onKeep, onPlay }: { known: LibTrack[]; onKeep: (w: WishMade) => string | null; onPlay: (id: string) => void }) {
  const [text, setText] = useState("");
  const [minutes, setMinutes] = useState(120);
  const [name, setName] = useState("");
  const [soft, setSoft] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [dropped, setDropped] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const cat = useCatalogSet(minutes, known);

  const wish = readWish(text), lengths = [...new Set([...LENGTHS, minutes])].sort((a, b) => a - b), reading = cat.read < cat.drawn.length;
  const list = useMemo(() => {
    const by = new Map(cat.drawn.map((t) => [t.id, t])); let left = minutes * 60;
    // put in order once, when every tempo is known: a list that moves cannot be read
    const all = reading ? cat.drawn.filter((t) => { const ok = left > 0; left -= secOf(t); return ok; }) : pickOneClick(cat.drawn, "flow", minutes, 1).flatMap((id) => by.get(id) ?? []);
    return all.filter((t) => !dropped.includes(t.id));
  }, [cat.drawn, reading, minutes, dropped]);

  const mark = `${name.trim()}|${list.map((t) => t.id).join()}`, [kept, setKept] = useState<{ mark: string; id: string } | null>(null), isKept = kept?.mark === mark; // the same list is filed once
  const start = (w: { name: string; asks: string[]; more: string[]; soft?: boolean }, min: number, tile: string | null) => {
    setMinutes(min); setName(w.name); setSoft(!!w.soft); setPicked(tile); setDropped([]); setError(null);
    void cat.go({ kind: "mix", q: w.name, name: w.name, asks: w.asks, more: w.more }, min);
  };
  const submit = (e: FormEvent) => { e.preventDefault(); if (wish) start(wish, wish.minutes ?? minutes, null); };
  const other = (min: number) => { setMinutes(min); if (cat.songs.length) { setDropped([]); setError(null); cat.again(min); } };
  const keep = (play: boolean) => {
    const id = isKept ? kept!.id : onKeep({ name: name.trim() || cat.wish!.name, tracks: list, songs: cat.songs, soft });
    if (!id) return setError("La playlist n'a pas pu être enregistrée. Le stockage est peut-être plein.");
    setError(null); setKept({ mark, id });
    if (play) onPlay(id);
  };

  const visibleAmbiances = showAll ? AMBIANCES : AMBIANCES.slice(0, 6);

  return (
    <section className="wm" aria-labelledby="wm-heading">
      <header className="hw-plate flex flex-wrap items-baseline gap-x-3 px-4 py-2"><h1 id="wm-heading" className="page-title">Sets</h1><span className="text-[13px]">Qu&apos;est-ce que tu veux écouter ?</span></header>
      <form className="wm-ask" onSubmit={submit}>
        <input
          type="text"
          className="prep-input"
          value={text}
          onChange={e => setText(e.target.value)}
          placeholder="Pop des années 80, zen, jazz du dimanche…"
          aria-label="Ce que tu veux écouter"
          maxLength={80}
        />
        <div className="prep-seg" role="group" aria-label="Durée">
          {lengths.map(m => (
            <button
              key={m}
              type="button"
              aria-pressed={minutes === m}
              onClick={() => other(m)}
            >
              {lengthName(m)}
            </button>
          ))}
        </div>
        <button type="submit" className="hw-btn hw-go" disabled={!wish || cat.busy}>
          Créer la playlist
        </button>
      </form>
      <ul className="wm-tiles">
        {visibleAmbiances.map(a => (
          <li key={a.id}>
            <button
              type="button"
              className="wm-tile"
              style={{ "--h": a.hue } as CSSProperties}
              aria-pressed={picked === a.id}
              onClick={() => start({ ...a, more: [] }, minutes, a.id)}
            >
              <ArtOf art={a.art} />
              <b>{a.name}</b>
              <span>{a.line}</span>
            </button>
          </li>
        ))}
      </ul>
      {AMBIANCES.length > 6 && (
        <button type="button" className="hw-btn wm-more" aria-expanded={showAll} onClick={() => setShowAll(v => !v)}>
          {showAll ? "Moins d'ambiances" : "Plus d'ambiances"}
        </button>
      )}
      {cat.wish && (
        <div className="wm-out" role="region" aria-label="Ta playlist">
          {cat.busy && (
            <p role="status">Je cherche des titres pour « {cat.wish.name} »…</p>
          )}
          {cat.error && (
            <p role="alert">{cat.error}</p>
          )}
          {error && (
            <p role="alert">{error}</p>
          )}
          {!cat.busy && !cat.error && cat.drawn.length > 0 && (
            <>
              <div className="wm-head">
                <Mosaic tracks={list.slice(0, 4)} size={112} accent="var(--sk-led)" />
                <div className="wm-head-text">
                  <input
                    type="text"
                    className="wm-name"
                    value={name}
                    maxLength={80} onChange={e => setName(e.target.value)}
                    aria-label="Nom de la playlist"
                  />
                  <p className="wm-meta">
                    {list.length} titres, {fmtDur(list.reduce((s, t) => s + secOf(t), 0))}
                  </p>
                  {reading && (
                    <div className="wm-progress">
                      <progress aria-label="Tempos lus" max={cat.drawn.length} value={cat.read} />
                      <span>Je lis les tempos pour bien enchaîner, {cat.read} sur {cat.drawn.length}. Tu peux déjà lancer.</span>
                    </div>
                  )}
                </div>
              </div>
              <div className="wm-actions">
                <PlayDisc size={56} disabled={list.length < 2} label="Lancer la playlist" onClick={() => keep(true)} />
                <span className="wm-launch-word">Lancer</span>
                <button type="button" className="hw-btn" disabled={list.length < 2 || isKept} onClick={() => keep(false)}>
                  {isKept ? "Gardée dans Mes sets" : "Garder pour plus tard"}
                </button>
                <button type="button" className="hw-btn" onClick={() => other(minutes)}>
                  D&apos;autres titres
                </button>
              </div>
              <ol tabIndex={0} aria-label="Titres de la playlist">
                {list.map((t, i) => (
                  <SongRow key={t.id} t={t} n={i + 1} onDrop={list.length > 2 ? () => setDropped((d) => [...d, t.id]) : undefined} />
                ))}
              </ol>
              <p className="wm-note">Les titres rejoignent ta bibliothèque quand tu lances ou gardes la playlist.</p>
            </>
          )}
        </div>
      )}
    </section>
  );
}
