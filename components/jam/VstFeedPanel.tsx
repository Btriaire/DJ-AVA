"use client";
// « Vrais sons vers VST »: choose a song (deck, library, file of the Mac), its real sounds feed any synthesizer of the rack.
import { useEffect, useRef, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { refOf, songRef, songsWithStems, type Song, type SongRef } from "@/lib/audio/vstCuts";
import { addLocalTrack, loadLibrary, type LibTrack } from "@/lib/library";
import { prepareAll, usePrepRun } from "@/lib/prepAll";
import { HwButton } from "../hw/HwButton";
import { HwFrame, HwTabs, HwTop } from "../hw/HwFrame";
import { VstFeed } from "./VstFeed";
import { VstVideo } from "./VstVideo";
import "./vstPanel.css";

const AUTO = "djsynth.vstfeed.auto", bare = (s: string) => s.replace(/\.\w{2,4}$/, "");
const same = (a: SongRef | null, b: SongRef | null) => a?.hash === b?.hash && a?.model === b?.model && a?.qs === b?.qs;

export function VstFeedPanel({ engine, onLibraryChange }: { engine: DJEngine; onLibraryChange?: () => void }) {
  const [decks, setDecks] = useState<{ A: SongRef | null; B: SongRef | null; lead: "A" | "B" }>({ A: null, B: null, lead: "A" }), [song, setSong] = useState<SongRef | null>(null), [mine, setMine] = useState<{ songs: Song[]; raw: LibTrack[] }>({ songs: [], raw: [] });
  const [q, setQ] = useState(""), [wait, setWait] = useState<{ id: string; name: string } | null>(null), [say, setSay] = useState(""), [auto, setAuto] = useState(() => typeof localStorage !== "undefined" && localStorage.getItem(AUTO) === "1");
  const [src, setSrc] = useState<"song" | "video">("song"), file = useRef<HTMLInputElement>(null), run = usePrepRun(), item = wait && run.items.find((it) => it.id === wait.id), steps = item ? Object.values(item.steps) : [], over = !!item && !steps.some((s) => s === "run" || s === "wait");
  const load = () => songsWithStems().then(({ songs }) => { const has = new Set(songs.map((s) => s.id)); setMine({ songs, raw: loadLibrary().tracks.filter((t) => !has.has(t.id)) }); }, () => {});
  useEffect(() => { void load(); }, []);
  useEffect(() => { // the two decks, looked at twice a second; nothing or both play: the last one that led
    const look = () => setDecks((d) => { const A = refOf(engine.deckA), B = refOf(engine.deckB), a = engine.deckA.playing, b = engine.deckB.playing, lead = a === b ? d.lead : a ? "A" : "B"; return same(A, d.A) && same(B, d.B) && lead === d.lead ? d : { A: same(A, d.A) ? d.A : A, B: same(B, d.B) ? d.B : B, lead }; });
    look(); const id = setInterval(look, 500); return () => clearInterval(id);
  }, [engine]);
  const onDeck = decks[decks.lead] ?? decks.A ?? decks.B, shown = auto && onDeck ? onDeck : song ?? onDeck;
  useEffect(() => { // the song asked for is ready: it is opened
    if (!wait || !over) return; const failed = item?.why;
    void (async () => { const t = loadLibrary().tracks.find((x) => x.id === wait.id), r = t?.stemHash ? await songRef({ id: t.id, name: t.name, hash: t.stemHash, key: t.camelot }).catch(() => null) : null; if (r) { setSong(r); setSay(""); } else setSay(failed ?? "Ce morceau n'a pas pu être préparé."); setWait(null); void load(); })();
  }, [wait, over, item?.why]);
  const pick = (r: SongRef | null) => { if (!r) { setSay("Les stems de ce morceau ne sont plus sur le disque : prépare-le de nouveau."); return; } setAuto(false); localStorage.setItem(AUTO, "0"); setSong(r); setSay(""); };
  const prepare = (t: LibTrack) => { setWait({ id: t.id, name: bare(t.name) }); setSay(""); void prepareAll([t], ["tempo", "stems", "vst", "pads"]).then((n) => { if (!n) { setWait(null); setSay("Ce morceau est déjà prêt : choisis-le dans la liste."); void load(); } }); };
  const take = async (f: File | undefined) => { if (!f) return; try { const t = await addLocalTrack(f, f.name); onLibraryChange?.(); prepare(t); } catch (e) { setSay(e instanceof Error ? e.message : "Ce fichier ne s'ouvre pas."); } };
  const word = q.trim().toLowerCase(), fits = (n: string) => !word || n.toLowerCase().includes(word), songs = mine.songs.filter((s) => fits(s.name)).slice(0, 40), raw = word ? mine.raw.filter((t) => fits(t.name)).slice(0, 20) : [];
  return (
    <HwFrame label="Vrais sons vers VST">
      <HwTop title="Vrais sons vers VST"><span className="hw-screen vx-deck">{shown?.name ?? "Choisis un morceau"}</span></HwTop>
      <HwTabs label="D'où viennent les sons" tabs={[["song", "Un morceau"], ["video", "Vidéos de sons (YouTube)"]]} value={src} onChange={setSrc} />
      {src === "video" ? <VstVideo engine={engine} /> : <>
      <div className="vf-pick">
        <div className="vf-src" role="group" aria-label="D'où vient le morceau">
          {(["A", "B"] as const).map((s) => <button type="button" key={s} className="hw-btn vf-deck" disabled={!decks[s]} aria-pressed={!!decks[s] && shown?.hash === decks[s]!.hash} title={decks[s] ? "Prend ses sons dans ce morceau" : "Charge un morceau dont les stems sont prêts"} onClick={() => pick(decks[s])}><b>Platine {s}</b><span>{decks[s]?.name ?? "pas de stems"}</span></button>)}
          <button type="button" className="hw-btn vf-deck" disabled={!!wait} title="MP3, WAV, FLAC, M4A : il entre dans ta bibliothèque, ses stems sont séparés, puis ses sons arrivent ici" onClick={() => file.current?.click()}><b>Un fichier du Mac</b><span>MP3, WAV, FLAC…</span></button>
          <input ref={file} type="file" accept="audio/*" hidden aria-label="Fichier audio" onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ""; }} />
          <HwButton label="Suivre la platine" title="Dès qu'un morceau arrive sur la platine, ses vrais sons vont dans les VST choisis pour lui" on={auto} onClick={() => { localStorage.setItem(AUTO, auto ? "0" : "1"); setAuto(!auto); }} />
        </div>
        <div className="hw-group vx-songs">
          <input type="search" className="vx-find" value={q} placeholder="Chercher dans ta bibliothèque" aria-label="Chercher dans ta bibliothèque" onChange={(e) => setQ(e.target.value)} />
          <div role="group" aria-label="Morceaux de la bibliothèque">
            {songs.map((s) => <button type="button" key={s.hash} className="hw-btn" aria-pressed={shown?.hash === s.hash} onClick={() => void songRef(s).then(pick, () => pick(null))}><span>{bare(s.name)}</span></button>)}
            {raw.map((t) => <button type="button" key={t.id} className="hw-btn" disabled={!!wait} title="Sépare ses stems et lit ses notes, puis ouvre ses sons" onClick={() => prepare(t)}><span>{bare(t.name)}</span><em>à préparer</em></button>)}
            {!songs.length && !raw.length && <p>{word ? "Aucun morceau de ce nom." : "Aucun morceau n'a encore ses stems : cherche un titre pour le préparer, ou prends un fichier du Mac."}</p>}
          </div>
        </div>
      </div>
      {(wait || say) && <p role="status" className="vf-say">{wait ? `Je prépare « ${wait.name} » : ${steps.filter((s) => s === "ok" || s === "fail").length} étapes sur ${steps.length || 4}. Tu peux continuer à mixer.` : say}</p>}
      {shown && <VstFeed key={`${shown.hash}${shown.model}${shown.qs}${auto}`} engine={engine} song={shown} now={auto && shown === onDeck} live />}
      </>}
    </HwFrame>
  );
}
