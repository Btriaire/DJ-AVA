"use client";
// Bidirectional drag-and-drop Category Dock for Sets (Themes, Groups, Tags):
// drag any track/set/category onto a chip to classify it, or drag any chip onto a Set / Deck / another Category.
import { useMemo, useState, type DragEvent, type KeyboardEvent } from "react";
import type { LibTrack } from "@/lib/library";
import type { AudiusTrack } from "@/lib/audius";
import {
  beginTrackDrag,
  collectCategoryTracks,
  endDrag,
  hasAnyStudioDrag,
  listCategories,
  readOnlineDrag,
  readTrackDrag,
} from "@/lib/setDrag";

export type CategoryKind = "theme" | "group" | "tag";
export interface CategoryFilter {
  kind: CategoryKind;
  value: string;
}

export interface CategoryDockProps {
  tracks: LibTrack[];
  activeFilter: CategoryFilter | null;
  onFilter: (next: CategoryFilter | null) => void;
  onDropAssign: (ids: string[], kind: CategoryKind, value: string, label?: string) => void;
  onDropOnlineAssign?: (track: AudiusTrack, kind: CategoryKind, value: string) => void;
}

const KINDS: readonly [CategoryKind, string, string][] = [
  ["theme", "Thèmes", "Nouveau thème…"],
  ["group", "Groupes", "Nouveau groupe…"],
  ["tag", "Tags", "Nouveau tag…"],
];

export function CategoryDock({
  tracks,
  activeFilter,
  onFilter,
  onDropAssign,
  onDropOnlineAssign,
}: CategoryDockProps) {
  const [kind, setKind] = useState<CategoryKind>("theme");
  const [newName, setNewName] = useState("");
  const [custom, setCustom] = useState<Record<CategoryKind, string[]>>({
    theme: [],
    group: [],
    tag: [],
  });
  const [over, setOver] = useState<string | null>(null);
  const [overCreate, setOverCreate] = useState(false);

  const grouped = useMemo(() => listCategories(tracks), [tracks]);
  const items = useMemo(() => {
    const base = kind === "theme" ? grouped.themes : kind === "group" ? grouped.groups : grouped.tags;
    const seen = new Set(base.map((x) => x.name.trim().toLowerCase()));
    const extras = (custom[kind] ?? [])
      .filter((n) => n.trim() && !seen.has(n.trim().toLowerCase()))
      .map((name) => ({ name, count: 0 }));
    return [...base, ...extras];
  }, [grouped, kind, custom]);

  const placeholder = KINDS.find(([k]) => k === kind)?.[2] ?? "Nouvelle catégorie…";

  const addCustom = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return "";
    const low = clean.toLowerCase();
    if (!items.some((it) => it.name.trim().toLowerCase() === low)) {
      setCustom((prev) => ({ ...prev, [kind]: [...prev[kind], clean] }));
    }
    return clean;
  };

  const handleCreate = () => {
    if (!addCustom(newName)) return;
    setNewName("");
  };

  const handleCreateKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleCreate();
    }
  };

  const acceptDragOver = (e: DragEvent) => {
    if (!hasAnyStudioDrag(e.dataTransfer)) return false;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "copy";
    return true;
  };

  const handleChipDrop = (e: DragEvent, targetValue: string) => {
    if (!hasAnyStudioDrag(e.dataTransfer)) return;
    e.preventDefault();
    e.stopPropagation();
    setOver(null);
    const online = readOnlineDrag<AudiusTrack>(e.dataTransfer);
    const { ids, meta } = readTrackDrag(e.dataTransfer);
    endDrag();
    if (online) {
      onDropOnlineAssign?.(online, kind, targetValue);
      return;
    }
    if (ids.length > 0) {
      onDropAssign(ids, kind, targetValue, meta?.label);
    }
  };

  const handleCreateDrop = (e: DragEvent) => {
    if (!hasAnyStudioDrag(e.dataTransfer)) return;
    e.preventDefault();
    e.stopPropagation();
    setOverCreate(false);
    const online = readOnlineDrag<AudiusTrack>(e.dataTransfer);
    const { ids, meta } = readTrackDrag(e.dataTransfer);
    endDrag();
    const fallback = online ? (online.artist || online.title) : (meta?.label || "Ma catégorie");
    const targetName = addCustom(newName.trim() || fallback);
    if (!targetName) return;
    setNewName("");
    if (online) {
      onDropOnlineAssign?.(online, kind, targetName);
      return;
    }
    if (ids.length > 0) {
      onDropAssign(ids, kind, targetName, meta?.label);
    }
  };

  return (
    <section className="hw-panel flex flex-col gap-2 p-2.5" aria-label="Catégories glisser-déposer">
      <div className="flex items-center justify-between gap-1.5">
        <span className="hw-cap">Catégories</span>
        {activeFilter && (
          <button
            type="button"
            className="hw-btn px-1.5 text-[10px]"
            onClick={() => onFilter(null)}
            title="Afficher tous les titres dans la bibliothèque"
          >
            Tout voir ×
          </button>
        )}
      </div>

      <div className="prep-seg grid grid-cols-3 gap-0.5" role="tablist" aria-label="Type de catégorie">
        {KINDS.map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={kind === k}
            className="px-1.5 py-1 text-[11px] font-bold"
            onClick={() => setKind(k)}
          >
            {label}
          </button>
        ))}
      </div>

      <div
        className="pl-drop-zone flex gap-1 rounded-lg"
        data-over={overCreate || undefined}
        onDragOver={(e) => {
          if (acceptDragOver(e)) setOverCreate(true);
        }}
        onDragLeave={() => setOverCreate(false)}
        onDrop={handleCreateDrop}
        title="Tape un nom ou glisse un titre / set ici pour créer et classer aussitôt"
      >
        <input
          className="prep-input h-8 min-w-0 flex-1 px-2 text-xs"
          placeholder={placeholder}
          aria-label={placeholder}
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={handleCreateKey}
        />
        <button
          type="button"
          className="hw-go h-8 px-2.5 text-xs font-bold"
          onClick={handleCreate}
          title="Ajouter cette catégorie"
          aria-label="Ajouter cette catégorie"
        >
          +
        </button>
      </div>

      {items.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line px-2 py-3 text-center text-[11px] text-neutral-500">
          Crée une catégorie ci-dessus puis glisse des titres ou un set dessus.
        </p>
      ) : (
        <div className="flex max-h-[28vh] flex-wrap gap-1.5 overflow-y-auto pt-0.5">
          {items.map((item) => {
            const active = activeFilter?.kind === kind && activeFilter.value === item.name;
            const isOver = over === item.name;
            return (
              <button
                key={item.name}
                type="button"
                draggable={item.count > 0}
                data-active={active || undefined}
                data-over={isOver || undefined}
                className="pl-cat-chip"
                title={
                  item.count > 0
                    ? `« ${item.name} » (${item.count}) — Cliquer pour filtrer · Glisser vers un set ou une autre catégorie · Déposer un titre ou un set ici pour classer`
                    : `« ${item.name} » — Dépose des titres ou un set ici pour classer`
                }
                onClick={() => onFilter(active ? null : { kind, value: item.name })}
                onDragStart={(e) => {
                  const ids = collectCategoryTracks(tracks, kind, item.name);
                  if (!ids.length) {
                    e.preventDefault();
                    return;
                  }
                  beginTrackDrag(e.dataTransfer, ids, {
                    source: "category",
                    categoryKind: kind,
                    categoryValue: item.name,
                    label: `${item.name} (${ids.length})`,
                    count: ids.length,
                  });
                }}
                onDragEnd={() => {
                  endDrag();
                  setOver(null);
                }}
                onDragOver={(e) => {
                  if (acceptDragOver(e)) setOver(item.name);
                }}
                onDragLeave={() => {
                  if (over === item.name) setOver(null);
                }}
                onDrop={(e) => handleChipDrop(e, item.name)}
              >
                <span className="truncate max-w-[140px]">{item.name}</span>
                <span className="pl-tab-count">{item.count}</span>
              </button>
            );
          })}
        </div>
      )}

      <p className="text-[10px] leading-snug text-neutral-500">
        Glisse un titre ou un set sur une catégorie, ou une catégorie entière vers un set / une platine.
      </p>
    </section>
  );
}

export default CategoryDock;
