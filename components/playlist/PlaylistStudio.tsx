"use client";

import { Glyph } from "../Icons";
import { SetArt } from "../prep/SetArt";
import { SetEditor } from "../prep/SetEditor";
import { setAccent } from "@/lib/setLook";
import { useEffect, useMemo, useState, type DragEvent, type KeyboardEvent, type ReactNode } from "react";
import { Icon, Mosaic, fmtDur, keyCompat } from "../prep/parts";
import { type JourneyStep } from "../prep/Journey";
import { DeckStrip, type DeckStripProps } from "./DeckStrip";
import { LibraryPane, type LibraryPaneProps } from "./LibraryPane";
import { SetDetail, type SetDetailProps } from "./SetDetail";
import { type SetRailProps } from "./SetRail";
import { CategoryDock, type CategoryFilter, type CategoryKind } from "./CategoryDock";
import { TRANSITION_LABEL } from "@/lib/transitions";
import type { AudiusTrack } from "@/lib/audius";
import ArtistSearch from "./ArtistSearch";
import { ListImport } from "./ListImport";
import type { Wanted } from "@/lib/listImport";
import {
  beginTrackDrag,
  endDrag,
  hasAnyStudioDrag,
  readOnlineDrag,
  readTrackDrag,
} from "@/lib/setDrag";
import { DECK_COLOR, type Side } from "./types";
import { SetShelf } from "./SetShelf";
import type { WishMade } from "./WishMaker";
import "./playlist.css";

export interface PlaylistStudioProps {
  decks: DeckStripProps;
  rail: SetRailProps;
  detail: SetDetailProps;
  library: LibraryPaneProps;
  extras: ReactNode;
  journey: JourneyStep[];
  onListFound: (t: AudiusTrack) => string; // files a found track, returns its id
  onListMeta: (songs: { id: string; w: Wanted }[]) => void; // tempo, key and markers read in another DJ software
  onWish: (w: WishMade) => string | null; // the new set
  onCreateWith: (name: string, ids: string[], from?: string, left?: string[]) => void; // from: the collection it comes from, left: the songs of it that were not taken
  onAddFound: (t: AudiusTrack) => void; // a track found by artist, filed in the library and added to the open set
  wizard: ReactNode | null;
}

type SetMode = "titles" | "mix";
type SourceTab = "library" | "search" | "import";

const EXPRESS_MIX = [
  { label: "Coupe", type: "cut" as const, sec: 0 },
  { label: "Fondu 8s", type: "fade" as const, sec: 8 },
  { label: "Club 12s", type: "filter" as const, sec: 12 },
  { label: "Doux 20s", type: "smooth" as const, sec: 20 },
] as const;

function CompactSetList({
  rail,
  onSelectSet,
  onRemove,
  onDropIntoSet,
  onDropNewSet,
  categoryFilter,
  onCategoryFilter,
  onCategoryAssign,
  onOnlineCategoryAssign,
}: {
  rail: SetRailProps;
  onSelectSet: (id: string) => void;
  onRemove: (id: string) => void;
  onDropIntoSet: (targetSetId: string, e: DragEvent) => void;
  onDropNewSet: (typedName: string, e: DragEvent) => void;
  categoryFilter: CategoryFilter | null;
  onCategoryFilter: (f: CategoryFilter | null) => void;
  onCategoryAssign: (ids: string[], kind: CategoryKind, value: string, label?: string) => void;
  onOnlineCategoryAssign: (track: AudiusTrack, kind: CategoryKind, value: string) => void;
}) {
  const [name, setName] = useState("");
  const [q, setQ] = useState("");
  const [overId, setOverId] = useState<string | null>(null);
  const [overNew, setOverNew] = useState(false);
  const [showTrash, setShowTrash] = useState(false);

  const trackMap = useMemo(() => new Map(rail.tracks.map((t) => [t.id, t])), [rail.tracks]);

  const create = () => {
    const n = name.trim() || `Set ${rail.playlists.length + 1}`;
    rail.onCreate(n);
    setName("");
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") create();
  };

  const list = rail.playlists.filter(
    (p) => !q.trim() || p.name.toLowerCase().includes(q.trim().toLowerCase()),
  );

  return (
    <aside className="pl-sidebar flex flex-col gap-2.5" aria-label="Mes sets et catégories">
      <div className="hw-panel flex flex-col gap-2 p-2.5">
        <div className="flex items-center justify-between gap-1.5">
          <span className="hw-cap">Mes sets ({rail.playlists.length})</span>
          <button
            type="button"
            className="hw-btn inline-flex items-center gap-1 px-2 text-[11px]"
            onClick={rail.onWizard}
            title="Assistant de création de set en 4 étapes"
          >
            <Icon name="plus" size={12} />
            <span>Assistant</span>
          </button>
        </div>

        <div
          className="pl-drop-zone flex gap-1 rounded-lg"
          data-over={overNew || undefined}
          title="Tape un nom ou glisse un titre / une catégorie ici pour créer un nouveau set directement"
          onDragOver={(e) => {
            if (!hasAnyStudioDrag(e.dataTransfer)) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = "copy";
            setOverNew(true);
          }}
          onDragLeave={() => setOverNew(false)}
          onDrop={(e) => {
            if (!hasAnyStudioDrag(e.dataTransfer)) return;
            e.preventDefault();
            setOverNew(false);
            onDropNewSet(name.trim(), e);
            setName("");
          }}
        >
          <input
            className="prep-input h-8 min-w-0 flex-1 px-2 text-xs"
            placeholder={overNew ? "Relâche pour créer le set…" : "Nouveau set (ou glisse ici)…"}
            aria-label="Nom du nouveau set"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={onKey}
          />
          <button
            type="button"
            className="hw-go h-8 px-2.5 text-xs font-bold"
            onClick={create}
            title="Créer un nouveau set"
            aria-label="Créer un nouveau set"
          >
            +
          </button>
        </div>

        {rail.playlists.length >= 5 && (
          <input
            type="search"
            className="prep-input h-8 px-2 text-xs"
            placeholder="Filtrer mes sets…"
            aria-label="Filtrer mes sets"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        )}

        {rail.playlists.length === 0 ? (
          <p className="rounded-lg border border-dashed border-line px-2.5 py-4 text-center text-[11px] text-neutral-500">
            Crée ton premier set ci-dessus ou glisse une catégorie / un titre dessus.
          </p>
        ) : (
          <ul className="flex max-h-[42vh] flex-col gap-1.5 overflow-y-auto">
            {list.map((p, idx) => {
              const active = p.id === rail.activeId;
              const driving = rail.driving(p.id);
              const live = driving.A || driving.B || driving.relay;
              const pTracks = p.trackIds.map((id) => trackMap.get(id)).filter((t): t is NonNullable<typeof t> => !!t);
              const count = p.trackIds.length;
              const dur = pTracks.reduce((sum, t) => sum + (t.durationSec ?? 0), 0);

              return (
                <li
                  key={p.id}
                  draggable={count > 0}
                  data-active={active}
                  data-over={overId === p.id}
                  className="pl-set prep-drop flex cursor-grab items-center gap-2 rounded-lg border border-transparent p-1.5 active:cursor-grabbing"
                  title={count > 0 ? `Glisse « ${p.name} » vers un autre set (fusionner), une catégorie (classer tous ses titres), ou une platine A/B` : `Dépose des titres ou une catégorie dans « ${p.name} »`}
                  onDragStart={(e) => {
                    if (!count) {
                      e.preventDefault();
                      return;
                    }
                    beginTrackDrag(e.dataTransfer, p.trackIds, {
                      source: "set-item",
                      setId: p.id,
                      label: p.name,
                      count: p.trackIds.length,
                    });
                  }}
                  onDragEnd={() => {
                    endDrag();
                    setOverId(null);
                  }}
                  onDragOver={(e) => {
                    if (hasAnyStudioDrag(e.dataTransfer)) {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = e.shiftKey ? "move" : "copy";
                      setOverId(p.id);
                    }
                  }}
                  onDragLeave={() => {
                    if (overId === p.id) setOverId(null);
                  }}
                  onDrop={(e) => {
                    if (!hasAnyStudioDrag(e.dataTransfer)) return;
                    e.preventDefault();
                    setOverId(null);
                    onDropIntoSet(p.id, e);
                  }}
                >
                  <button
                    type="button"
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    aria-current={active ? "true" : undefined}
                    onClick={() => onSelectSet(p.id)}
                  >
                    <SetArt set={p} tracks={pTracks} accent={setAccent(p, idx, ["#22d3ee", "#34d399", "#ffcc00", "#a78bfa", "#f97316"])} size={48} rounded={7} />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-bold text-neutral-100" title={p.name}>{p.name}</span>
                        {live && (
                          <span
                            className="h-2 w-2 shrink-0 rounded-full motion-safe:animate-pulse"
                            style={{ background: driving.relay ? "var(--sk-led)" : driving.A ? DECK_COLOR.A : DECK_COLOR.B }}
                            title="En lecture"
                          />
                        )}
                      </span>
                      <span className="truncate text-[10px] text-neutral-400 tabular-nums">
                        {count} titre{count > 1 ? "s" : ""} · {fmtDur(dur)}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    className="hw-flat shrink-0 p-1"
                    disabled={count < 2}
                    title={count < 2 ? "Ajoute au moins 2 titres pour lancer le relais" : `Lancer « ${p.name} » en relais A↔B`}
                    aria-label={`Lancer « ${p.name} » en relais`}
                    onClick={() => rail.onPlay("relay", p.id)}
                  >
                    <Icon name="play" size={14} />
                  </button>
                  <button type="button" className="hw-flat shrink-0 p-1" title="Supprimer ce set. Les titres restent dans la bibliothèque." aria-label={`Supprimer « ${p.name} »`} onClick={() => onRemove(p.id)}>
                    <Icon name="x" size={14} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {rail.trash.length > 0 && (
          <div className="border-t border-line pt-2">
            <button
              type="button"
              className="hw-btn w-full px-2 text-[11px]"
              aria-expanded={showTrash}
              onClick={() => setShowTrash((v) => !v)}
            >
              Corbeille ({rail.trash.length})
            </button>
            {showTrash && (
              <ul className="mt-1.5 flex flex-col gap-1">
                {rail.trash.map((t, i) => (
                  <li key={t.at} className="flex items-center justify-between gap-1 text-[11px] text-neutral-400">
                    <span className="truncate" title={t.names}>{t.names || `${t.count} set(s)`}</span>
                    <button type="button" className="hw-btn shrink-0 px-1.5 text-[10px]" onClick={() => rail.onRestore(i)}>
                      Restaurer
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      <CategoryDock
        tracks={rail.tracks}
        activeFilter={categoryFilter}
        onFilter={onCategoryFilter}
        onDropAssign={onCategoryAssign}
        onDropOnlineAssign={onOnlineCategoryAssign}
      />
    </aside>
  );
}

export function PlaylistStudio({ decks, rail, detail, library, extras, wizard, onAddFound, onListFound, onListMeta, onCreateWith, onWish }: PlaylistStudioProps) {
  const [home, setHome] = useState(true); // the shelf of the sets; a click on a set opens it
  const [setMode, setSetMode] = useState<SetMode>("titles");
  const [sourceTab, setSourceTab] = useState<SourceTab>("library");
  const [showLibrary, setShowLibrary] = useState(true);
  const [showDecks, setShowDecks] = useState(false);
  const [editingLook, setEditingLook] = useState(false);
  const [showMoreActions, setShowMoreActions] = useState(false);
  const [renamingTitle, setRenamingTitle] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<"clear" | "delete" | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter | null>(null);
  const [overDeckBtn, setOverDeckBtn] = useState<"relay" | Side | null>(null);
  const [toast, setToast] = useState<string | null>(null), [gone, setGone] = useState<string | null>(null), [ask, setAsk] = useState(""), removeSet = (id: string) => { const s = rail.playlists.find((x) => x.id === id); rail.onDelete(id); if (s) setGone(s.name); }; // gone: the set just removed, one click brings it back; ask: what the online search starts with
  useEffect(() => { if (!gone) return; const t = setTimeout(() => setGone(null), 8000); return () => clearTimeout(t); }, [gone]);

  const flash = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  };

  const assignCategory = (ids: string[], kind: CategoryKind, value: string, sourceLabel?: string) => {
    if (!ids.length) return;
    if (kind === "tag") {
      library.onMark(ids, { addTags: [value] });
    } else {
      for (const id of ids) library.onSetField(id, kind, value);
    }
    const kindFr = kind === "theme" ? "Thème" : kind === "group" ? "Groupe" : "Tag";
    flash(`${sourceLabel ? `${sourceLabel} → ` : `${ids.length} titre(s) → `}${kindFr} « ${value} »`);
  };

  const assignOnlineCategory = (track: AudiusTrack, kind: CategoryKind, value: string) => {
    const id = onListFound(track);
    if (!id) return;
    assignCategory([id], kind, value, track.title);
  };

  const handleDropIntoSet = (targetSetId: string, e: DragEvent) => {
    const targetName = rail.playlists.find((p) => p.id === targetSetId)?.name ?? "le set";
    const online = readOnlineDrag<AudiusTrack>(e.dataTransfer);
    const { ids, meta } = readTrackDrag(e.dataTransfer);
    endDrag();
    if (online) {
      const id = onListFound(online);
      if (id) {
        rail.onDropTracks(targetSetId, [id]);
        flash(`« ${online.title} » ajouté dans « ${targetName} »`);
      }
      return;
    }
    if (!ids.length) return;
    if (meta?.source === "set-item" && meta.setId === targetSetId) return;
    rail.onDropTracks(targetSetId, ids);
    if (e.shiftKey && meta?.source === "set" && meta.setId === selectedSet && meta.setId !== targetSetId) {
      for (const id of ids) detail.onRemove(id);
      flash(`${ids.length} titre(s) déplacé(s) vers « ${targetName} »`);
    } else {
      flash(`${meta?.label ? `${meta.label}` : `${ids.length} titre(s)`} ajouté(s) dans « ${targetName} »`);
    }
  };

  const handleDropNewSet = (typedName: string, e: DragEvent) => {
    const online = readOnlineDrag<AudiusTrack>(e.dataTransfer);
    const { ids, meta } = readTrackDrag(e.dataTransfer);
    endDrag();
    if (online) {
      const id = onListFound(online);
      if (id) {
        const name = typedName || online.artist || online.title;
        onCreateWith(name, [id]);
        flash(`Nouveau set « ${name} » créé`);
      }
      return;
    }
    if (!ids.length) return;
    const baseName = typedName || meta?.categoryValue || meta?.label || `Set ${rail.playlists.length + 1}`;
    onCreateWith(baseName, ids);
    flash(`Nouveau set « ${baseName} » créé (${ids.length} titre(s))`);
  };

  const handleDeckBtnDrop = (dest: "relay" | Side, e: DragEvent) => {
    if (!hasAnyStudioDrag(e.dataTransfer)) return;
    e.preventDefault();
    setOverDeckBtn(null);
    const online = readOnlineDrag<AudiusTrack>(e.dataTransfer);
    const { ids, meta } = readTrackDrag(e.dataTransfer);
    endDrag();
    if (online) {
      const id = onListFound(online);
      if (id && dest !== "relay") {
        library.onLoad(id, dest);
        flash(`« ${online.title} » chargé sur Deck ${dest}`);
      }
      return;
    }
    if (meta?.source === "set-item" && meta.setId) {
      rail.onPlay(dest, meta.setId);
      flash(dest === "relay" ? `Set « ${meta.label ?? ""} » lancé en relais A↔B` : `Set « ${meta.label ?? ""} » chargé sur Deck ${dest}`);
      return;
    }
    if (dest !== "relay" && ids[0]) {
      library.onLoad(ids[0], dest);
      flash(`${meta?.label ?? "Titre"} chargé sur Deck ${dest}`);
    } else if (dest === "relay" && ids.length >= 2) {
      const name = meta?.categoryValue || meta?.label || `Mix express`;
      onCreateWith(name, ids);
      flash(`Set « ${name} » créé (${ids.length} titres) — prêt pour le relais`);
    }
  };

  useEffect(() => {
    if (!showMoreActions) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") setShowMoreActions(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showMoreActions]);

  const setTracks = (detail.playlist?.trackIds ?? [])
    .map((id) => detail.tracks.find((t) => t.id === id))
    .filter((t): t is NonNullable<typeof t> => !!t);
  const selectedSet = detail.playlist?.id ?? null;

  const readyCount = setTracks.filter((track) => detail.stemOf(track.id).state === "done").length;
  const missingStemIds = setTracks.filter((track) => detail.stemOf(track.id).state !== "done").map((t) => t.id);
  const totalSec = setTracks.reduce((sum, track) => sum + (track.durationSec || 0), 0);
  const bpmValues = setTracks.map((track) => track.bpm).filter((bpm): bpm is number => bpm !== undefined && bpm !== null && bpm > 0);
  const bpmRange = bpmValues.length > 0 ? `${Math.round(Math.min(...bpmValues))}–${Math.round(Math.max(...bpmValues))} BPM` : "BPM —";
  const goodLinks = setTracks.slice(1).filter((t, i) => {
    const lv = keyCompat(setTracks[i].camelot, t.camelot).level;
    return lv === "same" || lv === "good" || lv === "boost";
  }).length;
  const deckActive = decks.relay || detail.driving.A || detail.driving.B || detail.driving.relay;
  const decksVisible = showDecks || deckActive;

  const handleSetSelect = (id: string) => {
    rail.onSelect(id);
    setConfirmAction(null);
    setEditingLook(false);
    setShowMoreActions(false);
    setRenamingTitle(null);
  };

  const activeTransition = detail.playlist?.transitionType ?? "fade";
  const activeSec = detail.playlist?.transitionSec ?? 12;
  const planOn = !!detail.playlist?.mixPlan && detail.playlist?.dj?.auto !== false;

  const listImport = (
    <ListImport
      tracks={detail.tracks}
      setName={detail.playlist?.name ?? null}
      onFound={onListFound}
      onMeta={onListMeta}
      onAdd={(ids) => detail.onAddTracks(ids)}
      onCreate={(name, ids) => {
        onCreateWith(name, ids);
        setSetMode("titles");
      }}
    />
  );

  const undo = gone && <div role="status" className="sh-gone">« {gone} » est supprimé.<button type="button" className="hw-btn hw-go" onClick={() => { rail.onRestore(0); setGone(null); }}>Annuler</button></div>;
  if (home && !wizard) return (
    <div className="prep hw-panel flex flex-1 flex-col gap-3 p-3 sm:p-4">
      <SetShelf tracks={rail.tracks} playlists={rail.playlists} activeId={rail.activeId} stemReady={rail.stemReady} driving={rail.driving}
        onOpen={(id) => { handleSetSelect(id); setHome(false); }} onPlay={(id) => { rail.onPlay("relay", id); handleSetSelect(id); setHome(false); }} onCreate={(name, ids, from, left) => { onCreateWith(name, ids, from, left); if (!ids.length) { setSourceTab("search"); setAsk(name); } setHome(false); }}
        onWish={(w) => { const id = onWish(w); if (id) flash(`« ${w.name} » est dans Mes sets`); return id; }}
        onPatch={rail.onUpdateSet} onAdd={(id, ids) => { rail.onDropTracks(id, ids); flash(ids.length > 1 ? `${ids.length} titres ajoutés` : "1 titre ajouté"); }} onDuplicate={rail.onDuplicate} onDelete={removeSet} onWizard={rail.onWizard}
        trash={rail.trash} onRestore={rail.onRestore} onDropInto={handleDropIntoSet} onDropNew={handleDropNewSet} />
      {undo}
      {toast && (
        <div
          role="status"
          className="fixed bottom-6 right-6 z-50 max-w-sm rounded-xl px-4 py-2.5 text-xs font-semibold text-neutral-100"
          style={{
            background: "var(--sk-group)",
            border: "1px solid var(--sk-led)",
            boxShadow: "0 10px 30px rgba(0,0,0,.6)",
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );

  return (
    <div className="prep hw-panel flex flex-1 flex-col gap-3 p-3 sm:p-4">
      <button type="button" className="hw-btn self-start px-4" onClick={() => setHome(true)}>‹ Mes sets</button>
      {/* Unified DJ Set Command Bar: open set summary + immediate deck/relay controls */}
      <header className="pl-topbar hw-panel">
        <div className="flex min-w-0 items-center gap-3">
          {detail.playlist ? (
            <SetArt set={detail.playlist} tracks={setTracks} accent={setAccent(detail.playlist, 0, ["#22d3ee"])} size={84} rounded={10} />
          ) : (
            <Mosaic tracks={setTracks} size={84} accent="var(--sk-led)" />
          )}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              {detail.playlist && renamingTitle !== null ? (
                <input
                  className="prep-input h-8 max-w-[260px] px-2 text-sm font-black"
                  value={renamingTitle}
                  autoFocus
                  aria-label="Renommer le set"
                  onChange={(e) => setRenamingTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      const clean = renamingTitle.trim();
                      if (clean && clean !== detail.playlist!.name) detail.onRename(clean);
                      setRenamingTitle(null);
                    } else if (e.key === "Escape") {
                      setRenamingTitle(null);
                    }
                  }}
                  onBlur={() => {
                    const clean = renamingTitle.trim();
                    if (clean && clean !== detail.playlist!.name) detail.onRename(clean);
                    setRenamingTitle(null);
                  }}
                />
              ) : detail.playlist ? (
                <button
                  type="button"
                  className="group flex min-w-0 items-center gap-1.5 text-left"
                  title="Cliquer pour renommer ce set"
                  onClick={() => setRenamingTitle(detail.playlist!.name)}
                >
                  <h1 className="page-title truncate text-white">{detail.playlist.name}</h1>
                  <Icon name="edit" size={13} className="shrink-0 text-neutral-500 group-hover:text-neutral-200" />
                </button>
              ) : (
                <h1 className="page-title truncate text-white">Aucun set ouvert</h1>
              )}
              {/* Compact set switcher on smaller viewports where the sidebar stacks */}
              {rail.playlists.length > 0 && (
                <select
                  className="prep-input h-7 max-w-[190px] px-2 text-xs font-semibold xl:hidden"
                  value={selectedSet ?? ""}
                  aria-label="Changer de set"
                  onChange={(e) => {
                    if (e.target.value) handleSetSelect(e.target.value);
                  }}
                >
                  {!selectedSet && <option value="">Choisir un set…</option>}
                  {rail.playlists.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.trackIds.length})
                    </option>
                  ))}
                </select>
              )}
            </div>
            <p className="truncate text-xs text-neutral-400 tabular-nums">
              {detail.playlist
                ? !setTracks.length ? "Ajoute un premier titre : le set rejoindra alors tes sets" : `${setTracks.length} titre(s) · ${fmtDur(totalSec)} · ${bpmRange} · stems ${readyCount}/${setTracks.length}${setTracks.length > 1 ? ` · harmonie ${goodLinks}/${setTracks.length - 1}` : ""}`
                : "Crée un set à gauche, ajoute des titres à droite, puis lance le relais A↔B."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {selectedSet && (
            <>
              <span
                data-over={overDeckBtn === "relay" || undefined}
                className="pl-drop-btn inline-flex rounded-md"
                onDragOver={(e) => {
                  if (!hasAnyStudioDrag(e.dataTransfer)) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "copy";
                  setOverDeckBtn("relay");
                }}
                onDragLeave={() => setOverDeckBtn(null)}
                onDrop={(e) => handleDeckBtnDrop("relay", e)}
              >
                <button
                  type="button"
                  className={`hw-go inline-flex items-center gap-1.5 px-3.5 text-xs font-bold ${detail.driving.relay ? "hw-btn-on" : ""}`}
                  disabled={setTracks.length < 2}
                  title={setTracks.length < 2 ? "Ajoute au moins 2 titres ou glisse un set / une catégorie ici" : "Lancer le set en relais A↔B (ou glisse un autre set ici)"}
                  onClick={() => rail.onPlay("relay", selectedSet)}
                >
                  <Icon name="swap" size={14} />
                  <span>{detail.driving.relay ? "Relais actif" : "Relais A↔B"}</span>
                </button>
              </span>
              <span
                data-over={overDeckBtn === "A" || undefined}
                className="pl-drop-btn inline-flex rounded-md"
                onDragOver={(e) => {
                  if (!hasAnyStudioDrag(e.dataTransfer)) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "copy";
                  setOverDeckBtn("A");
                }}
                onDragLeave={() => setOverDeckBtn(null)}
                onDrop={(e) => handleDeckBtnDrop("A", e)}
              >
                <button
                  type="button"
                  className={`hw-btn px-2.5 text-xs font-bold ${detail.driving.A ? "hw-btn-on" : ""}`}
                  style={{ ["--led" as string]: DECK_COLOR.A, color: detail.driving.A ? undefined : DECK_COLOR.A }}
                  disabled={setTracks.length < 1}
                  title="Charger ce set sur le Deck A (ou glisse n'importe quel titre / set ici)"
                  onClick={() => detail.onPlay("A")}
                >
                  <Glyph k="play" /> A
                </button>
              </span>
              <span
                data-over={overDeckBtn === "B" || undefined}
                className="pl-drop-btn inline-flex rounded-md"
                onDragOver={(e) => {
                  if (!hasAnyStudioDrag(e.dataTransfer)) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "copy";
                  setOverDeckBtn("B");
                }}
                onDragLeave={() => setOverDeckBtn(null)}
                onDrop={(e) => handleDeckBtnDrop("B", e)}
              >
                <button
                  type="button"
                  className={`hw-btn px-2.5 text-xs font-bold ${detail.driving.B ? "hw-btn-on" : ""}`}
                  style={{ ["--led" as string]: DECK_COLOR.B, color: detail.driving.B ? undefined : DECK_COLOR.B }}
                  disabled={setTracks.length < 1}
                  title="Charger ce set sur le Deck B (ou glisse n'importe quel titre / set ici)"
                  onClick={() => detail.onPlay("B")}
                >
                  <Glyph k="play" /> B
                </button>
              </span>
            </>
          )}
          <button
            type="button"
            className={`hw-btn px-2.5 text-xs ${decksVisible ? "hw-btn-on" : ""}`}
            aria-pressed={decksVisible}
            title="Afficher ou masquer la barre des platines A/B"
            onClick={() => setShowDecks((v) => !v)}
          >
            Platines {deckActive ? <Glyph k="rec" /> : ""}
          </button>
          <button
            type="button"
            className={`hw-btn px-2.5 text-xs ${showLibrary ? "hw-btn-on" : ""}`}
            aria-pressed={showLibrary}
            title="Afficher ou masquer le panneau d'ajout de titres (Bibliothèque / En ligne / Importer)"
            onClick={() => setShowLibrary((v) => !v)}
          >
            {showLibrary ? "Masquer bibliothèque" : "+ Ajouter titres"}
          </button>
        </div>
      </header>

      {decksVisible && (
        <DeckStrip
          {...decks}
          onDropTrack={(side, id) => {
            library.onLoad(id, side);
            flash(`Titre chargé sur Deck ${side}`);
          }}
          onDropSet={(side, setId) => {
            rail.onPlay(side, setId);
            flash(`Set chargé sur Deck ${side}`);
          }}
          onDropOnline={(side, track) => {
            const id = onListFound(track);
            if (id) {
              library.onLoad(id, side);
              flash(`« ${track.title} » chargé sur Deck ${side}`);
            }
          }}
        />
      )}

      {editingLook && detail.playlist && (
        <div className="hw-panel">
          <SetEditor
            key={detail.playlist.id}
            name={detail.playlist.name}
            cover={detail.playlist.cover}
            look={detail.playlist.look}
            tracks={setTracks}
            accent={setAccent(detail.playlist, 0, ["#22d3ee"])}
            taken={rail.playlists.filter((p) => p.id !== selectedSet).map((p) => p.name)}
            onSave={(name, cover, look) => {
              if (selectedSet) rail.onUpdateSet(selectedSet, { name, cover, look });
              setEditingLook(false);
            }}
            onCancel={() => setEditingLook(false)}
          />
        </div>
      )}

      {/* Unified 3-Pane DJ Set Studio: [Mes sets + Catégories] | [Set ouvert: Titres / Mix] | [Ajouter des titres] */}
      <div className={`pl-studio ${showLibrary ? "pl-studio-3" : "pl-studio-2"}`}>
        {/* Pane 1: Always-accessible Set List & Bidirectional Categories (drag-drop everywhere!) */}
        <CompactSetList
          rail={rail}
          onSelectSet={handleSetSelect}
          onRemove={removeSet}
          onDropIntoSet={handleDropIntoSet}
          onDropNewSet={handleDropNewSet}
          categoryFilter={categoryFilter}
          onCategoryFilter={(next) => {
            setCategoryFilter(next);
            if (next) {
              setShowLibrary(true);
              setSourceTab("library");
            }
          }}
          onCategoryAssign={assignCategory}
          onOnlineCategoryAssign={assignOnlineCategory}
        />

        {/* Pane 2: Active Set (Tracks immediately visible + 1-click Mix & DJ tab) */}
        <section className="flex min-w-0 flex-col gap-2.5" aria-label="Set ouvert">
          {detail.playlist && (
            <div className="pl-express hw-panel">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="prep-seg inline-flex" role="tablist" aria-label="Vue du set">
                  <button
                    type="button"
                    role="tab"
                    className="px-3 text-xs font-bold"
                    aria-selected={setMode === "titles"}
                    onClick={() => setSetMode("titles")}
                  >
                    Titres <span className="pl-tab-count ml-1">{setTracks.length}</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    className="px-3 text-xs font-bold"
                    aria-selected={setMode === "mix"}
                    disabled={setTracks.length === 0}
                    onClick={() => setSetMode("mix")}
                  >
                    Mix &amp; DJ <span className="pl-tab-count ml-1">{TRANSITION_LABEL[activeTransition]} {activeSec}s</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  {setTracks.length >= 2 && (
                    <button
                      type="button"
                      className="hw-btn inline-flex items-center gap-1 px-2.5 text-[11px]"
                      title="Réordonne automatiquement les titres (BPM proches + compatibilité Camelot)"
                      onClick={() => {
                        detail.onOptimize("flow");
                        flash("Ordre fluide appliqué (BPM & Camelot).");
                      }}
                    >
                      <Icon name="bolt" size={12} />
                      <span>Ordre fluide</span>
                    </button>
                  )}
                  {setTracks.length >= 2 && (
                    <button
                      type="button"
                      className={`hw-btn px-2.5 text-[11px] ${planOn ? "hw-btn-on" : ""}`}
                      aria-pressed={planOn}
                      title="Activer ou couper le DJ intelligent (choix auto des transitions et durées)"
                      onClick={() => {
                        detail.onMixPlan(!planOn);
                        flash(!planOn ? "Plan DJ intelligent activé." : "Plan DJ intelligent coupé.");
                      }}
                    >
                      Plan DJ {planOn ? "ON" : "OFF"}
                    </button>
                  )}
                  {missingStemIds.length > 0 && (
                    <button
                      type="button"
                      className="hw-btn px-2.5 text-[11px]"
                      title={`Préparer les stems des ${missingStemIds.length} titre(s) manquant(s)`}
                      onClick={() => detail.onPrepareStems(missingStemIds)}
                    >
                      Stems ({readyCount}/{setTracks.length})
                    </button>
                  )}
                  <button
                    type="button"
                    className={`hw-btn px-2 text-[11px] ${showMoreActions ? "hw-btn-on" : ""}`}
                    aria-expanded={showMoreActions}
                    title="Plus d'actions sur ce set (pochette, dupliquer, vider, supprimer)"
                    onClick={() => setShowMoreActions((v) => !v)}
                  >
                    ⋯
                  </button>
                </div>
              </div>

              {showMoreActions && (
                <div className="flex flex-wrap items-center gap-1.5 border-t border-line pt-2" role="group" aria-label="Actions du set">
                  <button
                    type="button"
                    className={`hw-btn px-2.5 text-[11px] ${editingLook ? "hw-btn-on" : ""}`}
                    onClick={() => setEditingLook((v) => !v)}
                    title="Changer le nom, la couleur ou la pochette du set"
                  >
                    Pochette &amp; look
                  </button>
                  <button
                    type="button"
                    className="hw-btn px-2.5 text-[11px]"
                    onClick={() => {
                      detail.onDuplicate();
                      setShowMoreActions(false);
                      flash("Set dupliqué.");
                    }}
                    title="Dupliquer ce set"
                  >
                    Dupliquer
                  </button>
                  <button
                    type="button"
                    className={`hw-btn px-2.5 text-[11px] ${confirmAction === "clear" ? "hw-btn-on" : ""}`}
                    style={confirmAction === "clear" ? { ["--led" as string]: "var(--sk-bad)" } : undefined}
                    disabled={setTracks.length === 0}
                    onBlur={() => setConfirmAction(null)}
                    onClick={() => {
                      if (confirmAction === "clear") {
                        detail.onClear();
                        setConfirmAction(null);
                        setShowMoreActions(false);
                      } else {
                        setConfirmAction("clear");
                      }
                    }}
                  >
                    {confirmAction === "clear" ? "Confirmer vider ?" : "Vider les titres"}
                  </button>
                  <button
                    type="button"
                    className={`hw-btn ml-auto px-2.5 text-[11px] ${confirmAction === "delete" ? "hw-btn-on" : ""}`}
                    style={confirmAction === "delete" ? { ["--led" as string]: "var(--sk-bad)" } : undefined}
                    onBlur={() => setConfirmAction(null)}
                    onClick={() => {
                      if (confirmAction === "delete") {
                        detail.onDelete();
                        setConfirmAction(null);
                        setShowMoreActions(false);
                      } else {
                        setConfirmAction("delete");
                      }
                    }}
                  >
                    {confirmAction === "delete" ? "Confirmer supprimer ?" : "Supprimer le set"}
                  </button>
                </div>
              )}

              {setMode === "titles" && (
                <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Préréglage rapide d'enchaînement">
                  <span className="mr-1 text-[10px] font-bold uppercase tracking-wider text-neutral-500">Enchaînement</span>
                  {EXPRESS_MIX.map((m) => {
                    const on = activeTransition === m.type && (m.type === "cut" || activeSec === m.sec);
                    return (
                      <button
                        key={m.label}
                        type="button"
                        className={`hw-btn px-2 text-[11px] ${on ? "hw-btn-on" : ""}`}
                        aria-pressed={on}
                        onClick={() => {
                          detail.onTransitionType(m.type);
                          if (m.sec > 0) detail.onTransitionSec(m.sec);
                        }}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <SetDetail
            key={selectedSet ?? "none"}
            {...detail}
            view={setMode}
            onAddOnline={(track, at) => {
              const id = onListFound(track);
              if (id) {
                detail.onAddTracks([id], at);
                flash(`« ${track.title} » ajouté dans « ${detail.playlist?.name ?? "le set"} »`);
              }
            }}
            onOpenLibrary={() => {
              setShowLibrary(true);
              setSourceTab("library");
            }}
          />
        </section>

        {/* Pane 3: Add Tracks (Library / Online Search / Import) right next to the open set */}
        {showLibrary && (
          <section className="flex min-w-0 flex-col gap-2" aria-label="Ajouter des titres">
            <div className="pl-src-tabs prep-seg" role="tablist" aria-label="Sources de titres">
              <button type="button" role="tab" aria-selected={sourceTab === "library"} onClick={() => setSourceTab("library")}>
                Bibliothèque <span className="pl-tab-count">{detail.tracks.length}</span>
              </button>
              <button type="button" role="tab" aria-selected={sourceTab === "search"} onClick={() => setSourceTab("search")}>
                En ligne
              </button>
              <button type="button" role="tab" aria-selected={sourceTab === "import"} onClick={() => setSourceTab("import")}>
                Importer
              </button>
            </div>
            {sourceTab === "library" && (
              <LibraryPane
                {...library}
                compatWith={setTracks.length ? setTracks[setTracks.length - 1] : null}
                externalFilter={categoryFilter}
                onClearExternalFilter={() => setCategoryFilter(null)}
                onDropRemoveFromSet={(ids) => {
                  for (const id of ids) detail.onRemove(id);
                  flash(`${ids.length} titre(s) retiré(s) du set ouvert`);
                }}
              />
            )}
            {sourceTab === "search" && <ArtistSearch key={ask} start={ask} setName={detail.playlist?.name ?? null} onAdd={onAddFound} />}
            {sourceTab === "import" && listImport}
          </section>
        )}
      </div>

      {wizard && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-900/75 p-4">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-auto rounded-lg bg-neutral-800 p-4">
            {wizard}
          </div>
        </div>
      )}

      {undo}
      {toast && (
        <div
          role="status"
          className="fixed bottom-6 right-6 z-50 max-w-sm rounded-xl px-4 py-2.5 text-xs font-semibold text-neutral-100"
          style={{
            background: "var(--sk-group)",
            border: "1px solid var(--sk-led)",
            boxShadow: "0 10px 30px rgba(0,0,0,.6)",
          }}
        >
          {toast}
        </div>
      )}

      {extras}
    </div>
  );
}
