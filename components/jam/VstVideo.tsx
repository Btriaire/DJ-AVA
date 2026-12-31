"use client";
// « Vidéos de sons »: the sounds rebuilt by musicians in their videos, moment by moment, fed to the synthesizers with the same panel as a song.
import { useEffect, useRef, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { hush } from "@/lib/audio/vstFeed";
import { openVideo, videoId, VIDEOS, type Moment, type Video } from "@/lib/audio/vstVideo";
import type { SongRef } from "@/lib/audio/vstCuts";
import { VstFeed } from "./VstFeed";

const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;

export function VstVideo({ engine }: { engine: DJEngine }) {
  const [q, setQ] = useState(""), [list, setList] = useState<Video[]>(VIDEOS), [from, setFrom] = useState<Video | null>(null), [got, setGot] = useState<{ song: SongRef; moments: Moment[] } | null>(null), [at, setAt] = useState(0), [busy, setBusy] = useState(false), [say, setSay] = useState("");
  const asked = useRef(0); useEffect(() => { asked.current = 0; return () => { asked.current = -1; hush(); }; }, []);
  const open = async (v: Video) => {
    const n = ++asked.current, tell = (x: string) => { if (asked.current === n) setSay(x); }; hush(); setFrom(v); setGot(null); setAt(0); setBusy(true);
    try { const x = await openVideo(v, tell); if (asked.current === n) { setGot(x); tell(x.moments.length ? "" : "Aucune note nette dans cette vidéo."); } } catch (e) { tell(e instanceof Error ? e.message : "Cette vidéo n'a pas pu être lue."); }
    if (asked.current === n) setBusy(false);
  };
  const search = async () => {
    const id = videoId(q); if (id) { void open({ id, title: "Vidéo collée", by: "", sec: 0 }); return; }
    if (!q.trim()) { setList(VIDEOS); return; } const n = ++asked.current; setBusy(true); setSay("Je cherche sur YouTube…");
    const r = await fetch(`/api/youtube/search?q=${encodeURIComponent(q)}&n=30&min=10&max=900`).then((x) => x.json()).then((d: { tracks?: { id: string; title: string; artist?: string; duration?: number }[] }) => (d.tracks ?? []).map((t) => ({ id: t.id, title: t.title, by: t.artist ?? "", sec: t.duration ?? 0 }))).catch(() => null);
    if (asked.current !== n) return; setBusy(false); setSay(r ? (r.length ? "" : "Aucune vidéo de moins de 15 minutes.") : "La recherche n'a pas répondu."); if (r?.length) setList(r);
  };
  const m = got?.moments[at], song = got && m ? { ...got.song, name: `${got.song.name} ${clock(m.from)}`, span: [m.from, m.to] as [number, number] } : null;
  return (
    <>
      <div className="hw-group vx-songs">
        <form className="flex flex-wrap gap-1.5" onSubmit={(e) => { e.preventDefault(); void search(); }}><input type="search" className="vx-find" value={q} placeholder="Chercher une vidéo de sons, ou coller un lien YouTube" aria-label="Chercher une vidéo de sons, ou coller un lien YouTube" onChange={(e) => { setQ(e.target.value); if (!e.target.value) setList(VIDEOS); }} /><button type="submit" className="hw-btn px-4" disabled={busy}>Chercher</button></form>
        <div role="group" aria-label="Vidéos de sons" className="vx-films">{list.map((v) => <button type="button" key={v.id} className="hw-btn" aria-pressed={from?.id === v.id} title={v.title} onClick={() => void open(v)}><span>{v.title}</span><em>{v.by} · {clock(v.sec)}</em></button>)}</div>
      </div>
      <p role="status" className="vf-say">{say || (got ? "Choisis un moment de la vidéo : ses sons sont en dessous. « Voix » contient aussi les paroles du présentateur." : "Choisis une vidéo : ses instruments sont séparés puis posés sur le clavier. Une minute environ la première fois, puis c'est gardé.")}</p>
      {got && <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Moments de la vidéo">{got.moments.map((x, i) => <button type="button" key={x.from} className="hw-btn px-4" aria-pressed={i === at} title={`${x.notes} notes lues, de ${clock(x.from)} à ${clock(x.to)}`} onClick={() => setAt(i)}>{clock(x.from)}</button>)}<a className="hw-btn vx-link" href={`https://www.youtube.com/watch?v=${from!.id}&t=${Math.floor(m?.from ?? 0)}s`} target="_blank" rel="noreferrer" title="Ouvre la vidéo de son auteur, à ce moment">Voir la vidéo</a></div>}
      {song && <VstFeed key={`${song.hash}${song.span}`} engine={engine} song={song} />}
    </>
  );
}
