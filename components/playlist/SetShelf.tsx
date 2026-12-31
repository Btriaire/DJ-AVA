"use client";
// The home page of the sets: a wish becomes a playlist, every set as a large cover, the collections that become a set in one click, and a field to start from nothing.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent, type FormEvent } from "react";
import type { LibTrack, Playlist } from "@/lib/library";
import { beginTrackDrag, endDrag, hasAnyStudioDrag } from "@/lib/setDrag";
import { setAccent } from "@/lib/setLook";
import { facts, ideasOf, KIND_LABEL, news, setFrom, shelvesOf, shown, type Idea, type IdeaKind, type ShelfSort } from "@/lib/setShelf";
import { loadCollections } from "@/lib/smartCollections";
import { PlayDisc } from "../prep/AmbientHero";
import { fmtDur, Mosaic } from "../prep/parts";
import { SetArt } from "../prep/SetArt";
import { LIST_ACCENTS, type SetRailProps } from "./SetRail";
import { WishMaker, type WishMade } from "./WishMaker";

type Facts = ReturnType<typeof facts>;
export interface SetShelfProps extends Pick<SetRailProps, "tracks" | "playlists" | "activeId" | "stemReady" | "driving" | "onDuplicate" | "onDelete" | "onWizard" | "trash" | "onRestore"> {
  onOpen: (id: string) => void;
  onPlay: (id: string) => void;
  onCreate: (name: string, ids: string[], from?: string, left?: string[]) => void;
  onWish: (w: WishMade) => string | null; // a playlist found in the catalogue is filed: its set
  onPatch: (id: string, patch: Partial<Playlist>) => void;
  onAdd: (id: string, ids: string[]) => void;
  onDropInto: (id: string, e: DragEvent) => void;
  onDropNew: (name: string, e: DragEvent) => void;
}

const LENGTHS: [number, string][] = [[30, "30 min"], [60, "1 h"], [120, "2 h"], [0, "Tout"]];
const SORTS: [ShelfSort, string][] = [["recent", "Récents"], ["name", "Nom"], ["long", "Plus longs"], ["energy", "Plus énergiques"]];
const many = (n: number, word: string) => `${n} ${word}${n > 1 ? "s" : ""}`;
const about = (f: Facts) => [many(f.songs.length, "titre"), f.sec ? fmtDur(f.sec) : "", f.bpm ? (Math.round(f.bpm[0]) === Math.round(f.bpm[1]) ? `${Math.round(f.bpm[0])} BPM` : `${Math.round(f.bpm[0])} à ${Math.round(f.bpm[1])} BPM`) : ""].filter(Boolean).join(" · ");
const curve = (c: number[]) => `M0 24${c.map((e, i) => `L${((i / (c.length - 1)) * 100).toFixed(1)} ${(23 - e * 21).toFixed(1)}`).join("")}L100 24Z`;

// a place where songs, a collection or a set can be let go
function useDrop(drop: (e: DragEvent) => void) {
  const [over, setOver] = useState(false);
  return { "data-over": over || undefined, onDragOver: (e: DragEvent) => { if (hasAnyStudioDrag(e.dataTransfer)) { e.preventDefault(); setOver(true); } }, onDragLeave: (e: DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); }, onDrop: (e: DragEvent) => { e.preventDefault(); setOver(false); drop(e); } };
}

export function SetShelf(p: SetShelfProps) {
  const { tracks } = p, [now] = useState(() => Date.now()), [mine] = useState(loadCollections);
  const [name, setName] = useState(""), [kind, setKind] = useState<IdeaKind>("moment"), [minutes, setMinutes] = useState(60), [q, setQ] = useState(""), [sort, setSort] = useState<ShelfSort>("recent"), [shelf, setShelf] = useState<string | null>(null), [menu, setMenu] = useState<string | null>(null);
  const byId = useMemo(() => new Map(tracks.map((t) => [t.id, t])), [tracks]);
  const playlists = useMemo(() => p.playlists.filter((x) => x.trackIds.some((id) => byId.has(id))), [p.playlists, byId]); // never a set without a title
  const stemReady = p.stemReady, ideas = useMemo(() => ideasOf(tracks, mine, { now, inSets: new Set(playlists.flatMap((x) => x.trackIds)), stemReady }), [tracks, mine, now, playlists, stemReady]);
  const known = useMemo(() => new Map(playlists.map((x) => [x.id, facts(x, byId)])), [playlists, byId]);
  const kinds = [...new Set(ideas.map((i) => i.kind))], nowKind = kinds.includes(kind) ? kind : kinds[0], shelves = shelvesOf(playlists), nowShelf = shelves.some(([s]) => s === shelf) ? shelf : null;
  const list = shown(playlists, { q, sort, shelf: nowShelf }, (x) => known.get(x.id)!);
  const accent = (x: Playlist) => setAccent(x, playlists.indexOf(x), LIST_ACCENTS), drop = useDrop((e) => { p.onDropNew(name.trim(), e); setName(""); });
  const create = (e: FormEvent) => { e.preventDefault(); if (name.trim()) p.onCreate(name.trim(), []); setName(""); };
  return (
    <div className="sh">
      <WishMaker known={tracks} onKeep={p.onWish} onPlay={p.onPlay} />

      <section aria-labelledby="sh-mine">
        <div className="sh-head"><h2 id="sh-mine">Mes sets <em>{playlists.length || ""}</em></h2>
          {playlists.length > 3 && <input type="search" className="prep-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher un set" aria-label="Chercher un set" />}
          {playlists.length > 1 && <select className="prep-input" aria-label="Trier" value={sort} onChange={(e) => setSort(e.target.value as ShelfSort)}>{SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}
          {shelves.some(([s]) => s) && <div className="sh-shelves" role="group" aria-label="Étagères"><button type="button" className="hw-btn" aria-pressed={nowShelf === null} onClick={() => setShelf(null)}>Tous</button>{shelves.map(([s, n]) => <button key={s} type="button" className="hw-btn" aria-pressed={nowShelf === s} onClick={() => setShelf(s)}>{s || "Sans étagère"} · {n}</button>)}</div>}
        </div>
        {list.length ? <ul className="sh-grid">{list.map((x) => <SetCard key={x.id} p={p} set={x} f={known.get(x.id)!} accent={accent(x)} fresh={news(x, ideas).filter((id) => byId.has(id))} shelves={shelves.map(([s]) => s).filter(Boolean)} open={menu === x.id} setOpen={(o) => setMenu(o ? x.id : null)} />)}</ul>
          : <p className="sh-empty">{playlists.length ? "Aucun set ne correspond." : ideas.length ? "Aucun set pour l'instant : choisis une ambiance ci-dessus." : "Aucun set pour l'instant : choisis une ambiance ci-dessus."}</p>}
        {!!p.trash.length && <details className="sh-bin"><summary>Sets supprimés</summary>{p.trash.map((t, i) => <button key={t.at} type="button" className="hw-btn" title={t.names} onClick={() => p.onRestore(i)}>Retrouver les sets du {new Date(t.at).toLocaleString("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}</button>)}</details>}
      </section>

      {!!ideas.length && <section className="sh-ideas" aria-labelledby="sh-ideas">
        <div className="sh-head"><h2 id="sh-ideas">Piocher dans ma bibliothèque</h2>
          <div className="prep-seg" role="group" aria-label="Sorte de collection">{kinds.map((k) => <button key={k} type="button" aria-pressed={k === nowKind} onClick={() => setKind(k)}>{KIND_LABEL[k]}</button>)}</div>
          <div className="prep-seg" role="group" aria-label="Durée du set">{LENGTHS.map(([m, l]) => <button key={m} type="button" aria-pressed={m === minutes} onClick={() => setMinutes(m)}>{l}</button>)}</div>
        </div>
        <ul className="sh-strip">{ideas.filter((i) => i.kind === nowKind).map((i, n) => <IdeaCard key={i.id} idea={i} byId={byId} accent={LIST_ACCENTS[n % LIST_ACCENTS.length]} make={() => { const ids = setFrom(i, tracks, minutes, null); p.onCreate(i.name, ids, i.id, i.ids.filter((id) => !ids.includes(id))); }} />)}</ul>
      </section>}

      <section aria-labelledby="sh-own"><div className="sh-head"><h2 id="sh-own">Composer moi-même</h2></div>
      <form className="sh-new" onSubmit={create} {...drop}>
        <input className="prep-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Un artiste, un album, ou le nom du set" aria-label="Nom du nouveau set" />
        <button type="submit" className="hw-btn hw-go" disabled={!name.trim()} title="Crée le set et cherche en ligne ce qui porte ce nom">Créer et chercher en ligne</button>
        <button type="button" className="hw-btn" title="Quelques questions, et le set est prêt" onClick={p.onWizard}>Pas à pas</button>
      </form></section>
    </div>
  );
}

function IdeaCard({ idea, byId, accent, make }: { idea: Idea; byId: Map<string, LibTrack>; accent: string; make: () => void }) {
  return (
    <li className="sh-idea" style={{ "--c": accent } as CSSProperties} draggable onDragStart={(e) => beginTrackDrag(e.dataTransfer, idea.ids, { source: "category", label: idea.name, count: idea.ids.length })} onDragEnd={endDrag}>
      <div className="sh-idea-top"><Mosaic tracks={idea.ids.slice(0, 4).map((id) => byId.get(id)!)} size={88} accent={accent} /><div><h3>{idea.name}</h3><p>{many(idea.ids.length, "titre")}<br />{fmtDur(idea.sec)}</p></div></div>
      {idea.hint && <p>{idea.hint}</p>}
      <button type="button" className="hw-btn hw-go" aria-label={`En faire un set : ${idea.name}`} onClick={make}>En faire un set</button>
    </li>
  );
}

function SetCard({ p, set, f, accent, fresh, shelves, open, setOpen }: { p: SetShelfProps; set: Playlist; f: Facts; accent: string; fresh: string[]; shelves: string[]; open: boolean; setOpen: (o: boolean) => void }) {
  const drop = useDrop((e) => p.onDropInto(set.id, e)), [edit, setEdit] = useState<"name" | "shelf" | null>(null), more = useRef<HTMLButtonElement>(null), d = p.driving(set.id), live = d.A || d.B || d.relay, todo = f.songs.filter((t) => !p.stemReady(t.id)).length;
  const act = (job: () => void) => () => { job(); setOpen(false); more.current?.focus(); };
  const save = (text: string) => { const v = text.trim(); if (edit === "name") { if (v) p.onPatch(set.id, { name: v }); } else if (edit === "shelf") p.onPatch(set.id, { shelf: v || undefined }); setEdit(null); };
  useEffect(() => { if (!open) return; const key = (e: KeyboardEvent) => { if (e.key === "Escape" && !(e.target instanceof HTMLInputElement)) { setOpen(false); more.current?.focus(); } }; window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key); }, [open, setOpen]);
  return (
    <li className="sh-card" style={{ "--c": accent } as CSSProperties} data-active={p.activeId === set.id || undefined} data-live={live || undefined} draggable={edit === null} onDragStart={(e) => beginTrackDrag(e.dataTransfer, set.trackIds, { source: "set-item", setId: set.id, label: set.name, count: set.trackIds.length })} onDragEnd={endDrag} {...drop}>
      <button type="button" className="sh-open" aria-label={`Ouvrir « ${set.name} »`} onClick={() => p.onOpen(set.id)}>
        <SetArt set={set} tracks={f.songs} accent={accent} size={168} rounded={8} /><span className="sh-name">{set.name}</span><span className="sh-sub">{about(f)}</span>
      </button>
      <span className="sh-play"><PlayDisc size={36} disabled={f.songs.length < 2} label={`Lancer « ${set.name} »`} onClick={() => p.onPlay(set.id)} /></span>
      <button ref={more} type="button" className="sh-more" aria-expanded={open} aria-label={`Actions de « ${set.name} »`} onClick={() => { setOpen(!open); setEdit(null); }}><svg viewBox="0 0 16 16" aria-hidden><circle cx="3" cy="8" r="1.6" /><circle cx="8" cy="8" r="1.6" /><circle cx="13" cy="8" r="1.6" /></svg></button>
      <button type="button" className="sh-x" title="Supprimer ce set. Les titres restent dans la bibliothèque." aria-label={`Supprimer « ${set.name} »`} onClick={() => p.onDelete(set.id)}><svg viewBox="0 0 16 16" aria-hidden><path d="M4 4l8 8M12 4l-8 8" /></svg></button>
      {f.curve.length > 1 && <svg className="sh-curve" viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden><path d={curve(f.curve)} /></svg>}
      <div className="sh-marks">
        {live && <span data-on="">En lecture</span>}{set.pinned && <span>Épinglé</span>}{set.shelf && <span>{set.shelf}</span>}{todo > 0 && <span>{many(todo, "stem")} à faire</span>}
        {!!fresh.length && <><button type="button" className="hw-btn sh-news" title="Ajoute les titres arrivés dans la collection depuis" onClick={() => p.onAdd(set.id, fresh)}>+{fresh.length} {fresh.length > 1 ? "nouveaux" : "nouveau"}</button><button type="button" className="hw-btn sh-news" aria-label={`Ne plus proposer ces titres pour « ${set.name} »`} onClick={() => p.onPatch(set.id, { left: [...(set.left ?? []), ...fresh] })}>Ignorer</button></>}
      </div>
      {open && <div className="sh-menu">
        {edit ? <form onSubmit={(e) => { e.preventDefault(); save(String(new FormData(e.currentTarget).get("v"))); setOpen(false); }}>
          <input name="v" className="prep-input" autoFocus defaultValue={edit === "name" ? set.name : set.shelf ?? ""} list={edit === "shelf" ? "sh-shelves" : undefined} aria-label={edit === "name" ? "Nouveau nom" : "Nom de l'étagère"} placeholder={edit === "name" ? "Nouveau nom" : "Nom de l'étagère, vide pour l'en sortir"} onKeyDown={(e) => { if (e.key === "Escape") setEdit(null); }} />
          <datalist id="sh-shelves">{shelves.map((s) => <option key={s} value={s} />)}</datalist><button type="submit" className="hw-btn hw-go">Valider</button>
        </form> : <>
          <button type="button" className="hw-btn" onClick={() => setEdit("name")}>Renommer</button>
          <button type="button" className="hw-btn" onClick={act(() => p.onPatch(set.id, { pinned: !set.pinned }))}>{set.pinned ? "Détacher" : "Épingler en tête"}</button>
          <button type="button" className="hw-btn" onClick={() => setEdit("shelf")}>Ranger sur une étagère</button>
          <button type="button" className="hw-btn" onClick={act(() => p.onDuplicate(set.id))}>Dupliquer</button>
          <button type="button" className="hw-btn" onClick={() => p.onDelete(set.id)}>Supprimer</button>
        </>}
      </div>}
    </li>
  );
}
