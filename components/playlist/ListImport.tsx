"use client";
// A set from a pasted list: the songs already in the library are recognised, the others are looked for online.
import { useEffect, useMemo, useRef, useState } from "react";
import type { AudiusTrack } from "@/lib/audius";
import type { LibTrack } from "@/lib/library";
import { MAX_LINES, inLibrary, parseList, wantedName, type Wanted } from "@/lib/listImport";
import { readDjFile, type DjList } from "@/lib/djLibraryFile";
import { rankOnline } from "@/lib/trackRank";
import { normalizeText } from "@/lib/trackSearch";
import { SourcePick, useSongSource } from "../SourcePick";
import { Icon, fmtDur } from "../prep/parts";

type Found = { track: AudiusTrack; sure: boolean } | "none" | "busy";

export function ListImport({ tracks, setName, onFound, onMeta, onAdd, onCreate }: { onMeta: (songs: { id: string; w: Wanted }[]) => void; tracks: LibTrack[]; setName: string | null; onFound: (t: AudiusTrack) => string; onAdd: (ids: string[]) => void; onCreate: (name: string, ids: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [lists, setLists] = useState<DjList[]>([]); // the playlists of an opened DJ library
  const [pick, setPick] = useState(0);
  const [note, setNote] = useState("");
  const [online, setOnline] = useState<Record<string, Found>>({});
  const [off, setOff] = useState<ReadonlySet<string>>(new Set());
  const [name, setName_] = useState("");
  const [busy, setBusy] = useState(false);
  const stop = useRef<AbortController | null>(null);
  const source = useSongSource();
  useEffect(() => () => stop.current?.abort(), []);

  const rows = useMemo(() => {
    const seen = new Set<string>(), given = lists[pick]?.items.filter((w) => { const k = wantedName(w); return !seen.has(k) && !!seen.add(k); }).slice(0, MAX_LINES);
    return (given ?? parseList(text)).map((w) => ({ w, key: wantedName(w), lib: inLibrary(w, tracks) }));
  }, [text, lists, pick, tracks]);
  const openFile = async (f: File) => {
    setNote(""); setOnline({}); setOff(new Set()); setPick(0); setLists([]);
    if (f.size > 300_000_000) { setNote("Ce fichier est trop gros (300 Mo au maximum)."); return; }
    const got = readDjFile(new Uint8Array(await f.arrayBuffer()), f.name);
    if ("text" in got) { setText(got.text.slice(0, 2_000_000)); return; }
    setText("");
    if (!got.lists.some((l) => l.items.length)) { setNote("Aucun titre trouvé dans ce fichier."); return; }
    setLists(got.lists); setName_(got.lists[0].name.split(" / ").pop() ?? "");
  };
  const missing = rows.filter((r) => !r.lib && (online[r.key] === undefined || online[r.key] === "none"));
  const ready = rows.filter((r) => !off.has(r.key) && (r.lib || typeof online[r.key] === "object"));

  const search = async (w: Wanted, signal: AbortSignal): Promise<Found> => {
    const q = wantedName(w);
    const res = await fetch(`/api/${source}/search?q=${encodeURIComponent(q)}&n=12&min=0&max=100000`, { signal });
    if (!res.ok) return "none";
    const list = ((await res.json()) as { tracks?: AudiusTrack[] }).tracks ?? [];
    const track = rankOnline(q, list)[0];
    if (!track) return "none";
    const said = normalizeText(`${track.artist} ${track.title}`);
    return { track, sure: normalizeText(q).split(" ").every((x) => said.includes(x)) };
  };
  const searchAll = async () => {
    const ctl = new AbortController();
    stop.current = ctl;
    setBusy(true);
    const todo = [...missing];
    const worker = async () => {
      for (let r = todo.shift(); r && !ctl.signal.aborted; r = todo.shift()) {
        const { key, w } = r;
        setOnline((o) => ({ ...o, [key]: "busy" }));
        const f = await search(w, ctl.signal).catch((): Found => "none");
        setOnline((o) => ({ ...o, [key]: f }));
        if (typeof f === "object" && !f.sure) setOff((s) => new Set(s).add(key)); // doubtful: the DJ says yes, not us
      }
    };
    await Promise.all([worker(), worker()]); // two at a time: kinder to the search service
    setBusy(false);
  };
  const ids = () => {
    const songs = ready.map((r) => { const f = online[r.key]; return { id: r.lib ? r.lib.id : typeof f === "object" ? onFound(f.track) : "", w: r.w }; }).filter((s) => s.id);
    if (songs.some((s) => s.w.bpm || s.w.camelot || s.w.cues)) onMeta(songs);
    return songs.map((s) => s.id);
  };
  const finish = () => { stop.current?.abort(); setText(""); setLists([]); setNote(""); setOnline({}); setOff(new Set()); setName_(""); setOpen(false); };

  if (!open)
    return (
      <button type="button" className="hw-btn flex items-center gap-2 self-start px-3" onClick={() => setOpen(true)}>
        <Icon name="list" size={14} /> Importer une liste (rekordbox, Traktor, Serato, M3U, texte)
      </button>
    );
  return (
    <section aria-label="Coller une liste" className="hw-panel flex flex-col gap-2 p-3">
      <div className="flex items-center gap-2">
        <h3 className="flex-1 text-[13px] font-bold text-neutral-100">Importer une liste de titres</h3>
        <label className="hw-btn flex items-center gap-1.5 px-3 focus-within:outline focus-within:outline-2">
          <Icon name="upload" size={13} /> Ouvrir un fichier
          <input type="file" className="sr-only" accept=".txt,.csv,.m3u,.m3u8,.tsv,.xml,.nml,.crate,text/*" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void openFile(f).catch(() => setNote("Ce fichier ne se lit pas.")); }} />
        </label>
        <button type="button" className="hw-flat" aria-label="Fermer" onClick={finish}><Icon name="x" size={14} /></button>
      </div>
      {note && <p role="alert" className="text-xs text-warn">{note}</p>}
      {lists.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <select className="prep-input min-h-10 min-w-0 flex-1 px-2 text-xs" aria-label="Liste à importer" value={pick} disabled={busy} onChange={(e) => { const i = Number(e.target.value); setPick(i); setOnline({}); setOff(new Set()); setName_(lists[i].name.split(" / ").pop() ?? ""); }}>
            {lists.map((l, i) => <option key={i} value={i}>{l.name} ({l.items.length} titres)</option>)}
          </select>
          <button type="button" className="hw-btn px-3" disabled={busy} onClick={() => { setLists([]); setOnline({}); setName_(""); }}>Coller du texte à la place</button>
        </div>
      ) : (
        <>
          <textarea className="prep-input min-h-28 w-full p-2 font-mono text-xs" aria-label="Liste de titres, un par ligne" placeholder={"Un titre par ligne :\nDaft Punk - One More Time\nStardust - Music Sounds Better With You"} value={text} onChange={(e) => setText(e.target.value)} />
          <details className="text-xs text-neutral-300">
            <summary className="min-h-6 cursor-pointer">Où trouver le fichier dans mon logiciel DJ ?</summary>
            <ul className="mt-1 list-disc pl-5 leading-relaxed">
              <li>rekordbox : Fichier, puis « Exporter la collection au format xml ».</li>
              <li>Traktor : Documents / Native Instruments / Traktor / collection.nml, ou clic droit sur une playlist, « Export Playlist ».</li>
              <li>Serato : Musique / _Serato_ / Subcrates, un fichier .crate par liste.</li>
            </ul>
          </details>
        </>
      )}
      {rows.length > 0 && (
        <>
          <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-300">
            <span className="flex-1" role="status">{rows.length} titre(s){rows.length === MAX_LINES ? " (maximum)" : ""} · {rows.filter((r) => r.lib).length} déjà chez toi · {ready.length} prêt(s)</span>
            <SourcePick className="hw-btn px-2.5" />
            {busy ? (
              <button type="button" className="hw-btn px-3" onClick={() => stop.current?.abort()}>Arrêter</button>
            ) : (
              <button type="button" className="hw-go px-3" disabled={missing.length === 0} onClick={() => void searchAll()}>Chercher les {missing.length} manquant(s)</button>
            )}
          </div>
          <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto" aria-label="Titres reconnus">
            {rows.map(({ key, lib }) => {
              const f = online[key];
              const hit = typeof f === "object" ? f : null;
              return (
                <li key={key}>
                  <label className="prep-row flex min-h-10 items-center gap-2 px-2 py-1 text-xs">
                    <input type="checkbox" className="h-4 w-4" disabled={!lib && !hit} checked={!off.has(key) && !!(lib || hit)} onChange={() => setOff((s) => { const n = new Set(s); if (!n.delete(key)) n.add(key); return n; })} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-neutral-100">{key}</span>
                      {hit && <span className="block truncate text-[11px] text-neutral-400">{hit.track.artist} · {hit.track.title} · {fmtDur(hit.track.duration)}</span>}
                    </span>
                    <span className="shrink-0 text-[11px] font-bold" style={{ color: lib ? "#34d399" : hit ? (hit.sure ? "#7dd3fc" : "var(--sk-led)") : "var(--sk-soft)" }}>
                      {lib ? "Chez toi" : hit ? (hit.sure ? "Trouvé" : "À vérifier") : f === "busy" ? "Recherche…" : f === "none" ? "Introuvable" : "À chercher"}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap items-center gap-2">
            {setName && <button type="button" className="hw-go px-3" disabled={!ready.length || busy} onClick={() => { onAdd(ids()); finish(); }}>Ajouter {ready.length} titre(s) à « {setName} »</button>}
            <input className="prep-input min-h-10 min-w-0 flex-1 px-2 text-xs" aria-label="Nom du nouveau set" placeholder="Nom du nouveau set" maxLength={60} value={name} onChange={(e) => setName_(e.target.value)} />
            <button type="button" className="hw-btn px-3" disabled={!ready.length || busy} onClick={() => { onCreate(name.trim() || "Liste collée", ids()); finish(); }}>Créer un set</button>
          </div>
        </>
      )}
    </section>
  );
}
