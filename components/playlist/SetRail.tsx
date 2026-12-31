"use client";
import { SetArt } from "../prep/SetArt";
import { setAccent } from "@/lib/setLook";
import { searchTracks } from "@/lib/trackSearch";
import { useState, type KeyboardEvent, type ReactNode } from "react";
import type { LibTrack, Playlist } from "@/lib/library";
import { Icon, fmtDur } from "../prep/parts";
import { STATUS_LABEL, setHealth } from "@/lib/setHealth";
import { STATUS_COLOR } from "./NextStep";
import { DECK_COLOR, DRAG_TYPE, type SendDest } from "./types";
import { TRANSITION_LABEL } from "@/lib/transitions";

export const LIST_ACCENTS = ["#22d3ee", "#34d399", "#ffcc00", "#a78bfa", "#f97316", "#fdba74"];

export interface SetRailProps {
  tracks: LibTrack[];
  playlists: Playlist[];
  activeId: string | null;
  driving: (id: string) => { A: boolean; B: boolean; relay: boolean };
  onSelect: (id: string) => void;
  onCreate: (name: string) => void;
  onDropTracks: (playlistId: string, ids: string[]) => void;
  onPlay: (dest: SendDest, id: string) => void;
  stemReady: (trackId: string) => boolean;
  onWizard: () => void;
  trash: { at: number; count: number; names: string }[]; // earlier lists of sets, to bring back
  onRestore: (index: number) => void;
  onUpdateSet: (id: string, patch: Partial<Playlist>) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
}

function Badge({ color, title, children }: { color: string; title?: string; children: ReactNode }) {
  return (
    <span
      className="hw-tag"
      style={{ borderColor: color }}
      title={title}
    >
      {children}
    </span>
  );
}

export function SetRail(all: SetRailProps) {
  const props = { ...all, playlists: all.playlists.filter((p) => p.trackIds.length) }; // the one being filled joins the list with its first title
  const [newName, setNewName] = useState("");
  const [overId, setOverId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<"default" | "name" | "count" | "duration">("default");
  const [showTrash, setShowTrash] = useState(false);

  const trackMap = new Map(props.tracks.map(t => [t.id, t]));

  const handleCreate = () => {
    const name = newName.trim() || `Set ${props.playlists.length + 1}`;
    props.onCreate(name);
    setNewName("");
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") handleCreate();
  };

  const transitionLabel = (p: Playlist) => {
    const type = p.transitionType ?? "fade";
    const sec = p.transitionSec ?? 12;
    return type === "cut" ? "Coupe" : `${TRANSITION_LABEL[type]} ${sec} s`;
  };

  const durOf = (p: Playlist) => p.trackIds.reduce((sum, id) => sum + (trackMap.get(id)?.durationSec ?? 0), 0);
  const filtered = searchTracks(props.playlists, query); // tolerant to accents and typos, best match first
  const shown = sortBy === "default"
    ? filtered
    : [...filtered].sort((a, b) =>
        sortBy === "name"
          ? a.name.localeCompare(b.name, "fr")
          : sortBy === "count"
            ? b.trackIds.length - a.trackIds.length
            : durOf(b) - durOf(a),
      );

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <button
          type="button"
          className="hw-go flex items-center justify-center gap-1.5 px-3"
          onClick={props.onWizard}
          title="Assistant en 4 étapes : titres, forme, ordre, envoi"
        >
          <Icon name="plus" />
          Créer un set pas à pas
        </button>

        <div className="flex min-w-0 gap-2 sm:flex-1 sm:basis-[260px] sm:min-w-[260px]">
          <input
            className="prep-input min-h-10 min-w-0 flex-1 px-2.5 text-xs"
            placeholder="Nom d'un set vide…"
            aria-label="Nom du nouveau set"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={handleKeyDown}
          />
          <button
            type="button"
            className="hw-btn flex items-center gap-1 px-3"
            onClick={handleCreate}
            title="Crée un set vide, à remplir depuis la bibliothèque"
          >
            <Icon name="plus" />
            Créer
          </button>
        </div>
      </div>

      {props.playlists.length >= 2 && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1 basis-[200px]">
            <Icon name="search" size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-500" />
            <input
              className="prep-input min-h-10 w-full pl-8 pr-2.5 text-xs"
              placeholder="Chercher un set…"
              aria-label="Chercher un set"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <select
            className="prep-input min-h-10 px-2.5 text-xs"
            value={sortBy}
            aria-label="Trier les sets"
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
          >
            <option value="default">Tri : Par défaut</option>
            <option value="name">Tri : Nom A–Z</option>
            <option value="count">Tri : Plus de titres</option>
            <option value="duration">Tri : Plus longs</option>
          </select>
        </div>
      )}

      {props.playlists.length === 0 ? (
        <div className="flex flex-col items-center gap-1 rounded-xl border border-dashed border-line px-3 py-6 text-center">
          <Icon name="crate" size={28} className="text-neutral-600" />
          <div className="text-[12px] font-bold text-neutral-200">Aucun set pour l&apos;instant</div>
          <div className="text-[11px] text-neutral-500">Crée-en un avec l&apos;assistant, ou envoie-en un depuis Préparation.</div>
        </div>
      ) : shown.length === 0 ? (
        <p className="px-1 py-2 text-[12px] text-neutral-500">Aucun set ne correspond à « {query.trim()} ».</p>
      ) : (
        <ul className="grid gap-2.5 [grid-template-columns:repeat(auto-fill,minmax(260px,1fr))]">
  {shown.map((p) => {
    const i = props.playlists.indexOf(p);
    const active = props.activeId === p.id;
    const driving = props.driving(p.id);
    const health = setHealth(p.trackIds, trackMap, props.stemReady);
    const tracks = p.trackIds.map(id => trackMap.get(id)).filter(Boolean) as LibTrack[];
    const totalSec = tracks.reduce((sum, t) => sum + (t.durationSec || 0), 0);
    const bpms = tracks.map(t => t.bpm).filter((b): b is number => typeof b === "number" && b > 0);
    const minBpm = bpms.length > 0 ? Math.round(Math.min(...bpms)) : null;
    const maxBpm = bpms.length > 0 ? Math.round(Math.max(...bpms)) : null;

    return (
      <li
        key={p.id}
        className="pl-set prep-drop hw-panel relative flex items-center gap-1 p-1.5"
        data-active={active}
        data-over={overId === p.id}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes(DRAG_TYPE)) {
            e.preventDefault();
            e.dataTransfer.dropEffect = "copy";
            setOverId(p.id);
          }
        }}
        onDragLeave={() => setOverId(null)}
        onDrop={(e) => {
          e.preventDefault();
          setOverId(null);
          try {
            const ids = JSON.parse(e.dataTransfer.getData(DRAG_TYPE) || "[]");
            if (Array.isArray(ids) && ids.every(id => typeof id === "string")) {
              props.onDropTracks(p.id, ids);
            }
          } catch {}
        }}
      >
        <button
          type="button"
          className="flex min-h-12 min-w-0 flex-1 items-center gap-2.5 rounded-lg p-1 text-left"
          aria-pressed={active}
          onClick={() => props.onSelect(p.id)}
        >
          <SetArt set={p} tracks={tracks} accent={setAccent(p, i, LIST_ACCENTS)} size={96} />

          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-bold text-neutral-200" title={p.name}>
              {p.name}
            </span>
            <span className="block truncate text-[10px] text-neutral-400 tabular-nums">
              {tracks.length} titre(s) · {fmtDur(totalSec)}
            </span>
            {minBpm && maxBpm && (
              <span className="block truncate text-[10px] text-neutral-400 tabular-nums">
                {minBpm}–{maxBpm} BPM
              </span>
            )}
            <span className="mt-1 flex flex-wrap gap-1">
              {active && <Badge color="var(--sk-led)">Ouvert</Badge>}
              <Badge color={STATUS_COLOR[health.status]} title={health.next.detail}>
                {STATUS_LABEL[health.status]}
              </Badge>
              <span className="rounded bg-white/5 px-1.5 py-px text-[10px] text-neutral-400">{transitionLabel(p)}</span>
              {driving.A && <Badge color={DECK_COLOR.A} title="Ce set joue sur le deck A">A</Badge>}
              {driving.B && <Badge color={DECK_COLOR.B} title="Ce set joue sur le deck B">B</Badge>}
              {driving.relay && <Badge color="var(--sk-led)" title="Ce set joue en relais A→B→A">Relais</Badge>}
            </span>
          </span>
        </button>

        <button
          type="button"
          className="hw-flat"
          data-lg
          aria-label={`Lancer « ${p.name} » en relais A→B→A`}
          title={tracks.length < 2 ? "Il faut au moins 2 titres pour lancer le relais" : "Lancer en relais A→B→A"}
          disabled={tracks.length < 2}
          onClick={() => props.onPlay("relay", p.id)}
        >
          <Icon name="play" size={16} />
        </button>
      </li>
    );
  })}
</ul>
      )}

      {props.trash.length > 0 && (
        <div className="flex flex-col gap-1">
          <button
            type="button"
            className="hw-btn self-start px-3"
            onClick={() => setShowTrash(!showTrash)}
            aria-expanded={showTrash}
          >
            {`Récupérer des sets supprimés (${props.trash.length})`}
          </button>
          {showTrash && (
            <ul className="flex flex-col gap-1">
              {props.trash.map((t, i) => (
                <li key={t.at} className="hw-panel flex items-center gap-2 px-2.5 py-1.5">
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-semibold text-neutral-200">{`${new Date(t.at).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })} · ${t.count} set(s)`}</div>
                    <div className="truncate text-[10px] text-neutral-500" title={t.names}>{t.names}</div>
                  </div>
                  <button
                    type="button"
                    className="hw-btn px-3"
                    onClick={() => props.onRestore(i)}
                    title="Remet ces sets dans ta bibliothèque (ceux qui existent déjà ne sont pas dupliqués)"
                  >
                    Restaurer
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
