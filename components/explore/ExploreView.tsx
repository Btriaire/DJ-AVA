"use client";
// The Explorer: the whole catalogue through spotDL, by search, by style, by link, or from artist to artist on a map.
import { IconCompass } from "@/components/Icons";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { djConsole } from "@/lib/audio/djConsole";
import { loadSong } from "@/lib/audio/loadSong";
import { KINDS, STYLES, matchRate, readLink, versionsAsk, type Kind, type ArtistCard, type ListCard, type Song } from "@/lib/explore";
import { fileSongs, songName } from "@/lib/exploreFile";
import { loadLibrary, saveLibrary, uid, type LibraryData } from "@/lib/library";
import { thumbSrc } from "@/lib/thumb";
import { splitTitle } from "@/lib/trackTitle";
import { AmbientHero, PlayDisc } from "../prep/AmbientHero";
import { Mosaic } from "../prep/parts";
import { ArtistMap } from "./ArtistMap";
import { Dig } from "./Dig";
import { Preview, type Match } from "./Preview";
import { Songs, type Ref } from "./Songs";
import { SongRail } from "./SongRail";
import { SourceBar, useSrcs } from "./SourceBar";
import type { Src } from "@/lib/srcs";
import { suggest, useForYou, usePages, usePreview, type Fact, type Page } from "./useExplore";
import "./explore.css";

type Show = "all" | "tracks" | "artists" | "albums" | "playlists";
const SHOW: [Show, string][] = [["all", "Tout"], ["tracks", "Titres"], ["artists", "Artistes"], ["albums", "Albums"], ["playlists", "Playlists"]];
const HEAD: Record<string, string> = { album: "Album", playlist: "Playlist", spotify: "Lien Spotify", radio: "Dans le même esprit", mix: "Trouvailles pour toi", versions: "Autres versions" };

function Pic({ art, name, px }: { art: string | null | undefined; name: string; px: number }) {
   
  return art ? <img src={thumbSrc(art, px)} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" /> : <i aria-hidden>{name.slice(0, 2).toUpperCase()}</i>;
}

const Cover = ({ art, name }: { art: string | null | undefined; name: string }) => <div className="xp-cover"><Pic art={art} name={name} px={150} /></div>;

export default function ExploreView({ engine, active, asked, onLibrary, onOpenSet }: { engine: DJEngine; active: boolean; asked: { q: string; n: number }; onLibrary: () => void; onOpenSet: (id: string) => void }) {
  const sink = useCallback(() => djConsole(engine).device, [engine]);
  const { page, pages, at, busy, error, maps, go: open, walk: back, basket, recent, passed, pass, setBasket } = usePages(), pre = usePreview(active, sink), { facts: read, learn } = pre;
  const [text, setText] = useState(""), [ideas, setIdeas] = useState<string[]>([]), [idea, setIdea] = useState(-1), [typing, setTyping] = useState(false), [show, setShow] = useState<Show>("all"), [kind, setKind] = useState<Kind | null>(null);
  const [lib, setLib] = useState<LibraryData>(loadLibrary), [note, setNote] = useState(""), [askDeck, setAskDeck] = useState(""), [target, setTarget] = useState("new"), [name, setName] = useState("");
  const [playing, setPlaying] = useState<Ref | null>(null), input = useRef<HTMLInputElement>(null), seen = useRef(0), [digging, setDigging] = useState<Song[] | null>(null), [matched, setMatched] = useState(false), found = useForYou(active && at < 0);
  const say = useCallback((m: string) => { setNote(m); setTimeout(() => setNote((c) => (c === m ? "" : c)), 4000); }, []);

  // the field says what the page shows: an old search never stands above an artist or a song
  const go = useCallback((op: Page["op"], q: string, title: string) => { setText((op === "find" || op === "versions") && !q.includes("\t") ? q : ""); return open(op, q, title); }, [open]);
  const walk = (i: number) => { const p = pages[i]; setText(p && (p.op === "find" || p.op === "versions") && !p.q.includes("\t") ? p.q : ""); back(i); };

  // what the public hears now: the songs found are compared with it
  useEffect(() => {
    if (!active) return;
    const look = () => {
      const side = engine.deckA.playing ? "A" : engine.deckB.playing ? "B" : null, d = side === "A" ? engine.deckA : engine.deckB;
      const now = side && d.effectiveBPM ? { side: side as "A" | "B", bpm: d.effectiveBPM, camelot: d.effectiveKey?.camelot ?? "", name: d.name } : null;
      setPlaying((p) => (JSON.stringify(p) === JSON.stringify(now) ? p : now));
    };
    const first = setTimeout(() => { look(); setLib(loadLibrary()); }, 0), id = setInterval(look, 1000);
    return () => { clearTimeout(first); clearInterval(id); };
  }, [active, engine]);
  const [srcs, flipSrc] = useSrcs();
  // another source: what is shown is asked again
  const flip = (k: Src) => { if (srcs[k] && Object.values(srcs).filter(Boolean).length < 2) { say("Garde au moins une source allumée."); return; } flipSrc(k); if (page?.op === "find" || (page?.op === "versions" && k === "youtube")) void go(page.op, page.q, page.title); };
  const search = useCallback((raw: string) => {
    const q = raw.trim(); if (!q) return;
    setTyping(false); setIdeas([]); setIdea(-1); setShow("all");
    const link = readLink(q);
    if (link) { void go(link.op, link.q, link.op === "spotify" ? "Lien Spotify" : "Lien YouTube"); } else void go("find", q, q);
  }, [go]);
  useEffect(() => { if (asked.n > seen.current) { seen.current = asked.n; const q = asked.q; const t = setTimeout(() => (q ? search(q) : input.current?.focus()), 0); return () => clearTimeout(t); } }, [asked, search]);
  useEffect(() => { // what others look for, while typing
    const q = text.trim(); if (!typing || q.length < 2 || readLink(q)) return;
    const ctl = new AbortController(), t = setTimeout(() => void suggest(q, ctl.signal).then((l) => { setIdeas(l); setIdea(-1); }, () => {}), 180);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [text, typing]);
  useEffect(() => {
    if (!active) return;
    const key = (e: KeyboardEvent) => { if (e.key === "/" && !(e.target as HTMLElement).matches("input, textarea, select")) { e.preventDefault(); input.current?.focus(); input.current?.select(); } };
    window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key);
  }, [active]);

  const inLibrary = useMemo(() => new Set(lib.tracks.filter((t) => t.source === "youtube" && t.url).map((t) => t.url!)), [lib.tracks]);
  const facts = useMemo(() => { const f: Record<string, Fact> = {}; for (const t of lib.tracks) if (t.source === "youtube" && t.url && t.bpm) f[t.url] = { bpm: t.bpm, camelot: t.camelot ?? "" }; return { ...f, ...read }; }, [lib.tracks, read]);
  const mine = useMemo(() => { const n = new Map<string, number>(); for (const t of lib.tracks) { const a = splitTitle(t.name).artist.split(/,| & | feat/i)[0].trim(); if (a) n.set(a, (n.get(a) ?? 0) + 1); } return [...n].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([a]) => a); }, [lib.tracks]);
  const inBasket = useMemo(() => new Set(basket.map((s) => s.id)), [basket]);

  const passedSet = new Set(passed), finds = found.songs.filter((s) => !passedSet.has(s.id) && !inBasket.has(s.id) && !inLibrary.has(s.id));
  // the excerpt runs at the tempo of the deck when it is asked for
  const heardFact = pre.heard ? facts[pre.heard.song.id] : undefined, rate = playing && typeof heardFact === "object" ? matchRate(playing.bpm, heardFact.bpm) : 1, { setRate } = pre;
  useEffect(() => { setRate(matched ? rate : 1); }, [matched, rate, setRate]);
  const match: Match | null = playing && typeof heardFact === "object" ? { on: matched, side: playing.side, rate, set: (on) => { setMatched(on); if (on && rate === 1 && Math.abs(playing.bpm / heardFact.bpm - 1) > 0.01) say("Tempos trop éloignés : cet extrait reste à sa vitesse."); } } : null;
  const dig = (l: Song[]) => { const left = l.filter((s) => !passedSet.has(s.id) && !inBasket.has(s.id)); if (!left.length) { say("Tu as déjà fait le tour de ces titres."); return; } pre.setChain(false); setDigging(left); };

  const file = (o: { later: boolean; set?: { id: string } | { name: string } }) => {
    const known = Object.fromEntries(basket.map((s) => { const f = facts[s.id]; return [s.id, typeof f === "object" ? f : undefined]; }));
    const r = fileSongs(loadLibrary(), basket, { ...o, facts: known, uid, now: Date.now() }); // on what is stored now: other views write there too
    if (!saveLibrary(r.data)) { say("Enregistrement impossible : le stockage du navigateur est plein."); return null; }
    setLib(r.data); onLibrary(); return r;
  };
  const deck = (s: Song, side: "A" | "B") => {
    const d = side === "A" ? engine.deckA : engine.deckB;
    if (d.playing && askDeck !== s.id + side) { setAskDeck(s.id + side); setTimeout(() => setAskDeck((c) => (c === s.id + side ? "" : c)), 3500); return; } // the public is listening to it
    setAskDeck(""); pre.stop();
    void loadSong(d, { url: `/api/youtube/stream?id=${s.id}`, name: songName(s), seconds: s.duration, link: `https://www.youtube.com/watch?v=${s.id}`, art: s.artwork ?? "", origin: { id: lib.tracks.find((t) => t.url === s.id)?.id ?? s.id, source: "youtube", url: s.id, art: s.artwork ?? undefined } });
    say(`« ${s.title} » arrive sur le deck ${side}`);
  };
  const keep = (s: Song) => setBasket((b) => (b.some((x) => x.id === s.id) ? b.filter((x) => x.id !== s.id) : [...b, s]));
  const act = {
    toggle: pre.toggle, keep, deck,
    dig, versions: (s: Song) => { setKind(null); void go("versions", versionsAsk(s), `Versions de ${s.title}`); },
    near: (s: Song) => void go("radio", s.id, s.title), artist: (s: Song) => void go("artist", s.artistId!, s.artist), album: (s: Song) => void go("album", s.albumId!, s.album ?? "Album"),
    learn: (l: Song[]) => { const todo = [...l]; void Promise.all([0, 1, 2].map(async () => { for (let s = todo.shift(); s; s = todo.shift()) await learn(s); })); }, // three at a time, as many as the server takes
  };
  const songs = (list: Song[], key: string) => list.length ? <Songs key={key} songs={list} facts={facts} heard={pre.heard} inBasket={inBasket} inLibrary={inLibrary} playing={playing} askDeck={askDeck} act={act} /> : <p className="xp-empty">Aucun titre ici.</p>;
  const people = (list: ArtistCard[]) => <div className="xp-people">{list.map((a) => <button key={a.id} type="button" onClick={() => void go("artist", a.id, a.name)}><Pic art={a.art} name={a.name} px={96} /><b>{a.name}</b></button>)}</div>;
  const lists = (l: ListCard[]) => <div className="xp-cards">{l.map((c) => <button key={c.id} type="button" onClick={() => void go(c.kind, c.id, c.title)}><Pic art={c.art} name={c.title} px={150} /><b>{c.title}</b><span>{[c.type !== "Album" && c.type, c.by, c.year].filter(Boolean).join(" · ")}</span></button>)}</div>;
  const all = (l: Song[]) => { const add = l.filter((s) => !inBasket.has(s.id)); setBasket((b) => [...b, ...add]); say(`${add.length} titre${add.length > 1 ? "s" : ""} dans la sélection`); };
  const minutes = Math.round(basket.reduce((s, x) => s + x.duration, 0) / 60);

  const body = (p: Page) => {
    if (p.op === "find") {
      const f = p.data, counts: Record<Show, number> = { all: 1, tracks: f.tracks.length, artists: f.artists.length, albums: f.albums.length, playlists: f.playlists.length }, on = (k: Show) => counts[k] > 0 && (show === "all" || show === k);
      if (!f.tracks.length && !f.videos?.length && !f.artists.length && !f.albums.length && !f.playlists.length) return <p className="xp-empty">Rien trouvé pour « {p.q} ». Essaie avec moins de mots.</p>;
      return <>
        <div className="xp-tools" role="group" aria-label="Montrer">{SHOW.map(([k, n]) => <button key={k} type="button" className="hw-btn xp-btn" aria-pressed={show === k} disabled={!counts[k]} onClick={() => setShow(k)}>{n}</button>)}</div>
        {on("artists") && <section><h3>Artistes</h3>{people(show === "all" ? f.artists.slice(0, 6) : f.artists)}</section>}
        {on("playlists") && STYLES.some((s) => s.q === p.q) && show === "all" && <section><h3>Playlists</h3>{lists(f.playlists.slice(0, 6))}</section>}
        {on("tracks") && songs(f.tracks, p.q)}
        {srcs.youtube && !!f.videos?.length && (show === "all" || show === "tracks") && <section className="xp-videos"><h3>Vidéos YouTube</h3>{songs(f.videos, `v ${p.q}`)}</section>}
        {on("albums") && <section><h3>Albums</h3>{lists(show === "all" ? f.albums.slice(0, 6) : f.albums)}</section>}
        {on("playlists") && (show !== "all" || !STYLES.some((s) => s.q === p.q)) && <section><h3>Playlists</h3>{lists(show === "all" ? f.playlists.slice(0, 6) : f.playlists)}</section>}
      </>;
    }
    if (p.op === "artist") {
      const a = p.data, map = maps[a.id];
      return <>
        {map !== "none" && (a.related.length > 0 || !map) && <section><h3>La carte autour de {a.name}</h3><ArtistMap center={a} map={map ?? null} busy={!!busy} onGo={(x) => void go("artist", x.id, x.name)} /></section>}
        {songs(a.tracks, a.id)}
        {a.albums.length > 0 && <section><h3>Disques</h3>{lists(a.albums)}</section>}
      </>;
    }
    const l = p.data;
    if (p.op === "versions") return <>{kind && !seenKind && l.tracks.length > 0 && <p className="xp-empty">Rien en « {KINDS.find(([k]) => k === kind)![1]} ». Voici les autres versions.</p>}{l.tracks.length ? songs(tracks, p.q + seenKind) : <p className="xp-empty">Aucune autre version trouvée. Essaie avec l&apos;artiste et le titre, par exemple « Daft Punk One More Time ».</p>}</>;
    return <>
      {!!l.missing?.length && <details className="xp-missing"><summary>{l.missing.length} titres introuvables</summary><p>{l.missing.join(" ; ")}</p></details>}
      {songs(l.tracks, p.op + p.q)}
    </>;
  };

  // the kinds of versions: tabs once they are found, a search on what is typed or on the artist shown otherwise
  const typed = text.trim(), about = typed && !readLink(typed) ? typed : page?.op === "artist" && !typed ? page.title : "", tabs = page?.op === "versions" && (!about || about === page.q) ? page.data.tracks : null;
  const pickKind = (k: Kind | null) => { setKind(k); if (!tabs) { setTyping(false); void go("versions", about, `Versions : ${about}`); } };

  // the page header is the one of Sets and Préparation; its round button always digs through the songs of the page
  const seenKind = page?.op === "versions" && page.data.tracks.some((s) => s.kind === kind) ? kind : null, tracks = (seenKind ? page?.data.tracks.filter((s) => s.kind === seenKind) : page?.data.tracks) ?? finds, first = tracks.find((s) => !passedSet.has(s.id) && !inBasket.has(s.id));
  const disc = <><span onPointerEnter={() => first && pre.warm(first)}><PlayDisc label="Fouiller" onClick={() => dig(tracks)} disabled={!tracks.length} /></span><span className="text-[13px] text-neutral-100">{!page && found.busy ? "Je cherche dans l'esprit de tes titres…" : "Fouiller : un titre à la fois, garde ou passe"}</span></>;
  const choose = (n: number, label: string) => <button type="button" className="hw-btn xp-btn" disabled={!tracks.length} onClick={() => all(tracks.slice(0, n))}>{label}</button>;
  const hero = () => {
    if (!page) return <AmbientHero level={1} label="Explorer" overline="Tout le catalogue" title="Explorer" cover={lib.tracks.length ? <Mosaic tracks={lib.tracks.slice(-4).reverse()} size={112} accent="var(--sk-led)" /> : <div className="grid h-[112px] w-[112px] shrink-0 place-items-center rounded-[3px] bg-well text-led"><IconCompass className="h-12 w-12" /></div>} subtitle="Des titres à découvrir, à écouter et à envoyer sur les platines." actions={found.seeds ? disc : undefined} />;
    if (page.op === "find") return <AmbientHero level={1} label={page.title} overline="Recherche" title={page.title} subtitle={`${tracks.length} titres · ${page.data.artists.length} artistes · ${page.data.albums.length} albums · ${page.data.playlists.length} playlists`} actions={disc} />;
    if (page.op === "artist") { const a = page.data; return <AmbientHero level={1} label={a.name} overline="Artiste" title={a.name} cover={<Cover art={a.art} name={a.name} />} subtitle={<>{a.fans && `${a.fans} auditeurs ou abonnés`}{a.about && <details className="xp-who"><summary>Qui est-ce ?</summary><p>{a.about}</p></details>}</>} actions={<>{disc}{choose(10, "Choisir les 10 premiers titres")}</>} />; }
    const l = page.data; return <AmbientHero level={1} label={page.title} overline={HEAD[page.op]} title={page.title} cover={<Cover art={l.art ?? l.tracks[0]?.artwork} name={page.title} />} subtitle={[l.by, l.year, `${l.tracks.length} titres`].filter(Boolean).join(" · ")} actions={<>{disc}{choose(l.tracks.length, "Tout choisir")}</>} />;
  };

  return (
    <div className="xp prep hw-panel flex min-w-0 max-w-full flex-1 flex-col gap-4 p-3 sm:p-5" data-playing={pre.heard ? "" : undefined}>
      {hero()}
      <div className="hw-panel xp-find-bar">
      <form className="xp-search" role="search" onSubmit={(e) => { e.preventDefault(); search(idea >= 0 ? ideas[idea] : text); }}>
        <svg viewBox="0 0 24 24" aria-hidden><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5 21 21" /></svg>
        <input ref={input} className="prep-input" value={text} aria-label="Chercher dans le catalogue" placeholder="Artiste, titre, style, ou lien Spotify et YouTube" autoComplete="off" spellCheck={false} role="combobox" aria-expanded={typing && ideas.length > 0} aria-controls="xp-ideas" aria-activedescendant={idea >= 0 ? `xp-idea-${idea}` : undefined}
          onChange={(e) => { setText(e.target.value); setTyping(true); if (e.target.value.trim().length < 2) setIdeas([]); }} onFocus={() => setTyping(true)} onBlur={() => setTimeout(() => setTyping(false), 150)}
          onPaste={(e) => { const t = e.clipboardData.getData("text"); if (readLink(t)) { e.preventDefault(); search(t); } }}
          onKeyDown={(e) => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (ideas.length) setIdea((i) => ((i + 1 + (e.key === "ArrowDown" ? 1 : -1) + ideas.length + 1) % (ideas.length + 1)) - 1); } else if (e.key === "Escape") { setTyping(false); setIdeas([]); } }} />
        <button type="submit" className="hw-go" disabled={!text.trim()}>Chercher</button>
        {typing && ideas.length > 0 && <ul id="xp-ideas" role="listbox">{ideas.map((x, i) => <li key={x} id={`xp-idea-${i}`} role="option" aria-selected={i === idea} onPointerDown={(e) => { e.preventDefault(); search(x); }}>{x}</li>)}</ul>}
      </form>

      <SourceBar srcs={srcs} onFlip={flip} counts={page?.op === "find" ? { spotdl: page.data.tracks.filter((t) => t.from !== "spotify").length, spotify: page.data.tracks.filter((t) => t.from === "spotify" || t.from === "both").length, youtube: page.data.videos?.length } : undefined} />

      <div className="xp-kinds" role="group" aria-label="Autres versions">
        <span>Autres versions</span>
        {tabs && <button type="button" className="hw-btn xp-btn" aria-pressed={!seenKind} onClick={() => setKind(null)}>Toutes <small>{tabs.length}</small></button>}
        {KINDS.map(([k, n]) => { const c = tabs?.filter((s) => s.kind === k).length; return <button key={k} type="button" className="hw-btn xp-btn" aria-pressed={!!tabs && seenKind === k} disabled={tabs ? !c : !about || !!busy} title={about ? undefined : "Tape d'abord un artiste ou un titre"} onClick={() => pickKind(k)}>{n}{c ? <> <small>{c}</small></> : null}</button>; })}
      </div>

      <nav className="xp-trail" aria-label="Chemin parcouru">
        <button type="button" className="hw-btn xp-btn" aria-current={at < 0 ? "page" : undefined} onClick={() => walk(-1)}>Accueil</button>
        {pages.map((p, i) => <button key={i} type="button" className="hw-btn xp-btn" aria-current={i === at ? "page" : undefined} onClick={() => walk(i)}>{p.title}</button>).slice(-8)}
        {playing && engineOrigin(engine, playing.side) && <button type="button" className="hw-btn xp-btn xp-now" onClick={() => void go("radio", engineOrigin(engine, playing.side)!, `Proches de ${playing.name}`)}>Dans l&apos;esprit du deck {playing.side}</button>}
      </nav>
      </div>

      <div className="xp-load" data-on={busy ? "" : undefined} role="status">{busy && <span>Je cherche « {busy} »…{busy === "Lien Spotify" && " Chaque titre est retrouvé un par un, compte une dizaine de secondes."}</span>}</div>
      {error && <div className="xp-error" role="alert"><p>{error.text}</p><button type="button" className="hw-btn xp-btn" onClick={error.again}>Réessayer</button></div>}

      <div className="xp-cols">
        <main>{page ? body(page) : <>
          {found.seeds && <section className="xp-you" aria-busy={found.busy}>
            <div className="xp-tools"><h3>Pour toi <small>d&apos;après ce que tu écoutes, et que tu n&apos;as pas encore</small></h3><button type="button" className="hw-btn xp-btn" disabled={found.busy} onClick={found.again}>Autre tirage</button>{finds.length > 0 && <button type="button" className="hw-btn xp-btn" onClick={() => void go("mix", found.seeds, "Pour toi")}>Tout voir en liste ({finds.length})</button>}</div>
            {found.error ? <p className="xp-empty">{found.error}</p> : <SongRail songs={finds} busy={found.busy} heardId={pre.heard?.song.id ?? null} label="Titres pour toi" kept={inBasket} askDeck={askDeck} onHear={(s) => pre.toggle(s, finds)} onKeep={keep} onDeck={deck} />}
          </section>}
          <section><h3>Par style</h3><div className="xp-styles">{STYLES.map((s) => <button key={s.q} type="button" style={{ "--h": s.hue } as CSSProperties} onClick={() => { setShow("all"); void go("find", s.q, s.name); }}>{s.name}</button>)}</div></section>
          {recent.length > 0 && <section><h3>Reprendre</h3><div className="xp-tools">{recent.map((r) => <button key={r.op + r.q} type="button" className="hw-btn xp-btn" onClick={() => void go(r.op, r.q, r.title)}>{r.title}</button>)}</div></section>}
          {mine.length > 0 && <section><h3>Tes artistes</h3><div className="xp-tools">{mine.map((a) => <button key={a} type="button" className="hw-btn xp-btn" onClick={() => search(a)}>{a}</button>)}</div></section>}
        </>}</main>
        <aside className="hw-panel xp-basket" aria-label="Sélection">
          <h3>Sélection <small>{basket.length ? `${basket.length} titre${basket.length > 1 ? "s" : ""}, ${minutes} min` : ""}</small></h3>
          {!basket.length ? <p className="xp-empty">Clique « Choisir » sur les titres qui te plaisent. Ils t&apos;attendent ici, même après fermeture.</p> : <>
            <ol>{basket.map((s) => <li key={s.id}><button type="button" className="xp-pick" onClick={() => pre.toggle(s, basket)} title="Écouter"><Pic art={s.artwork} name={s.title} px={36} /><span><b>{s.title}</b>{s.artist}</span></button><button type="button" className="xp-out" onClick={() => keep(s)} aria-label={`Retirer ${s.title}`}><svg viewBox="0 0 24 24" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg></button></li>)}</ol>
            <button type="button" className="hw-btn xp-btn" onClick={() => void go("mix", basket.slice(-6).map((s) => s.id).join(","), "Proches de ta sélection")} title="Ce qui revient autour des derniers titres choisis">Trouver des titres proches</button>
            <label>Mettre dans <select className="prep-input" value={lib.playlists.some((p) => p.id === target) ? target : "new"} onChange={(e) => setTarget(e.target.value)}><option value="new">un nouveau set</option>{lib.playlists.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
            {!lib.playlists.some((p) => p.id === target) && <input className="prep-input" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder={page?.title ?? "Nom du set"} aria-label="Nom du nouveau set" />}
            <button type="button" className="hw-go xp-main" onClick={() => { const r = file({ later: false, set: lib.playlists.some((p) => p.id === target) ? { id: target } : { name: name || page?.title || "Exploration" } }); if (r?.setId) { setBasket(() => []); setName(""); onOpenSet(r.setId); } }}>Ajouter et ouvrir le set</button>
            <button type="button" className="hw-btn xp-btn" onClick={() => { const n = basket.length; if (file({ later: true })) { setBasket(() => []); say(`${n} titres t'attendent dans Préparation`); } }}>Envoyer dans Préparation</button>
            <button type="button" className="hw-btn xp-btn" onClick={() => setBasket(() => [])}>Vider</button>
          </>}
        </aside>
      </div>
      <p className="xp-note" role="status" data-on={note ? "" : undefined}>{note}</p>
      {pre.heard && <Preview pre={pre} fact={facts[pre.heard.song.id]} kept={inBasket.has(pre.heard.song.id)} onKeep={() => keep(pre.heard!.song)} quiet={sink() !== ""} match={match} />}
      {digging && <Dig songs={digging} pre={pre} facts={facts} playing={playing} match={match} kept={inBasket} askDeck={askDeck} onKeep={(s) => { if (!inBasket.has(s.id)) keep(s); }} onPass={(s) => pass(s.id)} onBack={(s) => { if (inBasket.has(s.id)) keep(s); }} onDeck={deck} onClose={() => { setDigging(null); pre.stop(); }} />}
    </div>
  );
}
function engineOrigin(e: DJEngine, side: "A" | "B"): string | null {
  const o = (side === "A" ? e.deckA : e.deckB).origin;
  return o?.source === "youtube" && /^[\w-]{11}$/.test(o.url ?? "") ? o.url! : null;
}
