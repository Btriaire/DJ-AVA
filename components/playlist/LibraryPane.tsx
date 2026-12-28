"use client";
import { collect, parseTags, type SmartCollection } from "@/lib/smartCollections";
import { Duplicates } from "./Duplicates";
import { SmartBar } from "./SmartBar";
import { Stars } from "./Stars";
import { searchTracks } from "@/lib/trackSearch";
import { Fragment, useMemo, useState, type ChangeEvent, type DragEvent, type ReactNode } from "react";
import type { LibTrack } from "@/lib/library";
import { BpmChip, Cover, Icon, KeyChip, StemPill, fmtDur } from "../prep/parts";
import { compatScore, isTrackCompat } from "@/lib/setCompat";
import { beginTrackDrag, endDrag, peekDrag, readTrackDrag } from "@/lib/setDrag";
import type { CategoryFilter } from "./CategoryDock";
import { DECK_COLOR, type Side, type StemInfo, type TrackMark } from "./types";

export interface LibraryTab { key: string; label: string; color: string }
export interface LibraryPaneProps {
  tabs: LibraryTab[];
  tab: string;
  onTab: (key: string) => void;
  sources: ReactNode;
  maintenance: ReactNode;
  notice: string | null;
  tracks: LibTrack[];
  inSet: ReadonlySet<string>;
  activeSetName: string | null;
  marks: (id: string) => TrackMark;
  stemOf: (id: string) => StemInfo;
  busyKey: string | null;
  onAdd: (ids: string[]) => void;
  onLoad: (id: string, side: Side) => void;
  onFile: (id: string, side: Side | null) => void;
  onPrepareStems: (id: string) => void;
  onPrepareAllLater: () => void;
  onCaptureFx: (id: string, side: Side) => void;
  onApplyFx: (id: string, side: Side) => void;
  onDelete: (id: string) => void;
  onDeleteAll: () => void;
  onSetField: (id: string, field: "theme" | "group", value: string) => void;
  onMark: (ids: string[], change: { stars?: number; tags?: string[]; addTags?: string[] }) => void;
  onMerge: (groups: LibTrack[][]) => void;
  inAnySet: ReadonlySet<string>;
  onImport: () => void;
  onListFromIds: (ids: string[], name?: string) => void;
  compatWith?: { name: string; bpm?: number; camelot?: string } | null;
  externalFilter?: CategoryFilter | null;
  onClearExternalFilter?: () => void;
  onDropRemoveFromSet?: (ids: string[]) => void;
}

export function LibraryPane({
  tabs,
  tab,
  onTab,
  sources,
  maintenance,
  notice,
  tracks,
  inSet,
  activeSetName,
  marks,
  stemOf,
  busyKey,
  onAdd,
  onLoad,
  onFile,
  onPrepareStems,
  onPrepareAllLater,
  onCaptureFx,
  onApplyFx,
  onDelete,
  onDeleteAll,
  onSetField,
  onMark,
  onMerge,
  inAnySet,
  onImport,
  onListFromIds,
  compatWith,
  externalFilter,
  onClearExternalFilter,
  onDropRemoveFromSet,
}: LibraryPaneProps) {
  const [dropRemoveOver, setDropRemoveOver] = useState(false);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"recent" | "title" | "bpm" | "key" | "theme" | "group" | "stars" | "plays">("recent");
  const [theme, setTheme] = useState("");
  const [group, setGroup] = useState("");
  const [compatOnly, setCompatOnly] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [showMaintenance, setShowMaintenance] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [coverGrid, setCoverGrid] = useState<boolean>(() => {
    try {
      return localStorage.getItem("djsynth.sets.libCoverGrid.v1") !== "0";
    } catch {
      return true;
    }
  });
  const toggleCoverGrid = (next: boolean) => {
    setCoverGrid(next);
    try {
      localStorage.setItem("djsynth.sets.libCoverGrid.v1", next ? "1" : "0");
    } catch {
      /* ignore */
    }
  };
  const [smart, setSmart] = useState<SmartCollection | null>(null);
  const [newTags, setNewTags] = useState("");
  const [now] = useState(() => Date.now());
  const ctx = { now, inSets: inAnySet, stemReady: (id: string) => stemOf(id).state === "done" };
  const pool = smart ? collect(tracks, smart.rules, ctx) : tracks; // the open collection narrows everything below

  const camelotKey = (k?: string): number => {
    const m = /^(\d{1,2})([AB])$/i.exec(k ?? "");
    return m ? Number(m[1]) * 2 + (m[2].toUpperCase() === "B" ? 1 : 0) : Infinity; // no key: last
  };

  const visible = useMemo(() => {
    // tolerant search (accents, typos, "phrases", -words, bpm:120-130, key:8A...), best match first
    const filtered = searchTracks(pool, query).filter(t =>
      (theme === "" || t.theme === theme) &&
      (group === "" || t.group === group) &&
      (!externalFilter ||
        (externalFilter.kind === "theme"
          ? t.theme === externalFilter.value
          : externalFilter.kind === "group"
            ? t.group === externalFilter.value
            : !!t.tags?.includes(externalFilter.value))) &&
      (!compatOnly || !compatWith || (!inSet.has(t.id) && isTrackCompat(compatWith, t)))
    );

    if (compatOnly && compatWith) {
      return [...filtered].sort((a, b) => compatScore(compatWith, b) - compatScore(compatWith, a));
    }

    return [...filtered].sort((a, b) => {
      switch (sort) {
        case "recent": return query.trim() ? 0 : b.addedAt - a.addedAt; // a search keeps the best match first (the sort is stable)
        case "title": return a.name.localeCompare(b.name);
        case "bpm": {
          const x = a.bpm && a.bpm > 0 ? a.bpm : Infinity; // unknown BPM last
          const y = b.bpm && b.bpm > 0 ? b.bpm : Infinity;
          return x === y ? 0 : x - y;
        }
        case "key": {
          const x = camelotKey(a.camelot);
          const y = camelotKey(b.camelot);
          return x === y ? 0 : x - y;
        }
        case "stars": return (b.stars ?? 0) - (a.stars ?? 0);
        case "plays": return (b.plays ?? 0) - (a.plays ?? 0);
        case "theme": return (a.theme ?? "").localeCompare(b.theme ?? "");
        case "group": return (a.group ?? "").localeCompare(b.group ?? "");
      }
    });
  }, [pool, query, theme, group, sort, compatOnly, compatWith, inSet, externalFilter]);

  const themes = useMemo(() => [...new Set(tracks.map(t => t.theme).filter((x): x is string => !!x))], [tracks]);
  const groups = useMemo(() => [...new Set(tracks.map(t => t.group).filter((x): x is string => !!x))], [tracks]);
  const laterCount = useMemo(() => tracks.filter(t => t.later).length, [tracks]);
  const filtering = query !== "" || theme !== "" || group !== "" || smart !== null || !!externalFilter || (compatOnly && !!compatWith);

  const handleDragStart = (e: DragEvent, id: string, title: string) => {
    const ids = selected.has(id) ? [...selected] : [id];
    beginTrackDrag(e.dataTransfer, ids, {
      source: "library",
      label: ids.length > 1 ? `${ids.length} titres` : title,
      count: ids.length,
    });
  };

  const toggleSelect = (id: string) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (visible.length > 0 && visible.every(t => selected.has(t.id))) {
      setSelected(new Set());
    } else {
      setSelected(new Set(visible.map(t => t.id)));
    }
  };

  const handleThemeChange = (e: ChangeEvent<HTMLSelectElement>) => {
    setTheme(e.target.value);
    setSelected(new Set());
  };

  const handleGroupChange = (e: ChangeEvent<HTMLSelectElement>) => {
    setGroup(e.target.value);
    setSelected(new Set());
  };

  const handleSortChange = (e: ChangeEvent<HTMLSelectElement>) => {
    setSort(e.target.value as typeof sort);
  };

  const resetFilters = () => {
    setQuery("");
    setTheme("");
    setGroup("");
    setSmart(null);
    setCompatOnly(false);
    setSelected(new Set());
    onClearExternalFilter?.();
  };

  const handleDelete = (id: string) => {
    if (confirm === id) {
      onDelete(id);
      setConfirm(null);
    } else {
      setConfirm(id);
    }
  };

  const handleDeleteAll = () => {
    if (confirm === "__all") {
      onDeleteAll();
      setConfirm(null);
    } else {
      setConfirm("__all");
    }
  };

  const renderDeckMarks = (mark: TrackMark) => {
    const parts = [];
    if (mark.cur) parts.push(
      <span key="cur" className="hw-tag" style={{ borderColor: DECK_COLOR[mark.cur] }}>
        EN ANTENNE · {mark.cur}
      </span>
    );
    if (mark.next) parts.push(
      <span key="next" className="hw-tag" style={{ borderColor: DECK_COLOR[mark.next] }}>
        SUIVANT · {mark.next}
      </span>
    );
    return parts;
  };

  return (
    <div
      className="pl-drop-zone hw-panel flex min-w-0 flex-col overflow-hidden"
      data-over={dropRemoveOver || undefined}
      onDragOver={(e) => {
        if (onDropRemoveFromSet && peekDrag()?.meta.source === "set") {
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
          setDropRemoveOver(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropRemoveOver(false);
      }}
      onDrop={(e) => {
        if (!onDropRemoveFromSet || peekDrag()?.meta.source !== "set") return;
        e.preventDefault();
        setDropRemoveOver(false);
        const { ids } = readTrackDrag(e.dataTransfer);
        endDrag();
        if (ids.length) onDropRemoveFromSet(ids);
      }}
    >
      {dropRemoveOver && (
        <div className="bg-bad/20 px-3 py-1.5 text-center text-xs font-bold text-white">
          Relâche ici pour retirer du set ouvert
        </div>
      )}
      {/* Where the titles come from */}
      <div className="pl-chips border-b border-line p-2" role="group" aria-label="Source des titres">
        {tabs.map(t => (
          <button className="hw-btn px-3"
            key={t.key}
            type="button"
            aria-pressed={tab === t.key}
            style={tab === t.key ? {
              color: t.color,
              borderColor: t.color,
              background: `color-mix(in srgb, ${t.color} 14%, transparent)`,
            } : undefined}
            onClick={() => onTab(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Notice */}
      {notice && (
        <div role="status" className="mx-2 mt-2 rounded-lg bg-warn/10 px-3 py-1.5 text-xs text-warn">
          {notice}
        </div>
      )}

      {/* Online sources */}
      {tab !== "files" && (
        <div className="flex flex-col gap-2 p-3">
          {sources}
        </div>
      )}

      {/* Files tab */}
      {tab === "files" && (
        <>
          {/* Compact search + Compatibles + Filters + Import bar (tracks immediately visible below!) */}
          <div className="flex flex-col gap-2 p-2">
            <div className="flex gap-1.5">
              <div className="relative min-w-0 flex-1">
                <Icon name="search" className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-500" size={14} />
                <input
                  type="text"
                  className="prep-input min-h-9 w-full pl-8 pr-7 text-xs"
                  placeholder="Chercher un titre, BPM, clé…"
                  aria-label="Chercher dans la bibliothèque"
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === "Escape" && query) {
                      e.preventDefault();
                      setQuery("");
                    }
                  }}
                />
                {query && (
                  <button
                    type="button"
                    className="hw-flat absolute right-1 top-1/2 -translate-y-1/2 p-1"
                    aria-label="Effacer la recherche"
                    title="Effacer la recherche (Échap)"
                    onClick={() => setQuery("")}
                  >
                    <Icon name="x" size={12} />
                  </button>
                )}
              </div>
              {compatWith && (
                <button
                  type="button"
                  className={`hw-btn shrink-0 px-2.5 text-xs ${compatOnly ? "hw-btn-on" : ""}`}
                  aria-pressed={compatOnly}
                  style={compatOnly ? { ["--led" as string]: "#34d399" } : undefined}
                  title={`Afficher les titres compatibles (BPM ±6 % & Camelot) après « ${compatWith.name} »`}
                  onClick={() => setCompatOnly((v) => !v)}
                >
                  Compatibles
                </button>
              )}
              <button
                type="button"
                className={`hw-btn shrink-0 px-2.5 text-xs ${showFilters || theme || group || smart ? "hw-btn-on" : ""}`}
                aria-expanded={showFilters}
                title="Tri, thèmes, groupes, collections intelligentes et maintenance"
                onClick={() => setShowFilters((v) => !v)}
              >
                Filtres{(theme ? 1 : 0) + (group ? 1 : 0) + (smart ? 1 : 0) > 0 ? ` (${(theme ? 1 : 0) + (group ? 1 : 0) + (smart ? 1 : 0)})` : ""}
              </button>
              <div className="prep-seg inline-flex shrink-0" role="group" aria-label="Affichage bibliothèque">
                <button type="button" className="px-2 text-[11px] font-bold" aria-pressed={coverGrid} onClick={() => toggleCoverGrid(true)}>Pochettes</button>
                <button type="button" className="px-2 text-[11px] font-bold" aria-pressed={!coverGrid} onClick={() => toggleCoverGrid(false)}>Liste</button>
              </div>
              <button
                type="button"
                className="hw-go flex shrink-0 items-center gap-1 px-2.5 text-xs"
                onClick={onImport}
                title="Importer des fichiers audio dans la bibliothèque"
              >
                <Icon name="upload" size={13} />
                <span className="hidden sm:inline">Fichiers</span>
              </button>
            </div>
            {externalFilter && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-line bg-white/5 px-2.5 py-1 text-[11px] text-neutral-200">
                <span>
                  Catégorie : <strong className="text-white">{externalFilter.value}</strong> ({visible.length})
                </span>
                <button type="button" className="hw-flat text-xs" onClick={onClearExternalFilter} title="Effacer le filtre catégorie">
                  ×
                </button>
              </div>
            )}
            {compatOnly && compatWith && (
              <p className="text-[11px] text-emerald-400">
                Compatibles après « {compatWith.name} »{compatWith.bpm ? ` (${Math.round(compatWith.bpm)} BPM` : ""}{compatWith.camelot ? `${compatWith.bpm ? " · " : " ("}${compatWith.camelot})` : compatWith.bpm ? ")" : ""} — {visible.length} titre(s)
              </p>
            )}

            {showFilters && (
              <div className="flex flex-col gap-2 rounded-lg border border-line bg-black/15 p-2">
                <SmartBar tracks={tracks} ctx={ctx} active={smart} onPick={(c) => { setSmart(c); setSelected(new Set()); }} />
                <div className="grid grid-cols-3 gap-1.5">
                  <select aria-label="Trier la bibliothèque" className="prep-input min-h-8 min-w-0 px-2 text-xs" value={sort} onChange={handleSortChange}>
                    <option value="recent">Récents</option>
                    <option value="title">Titre</option>
                    <option value="bpm">BPM</option>
                    <option value="key">Tonalité</option>
                    <option value="stars">Note</option>
                    <option value="plays">Écoutes</option>
                    <option value="theme">Thème</option>
                    <option value="group">Groupe</option>
                  </select>
                  <select aria-label="Filtrer par thème" className="prep-input min-h-8 min-w-0 px-2 text-xs" value={theme} onChange={handleThemeChange}>
                    <option value="">Tous thèmes</option>
                    {themes.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                  <select aria-label="Filtrer par groupe" className="prep-input min-h-8 min-w-0 px-2 text-xs" value={group} onChange={handleGroupChange}>
                    <option value="">Tous groupes</option>
                    {groups.map(g => <option key={g} value={g}>{g}</option>)}
                  </select>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  {laterCount > 0 && (
                    <button type="button" className="hw-btn px-2" onClick={onPrepareAllLater}>
                      Stems « plus tard » ({laterCount})
                    </button>
                  )}
                  <button
                    type="button"
                    className="hw-btn px-2"
                    onClick={() => onListFromIds(visible.map(t => t.id), smart?.name)}
                    disabled={visible.length === 0}
                  >
                    Créer un set ({visible.length})
                  </button>
                  <button
                    type="button"
                    className="hw-btn px-2"
                    aria-expanded={showMaintenance}
                    onClick={() => setShowMaintenance(!showMaintenance)}
                  >
                    Maintenance
                  </button>
                </div>
                {showMaintenance && (
                  <div>
                    {maintenance}
                    <Duplicates tracks={tracks} onMerge={onMerge} />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Selection bar */}
          {selected.size > 0 && (
            <div className="mx-2 flex flex-wrap items-center gap-2 rounded-lg px-3 py-1.5" style={{ background: "color-mix(in srgb, var(--sk-led) 14%, transparent)" }}>
              <span className="text-xs text-neutral-200">{selected.size} coché(s)</span>
              <button
                type="button"
                className="hw-go px-3"
                disabled={activeSetName === null}
                title={activeSetName === null ? "Ouvre d'abord un set" : undefined}
                onClick={() => {
                  onAdd([...selected]);
                  setSelected(new Set());
                }}
              >
                {activeSetName === null ? "Ajouter au set" : `Ajouter à « ${activeSetName} »`}
              </button>
              <button
                type="button"
                className="hw-btn px-3"
                onClick={() => setSelected(new Set())}
              >
                Tout décocher
              </button>
              <Stars label="Noter les titres cochés" onChange={(v) => onMark([...selected], { stars: v })} />
              <form className="flex min-w-0 flex-1 basis-[200px] gap-1" onSubmit={(e) => { e.preventDefault(); const addTags = parseTags(newTags); if (addTags.length) onMark([...selected], { addTags }); setNewTags(""); }}>
                <input className="prep-input min-h-9 min-w-0 flex-1 px-2 text-xs" list="pl-tags" aria-label="Étiquettes à ajouter aux titres cochés" placeholder="Étiquettes : warm-up, été" value={newTags} onChange={(e) => setNewTags(e.target.value)} />
                <button type="submit" className="hw-btn px-3" disabled={!newTags.trim()}>Étiqueter</button>
              </form>
            </div>
          )}

          {/* List header */}
          <div className="flex flex-wrap items-center gap-2 px-3 py-1 text-[11px] text-neutral-500">
            <label className="flex min-h-8 cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                className="h-4 w-4"
                checked={visible.length > 0 && visible.every(t => selected.has(t.id))}
                onChange={toggleSelectAll}
                aria-label="Tout cocher"
              />
              <span>Tout cocher</span>
            </label>
            {activeSetName !== null && filtering && (() => {
              const addable = visible.filter((t) => !inSet.has(t.id));
              if (!addable.length || addable.length > 20) return null;
              return (
                <button
                  type="button"
                  className="hw-go px-2.5 text-[11px] font-bold"
                  title={`Ajouter les ${addable.length} titre(s) filtrés à « ${activeSetName} »`}
                  onClick={() => onAdd(addable.map((t) => t.id))}
                >
                  + Tout ajouter ({addable.length})
                </button>
              );
            })()}
            <span className="ml-auto tabular-nums">{visible.length} / {tracks.length} titres</span>
          </div>

          {/* List or Explorer-style Cover Grid */}
          <ul className={coverGrid && visible.length > 0 ? "pl-lib-grid p-2 pt-0 lg:max-h-[62vh] lg:overflow-y-auto" : "flex flex-col gap-0.5 p-2 pt-0 lg:max-h-[62vh] lg:overflow-y-auto"} aria-label="Titres de la bibliothèque">
            {tracks.length === 0 ? (
              <li className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-line px-4 py-8 text-center text-neutral-500">
                <Icon name="crate" size={32} />
                <div className="text-[13px] font-bold text-neutral-100">Bibliothèque vide</div>
                <div className="text-[11px]">Importe des fichiers, ou enregistre des trouvailles YouTube / Audius depuis les autres sources.</div>
                <button type="button" className="hw-go mt-1 flex items-center gap-1.5 px-4" onClick={onImport}>
                  <Icon name="upload" size={14} />
                  Importer des fichiers
                </button>
              </li>
            ) : visible.length === 0 ? (
              <li className="flex flex-col items-center gap-2 py-6 text-center text-[12px] text-neutral-500">
                Aucun titre ne correspond.
                {filtering && (
                  <button type="button" className="hw-btn px-3" onClick={resetFilters}>
                    Effacer la recherche et les filtres
                  </button>
                )}
              </li>
            ) : coverGrid ? (
              visible.map((t) => (
                <li
                  key={t.id}
                  className="pl-cover-card hw-panel flex cursor-grab flex-col gap-2 p-2 active:cursor-grabbing"
                  data-checked={selected.has(t.id)}
                  draggable
                  title={activeSetName !== null && !inSet.has(t.id) ? `Double-clic ou glisser pour ajouter à « ${activeSetName} »` : t.name}
                  onDoubleClick={() => {
                    if (activeSetName !== null && !inSet.has(t.id)) onAdd([t.id]);
                  }}
                  onDragStart={(e) => handleDragStart(e, t.id, t.name)}
                  onDragEnd={endDrag}
                >
                  <div className="relative w-full">
                    <Cover art={t.art} name={t.name} camelot={t.camelot} fill rounded={8} />
                    <input
                      type="checkbox"
                      className="absolute left-1.5 top-1.5 h-4 w-4 cursor-pointer accent-cyan-400"
                      checked={selected.has(t.id)}
                      onChange={() => toggleSelect(t.id)}
                      aria-label={`Sélectionner ${t.name}`}
                    />
                    {inSet.has(t.id) && (
                      <span className="absolute right-1.5 top-1.5 rounded bg-emerald-500/90 px-1.5 py-0.5 text-[10px] font-bold text-black">
                        Dans le set
                      </span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="line-clamp-2 text-[12px] font-bold leading-snug text-neutral-100" title={t.name}>
                      {t.name}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1 text-[10px]">
                      <BpmChip bpm={t.bpm} estimated={t.bpmEstimated} />
                      <KeyChip camelot={t.camelot} />
                      <StemPill info={stemOf(t.id)} onPrepare={() => onPrepareStems(t.id)} />
                    </div>
                  </div>
                  <div className="mt-auto flex items-center justify-between gap-1 border-t border-line pt-1.5">
                    <div className="flex items-center gap-1">
                      {(["A", "B"] as const).map((side) => (
                        <button
                          key={side}
                          type="button"
                          className="hw-flat font-mono text-[10px] font-bold"
                          style={{ color: DECK_COLOR[side] }}
                          disabled={busyKey === t.id + side}
                          onClick={() => onLoad(t.id, side)}
                          title={`Charger sur le deck ${side}`}
                        >
                          {busyKey === t.id + side ? "…" : side}
                        </button>
                      ))}
                    </div>
                    {activeSetName !== null && !inSet.has(t.id) && (
                      <button
                        type="button"
                        className="hw-go flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold"
                        onClick={() => onAdd([t.id])}
                        title={`Ajouter à « ${activeSetName} »`}
                      >
                        <Icon name="plus" size={10} />
                        Set
                      </button>
                    )}
                  </div>
                </li>
              ))
            ) : (
              visible.map(t => (
                <li key={t.id}>
                  <div
                    className="pl-row prep-row flex flex-wrap items-center gap-x-2 gap-y-1 px-2 py-1.5"
                    data-checked={selected.has(t.id)}
                    draggable
                    title={activeSetName !== null && !inSet.has(t.id) ? `Double-clic ou glisser pour ajouter à « ${activeSetName} »` : undefined}
                    onDoubleClick={() => {
                      if (activeSetName !== null && !inSet.has(t.id)) onAdd([t.id]);
                    }}
                    onDragStart={e => handleDragStart(e, t.id, t.name)}
                    onDragEnd={endDrag}
                  >
                    <label className="flex h-9 w-7 shrink-0 cursor-pointer items-center justify-center">
                      <input
                        type="checkbox"
                        className="h-4 w-4"
                        checked={selected.has(t.id)}
                        onChange={() => toggleSelect(t.id)}
                        aria-label={`Sélectionner ${t.name}`}
                      />
                    </label>
                    <Cover art={t.art} name={t.name} camelot={t.camelot} size={84} rounded={10} />

                    <div className="min-w-0 flex-1 basis-[150px]">
                      <div className="truncate text-[13px] font-semibold text-neutral-100" title={t.name}>
                        {t.name}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-neutral-500">
                        <BpmChip bpm={t.bpm} estimated={t.bpmEstimated} />
                        <KeyChip camelot={t.camelot} />
                        <span className="font-mono tabular-nums">{fmtDur(t.durationSec)}</span>
                        <StemPill info={stemOf(t.id)} onPrepare={() => onPrepareStems(t.id)} />
                        {(t.theme || t.group) && (
                          <span className="max-w-[140px] truncate">{[t.theme, t.group].filter(Boolean).join(" · ")}</span>
                        )}
                        {t.tags?.map((x) => <span key={x} className="pl-tag">{x}</span>)}
                        {!!t.plays && <span title={t.lastPlayed ? `Dernière fois : ${new Date(t.lastPlayed).toLocaleDateString("fr-FR")}` : undefined}>joué {t.plays} fois</span>}
                        {renderDeckMarks(marks(t.id))}
                        <Stars value={t.stars} label={`Note de « ${t.name} »`} onChange={(v) => onMark([t.id], { stars: v })} />
                      </div>
                    </div>

                    <div className="pl-row-actions ml-auto flex items-center gap-1">
                      {activeSetName !== null && (
                        inSet.has(t.id) ? (
                          <span className="flex h-9 w-9 items-center justify-center text-ok" title="Déjà dans le set">
                            <Icon name="check" size={16} />
                            <span className="sr-only">Déjà dans le set</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="hw-go flex items-center gap-1 px-2.5 text-xs font-bold"
                            onClick={() => onAdd([t.id])}
                            aria-label={`Ajouter « ${t.name} » à « ${activeSetName} »`}
                            title={`Ajouter à « ${activeSetName} »`}
                          >
                            <Icon name="plus" size={11} />
                            Ajouter
                          </button>
                        )
                      )}

                      {(["A", "B"] as const).map(side => (
                        <button
                          key={side}
                          type="button"
                          className="hw-btn w-9"
                         
                          aria-label={`Charger « ${t.name} » sur le deck ${side}`}
                          title={`Charger sur le deck ${side}`}
                          disabled={busyKey === t.id + side}
                          onClick={() => onLoad(t.id, side)}
                        >
                          {busyKey === t.id + side ? "…" : side}
                        </button>
                      ))}

                      <button
                        type="button"
                        className="hw-flat"
                        aria-expanded={openId === t.id}
                        aria-label={`Plus d'actions pour « ${t.name} »`}
                        title="Plus d'actions : classer pour un deck, effets, thème, groupe, supprimer"
                        onClick={() => setOpenId(openId === t.id ? null : t.id)}
                      >
                        <Icon name="chevron" className={openId === t.id ? "rotate-180" : ""} size={16} />
                      </button>
                    </div>
                  </div>

                  {/* Expanded tools */}
                  {openId === t.id && (
                    <div className="mb-1 grid gap-3 rounded-lg bg-black/20 p-3 sm:grid-cols-2">
                      {/* Classer pour le deck */}
                      <div>
                        <div className="hw-cap mb-1">Classer pour le deck</div>
                        <div className="pl-chips">
                          {(["A", "B"] as const).map(side => (
                            <button className="hw-btn px-3"
                              key={side}
                              type="button"
                              aria-pressed={t.deck === side}
                              onClick={() => onFile(t.id, t.deck === side ? null : side)}
                              title="Classe ce titre pour la boucle solo d'un deck (Live, sans set)"
                            >
                              {side}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Effets */}
                      <div>
                        <div className="hw-cap mb-1">Effets</div>
                        <div className="flex flex-wrap gap-1">
                          {(["A", "B"] as const).map(side => (
                            <Fragment key={side}>
                              <button
                                type="button"
                                className="hw-btn px-2.5"
                                onClick={() => onCaptureFx(t.id, side)}
                                title={`Enregistre les effets actuels du deck ${side} pour ce titre`}
                              >
                                Capturer {side}
                              </button>
                              <button
                                type="button"
                                className="hw-btn px-2.5"
                                onClick={() => onApplyFx(t.id, side)}
                                disabled={side === "A" ? !t.fxA : !t.fxB}
                                title={`Applique les effets enregistrés au deck ${side}`}
                              >
                                Appliquer {side}
                              </button>
                            </Fragment>
                          ))}
                        </div>
                      </div>

                      {/* Thème et Groupe */}
                      <div>
                        <label htmlFor={`pl-theme-${t.id}`} className="hw-cap mb-1 block">Thème</label>
                        <input
                          id={`pl-theme-${t.id}`}
                          type="text"
                          className="prep-input min-h-9 w-full px-2 text-xs"
                          defaultValue={t.theme}
                          onBlur={e => onSetField(t.id, "theme", e.target.value)}
                          list="pl-themes"
                        />
                      </div>

                      <div>
                        <label htmlFor={`pl-group-${t.id}`} className="hw-cap mb-1 block">Groupe</label>
                        <input
                          id={`pl-group-${t.id}`}
                          type="text"
                          className="prep-input min-h-9 w-full px-2 text-xs"
                          defaultValue={t.group}
                          onBlur={e => onSetField(t.id, "group", e.target.value)}
                          list="pl-groups"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label htmlFor={`pl-tags-${t.id}`} className="hw-cap mb-1 block">Étiquettes, séparées par des virgules</label>
                        <input id={`pl-tags-${t.id}`} type="text" className="prep-input min-h-9 w-full px-2 text-xs" key={t.tags?.join()} defaultValue={t.tags?.join(", ")} onBlur={e => { if (e.target.value !== (t.tags?.join(", ") ?? "")) onMark([t.id], { tags: parseTags(e.target.value) }); }} />
                      </div>

                      {/* Supprimer */}
                      <div className="sm:col-span-2">
                        <button
                          type="button"
                          className={`flex w-full items-center justify-center gap-1.5 px-3 ${confirm === t.id ? " " : "hw-btn"}`}
                          onClick={() => handleDelete(t.id)}
                          onBlur={() => confirm === t.id && setConfirm(null)}
                        >
                          {confirm === t.id ? "Confirmer la suppression" : (
                            <>
                              <Icon name="trash" size={14} />
                              Supprimer de la bibliothèque
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              ))
            )}
          </ul>

          {/* Footer */}
          <div className="flex items-center justify-between border-t border-line px-3 py-2">
            <span className="text-[10px] text-neutral-600">Glisse un titre (ou plusieurs cochés) sur un set ou dans le set ouvert.</span>
            <button
              type="button"
              className={`hw-btn shrink-0 px-3 ${confirm === "__all" ? "! !" : ""}`}
              onClick={handleDeleteAll}
              onBlur={() => confirm === "__all" && setConfirm(null)}
              disabled={tracks.length === 0}
              title="Supprime tous les titres de la bibliothèque"
            >
              {confirm === "__all" ? "Confirmer la suppression" : "Tout effacer"}
            </button>
          </div>

          {/* Datalists */}
          <datalist id="pl-themes">
            {themes.map(t => <option key={t} value={t} />)}
          </datalist>
          <datalist id="pl-tags">
            {[...new Set(tracks.flatMap(t => t.tags ?? []))].map(t => <option key={t} value={t} />)}
          </datalist>
          <datalist id="pl-groups">
            {groups.map(g => <option key={g} value={g} />)}
          </datalist>
        </>
      )}
    </div>
  );
}
