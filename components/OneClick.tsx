"use client";
// One click: a mood, a length, the set is there to be seen, one button plays it. Like Deezer's Flow, but nothing is hidden.
// Two sources: the library by mood, or the whole catalogue by style or artist.
// It stays on this screen while it plays: the relay runs in the Sets view, which is always mounted (lib/relayHost.ts).
import { useEffect, useMemo, useState, useSyncExternalStore, type CSSProperties } from "react";
import { loadLibrary, type LibTrack } from "@/lib/library";
import { cleanTitle } from "@/lib/mixPlan";
import { LENGTHS, MOODS, nextDraw, pickOneClick, saveOneClick, type MoodId } from "@/lib/oneClick";
import { getRelayHost, relayHostFollow, relayHostSkipNow, relayHostStart, relayHostStop, subscribeRelayHost } from "@/lib/relayHost";
import { arcTarget } from "@/lib/setBuilder";
import { trackEnergy } from "@/lib/setEnergy";
import { STYLES } from "@/lib/explore";
import { splitTitle } from "@/lib/trackTitle";
import { useStored } from "./prep/Blocks";
import { Cover } from "./prep/parts";
import { useCatalogSet } from "./useCatalogSet";
import "./oneClick.css";

const LENGTH_NAME = { "30": "30 min", "60": "1 h", "120": "2 h" } as const;
const SHAPE = Object.fromEntries(MOODS.map((m) => [m.id, Array.from({ length: 25 }, (_, i) => `${i ? "L" : "M"}${i * 4} ${(34 - (m.arc === "flow" ? (m.id === "calm" ? 0.2 : 0.5) + Math.sin(i / 2) * 0.05 : arcTarget(m.arc, i / 24)) * 30).toFixed(1)}`).join("")]));
const long = (sec: number) => { const m = Math.round(sec / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`; };

export function SongRow({ t, n, onDrop }: { t: Pick<LibTrack, "name" | "art" | "camelot" | "bpm">; n?: number; onDrop?: () => void }) {
  const title = cleanTitle(t.name) || t.name;
  return <li><Cover art={t.art} name={t.name} camelot={t.camelot} size={44} /><b>{n !== undefined && <i>{n}</i>}<span>{title}<small>{splitTitle(t.name).artist}</small></span></b><span>{t.bpm ? `${Math.round(t.bpm)} BPM` : "tempo ?"}</span><span>{t.camelot ?? ""}</span>
    {onDrop && <button type="button" className="hw-flat" onClick={onDrop} title="Pas celui-là" aria-label={`Retirer ${title}`}><svg viewBox="0 0 24 24" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg></button>}</li>;
}

export function OneClick({ onOpenSets }: { onOpenSets: () => void }) {
  const [mood, setMood] = useStored<MoodId>("oneclick.mood", "flow", MOODS.map((m) => m.id)), [len, setLen] = useStored<(typeof LENGTHS)[number]>("oneclick.length", "60", LENGTHS), [wanted, setSource] = useStored<"mine" | "all">("oneclick.source", "mine", ["mine", "all"]);
  const [tracks] = useState(() => loadLibrary().tracks), [draw, setDraw] = useState(() => Math.floor(Math.random() * 1e6)), [dropped, setDropped] = useState<string[]>([]), [choose, setChoose] = useState(false), [sent, setSent] = useState(false), [error, setError] = useState(""), [name, setName] = useState(""), [asked, setAsked] = useState<string | null>(null);
  const live = useSyncExternalStore(subscribeRelayHost, getRelayHost, getRelayHost), minutes = Number(len), source = tracks.length < 2 ? "all" : wanted, all = source === "all";
  const cat = useCatalogSet(minutes, tracks), reading = cat.read < cat.drawn.length;
  const set = useMemo(() => {
    const from = all ? cat.drawn : tracks, by = new Map(from.map((t) => [t.id, t]));
    let left = minutes * 60;
    // the catalogue is put in order once, when every tempo is known: a list that moves cannot be read
    const list = all && reading ? from.filter((t) => { const ok = left > 0; left -= t.durationSec || 240; return ok; }) : pickOneClick(from, all ? "flow" : mood, minutes, draw).map((id) => by.get(id)!);
    return list.filter((t) => !dropped.includes(t.id));
  }, [all, cat.drawn, reading, tracks, mood, minutes, draw, dropped]);
  const total = set.reduce((s, t) => s + (t.durationSec || 240), 0), power = set.map((t) => trackEnergy(t) ?? 0.4), low = Math.min(...power), span = Math.max(0.25, Math.max(...power) - low), bpm = set.flatMap((t) => (t.bpm ? [t.bpm] : []));
  const now = MOODS.find((m) => m.id === mood)!, hue = all ? (STYLES.find((s) => s.q === cat.wish?.q)?.hue ?? 285) : now.hue;
  const onAir = live.running && live.now ? tracks.find((t) => t.id === live.now!.id && t.source === "youtube") ?? null : null;
  useEffect(() => { if (!sent) return; const t = setTimeout(() => setSent(false), live.running ? 0 : 12000); return () => clearTimeout(t); }, [sent, live.running]);

  useEffect(() => { if (!asked) return; const t = setTimeout(() => setAsked(null), 40000); return () => clearTimeout(t); }, [asked]);
  const coming = !!asked && asked === live.now?.id; // the next song is asked for, it is still on its way

  const launch = () => {
    const playing = live.running ? live.now?.id : undefined;
    const id = saveOneClick(set, all ? { name: cat.wish!.name, arc: "flow" } : now, { songs: all ? cat.songs : undefined, playing });
    if (!id) { setError("Le set n'a pas pu être enregistré. Le stockage est peut-être plein."); return; }
    if (playing ? !relayHostFollow(id) : !relayHostStart(id)) { setError(playing ? "Un enchaînement est déjà en cours. Réessaie dans quelques secondes." : "Le set n'a pas pu être lancé."); return; }
    setError(""); setSent(!playing); setAsked(playing ?? null); setChoose(false);
  };
  const other = () => { setDropped([]); if (all) cat.again(); else setDraw(nextDraw(tracks, mood, minutes, draw)); };

  if (live.running && live.now && !choose) return (
    <section className="oc oc-live" aria-label="One click">
      <Cover art={live.now.art} name={live.now.name} camelot={live.now.camelot} size={148} rounded={12} />
      <div className="oc-now"><p>En ce moment sur le deck {live.fg}</p><h2>{cleanTitle(live.now.name) || live.now.name}</h2><p>{splitTitle(live.now.name).artist}</p>
        <div className="oc-row"><button type="button" className="hw-go oc-go" disabled={live.firstLocked || coming || !live.upcoming.length} onClick={() => { setAsked(live.now!.id); relayHostSkipNow(); }}>{live.firstLocked ? "Enchaînement en cours" : coming ? "Ça arrive…" : "Titre suivant"}</button>
          <button type="button" className="hw-btn px-4" onClick={() => relayHostStop()}>Arrêter le set</button><button type="button" className="hw-btn px-4" onClick={() => { setChoose(true); setError(""); }}>Changer d&apos;ambiance</button><button type="button" className="hw-btn px-4" onClick={onOpenSets}>Voir le set entier</button></div></div>
      <div className="oc-next"><h3>Ensuite</h3>{live.upcoming.length ? <ol>{live.upcoming.slice(0, 4).map((t, i) => <SongRow key={t.id + i} t={t} />)}</ol> : <p>C&apos;est le dernier titre.</p>}</div>
    </section>
  );
  return (
    <section className="oc" aria-label="One click" style={{ "--h": hue } as CSSProperties}>
      <header className="hw-plate"><h2>One click</h2>
        <div className="prep-seg oc-len oc-src" role="group" aria-label="Où chercher les titres"><button type="button" aria-pressed={!all} disabled={tracks.length < 2} title={tracks.length < 2 ? "Ta bibliothèque est encore vide" : undefined} onClick={() => { setSource("mine"); setDropped([]); }}>Ma bibliothèque</button><button type="button" aria-pressed={all} onClick={() => { setSource("all"); setDropped([]); }}>Tout le catalogue</button></div>
        {choose && live.running && <button type="button" className="hw-btn px-4" onClick={() => setChoose(false)}>Revenir à ce qui joue</button>}</header>
      {all ? <div className="oc-wish">
        <form onSubmit={(e) => { e.preventDefault(); const q = name.trim(); if (q) { setDropped([]); void cat.go({ kind: "artist", q, name: q }); } }}><input className="prep-input" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="Un artiste que tu aimes" aria-label="Un artiste que tu aimes" /><button type="submit" className="hw-btn px-4" disabled={!name.trim()}>Dans son esprit</button>
          {onAir && <button type="button" className="hw-btn px-4" onClick={() => { setDropped([]); void cat.go({ kind: "near", q: onAir.url!, name: `Dans l'esprit de ${cleanTitle(onAir.name)}` }); }}>Dans l&apos;esprit de ce qui joue</button>}</form>
        <div role="group" aria-label="Style">{STYLES.map((s) => <button key={s.q} type="button" className="hw-btn px-4" aria-pressed={cat.wish?.q === s.q} style={{ "--h": s.hue } as CSSProperties} onClick={() => { setDropped([]); void cat.go({ kind: "style", q: s.q, name: s.name }); }}>{s.name}</button>)}</div>
      </div> : <div className="oc-moods" role="group" aria-label="Ambiance">{MOODS.map((m) => (
        <button key={m.id} type="button" className="hw-pad" aria-pressed={m.id === mood} style={{ "--h": m.hue } as CSSProperties} onClick={() => { setMood(m.id); setDropped([]); }}><svg viewBox="-2 0 100 38" preserveAspectRatio="none" aria-hidden><path d={SHAPE[m.id]} vectorEffect="non-scaling-stroke" /></svg><b>{m.name}</b><span>{m.line}</span></button>))}</div>}
      <div className="oc-body">
        <div className="oc-start">
          <div className="prep-seg oc-len" role="group" aria-label="Durée">{LENGTHS.map((l) => <button key={l} type="button" aria-pressed={l === len} onClick={() => { setLen(l); setDropped([]); if (all && cat.songs.length) cat.again(Number(l)); }}>{LENGTH_NAME[l]}</button>)}</div>
          <button type="button" className="hw-go oc-go oc-big" disabled={set.length < 2 || sent} onClick={launch}><svg viewBox="0 0 24 24" aria-hidden><path d="M7 4.5v15l12.5-7.5z" /></svg>{sent ? "Ça arrive…" : live.running ? "Enchaîner sur ce set" : "Lancer"}</button>
          <button type="button" className="hw-btn px-4" disabled={all && !cat.songs.length} onClick={other}>Proposer un autre set</button>
          {error && <p role="alert">{error}</p>}
        </div>
        <div className="oc-set">
          {set.length === 0 ? <p role="status">{cat.busy ? `Je cherche des titres pour « ${cat.wish?.name} »…` : cat.error || (all ? "Choisis un style ou donne un artiste : le set se prépare tout seul." : "Aucun titre à proposer.")}</p> : <>
            <h3 aria-live="polite">{set.length} titres, {long(total)}{bpm.length > 0 && !(all && reading) && `, de ${Math.round(Math.min(...bpm))} à ${Math.round(Math.max(...bpm))} BPM`}</h3>
            {all && reading ? <p className="oc-read" role="status">Lecture des tempos, {cat.read} sur {cat.drawn.length}. Attends la fin pour de meilleurs enchaînements, ou lance tout de suite.<progress max={cat.drawn.length} value={cat.read} aria-label="Tempos lus" /></p>
              : <div className="oc-bars" role="img" aria-label="Énergie de chaque titre du set, dans l'ordre">{set.map((t, i) => <i key={t.id} title={`${i + 1}. ${cleanTitle(t.name)}`} style={{ height: `${30 + ((power[i] - low) / span) * 70}%`, flexGrow: t.durationSec || 240 }} />)}</div>}
            <ol tabIndex={0} aria-label="Titres du set">{set.map((t, i) => <SongRow key={t.id} t={t} n={i + 1} onDrop={set.length > 2 ? () => setDropped((d) => [...d, t.id]) : undefined} />)}</ol>
            {all ? <p>Au lancement, ces titres rejoignent ta bibliothèque.</p> : !dropped.length && total < minutes * 60 - 300 && <p>Ta bibliothèque n&apos;a pas assez de titres analysés pour {LENGTH_NAME[len]}.</p>}</>}
        </div>
      </div>
    </section>
  );
}
