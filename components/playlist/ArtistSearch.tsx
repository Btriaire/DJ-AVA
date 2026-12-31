"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { AudiusTrack } from "@/lib/audius";
import type { Found, ListCard, ListPage, Song } from "@/lib/explore";
import { dedupeOnline, rankOnline } from "@/lib/trackRank";
import { beginOnlineDrag, endDrag } from "@/lib/setDrag";
import { Icon } from "../prep/parts";

type Source = "spotdl" | "spotify" | "youtube";

type SearchTrack = {
  id: string;
  title: string;
  artist: string;
  album?: string;
  duration: number;
  artwork: string | null;
  source?: AudiusTrack["source"];
};

type SearchResults = {
  tracks: SearchTrack[];
  albums: ListCard[];
};

type AlbumPage = Omit<ListPage, "tracks"> & {
  tracks: SearchTrack[];
};

type AlbumState =
  | { status: "loading" }
  | { status: "error"; error: string }
  | { status: "ready"; page: AlbumPage };

type JsonObject = Record<string, unknown>;

const SOURCE_STORAGE_KEY = "djsynth.setsearch.v1";

const SOURCES: Source[] = ["spotdl", "spotify", "youtube"];

const SOURCE_LABEL: Record<Source, string> = {
  spotdl: "SpotDL",
  spotify: "Spotify",
  youtube: "YouTube",
};

function isRecord(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null;
}

async function fetchJson(url: string): Promise<JsonObject> {
  const res = await fetch(url, { headers: { Accept: "application/json" } });

  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }

  if (!res.ok) {
    const message =
      isRecord(body) && typeof body.error === "string" && body.error
        ? body.error
        : `Erreur ${res.status}`;
    throw new Error(message);
  }

  if (isRecord(body) && typeof body.error === "string" && body.error) {
    throw new Error(body.error);
  }

  if (!isRecord(body)) {
    throw new Error("Réponse invalide");
  }

  return body;
}

function asFound(data: JsonObject): Found {
  return data as unknown as Found;
}

function asListPage(data: JsonObject): ListPage {
  return data as unknown as ListPage;
}

function toTrackList(value: unknown): Array<Song | AudiusTrack> {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is Song | AudiusTrack => typeof item === "object" && item !== null,
  );
}

function toAlbumList(value: unknown): ListCard[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is ListCard => typeof item === "object" && item !== null,
  );
}

function normalizeTracks(
  raw: Array<Song | AudiusTrack>,
  source: AudiusTrack["source"],
): SearchTrack[] {
  return raw.map((item) => {
    const album =
      "album" in item && typeof item.album === "string" ? item.album : undefined;
    const artwork =
      typeof item.artwork === "string" && item.artwork ? item.artwork : null;
    const duration =
      typeof item.duration === "number" && Number.isFinite(item.duration)
        ? item.duration
        : 0;

    return {
      id: String(item.id),
      title:
        typeof item.title === "string" && item.title ? item.title : "Sans titre",
      artist:
        typeof item.artist === "string" && item.artist
          ? item.artist
          : "Artiste inconnu",
      album,
      duration,
      artwork,
      source,
    };
  });
}

function errorText(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "string" && error) return error;
  return "Erreur inconnue";
}

function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.round(Number.isFinite(seconds) ? seconds : 0));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

function TrackRow({
  track,
  added,
  canAdd,
  onAdd,
}: {
  track: SearchTrack;
  added: boolean;
  canAdd: boolean;
  onAdd: (track: AudiusTrack) => void;
}) {
  return (
    <li
      className="os-row"
      draggable
      onDragStart={(event) => beginOnlineDrag(event.dataTransfer, track, track.title)}
      onDragEnd={() => endDrag()}
    >
      <span aria-hidden="true">
        <Icon name="grip" size={14} />
      </span>

      {track.artwork ? (
        <img
          src={track.artwork}
          alt=""
          width={44}
          height={44}
          referrerPolicy="no-referrer"
          loading="lazy"
        />
      ) : (
        <span
          aria-hidden="true"
          style={{
            width: 44,
            height: 44,
            background: "#d1d5db",
            display: "block",
            flex: "0 0 auto",
          }}
        />
      )}

      <span className="os-text">
        <b>{track.title}</b>
        <small>
          {track.artist}
          {track.album ? ` · ${track.album}` : ""}
        </small>
      </span>

      <span>{formatDuration(track.duration)}</span>

      <button
        type="button"
        className="hw-btn"
        disabled={!canAdd || added}
        onClick={() => onAdd(track)}
      >
        {added ? (
          <>
            <Icon name="check" size={14} /> Ajouté
          </>
        ) : (
          <>
            <Icon name="plus" size={14} /> Ajouter
          </>
        )}
      </button>
    </li>
  );
}

export default function ArtistSearch({
  setName,
  start,
  onAdd,
}: {
  setName: string | null;
  start?: string;
  onAdd: (track: AudiusTrack) => void;
}) {
  const [query, setQuery] = useState(start ?? "");

  const [source, setSource] = useState<Source>(() => {
    if (typeof window === "undefined") return "spotdl";
    try {
      const stored = window.localStorage.getItem(SOURCE_STORAGE_KEY);
      if (stored === "spotdl" || stored === "spotify" || stored === "youtube") {
        return stored;
      }
    } catch {
      // ignore
    }
    return "spotdl";
  });

  const [phase, setPhase] = useState<"idle" | "loading" | "error" | "done">("idle");
  const [results, setResults] = useState<SearchResults | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [activeTab, setActiveTab] = useState<"tracks" | "albums">("tracks");

  const [added, setAdded] = useState<Set<string>>(() => new Set());
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [albumStates, setAlbumStates] = useState<Map<string, AlbumState>>(
    () => new Map(),
  );

  const inputRef = useRef<HTMLInputElement | null>(null);
  const searchSeqRef = useRef(0);
  const lastQueryRef = useRef<string | null>(null);
  const addedRef = useRef<Set<string>>(new Set());
  const albumReqRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;

      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();

      if (
        tag === "input" ||
        tag === "textarea" ||
        tag === "select" ||
        target?.isContentEditable
      ) {
        return;
      }

      event.preventDefault();
      inputRef.current?.focus();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const putAlbumState = (id: string, next: AlbumState) => {
    setAlbumStates((prev) => {
      const map = new Map(prev);
      map.set(id, next);
      return map;
    });
  };

  const nextAlbumToken = (id: string) => {
    const map = albumReqRef.current;
    const token = (map.get(id) ?? 0) + 1;
    map.set(id, token);
    return token;
  };

  const loadAlbum = async (id: string): Promise<AlbumPage | null> => {
    const existing = albumStates.get(id);
    if (existing?.status === "ready") return existing.page;
    if (existing?.status === "loading") return null;

    const token = nextAlbumToken(id);
    putAlbumState(id, { status: "loading" });

    try {
      const data = await fetchJson(
        `/api/spotdl/explore?op=album&q=${encodeURIComponent(id)}`,
      );

      if (albumReqRef.current.get(id) !== token) return null;

      const pageData = asListPage(data);
      const art = typeof pageData.art === "string" ? pageData.art : "";

      const tracks = normalizeTracks(toTrackList(pageData.tracks), "youtube").map(
        (track) =>
          track.artwork ? track : { ...track, artwork: art || null },
      );

      const page: AlbumPage = {
        id: typeof pageData.id === "string" && pageData.id ? pageData.id : id,
        title:
          typeof pageData.title === "string" && pageData.title
            ? pageData.title
            : "Album",
        by: typeof pageData.by === "string" ? pageData.by : "",
        year: typeof pageData.year === "number" ? pageData.year : undefined,
        art,
        tracks,
      };

      putAlbumState(id, { status: "ready", page });
      return page;
    } catch (error) {
      if (albumReqRef.current.get(id) !== token) return null;
      putAlbumState(id, { status: "error", error: errorText(error) });
      return null;
    }
  };

  const runSearch = async (rawQuery: string, searchSource: Source) => {
    const token = searchSeqRef.current + 1;
    searchSeqRef.current = token;

    const q = rawQuery.trim();
    if (!q) {
      setPhase("idle");
      setResults(null);
      setErrorMessage("");
      return;
    }

    lastQueryRef.current = q;
    setPhase("loading");
    setErrorMessage("");
    setResults(null);

    if (searchSource === "youtube") {
      setActiveTab("tracks");
    }

    try {
      let tracks: SearchTrack[] = [];
      let albums: ListCard[] = [];

      if (searchSource === "spotdl") {
        const data = await fetchJson(
          `/api/spotdl/explore?op=find&q=${encodeURIComponent(q)}`,
        );
        if (token !== searchSeqRef.current) return;

        const found = asFound(data);
        tracks = normalizeTracks(toTrackList(found.tracks), "youtube");
        albums = toAlbumList(found.albums);
      } else if (searchSource === "spotify") {
        const [spotifyData, spotdlData] = await Promise.all([
          fetchJson(`/api/spotify/search?q=${encodeURIComponent(q)}`),
          fetchJson(`/api/spotdl/explore?op=find&q=${encodeURIComponent(q)}`),
        ]);
        if (token !== searchSeqRef.current) return;

        tracks = normalizeTracks(toTrackList(spotifyData.tracks), "spotify");
        albums = toAlbumList(asFound(spotdlData).albums);
      } else {
        const data = await fetchJson(
          `/api/youtube/search?q=${encodeURIComponent(q)}&n=40&min=0&max=100000`,
        );
        if (token !== searchSeqRef.current) return;

        const rawTracks = toTrackList(data.tracks) as unknown as AudiusTrack[];
        const ranked = rankOnline(q, dedupeOnline(rawTracks)) as AudiusTrack[];
        tracks = normalizeTracks(ranked, "youtube");
        albums = [];
      }

      if (token !== searchSeqRef.current) return;

      setResults({ tracks, albums });
      setPhase("done");
    } catch (error) {
      if (token !== searchSeqRef.current) return;
      setErrorMessage(errorText(error));
      setPhase("error");
    }
  };

  const addTrack = (track: AudiusTrack) => {
    if (!setName || addedRef.current.has(track.id)) return;

    const next = new Set(addedRef.current);
    next.add(track.id);
    addedRef.current = next;
    setAdded(next);
    onAdd(track);
  };

  const addAllAlbum = async (album: ListCard) => {
    if (!setName) return;

    const page = await loadAlbum(album.id);
    if (!page) return;

    const next = new Set(addedRef.current);
    const toAdd: SearchTrack[] = [];

    for (const track of page.tracks) {
      if (next.has(track.id)) continue;
      next.add(track.id);
      toAdd.push(track);
    }

    if (toAdd.length === 0) return;

    addedRef.current = next;
    setAdded(next);

    for (const track of toAdd) {
      onAdd(track);
    }
  };

  const toggleAlbum = (album: ListCard) => {
    if (expanded.has(album.id)) {
      setExpanded((prev) => {
        const next = new Set(prev);
        next.delete(album.id);
        return next;
      });
      return;
    }

    setExpanded((prev) => {
      const next = new Set(prev);
      next.add(album.id);
      return next;
    });

    const state = albumStates.get(album.id);
    if (!state || state.status === "error") {
      void loadAlbum(album.id);
    }
  };

  const atStart = useRef(() => { if (start?.trim()) void runSearch(start, source); });
  useEffect(() => { // a set just named: what bears this name is looked for at once
    const t = setTimeout(() => atStart.current(), 0);
    return () => clearTimeout(t);
  }, []);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void runSearch(query, source);
  };

  const handleSourceClick = (nextSource: Source) => {
    if (nextSource === source) return;

    setSource(nextSource);
    try {
      window.localStorage.setItem(SOURCE_STORAGE_KEY, nextSource);
    } catch {
      // ignore
    }

    if (nextSource === "youtube") {
      setActiveTab("tracks");
    }

    const nextQuery =
      query.trim() || (lastQueryRef.current ?? "").trim();

    if (nextQuery) {
      void runSearch(nextQuery, nextSource);
    }
  };

  const retrySearch = () => {
    const q = (lastQueryRef.current ?? query).trim();
    if (q) void runSearch(q, source);
  };

  const showAlbums = source !== "youtube";
  const trackCount = results?.tracks.length ?? 0;
  const albumCount = showAlbums ? results?.albums.length ?? 0 : 0;
  const currentTab: "tracks" | "albums" = showAlbums ? activeTab : "tracks";
  const totalCount = trackCount + albumCount;

  const renderAlbum = (album: ListCard) => {
    const state = albumStates.get(album.id);
    const open = expanded.has(album.id);
    const page = state?.status === "ready" ? state.page : null;
    const panelId = `album-panel-${album.id}`;

    const meta = [album.by, album.year ? String(album.year) : "", album.type]
      .filter((part) => typeof part === "string" && part.length > 0)
      .join(" · ");

    return (
      <li className="os-album" key={album.id}>
        {album.art ? (
          <img
            src={album.art}
            alt=""
            width={56}
            height={56}
            referrerPolicy="no-referrer"
            loading="lazy"
          />
        ) : (
          <span
            aria-hidden="true"
            style={{
              width: 56,
              height: 56,
              background: "#d1d5db",
              display: "block",
              flex: "0 0 auto",
            }}
          />
        )}

        <span className="os-text">
          <b>{album.title}</b>
          <small>{meta}</small>
        </span>

        <button
          type="button"
          className="hw-btn"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => toggleAlbum(album)}
        >
          {open ? "Replier" : "Voir les titres"}
        </button>

        <button
          type="button"
          className="hw-btn hw-go"
          disabled={!setName || state?.status === "loading"}
          onClick={() => void addAllAlbum(album)}
        >
          Tout ajouter
        </button>

        {open && (
          <div id={panelId}>
            {(!state || state.status === "loading") && (
              <p role="status">Chargement de l&apos;album…</p>
            )}

            {state?.status === "error" && (
              <div role="alert">
                <p>Impossible de charger l&apos;album : {state.error}</p>
                <button
                  type="button"
                  className="hw-btn"
                  onClick={() => void loadAlbum(album.id)}
                >
                  Réessayer
                </button>
              </div>
            )}

            {page && page.tracks.length === 0 && (
              <p>Aucun titre dans cet album.</p>
            )}

            {page && page.tracks.length > 0 && (
              <ol className="os-in">
                {page.tracks.map((track, index) => (
                  <TrackRow
                    key={`${track.id}-${index}`}
                    track={track}
                    added={added.has(track.id)}
                    canAdd={Boolean(setName)}
                    onAdd={addTrack}
                  />
                ))}
              </ol>
            )}
          </div>
        )}
      </li>
    );
  };

  return (
    <section className="os hw-panel" aria-label="Chercher des titres en ligne">
      <form className="os-bar" onSubmit={handleSubmit}>
        <input
          ref={inputRef}
          className="prep-input"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Titre, artiste, album…"
          aria-label="Rechercher un titre ou un album"
        />
        <button type="submit" className="hw-btn hw-go">
          <Icon name="search" size={14} /> Chercher
        </button>
      </form>

      <div className="prep-seg" role="group" aria-label="Où chercher">
        {SOURCES.map((item) => (
          <button
            key={item}
            type="button"
            className="hw-btn"
            aria-pressed={source === item}
            onClick={() => handleSourceClick(item)}
          >
            {SOURCE_LABEL[item]}
          </button>
        ))}
      </div>

      {phase === "loading" && (
        <p role="status">
          {source === "spotify"
            ? "Recherche sur Spotify… (la première prend quelques secondes)"
            : `Recherche sur ${SOURCE_LABEL[source]}…`}
        </p>
      )}

      {phase === "error" && (
        <div role="alert">
          <p>La recherche a échoué : {errorMessage}</p>
          <button type="button" className="hw-btn" onClick={retrySearch}>
            Réessayer
          </button>
        </div>
      )}

      {phase === "done" && results && (
        <div>
          {totalCount === 0 ? (
            <p>
              Rien trouvé sur {SOURCE_LABEL[source]}. Essaie une autre source.
            </p>
          ) : (
            <>
              <div className="prep-seg" role="tablist" aria-label="Résultats">
                <button
                  type="button"
                  role="tab"
                  id="tab-tracks"
                  className="hw-btn"
                  aria-selected={currentTab === "tracks"}
                  aria-controls="panel-tracks"
                  onClick={() => setActiveTab("tracks")}
                >
                  Titres · {trackCount}
                </button>

                {showAlbums && (
                  <button
                    type="button"
                    role="tab"
                    id="tab-albums"
                    className="hw-btn"
                    aria-selected={currentTab === "albums"}
                    aria-controls="panel-albums"
                    onClick={() => setActiveTab("albums")}
                  >
                    Albums · {albumCount}
                  </button>
                )}
              </div>

              {currentTab === "tracks" ? (
                <div
                  role="tabpanel"
                  id="panel-tracks"
                  aria-labelledby="tab-tracks"
                >
                  {results.tracks.length === 0 ? (
                    <p>Rien dans les titres.</p>
                  ) : (
                    <ul className="os-list">
                      {results.tracks.map((track, index) => (
                        <TrackRow
                          key={`${track.id}-${index}`}
                          track={track}
                          added={added.has(track.id)}
                          canAdd={Boolean(setName)}
                          onAdd={addTrack}
                        />
                      ))}
                    </ul>
                  )}
                </div>
              ) : (
                <div
                  role="tabpanel"
                  id="panel-albums"
                  aria-labelledby="tab-albums"
                >
                  {results.albums.length === 0 ? (
                    <p>Rien dans les albums.</p>
                  ) : (
                    <ul className="os-list">
                      {results.albums.map((album) => renderAlbum(album))}
                    </ul>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
