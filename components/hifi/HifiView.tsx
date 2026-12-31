"use client";
// The Hi-Fi page: an 80s stereo that plays one set, song after song. The songs are chained by the relay of the Sets view (lib/relayHost.ts), so
// they go on when another page is shown; the amplifier (lib/audio/hifi.ts) stays in the sound as long as a set started here plays.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { BOXES, hifi as hifiOf } from "@/lib/audio/hifi";
import { MAX_FX } from "@/lib/fxPlugs";
import { LIBRARY_EVENT, loadLibrary, type LibTrack } from "@/lib/library";
import { deckStep } from "@/lib/deckStep";
import { heardSong, shownPlace, type HeardSong } from "@/lib/deckHeard";
import { getRelayHost, relayHostJump, relayHostPlan, relayHostSkipNow, relayHostStart, relayHostStop, shuffled, subscribeRelayHost } from "@/lib/relayHost";
import { splitTitle } from "@/lib/trackTitle";
import { fmtDur, Mosaic } from "@/components/prep/parts";
import { Amplifier, Equaliser } from "./HifiAmp";
import { Cassette, CassetteDeck, DiscPlayer, type PlayerActs, type PlayerState, type Song } from "./HifiPlayer";
import { newRack, RackBox, RACKS } from "./HifiRacks";
import { SongShelf, STORES, type Store } from "./HifiShelf";
import { DRIVERS, HifiSpeaker } from "./HifiSpeakers";
import { StyleBody, STYLES } from "./HifiStyles";
import { Table } from "./styleParts";
import "./hifi.css";
import "./hifiFaces.css";
import "./hifiMore.css";
import "./hifiStyles.css";

const SLEEPS = [0, 15, 30, 60, 90];
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const keep = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* storage blocked: the choice lasts the session */ } };
const songOf = (t: LibTrack): Song & { dur: number } => { const { title, artist } = splitTitle(t.name); return { id: t.id, title, artist, art: t.art, dur: t.durationSec ?? 0 }; };

const inMinutes = (m: number) => Date.now() + m * 60000;
// the media keys of the keyboard drive the stereo, and the system shows the song
function mediaKeys(title: string, artist: string, keys: Partial<Record<MediaSessionAction, () => void>>): (() => void) | undefined {
  const m = navigator.mediaSession, list = Object.entries(keys) as [MediaSessionAction, () => void][];
  if (!m) return;
  m.metadata = new MediaMetadata({ title, artist });
  list.forEach(([k, f]) => m.setActionHandler(k, f));
  return () => { list.forEach(([k]) => m.setActionHandler(k, null)); m.metadata = null; };
}

const FACES = [["noir", "Noir brossé"], ["alu", "Aluminium"], ["champagne", "Champagne"], ["verre", "Verre et bleu"], ["noyer", "Bois et bleu"], ["danois", "Blanc cassé"], ["ivoire", "Ivoire"], ["titane", "Titane"], ["studio", "Studio"], ["neon", "Mini 90"]] as const;
const pick = <T extends string>(k: string, list: readonly (readonly [T, ...unknown[]])[]): T => { const v = read(k); return list.find(([id]) => id === v)?.[0] ?? list[0][0]; };

export function HifiView({ engine, active, onOpenSets }: { engine: DJEngine; active: boolean; onOpenSets: () => void }) {
  const hifi = hifiOf(engine), s = useSyncExternalStore(hifi.subscribe, hifi.getState, hifi.getState), live = useSyncExternalStore(subscribeRelayHost, getRelayHost, getRelayHost);
  const [lib, setLib] = useState(() => loadLibrary()), [chosen, setChosen] = useState(() => read("djsynth.hifi.set")), [face, setFace] = useState(() => pick("djsynth.hifi.face", FACES)), [store, setStore] = useState<Store>(() => pick("djsynth.hifi.store", STORES)), [setup, setSetup] = useState<"style" | "face" | "box" | "racks" | null>(null), [style, setStyle] = useState(() => pick("djsynth.hifi.style", STYLES));
  const [repeat, setRepeat] = useState(false), [order, setOrder] = useState<string[] | null>(null), [remain, setRemain] = useState(false), [open, setOpen] = useState(false);
  const [mine, setMine] = useState(false), [sound, setSound] = useState(false), [sleepAt, setSleepAt] = useState(0), [sleep, setSleep] = useState(0), [error, setError] = useState<string | null>(null);

  const byId = new Map(lib.tracks.map((t) => [t.id, t])), sets = lib.playlists.map((p) => ({ p, songs: p.trackIds.map((id) => byId.get(id)).filter((t): t is LibTrack => !!t) })).filter((x) => x.songs.length > 0);
  const set = sets.find((x) => x.p.id === (live.setId ?? chosen)) ?? sets[0];
  // what the ear hears rules: the song of the deck that is up, whoever started it (this page, the Console, another tab)
  const [heard, setHeard] = useState<HeardSong | null>(null), ids = live.running ? live.ids : order ?? set?.songs.map((t) => t.id) ?? [];
  const place = live.running ? shownPlace(ids, live.cur[live.fg], heard) : -1, running = place >= 0, alone = !running && heard ? heard : null; // alone: a song that belongs to no queue
  const named = (id: string): Song & { dur: number } => { const t = byId.get(id), q = [live.now, ...live.upcoming].find((x) => x?.id === id); return t ? songOf(t) : { ...splitTitle(q?.name ?? "Titre inconnu"), id, art: q?.art, dur: 0 }; };
  const songs = alone ? [{ ...splitTitle(alone.name), id: alone.id, art: alone.art || byId.get(alone.id)?.art, dur: alone.dur }] : ids.map(named), index = alone ? 0 : place, last = index === songs.length - 1;
  const total = (list: LibTrack[]) => fmtDur(list.reduce((n, t) => n + (t.durationSec ?? 0), 0)), side = heard?.side ?? live.fg, front = () => (side === "A" ? engine.deckA : engine.deckB), on = running || !!alone;

  useEffect(() => { const on = () => setLib(loadLibrary()); window.addEventListener(LIBRARY_EVENT, on); return () => window.removeEventListener(LIBRARY_EVENT, on); }, []);
  useEffect(() => { if (!active) return; const id = setTimeout(() => setLib(loadLibrary()), 0); return () => clearTimeout(id); }, [active, live.setId]); // a set made in another page
  useEffect(() => { hifi.present(active || (mine && live.running)); }, [hifi, active, mine, live.running]);
  useEffect(() => () => hifi.present(false), [hifi]);

  const halt = () => { const d = on ? front() : null; relayHostStop(); setHeard(null); engine.deckA.pause(); engine.deckB.pause(); d?.seek(0); }; // the arm goes back to its rest
  const start = (i: number, id = set?.p.id, ord = order) => {
    const n = sets.find((x) => x.p.id === id)?.songs.length ?? 0;
    if (!id || n < 2) { setError(id ? "Il faut au moins deux titres dans le set pour les enchaîner." : "Choisis d'abord un set."); return; }
    engine.resume(); setOpen(false); setError(null); setMine(true);
    engine.deckA.pause(); engine.deckB.pause(); // a jump: the song playing stops at once
    setHeard(null);
    if (!relayHostStart(id, i, { order: ord, once: !repeat, again: repeat })) setError("La lecture n'a pas pu démarrer. Réessaie dans un instant.");
  };
  const choose = (id: string) => { setChosen(id); keep("djsynth.hifi.set", id); setOrder(null); setError(null); setOpen(true); setTimeout(() => setOpen(false), 700); if ((live.running && id !== live.setId) || (alone && sound)) start(0, id, null); else if (alone) setHeard(null); };
  // a song of the queue that plays: those the mix picked by itself after the set are in no set
  const goTo = (i: number) => { if (running && (!live.setId || i >= (set?.songs.length ?? 0))) { engine.resume(); engine.deckA.pause(); engine.deckB.pause(); setHeard(null); relayHostJump(i); } else if (!alone) start(i); };
  const step = (dir: 1 | -1) => { const go = deckStep(side, dir); if (go) void go.then((ok) => { if (!ok) setError("Aucun autre titre n'est rangé sur ce deck."); }); };
  const a: PlayerActs = {
    play: () => { if (on) { engine.resume(); front().play(true); } else start(0); },
    pause: () => { engine.deckA.pause(); engine.deckB.pause(); },
    stop: halt,
    prev: () => { if (on && (front().position() > 3 || (running && index === 0))) front().seek(0); else if (alone) step(-1); else goTo(Math.max(0, index - 1)); },
    next: () => { if (alone) step(1); else if (!running) start(0); else if (last && !repeat) halt(); else if (!sound) goTo((index + 1) % songs.length); else relayHostSkipNow(); },
    goto: goTo,
    seek: (r) => { if (on) front().seek(r * Math.max(0, front().duration - 1)); },
    nudge: (sec) => { if (on) front().seek(Math.max(0, Math.min(front().duration - 1, front().position() + sec))); },
    toggleRepeat: () => { setRepeat(!repeat); if (running) relayHostPlan({ order, once: repeat, again: !repeat }); },
    toggleRandom: () => {
      // the song playing and the one already waiting come first
      const wait = (index + 1) % songs.length, first = running ? [ids[index], ids[wait]] : [];
      const mixed = order ? null : running ? shuffled([...first, ...ids.filter((_, i) => i !== index && i !== wait)], 2) : shuffled(ids, 0);
      setOrder(mixed);
      if (running) relayHostPlan({ order: mixed, once: !repeat, again: repeat });
    },
    cycleSleep: () => { const m = SLEEPS.find((x) => x > sleep) ?? 0; setSleep(m); setSleepAt(m ? inMinutes(m) : 0); },
    toggleRemain: () => setRemain(!remain),
    eject: () => setOpen(!open),
    clock: () => { const d = front(); return on ? { pos: d.position(), dur: d.duration } : { pos: 0, dur: 0 }; },
  };

  // what the timers and the keyboard's media keys do is always the latest version of the actions
  const acts = useRef(a);
  useEffect(() => { acts.current = a; });
  useEffect(() => {
    if (!active && !live.running) return;
    const look = () => {
      setHeard((was) => heardSong(engine.deckA, engine.deckB, engine.getCrossfade(), was));
      setSound(engine.deckA.playing || engine.deckB.playing);
    };
    const id = setInterval(() => {
      look();
      if (!sleepAt) return;
      const left = Math.ceil((sleepAt - Date.now()) / 60000);
      if (left > 0) setSleep(left); else { setSleep(0); setSleepAt(0); acts.current.stop(); }
    }, 250);
    return () => clearInterval(id);
  }, [engine, active, live.running, sleepAt]);
  const now = songs[index], title = (mine || (active && sound)) && now ? now.title : "", artist = now?.artist ?? "";
  useEffect(() => { if (title) return mediaKeys(title, artist, { play: () => acts.current.play(), pause: () => acts.current.pause(), nexttrack: () => acts.current.next(), previoustrack: () => acts.current.prev() }); }, [title, artist]);

  if (!active) return null;
  const st: PlayerState = { setName: alone || (running && !live.setId) ? "Console" : set?.p.name ?? "", songs, index, next: !running ? -1 : !last ? index + 1 : repeat ? 0 : -1, playing: on && sound, running: on, loading: false, repeat, random: !!order, sleep, remain };
  const look = STYLES.find(([id]) => id === style)!, rack = style === "rack", table = <Table engine={engine} side={side} look={style} st={st} a={a} />;
  const boxes = s.racks.map((x) => <RackBox key={x.uid} hifi={hifi} x={x} live={st.playing} table={rack ? table : undefined} onChange={(y) => hifi.set({ racks: s.racks.map((z) => (z.uid === y.uid ? y : z)) })} onRemove={() => hifi.set({ racks: s.racks.filter((z) => z.uid !== x.uid) })} />), top = s.racks.findIndex((x) => rack && x.id === "vinyl");
  return (
    <div className="hf-room" data-face={rack ? face : look[3]} data-style={style}>
      <div className="hf-bar">
        <h1 className="page-title">Hi-Fi</h1>
        <p>{alone || (running && !live.setId) ? "En direct de la console : les titres joués par les decks" : set ? `${set.p.name} · ${set.songs.length} titres · ${total(set.songs)}` : "Choisis un set : ses titres s'enchaînent tout seuls."}</p>
        {([["style", "Style"], ...(rack ? [["face", "Façade"]] as const : []), ...(look[4] ? [["box", "Enceintes"]] as const : []), ["racks", s.racks.length ? `Effets (${s.racks.length})` : "Effets"]] as const).map(([id, name]) => <button key={id} type="button" className={`hw-btn px-4 ${setup === id ? "hw-btn-on" : ""}`} aria-expanded={setup === id} onClick={() => setSetup(setup === id ? null : id)}>{name}</button>)}
        <button type="button" className="hw-btn hf-stop px-4" onClick={halt}>Stop</button>
      </div>
      {error && <p role="alert" className="hf-error">{error}</p>}
      {setup && <section className="hf-setup" aria-label={{ style: "Choix de la chaîne", face: "Choix de la façade", box: "Choix des enceintes", racks: "Racks d'effet" }[setup]}>
        {setup === "racks" && <p>Chaque rack ajouté se pose sous l&apos;amplificateur et traite toute la musique de la chaîne. Huit au plus à la fois.</p>}
        <div className="hf-opts">
          {setup === "style" && STYLES.map(([id, name, what, , box, Pic]) => <button key={id} type="button" className="hf-opt hf-model" aria-pressed={style === id} onClick={() => { setStyle(id); keep("djsynth.hifi.style", id); if (box) hifi.set({ box }); }}><Pic /><b>{name}</b><span>{what}</span></button>)}
          {setup === "face" && FACES.map(([id, name]) => <button key={id} type="button" className="hf-opt" data-face={id} aria-pressed={face === id} onClick={() => { setFace(id); keep("djsynth.hifi.face", id); }}><i /><b>{name}</b></button>)}
          {setup === "box" && BOXES.map(([id, name, what]) => <button key={id} type="button" className="hf-opt" data-pick={id} aria-pressed={s.box === id} onClick={() => hifi.set({ box: id })}><i className="hf-pic" style={{ backgroundImage: `url(/hifi/${DRIVERS[id].parts.at(-1)![1] || DRIVERS[id].parts.at(-2)?.[1] || "medium"}.webp)` }} /><b>{name}</b><span>{what}</span></button>)}
          {setup === "racks" && RACKS.map((r) => { const on = s.racks.some((x) => x.id === r.id); return <button key={r.id} type="button" className="hf-opt" aria-pressed={on} disabled={!on && s.racks.length >= MAX_FX} onClick={() => hifi.set({ racks: on ? s.racks.filter((x) => x.id !== r.id) : [...s.racks, newRack(r.id)] })}><i className="hf-light" /><b>{r.name}</b></button>; })}
        </div>
      </section>}
      <section className="hf-shelf" aria-label="Discothèque">
        <div className="hf-cds">
          {sets.map(({ p, songs: list }) => (
            <button key={p.id} type="button" className="hf-case" aria-pressed={p.id === set?.p.id && !alone && (!running || !!live.setId)} title={`Mettre « ${p.name} » dans la chaîne`} onClick={() => choose(p.id)}>
              <Mosaic tracks={list.slice(0, 4)} size={92} accent="oklch(0.7 0.13 200)" cover={p.cover} /><b>{p.name}</b><span>{list.length} titres · {total(list)}</span>
            </button>
          ))}
          {!sets.length && <div className="hf-none"><p>Aucun set pour l&apos;instant.</p><button type="button" className="hw-btn hw-btn-on px-4" onClick={onOpenSets}>Créer un set</button></div>}
        </div>
      </section>
      <div className="hf-stage" data-alone={!look[4] || undefined}>
        {look[4] && <HifiSpeaker hifi={hifi} live={st.playing} side="l" box={s.box} />}
        <div className="hf-rack">
          {rack ? <>{top >= 0 && boxes[top]}<DiscPlayer s={st} a={a} open={open} /><Amplifier hifi={hifi} s={s} /><Equaliser hifi={hifi} s={s} />{boxes.filter((_, i) => i !== top)}<CassetteDeck s={st} a={a} /></>
            : <><StyleBody id={style} hifi={hifi} s={s} st={st} a={a} deck={style === "blaster" ? <Cassette s={st} a={a} side="A" /> : table} />{boxes}
              <details className="hf-more"><summary>Tous les réglages : disques, surround, égaliseur</summary><DiscPlayer s={st} a={a} open={open} /><Amplifier hifi={hifi} s={s} /><Equaliser hifi={hifi} s={s} /></details></>}
        </div>
        {look[4] && <HifiSpeaker hifi={hifi} live={st.playing} side="r" box={s.box} />}
      </div>
      <section className="hf-shelf" aria-label="Titres du set">
        <header className="hf-shead"><h3>{alone ? "Sur la console" : running ? "À venir" : "Titres du set"}{order ? ", dans l'ordre aléatoire" : ""}</h3><div role="group" aria-label="Rangement">{STORES.map(([id, name]) => <button key={id} type="button" className={`hw-btn px-3 ${store === id ? "hw-btn-on" : ""}`} aria-pressed={store === id} onClick={() => { setStore(id); keep("djsynth.hifi.store", id); }}>{name}</button>)}</div></header>
        <SongShelf songs={songs} index={index} repeat={repeat} store={store} onPlay={goTo} />
      </section>
    </div>
  );
}
