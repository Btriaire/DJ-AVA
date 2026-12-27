"use client";

import { dedupeOnline, rankOnline } from "@/lib/trackRank";
import { useState, useEffect, useRef } from "react";
import { Icon } from "../prep/parts";
import type { AudiusTrack } from "@/lib/audius";
import { beginOnlineDrag, endDrag } from "@/lib/setDrag";

interface ArtistSearchProps {
  setName: string | null;
  onAdd: (track: AudiusTrack) => void;
}

export default function ArtistSearch({ setName, onAdd }: ArtistSearchProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<AudiusTrack[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);
  const [searched, setSearched] = useState(false); // a search was made (the empty message only follows one)
  const [addedTracks, setAddedTracks] = useState<Set<string>>(new Set());
  const inputRef = useRef<HTMLInputElement>(null);
  // "/" jumps to the search field (unless one is already being typed in)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.key !== "/" || t?.matches("input, textarea, select, [contenteditable]")) return;
      e.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const fetchResults = async (append = false) => {
    if (!query.trim()) return;

    setLoading(true);
    setError(null);

    try {
      const response = await fetch(
        `/api/youtube/search?q=${encodeURIComponent(query)}&n=${append ? offset + 40 : 40}&min=0&max=100000`
      );
      if (!response.ok) throw new Error("Échec de la recherche");

      const data = await response.json();
      const newTracks = data.tracks.filter(
        (track: AudiusTrack) => !results.some((r) => r.id === track.id)
      );

      setResults(rankOnline(query, dedupeOnline(append ? [...results, ...newTracks] : newTracks)));
      setOffset(append ? offset + 40 : 40);
      setSearched(true);
    } catch {
      setError("Échec de la recherche");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setResults([]);
    setOffset(0);
    fetchResults();
  };

  const handleMoreResults = () => {
    if (offset >= 120) return;
    fetchResults(true);
  };

  const handleAddTrack = (track: AudiusTrack) => {
    if (!setName) return;
    onAdd(track);
    setAddedTracks(new Set(addedTracks).add(track.id));
  };

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  return (
    <div className="hw-panel p-3">
      {setName && (
        <h3 className="text-sm font-medium mb-2">
          Ajout dans : <span className="font-bold">{setName}</span>
        </h3>
      )}

      <form onSubmit={handleSubmit}>
        <div className="flex gap-2">
          <div className="relative flex-grow">
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Chercher un artiste ou un titre sur YouTube…"
              className="prep-input min-h-10 w-full pl-10 pr-2 text-xs"
              aria-label="Rechercher un artiste ou un titre (raccourci : /)"
              autoFocus
            />
            <Icon
              name="search"
              className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"
            />
          </div>
          <button
            type="submit"
            className="hw-go flex shrink-0 items-center gap-1.5 px-4"
            disabled={loading || !query.trim()}
            aria-label="Lancer la recherche"
          >
            <Icon name="search" /> Chercher
          </button>
        </div>
      </form>

      {loading && (
        <div className="flex items-center gap-2 py-4">
          <Icon name="refresh" className="animate-spin" />
          <span>Recherche…</span>
        </div>
      )}

      {error && (
        <div className="text-bad py-4 flex items-center gap-2">
          <Icon name="x" />
          <span>{error}</span>
        </div>
      )}

      {!loading && !error && searched && results.length === 0 && (
        <div className="py-4 text-neutral-500">Aucun résultat trouvé</div>
      )}

      {results.length > 0 && (
        <>
          <div className="max-h-[50vh] overflow-y-auto">
            <ul className="divide-y divide-neutral-200">
              {results.map((track) => (
                <li
                  key={track.id}
                  draggable
                  className="cursor-grab py-2 active:cursor-grabbing"
                  title="Glisse ce titre dans le set ouvert, sur un set à gauche, une catégorie ou une platine"
                  onDragStart={(e) => beginOnlineDrag(e.dataTransfer, track, track.title)}
                  onDragEnd={endDrag}
                >
                  <div className="flex items-center gap-3">
                    <Icon name="grip" size={14} className="shrink-0 text-neutral-600" />
                    {track.artwork ? <img loading="lazy" decoding="async" referrerPolicy="no-referrer"
                      src={track.artwork}
                      alt={`Pochette de ${track.title}`}
                      className="h-14 w-14 shrink-0 rounded-lg object-cover"
                    /> : <span aria-hidden className="h-14 w-14 shrink-0 rounded-lg bg-neutral-700" />}
                    <div className="flex-grow min-w-0">
                      <div className="font-medium truncate">{track.title}</div>
                      <div className="text-sm text-neutral-500 truncate">
                        {track.artist}
                      </div>
                    </div>
                    <div className="text-sm text-neutral-500 w-12 text-right">
                      {formatDuration(track.duration)}
                    </div>
                    <button
                      onClick={() => handleAddTrack(track)}
                      disabled={!setName || addedTracks.has(track.id)}
                      className={`hw-btn inline-flex min-w-[7.5rem] items-center justify-center whitespace-nowrap px-3 ${
 addedTracks.has(track.id) ? " " : ""
 }`}
                      aria-label={
                        !setName
                          ? "Choisis d'abord un set"
                          : addedTracks.has(track.id)
                          ? "Ajouté"
                          : "Ajouter au set"
                      }
                    >
                      {addedTracks.has(track.id) ? (
                        <>
                          <Icon name="check" className="mr-1" /> Ajouté
                        </>
                      ) : (
                        <>
                          <Icon name="plus" className="mr-1" /> Ajouter
                        </>
                      )}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {offset < 120 && (
            <button
              onClick={handleMoreResults}
              className="hw-btn w-full mt-4"
              disabled={loading}
              aria-label="Charger plus de résultats"
            >
              <Icon name="plus" className="mr-2" /> Encore plus de résultats
            </button>
          )}
        </>
      )}
    </div>
  );
}
