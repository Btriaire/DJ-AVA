"use client";

import { SetArt } from "./prep/SetArt";
import { SourcePick, useSongSource } from "@/components/SourcePick";
import { searchUrl } from "@/lib/searchMore";
import { setAccent, type SetLook } from "@/lib/setLook";
import { compatibleQuery, searchTracks } from "@/lib/trackSearch";
import { splitTitle } from "@/lib/trackTitle";
import { dedupeOnline, rankOnline } from "@/lib/trackRank";
import { useState, useRef, useMemo, useSyncExternalStore, useEffect, useCallback } from "react";
import { LIBRARY_EVENT, filled, loadLibrary, patchTrack, saveLibrary, uid } from "@/lib/library";
import { LONG_TRACK_SEC, autoPrepare, haveOf, isReady, missingSteps, prepareAll, usePrepRun, usePrepStatus, type StepId } from "@/lib/prepAll";
import { adoptMarks, cuedNames, loadCues, saveCues } from "@/lib/deckCues";
import { DeckSend } from "@/components/prep/DeckSend";
import { MidiShelf } from "./prep/MidiShelf";
import { PrepDesk, TrackSteps } from "./prep/PrepDesk";
import { prepQs, getPrepState, prepModelOf, subscribePrep, getPrepModel, type PrepModel } from "@/lib/stemPrep";
import { StemSpace } from "./prep/StemSpace";
import { PrepModelSwitch, PrepStoreSwitch } from "./prep/PrepModelSwitch";
import { prepOf } from "@/lib/audio/remixPrepStore";
import { CalmPill } from "./prep/CalmPill";
import { styleFit, bestStyles, matchesStyle } from "@/lib/prepStyleFit";
import { STYLES, type RecipeId } from "@/lib/remixStyles";
import { StylePill } from "./prep/StylePill";
import { calmFromPrep, matchesCalmFilter, CALM_FILTER_OPTIONS, type CalmFilter } from "@/lib/prepCalm";
import { Journey, buildJourney } from "./prep/Journey";
import { SetEditor } from "./prep/SetEditor";
import { QUALITY_LABEL, QUALITY_RANK } from "@/lib/quality";
import { SetWizard, type WizardDest as SendDest, type SetDraft, type WizardInitial as SetStudioInitial } from "./playlist/SetWizard";

import { useStemsShared } from "@/lib/stemsShared";
import { prepareSet, useSetPrep } from "@/lib/setPrep";
import { probeQualities } from "@/lib/ytQuality";
import { VIDEO_LABEL, VIDEO_RANK, videoLevelFromHeight, effectiveVideoLevel } from "@/lib/videoQuality";
import type { LibTrack, LibraryData, Playlist } from "@/lib/library";
import type { AudiusTrack } from "@/lib/audius";
import type { QualityLevel } from "@/lib/quality";
import type { VideoLevel } from "@/lib/videoQuality";
import type { VideoMeta } from "@/lib/videoMeta";
import { BpmChip, Cover, Icon, KeyChip, StemPill, fmtDur, stemInfoFrom } from "./prep/parts";
import { AmbientHero, PlayDisc } from "./prep/AmbientHero";
import { DurationBar, KeyWheel, MiniKeyWheel, QualityBars, StemQuad, camelotColour, TempoHistogram, TempoRuler } from "./prep/TrayOverview";
import { Section, SegFilter, StepBadge, useStored, useStoredOpen } from "./prep/Blocks";
import { TrackPreviewBar } from "./prep/TrackPreviewBar";
import { VstFeed } from "./jam/VstFeed";
import type { DJEngine } from "@/lib/audio/engine";
import "./prep/prep-view.css";

const PREP_QUICK_TAGS = ["Warm-up", "Peak-time", "Closing", "Banger", "Deep", "Vocal", "Hypnotic", "Classic"];
const PREP_CAMELOT_KEYS = [
  "1A", "2A", "3A", "4A", "5A", "6A", "7A", "8A", "9A", "10A", "11A", "12A",
  "1B", "2B", "3B", "4B", "5B", "6B", "7B", "8B", "9B", "10B", "11B", "12B",
];

type SortOption = "recent" | "title" | "bpm" | "camelot" | "theme" | "group" | "calm" | "style";
type DurationFilterKey = "all" | "1" | "3" | "5" | "8" | "15" | "15+";
type QualityFilter = "all" | "HR" | "HQ" | "STD" | "LQ" | "unknown";
type ResultQualityFilter = "all" | "HQ" | "HR";
type VideoFilter = "all" | "HD" | "FHD" | "4K";


const DUR_FILTERS: { key: DurationFilterKey; label: string; min: number; max: number }[] = [
  { key: "all", label: "Toutes", min: 0, max: 0 },
  { key: "1", label: "<1min", min: 0, max: 60 },
  { key: "3", label: "<3min", min: 0, max: 180 },
  { key: "5", label: "<5min", min: 0, max: 300 },
  { key: "8", label: "<8min", min: 0, max: 480 },
  { key: "15", label: "<15min", min: 0, max: 900 },
  { key: "15+", label: ">15min", min: 900, max: 0 }
];

const SRC_BADGE: Record<string, { label: string; color: string }> = {
  local: { label: "Fichier", color: "#c4c9d1" },
  audius: { label: "Audius", color: "#c4b5fd" },
  youtube: { label: "YT", color: "#ef4444" },
  soundcloud: { label: "SC", color: "#ff7700" },
  deezer: { label: "Deezer", color: "#a238ff" },
  spotify: { label: "Spotify", color: "#1ed760" },
};

const QUALITY_COLORS: Record<QualityLevel | "unknown", string> = {
  HR: "#a78bfa",
  HQ: "#34d399",
  STD: "#ffcc00",
  LQ: "#ef4444",
  unknown: "#c4c9d1"
};

const VIDEO_COLORS: Record<VideoLevel | "unknown", string> = {
  "4K": "#a78bfa",
  FHD: "#34d399",
  HD: "#ffcc00",
  SD: "#ef4444",
  unknown: "#c4c9d1"
};

// tray table columns: check, sleeve, title, BPM, key, length, stems, actions
// (phone: check, sleeve, title, stems — BPM, key and length go under the title)
// list rows: compact in a narrow tray; from 56rem of tray width the tempo gets its own wide column, plus stems and length columns
const ROW_COLS = "[grid-template-columns:28px_var(--cover)_minmax(0,1fr)_auto] sm:[grid-template-columns:28px_var(--cover)_minmax(0,1fr)_56px_66px_212px_40px] @4xl:[grid-template-columns:28px_var(--cover)_minmax(220px,1.2fr)_minmax(180px,1fr)_96px_172px_150px_64px]";
const LIST_ACCENTS = ["#22d3ee", "#34d399", "#ffcc00", "#a78bfa", "#f97316", "#fdba74"];
const DUR_OPTIONS = DUR_FILTERS.map((f) => [f.key, f.label] as const);
const RESULT_AUDIO_OPTIONS = [["all", "Toutes"], ["HQ", "HQ et plus"], ["HR", "HiRes"]] as const;
const TRAY_AUDIO_OPTIONS = [["all", "Toutes"], ["HR", "HiRes"], ["HQ", "HQ"], ["STD", "Standard"], ["LQ", "Basse"], ["unknown", "?"]] as const;
const VIDEO_OPTIONS = [["all", "Toutes"], ["HD", "HD+"], ["FHD", "Full HD+"], ["4K", "4K"]] as const;
const DRAG_TYPE = "application/x-djsynth-tracks"; // tray rows dragged onto lists
const NEW_LIST = "__new"; // drop zone that creates a list

const GRID_CLASS = {
  S: "grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-8 flex-1 overflow-y-auto",
  M: "grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-5 flex-1 overflow-y-auto",
  L: "grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 flex-1 overflow-y-auto"
};

// the key as a filled chip in its Camelot colour (grey "?" when unknown)
function KeyBadge({ camelot }: { camelot?: string }) {
  const c = camelotColour(camelot);
  return (
    <span className="rounded-md px-1.5 py-px font-mono text-[12px] font-black" style={c ? { background: c, color: "#0b0b0d" } : { background: "rgba(255,255,255,.08)", color: "#8a8a8a" }}>
      {camelot ?? "?"}
    </span>
  );
}

export default function PrepView({ onLaunchSet, engine }: { onLaunchSet?: (dest: SendDest, playlistId: string) => void; engine?: DJEngine | null } = {}) {
  const [lib, setLib] = useState(() => loadLibrary());
  const [newListName, setNewListName] = useState<string | null>(null); // null = formulaire fermé
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null); // première pression sur Supprimer
  const [openPlaylistId, setOpenPlaylistId] = useState<string | null>(null);
  const playlistStats = (trackIds: string[]) => {
    const tracks = trackIds.map(id => lib.tracks.find(t => t.id === id)).filter((t): t is LibTrack => !!t);
    const seconds = tracks.reduce((sum, t) => sum + (t.durationSec ?? 0), 0);
    const bpms = tracks.map(t => t.bpm).filter((b): b is number => !!b && b > 0);
    return {
      count: trackIds.length,
      seconds,
      bpmRange: bpms.length ? (Math.min(...bpms) === Math.max(...bpms) ? `${Math.round(bpms[0])}` : `${Math.round(Math.min(...bpms))}–${Math.round(Math.max(...bpms))}`) : "—",
    };
  };
  const removeFromPlaylist = (playlistId: string, trackId: string) => {
    persist(data => ({
      ...data,
      playlists: data.playlists.map(p => p.id === playlistId ? { ...p, trackIds: p.trackIds.filter(id => id !== trackId) } : p),
    }));
  };
  const formatDuration = (s: number) => {
    if (!s) return "—";
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    return h > 0 ? `${h} h ${String(m).padStart(2, "0")}` : `${m} min`;
  };

  const [selectedLaterIds, setSelectedLaterIds] = useState<Set<string>>(new Set());
  // search box: results panel open after a search, filters folded by default
  const [searchOpen, setSearchOpen] = useState(false);
  const [showSearchFilters, setShowSearchFilters] = useState(false);
  const toggleLaterSelected = (id: string) => {
    setSelectedLaterIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };
  const prepState = useSyncExternalStore(subscribePrep, getPrepState, getPrepState);
  const prepModel = useSyncExternalStore(subscribePrep, getPrepModel, () => "htdemucs_6s" as PrepModel); // 4 or 6 tracks for the next preparations
  const sharedStems = useStemsShared();
  const setPreps = useSetPrep();

  const [viewMode, setViewMode] = useStored<"list" | "grid">("view", "grid", ["list", "grid"]);
  const [gridSize, setGridSize] = useStored<"S" | "M" | "L">("grid", "M", ["S", "M", "L"]);
  const [vstOpen, setVstOpen] = useState(false);
  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const [newTagText, setNewTagText] = useState("");
  const [quickCrateFilter, setQuickCrateFilter] = useState<"all" | "rated" | "cues" | "stems" | "nostems" | "todo">("all");
  const [quickTagFilter, setQuickTagFilter] = useState<string>("");
  const [setsOpen, setSetsOpen] = useStoredOpen("sets");
  const [wizardOpen, setWizardOpen] = useStoredOpen("wizard");
  const [durationFilter, setDurationFilter] = useState<DurationFilterKey>("all");
  const [qualityFilter, setQualityFilter] = useState<QualityFilter>("all");
  const [videoFilter, setVideoFilter] = useState<VideoFilter>("all");
  // set creator: remounted (new key) whenever another entry point asks for it ("En set", "Créer un set")
  const [studio, setStudio] = useState<{ nonce: number; initial?: SetStudioInitial }>({ nonce: 0 });
  const [resultQualityMin, setResultQualityMin] = useState<ResultQualityFilter>("all");
  const [probed, setProbed] = useState<Record<string, { abr?: number; quality?: QualityLevel; height?: number; meta?: VideoMeta } | null>>({});
  const [checking, setChecking] = useState(false);
  const [openDetailsIds, setOpenDetailsIds] = useState<Set<string>>(new Set());
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const [editingSetId, setEditingSetId] = useState<string | null>(null);
  const persist = (fn: (d: LibraryData) => LibraryData) => {
    const next = fn(loadLibrary()); // built on what is stored: the preparation writes to the same library while this view is open
    if (saveLibrary(next)) setLib(filled(next));
    else flash("Sauvegarde impossible : le stockage de l'application est plein.", 10000);
  };
  useEffect(() => {
    const again = () => setLib(loadLibrary());
    window.addEventListener(LIBRARY_EVENT, again);
    // the markers once placed here go to the decks (they were kept apart, and no deck read them)
    for (const t of loadLibrary().tracks) {
      if (!t.cues?.length) continue;
      const r = adoptMarks(t.cues, loadCues(t.name));
      if (r.rest.length < t.cues.length) { saveCues(t.name, r.cues); patchTrack(t.id, { cues: r.rest }); }
    }
    return () => window.removeEventListener(LIBRARY_EVENT, again);
  }, []);

  // a title prepared in this session has its hash in the prep state before the library knows it
  const withHash = useCallback((t: LibTrack): LibTrack => (t.stemHash ? t : { ...t, stemHash: prepState.ready.find(r => r.trackId === t.id)?.hash }), [prepState.ready]);
  const laterTracks = useMemo((): LibTrack[] => lib.tracks.filter(t => t.later).map(withHash), [lib.tracks, withHash]);
  const themes = useMemo(() => [...new Set(lib.tracks.map(t => t.theme ?? undefined).filter(Boolean))], [lib.tracks]);
  const groups = useMemo(() => [...new Set(lib.tracks.map(t => t.group ?? undefined).filter(Boolean))], [lib.tracks]);

  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<AudiusTrack[]>([]);
  const [searchError, setSearchError] = useState("");
  const [isSearching, setIsSearching] = useState(false);

  const [sortBy, setSortBy] = useState<SortOption>("recent");
  const [filterTheme, setFilterTheme] = useState("");
  const [filterGroup, setFilterGroup] = useState("");
  const [calmFilter, setCalmFilter] = useState<CalmFilter>("all");
  const [styleFilter, setStyleFilter] = useState<"all" | RecipeId>("all");
  const [showTrayFilters, setShowTrayFilters] = useState(false);
  const trayFiltersOn = durationFilter !== "all" || qualityFilter !== "all" || videoFilter !== "all" || filterTheme !== "" || filterGroup !== "" || calmFilter !== "all" || styleFilter !== "all";
  const [trayQuery, setTrayQuery] = useState(""); // quick filter of the tray by name / theme / group
  const [dragOverList, setDragOverList] = useState<string | null>(null);
  const [pendingLong, setPendingLong] = useState<string | null>(null); // long tracks waiting for a 2nd click before their stems start
  const newListInputRef = useRef<HTMLInputElement>(null);
  const setSectionRef = useRef<HTMLElement>(null);
  const trayRef = useRef<HTMLElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // "Plus" menus (native <details>): a click outside, or on one of their actions, closes them
  useEffect(() => {
    const close = (e: PointerEvent) => {
      document.querySelectorAll<HTMLDetailsElement>(".prep-menu[open]").forEach((d) => {
        if (!d.contains(e.target as Node)) d.open = false;
      });
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);

  useEffect(() => {
    return () => {
      if (noticeTimeoutRef.current) {
        clearTimeout(noticeTimeoutRef.current);
      }
    };
  }, []);

  const flash = (message: string, ms = 6000) => {
    if (noticeTimeoutRef.current) clearTimeout(noticeTimeoutRef.current);
    setNotice(message);
    noticeTimeoutRef.current = setTimeout(() => setNotice(null), ms);
  };

  // tracks over 20 min take hours to download and split: the first click warns,
  // a second click on the same tracks starts them (window.confirm is always "no" in the Mac app)
  const prepRun = usePrepRun();
  const status = usePrepStatus(laterTracks.flatMap((t) => (t.stemHash ? [t.stemHash] : [])));
  const [cueTick, setCueTick] = useState(0); // a marker was placed or removed here
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the markers live in the storage: read again when one may have changed
  const cued = useMemo(() => cuedNames(), [cueTick, prepRun.done]);
  // what each song of the tray still lacks: the desk, the lamps of the songs and the "à compléter" filter all read this
  const missing = useMemo(
    () => new Map(laterTracks.map((t) => [t.id, missingSteps(t, haveOf(t, status, cued))])),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- haveOf reads the prepared stems and the server's list
    [laterTracks, status, cued, prepState.ready, sharedStems.known]
  );
  const setDeckCue = (name: string, slot: number, t: number | null) => {
    const c = loadCues(name);
    c[slot] = t;
    saveCues(name, c);
    setCueTick((n) => n + 1);
  };
  const startPrep = (tracks: LibTrack[], only?: StepId[], again = false) => {
    const long = !only || only.includes("stems") ? tracks.filter((t) => (t.durationSec ?? 0) > LONG_TRACK_SEC && (again || stemOf(t.id).state !== "done")) : [];
    const key = tracks.map((t) => t.id).join(",");
    if (long.length > 0 && pendingLong !== key) {
      setPendingLong(key);
      return flash(`${long.length === 1 ? `« ${long[0].name} » dure ${formatDuration(long[0].durationSec ?? 0)}` : `${long.length} titres dépassent 20 minutes`} : téléchargement et séparation très longs. Reclique pour lancer quand même.`, 10000);
    }
    setPendingLong(null);
    setNotice(null);
    void prepareAll(tracks, only, again).then((n) => { if (!n) flash("Rien à faire : c'est déjà prêt ou déjà en cours."); });
  };
  const queueStems = (tracks: LibTrack[]) => startPrep(tracks, ["stems"]);
  const busyWith = (step: StepId) => new Set(prepRun.running ? prepRun.items.filter((it) => it.steps[step] === "run" || it.steps[step] === "wait").map((it) => it.id) : []);
  const itemOf = (id: string) => prepRun.items.find((it) => it.id === id);
  const [auto, setAuto] = useStoredOpen("auto", false); // the work itself is done from the page, in every view (lib/prepAll.ts)
  useEffect(() => { if (auto) void autoPrepare(); }, [auto]);
  // the tempo was wrong: what was read with it is read again
  const setTempo = (t: LibTrack, bpm: number) => {
    persist((data) => ({ ...data, tracks: data.tracks.map((x) => (x.id === t.id ? { ...x, bpm, bpmEstimated: false } : x)) }));
    if (t.stemHash) void prepareAll([{ ...t, bpm }], ["drum", "remix", "pads", "cues"], true);
  };
  // the calm and the styles of a song, estimated from its reading
  const readPills = (track: LibTrack) => {
    const d = track.stemHash && status.remix.has(track.stemHash) ? prepOf(track.stemHash) : null, fit = d ? styleFit(d, track.bpm) : null;
    return <><CalmPill score={d ? calmFromPrep(d) : null} /><StylePill best={fit ? bestStyles(fit) : []} /></>;
  };

  const [searchMore, setSearchMore] = useState(false); // "encore plus" / "étendre": a longer search is running
  const [searchLevel, setSearchLevel] = useState(0); // how many times the list was made longer (each adds 40 results)
  const [searchExtended, setSearchExtended] = useState(false); // the query was widened with its variants
  const [searched, setSearched] = useState(false); // a search has been run (to tell "no result" from "nothing yet")

  // `level` 0 = a first search; 1.. = the same search with more results; `extend` adds the variants of the query
  const songSource = useSongSource();
  const runSearch = async (level: number, extend: boolean) => {
    const q = searchQuery.trim();
    if (!q) return;
    const more = level > 0 || extend;
    setSearched(true);
    if (more) setSearchMore(true);
    else {
      setIsSearching(true);
      setSearchResults([]);
      setProbed({});
    }
    setSearchOpen(true);
    setShowSearchFilters(false);
    setSearchError("");
    setChecking(false);
    const n = Math.min(40 + level * 40, 150);
    // a widened search also asks for the usual versions of a song, which a plain query hides behind the official clip
    const queries = extend ? [q, `${q} remix`, `${q} live`, `${q} extended mix`, `${q} audio`] : [q];
    try {
      const lists = await Promise.all(
        queries.map((qq) =>
          fetch(songSource === "spotdl" ? searchUrl("spotdl", qq, qq === q ? level : 0) : `/api/youtube/search?q=${encodeURIComponent(qq)}&n=${qq === q ? n : 30}&min=0&max=100000`)
            .then((r) => r.json() as Promise<{ tracks?: AudiusTrack[]; error?: string }>)
            .catch(() => ({ tracks: [] as AudiusTrack[], error: "Le serveur ne répond pas" }))
        )
      );
      const failed = lists.find((l) => l.error);
      if (failed && !lists.some((l) => l.tracks?.length)) setSearchError(`Échec de la recherche : ${failed.error}`);
      const seen = new Set<string>();
      const results: AudiusTrack[] = [];
      for (const t of [...(more ? searchResults : []), ...lists.flatMap((l) => l.tracks ?? [])]) {
        if (seen.has(t.id)) continue;
        seen.add(t.id);
        results.push({ ...t, bpm: t.bpm ? Number(t.bpm) || undefined : undefined });
      }
      const ranked = rankOnline(q, dedupeOnline(results)); // the answers to the query first, one entry per song
      setSearchResults(ranked);
      setSearchLevel(level);
      setSearchExtended(extend || (more && searchExtended));
      // quality is checked for the new results only
      const fresh = ranked.filter((t) => !probed[t.id]).map((t) => t.id);
      setChecking(true);
      probeQualities(fresh, (id, result) => {
        setProbed((prev) => ({ ...prev, [id]: result }));
      }, 3).finally(() => setChecking(false));
    } catch {
      setSearchError("Échec de la recherche");
    } finally {
      setIsSearching(false);
      setSearchMore(false);
    }
  };
  const handleSearch = () => runSearch(0, false);

  const addLaterTrack = (track: AudiusTrack) => {
    persist(data => {
      const exists = data.tracks.some(t => t.source === "youtube" && t.url === track.id && t.later);
      if (exists) return data;

      const probeResult = probed[track.id];
      const newTrack: LibTrack = {
        id: uid(),
        name: track.title,
        source: "youtube",
        url: track.id,
        deck: null,
        art: track.artwork ?? undefined,
        durationSec: track.duration,
        bpm: track.bpm ?? undefined,
        later: true,
        addedAt: Date.now(),
        abr: probeResult?.abr,
        quality: probeResult?.quality,
        height: probeResult?.height,
        meta: probeResult?.meta
      };
      return { ...data, tracks: [...data.tracks, newTrack] };
    });
  };

  const tagChecked = (tag: string) => {
    if (!tag) return;
    persist((data) => ({ ...data, tracks: data.tracks.map((t) => (selectedLaterIds.has(t.id) && !t.tags?.includes(tag) ? { ...t, tags: [...(t.tags ?? []), tag] } : t)) }));
    flash(`${selectedLaterIds.size} titre(s) étiqueté(s) « ${tag} »`);
  };
  const dropChecked = () => {
    persist((data) => ({ ...data, tracks: data.tracks.map((t) => (selectedLaterIds.has(t.id) ? { ...t, later: false } : t)) }));
    flash(`${selectedLaterIds.size} titre(s) retiré(s) du bac (toujours dans la bibliothèque)`);
    setSelectedLaterIds(new Set());
  };
  const removeLaterTrack = (id: string) => {
    persist(data => ({
      ...data,
      tracks: data.tracks.map(t => t.id === id ? { ...t, later: false } : t)
    }));
  };

  const deletePlaylist = (id: string) => {
    if (pendingDeleteId !== id) {
      setPendingDeleteId(id); // first press: ask for confirmation in the button itself
      return;
    }
    setPendingDeleteId(null);
    persist(data => ({
      ...data,
      playlists: data.playlists.filter(p => p.id !== id)
    }));
  };

  // rename a set and change its picture, at any time (the tracks and the plan stay as they are)
  const updateSetMeta = (id: string, name: string, cover: string | undefined, look: SetLook | undefined) => {
    persist(data => ({ ...data, playlists: data.playlists.map(p => (p.id === id ? { ...p, name, cover, look } : p)) }));
    setEditingSetId(null);
  };

  const openStudio = (initial?: SetStudioInitial) => {
    setStudio(st => ({ nonce: st.nonce + 1, initial }));
    setWizardOpen(true);
    setSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  // a set made in the creator is a playlist with its own transition: new, or the one it was last saved as
  const saveSet = (draft: SetDraft): string => {
    const existing = draft.id ? lib.playlists.find(p => p.id === draft.id) : undefined;
    const id = existing?.id ?? uid();
    // the default names repeat ("Set · Fluide"): keep every set name unique
    const taken = new Set(lib.playlists.filter(p => p.id !== id).map(p => p.name));
    let name = draft.name;
    for (let n = 2; taken.has(name); n++) name = `${draft.name} (${n})`;
    persist(data => {
      const set: Playlist = {
        ...existing,
        id,
        name,
        trackIds: draft.trackIds,
        transitionType: draft.transitionType,
        transitionSec: draft.transitionSec,
        preloadSec: existing?.preloadSec ?? 15,
      };
      return { ...data, playlists: existing ? data.playlists.map(p => (p.id === id ? set : p)) : [...data.playlists, set] };
    });
    flash(`Set « ${name} » enregistré : ${draft.trackIds.length} titres`);
    return id;
  };

  const getStemStatus = (trackId: string) => {
    const job = prepState.jobs.find(j => j.trackId === trackId);
    if (!job) return sharedStems.has(lib.tracks.find(t => t.id === trackId)) ? "done" : "none";

    if (job.status === "error") return "error";
    if (job.status === "running") {
      if (job.phase === "download") return "download";
      if (job.phase === "separate") return `separate ${Math.round(job.progress)}`;
      return `running ${Math.round(job.progress)}`;
    }
    return job.status;
  };

  const toggleDetails = (id: string) => {
    setOpenDetailsIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const renderMetaDetails = (meta: VideoMeta) => {
    const fields: { label: string; value: string }[] = [];

    if (meta.label) fields.push({ label: "Label", value: meta.label });
    if (meta.format) fields.push({ label: "Format", value: meta.format });
    if (meta.country) fields.push({ label: "Pays", value: meta.country });
    if (meta.released) fields.push({ label: "Sortie", value: meta.released });
    if (meta.genre) fields.push({ label: "Genre", value: meta.genre });
    if (meta.style) fields.push({ label: "Style", value: meta.style });
    if (meta.artist) fields.push({ label: "Artiste", value: meta.artist });
    if (meta.album) fields.push({ label: "Album", value: meta.album });
    if (meta.track) fields.push({ label: "Titre", value: meta.track });
    if (meta.channel) fields.push({ label: "Chaîne", value: meta.channel });
    if (meta.uploadDate) fields.push({ label: "Envoyée le", value: meta.uploadDate });

    if (meta.tags && meta.tags.length > 0) {
      fields.push({ label: "Tags", value: meta.tags.join(", ") });
    }

    return (
      <div className="mt-2 grid grid-cols-2 gap-1 text-[10px]">
        {fields.map((field, index) => (
          <div key={index} className="flex">
            <span className="font-bold mr-1">{field.label}:</span>
            <span>{field.value}</span>
          </div>
        ))}
        {meta.tracklist && meta.tracklist.length > 0 && (
          <div className="col-span-2 mt-1">
            <span className="font-bold">Liste des titres:</span>
            <ol className="list-decimal list-inside pl-2 text-[10px]">
              {meta.tracklist.map((track, i) => (
                <li key={i}>{track}</li>
              ))}
            </ol>
          </div>
        )}
      </div>
    );
  };

  const calmOf = (t: LibTrack): number | null => {
    if (!t.stemHash) return null;
    const d = prepOf(t.stemHash);
    return d ? calmFromPrep(d) : null;
  }

  const filteredTracks = useMemo((): LibTrack[] => {
    let result = [...laterTracks];

    // tolerant search (accents, typos, "phrases", -words, bpm:120-130, key:8A...), best match first
    const hasQuery = trayQuery.trim() !== "";
    if (hasQuery) result = searchTracks(result, trayQuery);

    if (filterTheme) {
      result = result.filter(t => t.theme === filterTheme);
    }

    if (filterGroup) {
      result = result.filter(t => t.group === filterGroup);
    }

    if (calmFilter !== "all") {
      result = result.filter((t) => {
        const d = t.stemHash ? prepOf(t.stemHash) : null;
        return matchesCalmFilter(calmFilter, d ? calmFromPrep(d) : null);
      });
    }

    if (styleFilter !== "all") {
      result = result.filter((t) => {
        const d = t.stemHash ? prepOf(t.stemHash) : null;
        const fit = d ? styleFit(d, t.bpm) : null;
        return matchesStyle(styleFilter, fit);
      });
    }

    if (durationFilter !== "all") {
      const filter = DUR_FILTERS.find(f => f.key === durationFilter);
      if (filter) {
        result = result.filter(t => {
          if (!t.durationSec) return false;
          if (filter.max === 0) return t.durationSec >= filter.min;
          if (filter.min === 0) return t.durationSec <= filter.max;
          return t.durationSec >= filter.min && t.durationSec <= filter.max;
        });
      }
    }

    if (qualityFilter !== "all") {
      result = result.filter(t => {
        if (qualityFilter === "unknown") return !t.quality;
        return t.quality === qualityFilter;
      });
    }

    if (videoFilter !== "all") {
      result = result.filter(t => {
        const level = videoLevelFromHeight(t.height);
        if (!level) return false;

        const rank = VIDEO_RANK[level];
        const minRank = videoFilter === "HD" ? 1 : videoFilter === "FHD" ? 2 : 3;
        return rank >= minRank;
      });
    }

    if (quickCrateFilter === "rated") {
      result = result.filter((t) => (t.stars ?? 0) >= 4);
    } else if (quickCrateFilter === "cues") {
      result = result.filter((t) => cued.has(t.name) || (t.cues?.length ?? 0) > 0);
    } else if (quickCrateFilter === "todo") {
      result = result.filter((t) => !isReady(missing.get(t.id) ?? []));
    } else if (quickCrateFilter === "stems") {
      result = result.filter((t) => getStemStatus(t.id) === "done");
    } else if (quickCrateFilter === "nostems") {
      result = result.filter((t) => getStemStatus(t.id) !== "done");
    }
    if (quickTagFilter) {
      result = result.filter((t) => (t.tags ?? []).includes(quickTagFilter));
    }

    switch (sortBy) {
      case "title":
        return result.sort((a, b) => a.name.localeCompare(b.name));
      case "bpm":
        return result.sort((a, b) => {
          const aBpm = typeof a.bpm === "number" ? a.bpm : Infinity;
          const bBpm = typeof b.bpm === "number" ? b.bpm : Infinity;
          return aBpm - bBpm;
        });
      case "camelot":
        return result.sort((a, b) => {
          if (!a.camelot) return 1;
          if (!b.camelot) return -1;
          return a.camelot.localeCompare(b.camelot);
        });
      case "theme":
        return result.sort((a, b) => {
          if (!a.theme) return 1;
          if (!b.theme) return -1;
          return a.theme.localeCompare(b.theme);
        });
      case "group":
        return result.sort((a, b) => {
          if (!a.group) return 1;
          if (!b.group) return -1;
          return a.group.localeCompare(b.group);
        });
      case "calm":
        return result.sort((a, b) => {
          const calmA = calmOf(a);
          const calmB = calmOf(b);
          if (calmA === null) return 1;
          if (calmB === null) return -1;
          return calmB - calmA;
        });
      case "style": {
        const scoreOf = (t: LibTrack): number => {
          const d = t.stemHash ? prepOf(t.stemHash) : null;
          const fit = d ? styleFit(d, t.bpm) : null;
          if (!fit) return -1;
          if (styleFilter === "all") return Math.max(...Object.values(fit));
          return fit[styleFilter];
        };
        return result.sort((a, b) => scoreOf(b) - scoreOf(a));
      }
      case "recent":
      default:
        return hasQuery ? result : result.sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0)); // a search keeps the best match first
    }
  // status.remix changes when a reading lands in memory (prepOf itself is not reactive), so the calm filter must see it
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [laterTracks, trayQuery, sortBy, filterTheme, filterGroup, calmFilter, styleFilter, status.remix, missing, cued, durationFilter, qualityFilter, videoFilter, quickCrateFilter, quickTagFilter]);

  const filteredSearchResults = useMemo(() => {
    if (durationFilter === "all" && resultQualityMin === "all" && videoFilter === "all") return searchResults;

    return searchResults.filter(t => {
      const durationOk = durationFilter === "all" || (() => {
        const filter = DUR_FILTERS.find(f => f.key === durationFilter);
        if (!filter || !t.duration) return false;
        if (filter.max === 0) return t.duration >= filter.min;
        if (filter.min === 0) return t.duration <= filter.max;
        return t.duration >= filter.min && t.duration <= filter.max;
      })();

      const qualityOk = resultQualityMin === "all" || (() => {
        const probeResult = probed[t.id];
        if (!probeResult) return false;
        const rank = probeResult.quality ? QUALITY_RANK[probeResult.quality] : -1;
        return rank >= (resultQualityMin === "HQ" ? 2 : 3);
      })();

      const videoOk = videoFilter === "all" || (() => {
        const probeResult = probed[t.id];
        if (!probeResult?.height) return false;

        const level = videoLevelFromHeight(probeResult.height);
        if (!level) return false;

        const rank = VIDEO_RANK[level];
        const minRank = videoFilter === "HD" ? 1 : videoFilter === "FHD" ? 2 : 3;
        return rank >= minRank;
      })();

      return durationOk && qualityOk && videoOk;
    });
  }, [searchResults, durationFilter, resultQualityMin, videoFilter, probed]);

  const stemOf = (id: string) => stemInfoFrom(getStemStatus(id), prepState.jobs.find((j) => j.trackId === id)?.error);

  // drag one title (or every checked one, when it is checked) from the tray onto a list
  const dragIds = (id: string) => (selectedLaterIds.has(id) ? [...selectedLaterIds] : [id]);
  const readDrag = (e: React.DragEvent): string[] => {
    try {
      const ids: unknown = JSON.parse(e.dataTransfer.getData(DRAG_TYPE) || "[]");
      return Array.isArray(ids) ? ids.filter((x): x is string => typeof x === "string") : [];
    } catch {
      return [];
    }
  };
  const acceptsDrag = (e: React.DragEvent) => e.dataTransfer.types.includes(DRAG_TYPE);

  const addIdsToPlaylist = (playlistId: string, ids: string[]) => {
    if (ids.length === 0) return;
    const name = lib.playlists.find((p) => p.id === playlistId)?.name ?? "";
    persist((data) => ({
      ...data,
      playlists: data.playlists.map((p) => (p.id === playlistId ? { ...p, trackIds: [...p.trackIds, ...ids.filter((id) => !p.trackIds.includes(id))] } : p)),
    }));
    flash(`${ids.length} titre(s) ajouté(s) à « ${name} »`);
  };
  const addCheckedToPlaylist = (playlistId: string) => {
    addIdsToPlaylist(playlistId, [...selectedLaterIds]);
    setSelectedLaterIds(new Set());
  };
  const createPlaylistFrom = (ids: string[], rawName: string) => {
    if (ids.length === 0) return;
    const name = rawName.trim() || `Set ${lib.playlists.length + 1}`;
    persist((data) => ({ ...data, playlists: [...data.playlists, { id: uid(), name, trackIds: ids }] }));
    setNewListName(null);
    setSelectedLaterIds(new Set());
    flash(`Set « ${name} » créé (${ids.length} titre(s))`);
  };

  const rowDrag = (track: LibTrack) => ({
    draggable: true,
    onDragStart: (e: React.DragEvent) => {
      e.dataTransfer.setData(DRAG_TYPE, JSON.stringify(dragIds(track.id)));
      e.dataTransfer.effectAllowed = "copy";
    },
  });

  // tray row: checkbox, sleeve, title, BPM, key, length, stems, actions on hover
  const listCoverPx = gridSize === "L" ? 104 : gridSize === "M" ? 68 : 42;
  const renderTrayRow = (track: LibTrack) => {
    const nice = splitTitle(track.name);
    const checked = selectedLaterIds.has(track.id);
    const sub = [track.theme, track.group, track.quality ? QUALITY_LABEL[track.quality] : null].filter(Boolean).join(" · ");
    return (
      <div
        key={track.id}
        data-checked={checked}
        {...rowDrag(track)}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("button, input, label, a, select")) return;
          setInspectedId((cur) => (cur === track.id ? null : track.id));
        }}
        className={`prep-row prep-keyed-row grid cursor-pointer items-center gap-3 px-2 py-1.5 ${ROW_COLS}`}
        style={{
          ["--key" as string]: camelotColour(track.camelot) ?? "rgba(255,255,255,.12)",
          outline: inspectedId === track.id ? "2px solid var(--sk-led)" : undefined,
        }}
        title="Cliquer pour ouvrir la fiche détaillée complète · Glisser sur un set pour l'ajouter"
      >
        <label className="prep-check">
          <input type="checkbox" checked={checked} onChange={() => toggleLaterSelected(track.id)} className="accent-[var(--sk-led)]" aria-label={`Sélectionner ${track.name}`} />
        </label>
        <Cover art={track.art} name={track.name} camelot={track.camelot} size={listCoverPx} rounded={listCoverPx >= 64 ? 10 : 6} />
        <div className="min-w-0">
          <p className="truncate text-[14px] font-extrabold tracking-normal text-neutral-50">{nice.title}</p>
          <p className="truncate text-[12px] text-neutral-400">
            {nice.artist && <span className="font-semibold text-neutral-200">{nice.artist}</span>}
            {nice.extra && <span className="text-soft">{nice.artist ? " · " : ""}{nice.extra}</span>}
            {/* narrow tray only: the wide one has its own columns, the source is in the tooltip */}
            <span className="@4xl:hidden">{[nice.artist || nice.extra ? "" : null, fmtDur(track.durationSec), sub || SRC_BADGE[track.source]?.label || track.source].filter((x) => x !== null).join(" · ")}</span>
          </p>
          <div className="mt-0.5 max-w-[180px] max-sm:hidden @4xl:hidden"><TempoRuler bpm={track.bpm} median={trayMedianBpm} /></div>
          <div className="mt-1 flex items-center gap-2 sm:hidden">
            <BpmChip bpm={track.bpm} estimated={track.bpmEstimated} />
            <KeyChip camelot={track.camelot} />
            <span className="font-mono text-[11px] text-neutral-500">{fmtDur(track.durationSec)}</span>
            <span className="ml-auto flex items-center gap-1">
              <button onClick={() => removeLaterTrack(track.id)} className="hw-flat" aria-label={`Retirer ${track.name}`}>
                <Icon name="x" size={14} />
              </button>
            </span>
          </div>
        </div>
        <span className="flex items-center justify-end gap-3 max-sm:hidden">
          <span className="hidden min-w-0 flex-1 @4xl:block"><TempoRuler bpm={track.bpm} median={trayMedianBpm} /></span>
          <span className="@4xl:hidden"><BpmChip bpm={track.bpm} estimated={track.bpmEstimated} /></span>
          <span className="hidden w-12 text-right font-mono text-[14px] font-black text-led @4xl:inline">{track.bpm ? Math.round(track.bpm) : "—"}</span>
        </span>
        <span className="flex items-center gap-1 max-sm:hidden">
          <MiniKeyWheel camelot={track.camelot} size={30} label={false} />
          <KeyBadge camelot={track.camelot} />
        </span>
        <span className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 @4xl:justify-start">
          <span className="hidden @4xl:inline-flex"><StemQuad state={stemOf(track.id).state} pct={stemOf(track.id).pct} /></span>
          <button type="button" onClick={() => playOne(track)} disabled={!onLaunchSet} className="hw-go prep-tap px-2.5" title="Lance ce titre seul tout de suite">Jouer</button>
          <DeckSend engine={engine ?? null} track={track} />
          {["none", "done"].includes(stemOf(track.id).state) ? null : <StemPill info={stemOf(track.id)} onPrepare={() => queueStems([track])} />}
          <TrackSteps missing={missing.get(track.id) ?? []} item={itemOf(track.id)} onRun={(only, again) => startPrep([track], only, again)} />
          <span className="inline-flex flex-wrap items-center gap-1 align-middle">{readPills(track)}</span>
        </span>
        <span className="hidden items-center gap-2 @4xl:flex">
          <QualityBars level={track.quality} />
          <span className="min-w-0 flex-1"><DurationBar sec={track.durationSec} /></span>
          <span className="font-mono text-[11px] text-neutral-400">{fmtDur(track.durationSec)}</span>
        </span>
        <span className="prep-row-actions flex items-center justify-end gap-1 max-sm:hidden">
          <button onClick={() => removeLaterTrack(track.id)} className="hw-btn p-1" title="Retirer du bac" aria-label={`Retirer ${track.name}`}>
            <Icon name="x" size={12} />
          </button>
        </span>
      </div>
    );
  };

  // tray card (grid view): big sleeve with key and BPM on it
  const renderTrayCard = (track: LibTrack) => {
    const nice = splitTitle(track.name);
    const checked = selectedLaterIds.has(track.id);
    const hasMeta = !!track.meta && Object.keys(track.meta).length > 0;
    const showActions = gridSize !== "S" && hasMeta;
    return (
      <div
        key={track.id}
        data-checked={checked}
        {...rowDrag(track)}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("button, input, label, a, select")) return;
          setInspectedId((cur) => (cur === track.id ? null : track.id));
        }}
        className="prep-row prep-keyed flex cursor-pointer flex-col gap-2 p-2"
        style={{
          ["--key" as string]: camelotColour(track.camelot) ?? "rgba(255,255,255,.18)",
          outline: inspectedId === track.id ? "2px solid var(--sk-led)" : undefined,
        }}
        title="Cliquer pour voir tous les détails du titre · Glisser sur un set"
      >
        <div className="relative">
          <div className="prep-sleeve"><Cover art={track.art} name={track.name} camelot={track.camelot} fill rounded={8} /></div>
          {camelotColour(track.camelot) ? <span className="pointer-events-none absolute inset-x-0 bottom-0 h-1 rounded-b-[8px]" style={{ background: camelotColour(track.camelot)! }} /> : null}
          <label className="prep-check absolute left-0 top-0">
            <input type="checkbox" checked={checked} onChange={() => toggleLaterSelected(track.id)} className="accent-[var(--sk-led)]" aria-label={`Sélectionner ${track.name}`} />
          </label>
          <button data-danger onClick={() => removeLaterTrack(track.id)} className="prep-card-actions hw-flat absolute right-1 top-1 bg-well" title="Retirer du bac" aria-label={`Retirer ${track.name}`}>
            <Icon name="x" size={11} />
          </button>
          {showActions && (
            <div className="prep-card-actions absolute inset-x-1 top-1/2 flex -translate-y-1/2 flex-wrap justify-center gap-1">
              {hasMeta && (
                <button onClick={() => toggleDetails(track.id)} aria-pressed={openDetailsIds.has(track.id)} className="hw-btn prep-tap px-1.5">Détails</button>
              )}
            </div>
          )}
        </div>
        <div className="min-w-0" title={track.name}>
          <p className="line-clamp-2 min-h-[2.5em] text-[14px] font-extrabold leading-[1.25] tracking-normal text-neutral-50">{nice.title}</p>
          <p className="mt-0.5 truncate text-[12px] font-semibold text-neutral-300">{nice.artist || " "}</p>
          <p className="truncate text-[11px] text-soft">{nice.extra || " "}</p>
        </div>
        <div className="flex items-center gap-2 rounded-lg bg-black/30 p-1.5">
          <MiniKeyWheel camelot={track.camelot} size={38} label={false} />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <div className="flex items-center justify-between gap-1">
              <KeyBadge camelot={track.camelot} />
              <span className="font-mono text-[12px] font-black text-led">{track.bpm ? `${Math.round(track.bpm)}` : "—"}<span className="ml-0.5 text-[10px] font-bold text-neutral-500">BPM</span></span>
            </div>
            <TempoRuler bpm={track.bpm} median={trayMedianBpm} />
          </div>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <StemQuad state={stemOf(track.id).state} pct={stemOf(track.id).pct} />
          <button type="button" onClick={() => playOne(track)} disabled={!onLaunchSet} className="hw-go prep-tap px-2.5" title="Lance ce titre seul tout de suite">Jouer</button>
          <DeckSend engine={engine ?? null} track={track} />
          {["none", "done"].includes(stemOf(track.id).state) ? null : <StemPill info={stemOf(track.id)} onPrepare={() => queueStems([track])} />}
          <TrackSteps missing={missing.get(track.id) ?? []} item={itemOf(track.id)} onRun={(only, again) => startPrep([track], only, again)} />
          <span className="inline-flex flex-wrap items-center gap-1 align-middle">{readPills(track)}</span>
        </div>
        <div className="flex min-w-0 items-center gap-1.5">
          <QualityBars level={track.quality} />
          <div className="min-w-0 flex-1"><DurationBar sec={track.durationSec} /></div>
          <span className="font-mono text-[10px] text-neutral-400">{fmtDur(track.durationSec)}</span>
        </div>
        {hasMeta && openDetailsIds.has(track.id) && renderMetaDetails(track.meta!)}
      </div>
    );
  };

  // set card: mosaic, name, stats; accepts dropped titles; opens to show its content
  const renderListCard = (playlist: Playlist, index: number) => {
    const stats = playlistStats(playlist.trackIds);
    const tracks = playlist.trackIds.map((id) => lib.tracks.find((t) => t.id === id)).filter((t): t is LibTrack => !!t).map(withHash);
    const isOpen = openPlaylistId === playlist.id;
    const accent = setAccent(playlist, index, LIST_ACCENTS);
    const ready = tracks.filter((t) => stemOf(t.id).state === "done").length;
    const prep = setPreps[playlist.id];
    const confirming = pendingDeleteId === playlist.id;
    const toggle = () => setOpenPlaylistId(isOpen ? null : playlist.id);
    return (
      <div
        key={playlist.id}
        data-over={dragOverList === playlist.id}
        onDragOver={(e) => {
          if (!acceptsDrag(e)) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "copy";
          setDragOverList(playlist.id);
        }}
        onDragLeave={() => setDragOverList(null)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOverList(null);
          addIdsToPlaylist(playlist.id, readDrag(e));
        }}
        className="prep-drop hw-panel"
        style={{ boxShadow: `inset 3px 0 0 ${accent}` }}
      >
        <div className="flex items-center gap-3 p-2.5 pl-3.5">
          <SetArt set={playlist} tracks={tracks} accent={accent} size={52} />
          <button onClick={toggle} aria-expanded={isOpen} className="prep-tap min-w-0 flex-1 text-left">
            <p className="truncate text-[13px] font-bold text-neutral-100">{playlist.name}</p>
            <p className="text-[11px] text-neutral-500">
              {stats.count} titre(s) · {formatDuration(stats.seconds)} · {stats.bpmRange} BPM ·{" "}
              <span style={{ color: tracks.length > 0 && ready === tracks.length ? "var(--sk-ok)" : undefined }}>stems {ready}/{tracks.length}</span>
            </p>
          </button>
          <button onClick={toggle} className={`hw-flat transition-transform ${isOpen ? "rotate-180" : ""}`} aria-label={isOpen ? "Fermer le set" : "Voir le contenu"}>
            <Icon name="chevron" size={16} />
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 border-t border-line px-3 py-2">
          <button
            onClick={() => onLaunchSet?.("relay", playlist.id)}
            disabled={tracks.length < 1 || !onLaunchSet}
            className="hw-go prep-tap flex items-center gap-1 px-2.5"
            title="Lance ce set tel quel en automix A→B→A"
          >
            <Icon name="play" size={11} />
            Jouer
          </button>
          <details className="prep-menu relative">
            <summary className="hw-btn prep-tap flex items-center px-1.5" aria-label="Plus d'actions pour ce set" title="Ordonner, stems, précharger">
              <Icon name="more" size={13} />
            </summary>
            <div className="prep-menu-panel" onClick={(e) => { (e.currentTarget.parentElement as HTMLDetailsElement).open = false; }}>
              <button
                onClick={() => setEditingSetId(playlist.id)}
                className="hw-btn prep-tap flex w-full items-center gap-1.5 px-2.5"
                title="Changer le titre et l'image de ce set"
              >
                <Icon name="more" size={11} />
                Titre et image
              </button>
              <button
                onClick={() => openStudio({ source: "list", listId: playlist.id, autoBuild: true })}
                disabled={tracks.length < 2}
                className="hw-btn prep-tap flex w-full items-center gap-1.5 px-2.5"
                title="Réordonner ce set (forme, durée, transitions)"
              >
                <Icon name="bolt" size={11} />
                Ordonner
              </button>
              <button onClick={() => queueStems(tracks)} disabled={tracks.length === 0 || ready === tracks.length} className="hw-btn prep-tap flex w-full items-center gap-1.5 px-2.5" title="Préparer les stems de tout le set">
                <Icon name="stems" size={11} />
                Stems
              </button>
              <button
                onClick={() => void prepareSet(playlist.id)}
                disabled={tracks.length === 0 || prep?.state === "running"}
                className="hw-btn prep-tap flex w-full items-center gap-1.5 px-2.5"
                title="Télécharge les titres dans le cache de l'appli et fabrique les annonces de la voix du DJ : le set démarre sans attente, dans tous les onglets"
              >
                <Icon name="disc" size={11} />
                {prep?.state === "running" ? `Audio ${prep.warmed}/${prep.total}${prep.voiceTotal ? ` · Voix ${prep.voiced}/${prep.voiceTotal}` : ""}` : prep?.state === "done" ? "Préchargé" : "Précharger"}
              </button>
            </div>
          </details>
          {prep?.state === "running" && <span className="font-mono text-[10px] text-neutral-400">Audio {prep.warmed}/{prep.total}{prep.voiceTotal ? ` · Voix ${prep.voiced}/${prep.voiceTotal}` : ""}</span>}
          {selectedLaterIds.size > 0 && (
            <button onClick={() => addCheckedToPlaylist(playlist.id)} className="hw-btn prep-tap flex items-center gap-1 px-2" style={{ borderColor: "var(--sk-led)" }} title="Ajouter les titres cochés à ce set">
              <Icon name="plus" size={11} />
              {selectedLaterIds.size} coché(s)
            </button>
          )}
          <button
            onClick={() => deletePlaylist(playlist.id)}
            className={`hw-btn prep-tap ml-auto flex items-center gap-1 px-2 ${confirming ? "hw-btn-on" : ""}`}
            aria-pressed={confirming} style={{ ["--led" as string]: "var(--sk-bad)" }}
            title="Supprimer ce set (les titres restent dans le bac)"
            aria-label={confirming ? `Confirmer la suppression du set ${playlist.name}` : `Supprimer le set ${playlist.name}`}
          >
            {confirming ? "Confirmer" : <Icon name="trash" size={13} />}
          </button>
        </div>
        {editingSetId === playlist.id && (
          <div className="border-t border-line">
            <SetEditor
              name={playlist.name}
              cover={playlist.cover}
              look={playlist.look}
              tracks={tracks}
              accent={accent}
              taken={lib.playlists.filter(p => p.id !== playlist.id).map(p => p.name)}
              onSave={(n, c, l) => updateSetMeta(playlist.id, n, c, l)}
              onCancel={() => setEditingSetId(null)}
            />
          </div>
        )}
        {isOpen && (
          <ol className="flex max-h-72 flex-col overflow-y-auto border-t border-line py-1">
            {tracks.length === 0 && <li className="px-3 py-3 text-[11px] text-neutral-500">Set vide : glisse des titres ici, ou coche-les puis « + coché(s) ».</li>}
            {tracks.map((t, i) => (
              <li key={t.id} className="group flex items-center gap-2 px-3 py-1 hover:bg-white/[.03]">
                <span className="w-4 text-right font-mono text-[10px] text-neutral-600">{i + 1}</span>
                <Cover art={t.art} name={t.name} camelot={t.camelot} size={24} rounded={4} />
                <span className="min-w-0 flex-1 truncate text-[12px] text-neutral-200" title={t.name}>{t.name}</span>
                <BpmChip bpm={t.bpm} estimated={t.bpmEstimated} />
                <KeyChip camelot={t.camelot} />
                <button data-danger onClick={() => removeFromPlaylist(playlist.id, t.id)} className="hw-flat opacity-0 transition-opacity focus:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100" title="Retirer du set (le titre reste dans le bac)" aria-label={`Retirer ${t.name} du set`}>
                  <Icon name="x" size={12} />
                </button>
              </li>
            ))}
          </ol>
        )}
      </div>
    );
  };

  const renderResultQualityBadge = (track: AudiusTrack) => {
    const probeResult = probed[track.id];
    const quality = probeResult?.quality;
    const abr = probeResult?.abr;
    const height = probeResult?.height;

    if (checking && !probeResult) {
      return (
        <span className="text-[10px] font-black" style={{ color: QUALITY_COLORS.unknown }}>
          vérification…
        </span>
      );
    }

    if (!probeResult) {
      return (
        <span className="text-[10px] font-black" style={{ color: QUALITY_COLORS.unknown }}>
          qualité inconnue
        </span>
      );
    }

    const qualityColor = quality ? QUALITY_COLORS[quality] : QUALITY_COLORS.unknown;
    const qualityLabel = quality ? QUALITY_LABEL[quality] : "?";

    const videoInfo = effectiveVideoLevel(height, track.title);
    const videoLabel = videoInfo ? VIDEO_LABEL[videoInfo.level] : "?";
    const videoColor = videoInfo ? VIDEO_COLORS[videoInfo.level] : VIDEO_COLORS.unknown;

    return (
      <>
        <span className="text-[10px] font-black" style={{ color: qualityColor }}>
          {qualityLabel}
        </span>
        {abr && <span className="text-[10px]">{Math.round(abr)} kbps</span>}
        <span
          className="text-[10px] font-black"
          style={{ color: videoColor }}
        >
          {videoLabel}
          {videoInfo?.fromTitle && " (d'après le titre)"}
        </span>
      </>
    );
  };

  const renderSearchResultCard = (track: AudiusTrack) => {
    const meta = probed[track.id]?.meta;
    const hasMeta = !!meta && Object.keys(meta).length > 0;
    const kept = lib.tracks.some((t) => t.source === "youtube" && t.url === track.id && t.later);
    const open = openDetailsIds.has(track.id);
    return (
      <div key={track.id} className="flex flex-col gap-2 rounded-xl border border-line bg-group p-2">
        <div className="flex items-center gap-3">
          <Cover art={track.artwork ?? undefined} name={track.title} size={52} />
          <div className="min-w-0 flex-1">
            <p className="line-clamp-2 text-[13px] font-semibold leading-snug text-neutral-100" title={track.title}>{track.title}</p>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-neutral-500">
              {track.duration ? <span className="font-mono">{fmtDur(track.duration)}</span> : null}
              {track.bpm ? <BpmChip bpm={Number(track.bpm)} /> : null}
              {renderResultQualityBadge(track)}
            </div>
          </div>
          <button
            onClick={() => addLaterTrack(track)}
            disabled={kept}
            className={`prep-tap flex shrink-0 items-center gap-1 px-2.5 ${kept ? "hw-btn" : "hw-go"}`}
            title={kept ? "Déjà dans le bac" : "Mettre de côté dans le bac"}
            aria-label={kept ? `${track.title} : déjà dans le bac` : `Mettre ${track.title} de côté`}
          >
            <Icon name={kept ? "check" : "plus"} size={12} />
            {kept ? "Dans le bac" : "De côté"}
          </button>
        </div>
        {hasMeta && (
          <button onClick={() => toggleDetails(track.id)} aria-expanded={open} className="hw-btn self-start px-3">
            {open ? "Masquer les détails" : "Détails : label, sortie, tracklist…"}
          </button>
        )}
        {hasMeta && open && renderMetaDetails(meta!)}
      </div>
    );
  };

  const visibleResultsCount = filteredSearchResults.length;

  const stemStates = laterTracks.map((t) => stemOf(t.id).state);
  const stemsReady = stemStates.filter((s) => s === "done").length;
  // prepared in 4 tracks while 6 are chosen: they can be prepared again (their 4-track stems stay usable until then)
  const in4Only = prepModel === "htdemucs_6s" ? laterTracks.filter((t) => prepState.ready.some((r) => r.trackId === t.id && r.model !== "htdemucs_6s")) : [];
  const sepJob = prepState.jobs.find((j) => j.status === "running");
  const sepNow = sepJob ? { name: sepJob.name, pct: sepJob.phase === "separate" ? Math.round(sepJob.progress) : null } : null;
  const onDecks = useMemo(() => ({ has: (h: string) => h === engine?.deckA.stemHash || h === engine?.deckB.stemHash }), [engine]);
  const selectedTracks = laterTracks.filter((t) => selectedLaterIds.has(t.id));
  const selectedSec = selectedTracks.reduce((sum, t) => sum + (t.durationSec ?? 0), 0);
  const allShownChecked = filteredTracks.length > 0 && filteredTracks.every((t) => selectedLaterIds.has(t.id));
  const searchFiltersOn = durationFilter !== "all" || resultQualityMin !== "all" || videoFilter !== "all";
  const dot = <span className="h-1.5 w-1.5 rounded-full bg-led" />;

  const resetTrayFilters = () => {
    setDurationFilter("all");
    setQualityFilter("all");
    setVideoFilter("all");
    setFilterTheme("");
    setFilterGroup("");
    setCalmFilter("all");
    setStyleFilter("all");
    setTrayQuery("");
  };
  const resetSearchFilters = () => {
    setDurationFilter("all");
    setResultQualityMin("all");
    setVideoFilter("all");
  };

  // the steps of the strip drive the screen
  const focusSearch = () => {
    searchInputRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
    searchInputRef.current?.focus({ preventScroll: true });
  };
  const goToTray = () => trayRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  const totalLaterSec = laterTracks.reduce((sum, t) => sum + (t.durationSec ?? 0), 0);
  const laterBpms = laterTracks.map((t) => t.bpm).filter((b): b is number => !!b);
  const trayMedianBpm = laterBpms.length ? [...laterBpms].sort((a, b) => a - b)[Math.floor(laterBpms.length / 2)] : undefined;
const playOne = (track: LibTrack) => {
  const setName = `Titre seul · ${track.name}`;
  const existing = lib.playlists.find(p => p.name === setName);
  const id = saveSet({ id: existing?.id, name: setName, trackIds: [track.id], transitionType: "cut", transitionSec: 0 });
  onLaunchSet?.("relay", id);
};

  const playFirstSet = () => {
    const set = lib.playlists.find((p) => p.trackIds.length >= 1);
    if (set) onLaunchSet?.("relay", set.id);
    else flash("Crée d'abord un set avec au moins un titre.");
  };
  const newEmptySet = () => {
    setSetsOpen(true);
    setTimeout(() => {
      newListInputRef.current?.focus();
      newListInputRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
    }, 0);
  };

  return (
    <div className="prep hw-panel flex min-w-0 max-w-full flex-1 flex-col gap-4 p-3 sm:p-5">
      <AmbientHero
        level={1}
        label="Préparation"
        overline="Ton bac"
        title="Préparation"
        subtitle={`${laterTracks.length} titre(s) mis de côté${totalLaterSec ? ` · ${formatDuration(totalLaterSec)}` : ""}${laterBpms.length ? ` · ${Math.round(Math.min(...laterBpms))}–${Math.round(Math.max(...laterBpms))} BPM` : ""}`}
        cover={<PlayDisc size={36} label="Jouer le premier set" onClick={playFirstSet} disabled={!onLaunchSet || !lib.playlists.some((p) => p.trackIds.length >= 1)} />}
      />

      {/* le parcours : chaque étape amène à sa zone */}
      <Journey
        steps={buildJourney({
          tracks: laterTracks,
          playlists: lib.playlists,
          stemsReady,
          playing: false,
        }).map((st) => ({
          ...st,
          onClick:
            st.key === "find"
              ? () => focusSearch()
              : st.key === "stems"
                ? () => goToTray()
                : st.key === "set"
                  ? () => openStudio()
                  : st.key === "play" && onLaunchSet
                    ? () => playFirstSet()
                    : undefined,
        }))}
      />

      {/* étape 1 : recherche YouTube */}
      <section className="hw-panel p-3" aria-label="Chercher un titre">
        <div className="mb-2.5 flex items-center gap-2">
          <StepBadge n={1} />
          <h2 className="hw-cap">Chercher</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SourcePick className="hw-btn prep-tap px-3" />
          <div className="relative min-w-[200px] flex-1">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500"><Icon name="search" /></span>
            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") handleSearch(); }}
              placeholder="Un titre, un artiste, un label…"
              aria-label="Chercher un morceau en ligne"
              className="prep-input prep-tap w-full py-2 pl-9 pr-3 text-sm"
            />
          </div>
          <button onClick={handleSearch} disabled={isSearching || !searchQuery.trim()} className="hw-go prep-tap px-4">
            {isSearching ? "Recherche…" : "Rechercher"}
          </button>
          <button onClick={() => setShowSearchFilters((v) => !v)} aria-pressed={showSearchFilters} className="hw-btn prep-tap flex items-center gap-1.5 px-3" title="Filtrer les résultats par durée, qualité audio, qualité vidéo">
            <Icon name="filter" size={13} />
            Filtres
            {searchFiltersOn && dot}
          </button>
          {!searchOpen && searchResults.length > 0 && (
            <button onClick={() => setSearchOpen(true)} className="hw-btn prep-tap px-3">Résultats ({searchResults.length})</button>
          )}
        </div>
        {searchError && <p role="alert" className="mt-2 text-[12px] text-bad">{searchError}</p>}
        {showSearchFilters && (
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2.5">
            <SegFilter label="Durée" hint="Vaut aussi pour le bac" value={durationFilter} options={DUR_OPTIONS} onChange={setDurationFilter} />
            <SegFilter label="Audio" value={resultQualityMin} options={RESULT_AUDIO_OPTIONS} onChange={setResultQualityMin} />
            <SegFilter label="Vidéo" hint="Vaut aussi pour le bac" value={videoFilter} options={VIDEO_OPTIONS} onChange={setVideoFilter} />
            {searchFiltersOn && <button onClick={resetSearchFilters} className="hw-btn prep-tap px-2.5">Réinitialiser</button>}
          </div>
        )}
        {searchOpen && searched && !isSearching && searchResults.length === 0 && !searchError && (
          <p className="mt-3 border-t border-line pt-3 text-[12px] text-neutral-500">Aucun résultat pour cette recherche. Essaie d&apos;autres mots, ou le nom de l&apos;artiste seul.</p>
        )}
        {searchOpen && (isSearching || searchResults.length > 0) && (
          <div className="mt-3 border-t border-line pt-3">
            <div className="mb-2 flex items-center gap-3">
              <span className="text-[12px] text-neutral-400" aria-live="polite">
                {isSearching ? "Recherche en cours…" : `${visibleResultsCount} résultat(s) sur ${searchResults.length}`}
                {checking ? " · vérification de la qualité…" : ""}
              </span>
              <button onClick={() => setSearchOpen(false)} className="hw-btn prep-tap ml-auto px-3" title="Replier les résultats (le bouton « Résultats » les rouvre)">Terminé</button>
            </div>
            <div className="grid max-h-[46vh] gap-2 overflow-y-auto pr-1 [grid-template-columns:repeat(auto-fill,minmax(min(320px,100%),1fr))]">
              {filteredSearchResults.map((track) => renderSearchResultCard(track))}
              {!isSearching && searchResults.length > 0 && filteredSearchResults.length === 0 && (
                <div className="col-span-full flex flex-col items-center gap-2 py-4 text-center">
                  <p className="text-[12px] text-neutral-500">Aucun résultat ne passe les filtres.</p>
                  <button onClick={resetSearchFilters} className="hw-btn prep-tap px-3">Réinitialiser les filtres</button>
                </div>
              )}
              {!isSearching && (
                <div className="col-span-full flex flex-wrap items-center justify-center gap-2 py-2">
                  <button type="button" disabled={searchMore || searchLevel >= 3} onClick={() => runSearch(searchLevel + 1, false)} className="hw-btn prep-tap px-4" title="Relance la recherche avec 40 résultats de plus">
                    {searchMore ? "Recherche…" : searchLevel >= 3 ? "Maximum atteint" : "+ Encore plus de résultats"}
                  </button>
                  <button type="button" disabled={searchMore || searchExtended} onClick={() => runSearch(searchLevel, true)} className="hw-btn prep-tap px-4" title="Ajoute les versions remix, live, extended et audio de ta recherche">
                    {searchExtended ? "Recherche étendue" : "Étendre la recherche"}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(400px,440px)]">
        {/* étape 2 : le bac, titres mis de côté */}
        <section ref={trayRef} className="hw-panel flex min-w-0 scroll-mt-4 flex-col" aria-label="Titres mis de côté">
          <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
            <label className="prep-check" title="Tout cocher">
              <input
                type="checkbox"
                checked={allShownChecked}
                onChange={(e) => setSelectedLaterIds(e.target.checked ? new Set(filteredTracks.map((t) => t.id)) : new Set())}
                className="accent-[var(--sk-led)]"
                aria-label="Tout cocher"
                disabled={filteredTracks.length === 0}
              />
            </label>
            <StepBadge n={2} />
            <h2 className="hw-cap">Préparer · mis de côté</h2>
            <span className="rounded bg-white/5 px-2 py-px font-mono text-[10px] text-neutral-400">
              {filteredTracks.length !== laterTracks.length ? `${filteredTracks.length}/${laterTracks.length}` : laterTracks.length}
            </span>
            <div className="relative ml-auto min-w-[140px] max-w-[240px] flex-1">
              <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-500"><Icon name="search" size={12} /></span>
              <input value={trayQuery} onChange={(e) => setTrayQuery(e.target.value)} placeholder="Filtrer le bac…" className="prep-input prep-tap w-full py-1 pl-7 pr-2 text-xs" aria-label="Filtrer les titres mis de côté" />
            </div>
            {(() => {
              // one track checked: keep in the tray only what mixes after it (harmonic keys, tempo within a turntable's ±6 %)
              const one = selectedLaterIds.size === 1 ? laterTracks.find((t) => selectedLaterIds.has(t.id)) : undefined;
              const q = one ? compatibleQuery(one) : "";
              if (!q) return null;
              return (
                <button
                  type="button" onClick={() => setTrayQuery(q)}
                  className="hw-btn prep-tap flex items-center gap-1 px-2"
                  title={`Garder les titres qui s'enchaînent avec « ${one!.name} » : ${q}`}
                  aria-label={`Titres compatibles avec ${one!.name}`}
                >
                  <Icon name="disc" size={11} />
                  Compatibles
                </button>
              );
            })()}
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value as SortOption)} className="prep-input prep-tap px-2 py-1 text-xs" aria-label="Trier le bac" title="Trier le bac">
              <option value="recent">Tri : récents</option>
              <option value="title">Tri : titre A-Z</option>
              <option value="bpm">Tri : BPM croissant</option>
              <option value="camelot">Tri : tonalité Camelot</option>
              <option value="theme">Tri : thème</option>
              <option value="group">Tri : groupe</option>
              <option value="calm">Tri : calme décroissant</option>
              <option value="style">Tri : style choisi</option>
            </select>
            <div className="prep-seg" role="group" aria-label="Affichage et taille des jaquettes">
              <button aria-pressed={viewMode === "list"} onClick={() => setViewMode("list")} title="Liste" aria-label="Affichage en liste"><Icon name="list" size={13} /></button>
              <button aria-pressed={viewMode === "grid"} onClick={() => setViewMode("grid")} title="Pochettes" aria-label="Affichage en pochettes"><Icon name="grid" size={13} /></button>
              {([["S", "Petites"], ["M", "Moyennes"], ["L", "Grandes"]] as const).map(([s, lbl]) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={gridSize === s}
                  onClick={() => setGridSize(s)}
                  title={`Jaquettes ${lbl.toLowerCase()}`}
                  aria-label={`Jaquettes ${lbl.toLowerCase()}`}
                  className="px-2 text-[11px] font-bold"
                >
                  {lbl}
                </button>
              ))}
            </div>
            <button onClick={() => setShowTrayFilters((v) => !v)} aria-pressed={showTrayFilters} className="hw-btn prep-tap flex items-center gap-1.5 px-2.5" title="Filtrer par durée, qualité, thème, groupe">
              <Icon name="filter" size={12} />
              Filtres
              {trayFiltersOn && dot}
            </button>
          </div>

          {showTrayFilters && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5 border-b border-line px-3 py-2.5">
              <SegFilter label="Durée" hint="Vaut aussi pour les résultats de recherche" value={durationFilter} options={DUR_OPTIONS} onChange={setDurationFilter} />
              <SegFilter label="Audio" value={qualityFilter} options={TRAY_AUDIO_OPTIONS} onChange={setQualityFilter} />
              <SegFilter label="Vidéo" hint="Vaut aussi pour les résultats de recherche" value={videoFilter} options={VIDEO_OPTIONS} onChange={setVideoFilter} />
              <SegFilter label="Calme" hint="Estimé d'après la lecture Remix des stems : les titres sans lecture ne sont pas listés" value={calmFilter} options={CALM_FILTER_OPTIONS} onChange={setCalmFilter} />
            <label className="hw-cap flex items-center gap-2">Style
              <select value={styleFilter} onChange={(e) => setStyleFilter(e.target.value as "all" | RecipeId)} className="prep-input prep-tap px-2 py-1 text-[11px] font-normal normal-case tracking-normal" aria-label="Style de remix qui convient">
                <option value="all">Tous</option>
                {STYLES.map((s) => (
                  <option key={s.id} value={s.id}>{s.label}</option>
                ))}
              </select>
            </label>
              <label className="hw-cap flex items-center gap-2">Thème
                <select value={filterTheme} onChange={(e) => setFilterTheme(e.target.value)} className="prep-input prep-tap px-2 py-1 text-[11px] font-normal normal-case tracking-normal">
                  <option value="">Tous</option>
                  {themes.map((theme) => <option key={theme} value={theme}>{theme}</option>)}
                </select>
              </label>
              <label className="hw-cap flex items-center gap-2">Groupe
                <select value={filterGroup} onChange={(e) => setFilterGroup(e.target.value)} className="prep-input prep-tap px-2 py-1 text-[11px] font-normal normal-case tracking-normal">
                  <option value="">Tous</option>
                  {groups.map((group) => <option key={group} value={group}>{group}</option>)}
                </select>
              </label>
              {/* the tray at a glance: a bar or a key filters the cards */}
              <div className="grid w-full gap-3 sm:grid-cols-2">
                <TempoHistogram bpms={laterBpms} query={trayQuery} onFilter={setTrayQuery} />
                <KeyWheel keys={laterTracks.flatMap((t) => (t.camelot ? [t.camelot] : []))} query={trayQuery} onFilter={setTrayQuery} />
              </div>
              {trayFiltersOn && <button onClick={resetTrayFilters} className="hw-btn prep-tap px-2.5">Réinitialiser</button>}
            </div>
          )}

          {laterTracks.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
              <span className="prep-accent opacity-70"><Icon name="crate" size={44} /></span>
              <p className="text-sm font-semibold text-neutral-200">Le bac est vide</p>
              <p className="max-w-sm text-[12px] text-neutral-500">Cherche un titre ci-dessus et clique « De côté ». Tu pourras ensuite préparer ses stems, l&apos;analyser et le ranger dans un set.</p>
              <button onClick={focusSearch} className="hw-go prep-tap mt-1 flex items-center gap-1.5 px-4">
                <Icon name="search" size={13} />
                Chercher un titre
              </button>
            </div>
          ) : (
            <>
              <PrepDesk
                tracks={selectedTracks.length ? selectedTracks : laterTracks}
                checked={selectedTracks.length > 0}
                missing={missing}
                stems={sepNow}
                onRun={startPrep}
                auto={auto}
                onAuto={setAuto}
              >
                <PrepModelSwitch />
                <PrepStoreSwitch />
                {in4Only.length > 0 && (
                  <button onClick={() => startPrep(in4Only, ["stems", "eq", "drum", "voice", "remix", "pads"], true)} className="hw-btn prep-tap px-3" title="Ces titres ont des stems en 4 pistes : les refaire en 6 pistes (guitare et piano séparés). Les 4 pistes restent utilisables pendant ce temps.">
                    Passer en 6 pistes ({in4Only.length})
                  </button>
                )}
              </PrepDesk>
              <StemSpace tracks={selectedTracks.length ? selectedTracks : laterTracks} checked={selectedTracks.length > 0} onDecks={onDecks} />
              {/* 1-Click Quick Crate Filters (Rating, Cues, Stems, Tags) */}
              <div className="flex flex-wrap items-center gap-1.5 border-b border-line bg-black/20 px-3 py-2">
                <span className="hw-cap mr-1">Filtres rapides</span>
                {([
                  ["all", "Tout"],
                  ["rated", "4+ étoiles"],
                  ["cues", "Avec repères"],
                  ["stems", "Stems prêts"],
                  ["nostems", "Sans stems"],
                  ["todo", "À compléter"],
                ] as const).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={quickCrateFilter === k}
                    onClick={() => setQuickCrateFilter(k)}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold transition-colors ${quickCrateFilter === k ? "bg-cyan-400 text-black" : "bg-white/10 text-neutral-300 hover:bg-white/20"}`}
                  >
                    {lbl}
                  </button>
                ))}
                {(() => {
                  const allTags = [...new Set(laterTracks.flatMap((t) => t.tags ?? []))].slice(0, 8);
                  return allTags.map((tg) => (
                    <button
                      key={tg}
                      type="button"
                      aria-pressed={quickTagFilter === tg}
                      onClick={() => setQuickTagFilter((cur) => (cur === tg ? "" : tg))}
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold transition-colors ${quickTagFilter === tg ? "bg-emerald-400 text-black" : "bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"}`}
                    >
                      #{tg}
                    </button>
                  ));
                })()}
                {(quickCrateFilter !== "all" || quickTagFilter) && (
                  <button
                    type="button"
                    className="hw-flat ml-auto text-[11px]"
                    onClick={() => { setQuickCrateFilter("all"); setQuickTagFilter(""); }}
                  >
                    Effacer filtres rapides ×
                  </button>
                )}
              </div>
              {/* Rich Track Detail Inspector Panel when clicking any track */}
              {(() => {
                const det = inspectedId ? laterTracks.find((x) => x.id === inspectedId) : null;
                if (!det) return null;
                const nice = splitTitle(det.name);
                const stInfo = stemOf(det.id);
                const detRef = det.stemHash && stInfo.state === "done" ? { id: det.id, name: det.name.replace(/\.\w{2,4}$/, ""), hash: det.stemHash, model: prepModelOf(det.stemHash), qs: prepQs(det.stemHash), key: det.camelot } : null;
                const prepInfo = det.stemHash ? prepOf(det.stemHash) : null;
                const calmVal = prepInfo ? calmFromPrep(prepInfo) : null;
                const fitInfo = prepInfo ? styleFit(prepInfo, det.bpm) : null;
                const bestSt = fitInfo ? bestStyles(fitInfo) : [];
                const camMatch = /^(\d{1,2})([AB])$/i.exec(det.camelot ?? "");
                const camN = camMatch ? Number(camMatch[1]) : 0;
                const camL = camMatch ? camMatch[2].toUpperCase() : "";
                const harmonicKeys = camN
                  ? [
                      `${camN}${camL}`,
                      `${camN}${camL === "A" ? "B" : "A"}`,
                      `${camN === 1 ? 12 : camN - 1}${camL}`,
                      `${camN === 12 ? 1 : camN + 1}${camL}`,
                      `${((camN + 6) % 12) + 1}${camL}`,
                    ]
                  : [];
                const compatPeers = laterTracks
                  .filter((o) => o.id !== det.id && det.bpm && o.bpm && Math.abs(o.bpm - det.bpm) / det.bpm <= 0.06 && (!harmonicKeys.length || !o.camelot || harmonicKeys.includes(o.camelot.toUpperCase())))
                  .slice(0, 6);
                const updateDet = (patch: Partial<LibTrack>) => {
                  persist((data) => ({
                    ...data,
                    tracks: data.tracks.map((tr) => (tr.id === det.id ? { ...tr, ...patch } : tr)),
                  }));
                };
                const toggleDetTag = (tag: string) => {
                  const cur = det.tags ?? [];
                  const exists = cur.includes(tag);
                  updateDet({ tags: exists ? cur.filter((x) => x !== tag) : [...cur, tag] });
                };
                const addTrackToSet = (playlistId: string, trackId: string) => {
                  if (!playlistId) return;
                  persist((data) => ({
                    ...data,
                    playlists: data.playlists.map((pl) =>
                      pl.id === playlistId && !pl.trackIds.includes(trackId)
                        ? { ...pl, trackIds: [...pl.trackIds, trackId] }
                        : pl,
                    ),
                  }));
                  const pl = lib.playlists.find((p) => p.id === playlistId);
                  if (pl) flash(`Ajouté au set « ${pl.name} ».`);
                };
                const detCues = det.cues ?? [];
                return (
                  <div className="border-b border-line bg-black/35 p-4" role="region" aria-label={`Fiche détaillée de ${det.name}`}>
                    <div className="flex flex-wrap items-start gap-4">
                      <div className="flex flex-col items-center gap-2">
                        <Cover art={det.art} name={det.name} camelot={det.camelot} size={156} rounded={12} />
                        {/* Interactive 1-5 Star Rating (pure SVG, zero emoji) */}
                        <div className="flex items-center gap-1" role="group" aria-label="Note DJ du titre">
                          {[1, 2, 3, 4, 5].map((st) => {
                            const lit = (det.stars ?? 0) >= st;
                            return (
                              <button
                                key={st}
                                type="button"
                                aria-label={`Noter ${st} sur 5`}
                                onClick={() => updateDet({ stars: det.stars === st ? 0 : st })}
                                className="p-0.5 transition-transform hover:scale-110"
                              >
                                <svg width="16" height="16" viewBox="0 0 24 24" fill={lit ? "#facc15" : "none"} stroke={lit ? "#facc15" : "#64748b"} strokeWidth="2" aria-hidden="true">
                                  <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                                </svg>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <div className="min-w-0 flex-1 basis-[280px]">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="hw-cap">Fiche détaillée interactive</span>
                            <h3 className="text-lg font-black text-white">{nice.title}</h3>
                            <p className="text-sm font-semibold text-neutral-300">
                              {nice.artist || "Artiste inconnu"}
                              {nice.extra && <span className="ml-1.5 text-xs font-normal text-neutral-400">· {nice.extra}</span>}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5">
                            {(() => {
                              const posIdx = filteredTracks.findIndex((x) => x.id === det.id);
                              if (posIdx < 0 || filteredTracks.length < 2) return null;
                              const prevT = filteredTracks[(posIdx - 1 + filteredTracks.length) % filteredTracks.length];
                              const nextT = filteredTracks[(posIdx + 1) % filteredTracks.length];
                              return (
                                <>
                                  <button type="button" className="hw-btn px-2 text-xs" title="Titre précédent du bac" onClick={() => setInspectedId(prevT.id)}>
                                    ← Préc.
                                  </button>
                                  <span className="font-mono text-[10px] text-neutral-400">
                                    {posIdx + 1}/{filteredTracks.length}
                                  </span>
                                  <button type="button" className="hw-btn px-2 text-xs" title="Titre suivant du bac" onClick={() => setInspectedId(nextT.id)}>
                                    Suiv. →
                                  </button>
                                </>
                              );
                            })()}
                            <button type="button" className="hw-btn px-2.5 text-xs" onClick={() => setInspectedId(null)}>
                              Fermer ×
                            </button>
                          </div>
                        </div>

                        {/* Interactive Audition Player + Waveform Scrubber + Hot Cues */}
                        <TrackPreviewBar
                          key={det.id}
                          trackId={det.id}
                          source={det.source}
                          url={det.url}
                          durationSec={det.durationSec}
                          notes={detCues}
                          onAddNote={(timeSec, label, color) => updateDet({ cues: [...detCues, { id: uid(), timeSec, label, color }].sort((a, b) => a.timeSec - b.timeSec) })}
                          onDeleteNote={(cid) => updateDet({ cues: detCues.filter((c) => c.id !== cid) })}
                          deckCues={loadCues(det.name)}
                          onDeckCue={(slot, t) => setDeckCue(det.name, slot, t)}
                          prep={prepInfo}
                          stemUrl={det.stemHash && stInfo.state === "done" ? (n) => `/api/stems/${det.stemHash}/${n}?model=${prepModelOf(det.stemHash)}${prepQs(det.stemHash)}` : null}
                        />

                        {engine && detRef && (
                          <details className="hw-group mt-3 px-3 py-2" key={`vst-${detRef.hash}`} onToggle={(e) => setVstOpen(e.currentTarget.open)} open={vstOpen}>
                            <summary className="flex min-h-9 cursor-pointer items-center gap-2 text-[13px] font-bold">VST Prep<span className="text-[12px] font-normal text-soft">Ses vraies notes dans le VST de ton choix, gardé pour ce titre</span></summary>
                            {vstOpen && <VstFeed engine={engine} song={detRef} />}
                          </details>
                        )}
                        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                          <div className="rounded-lg border border-line bg-black/30 p-2">
                            <div className="flex items-center justify-between">
                              <span className="hw-cap">Tempo</span>
                              {det.bpm && (
                                <span className="flex gap-1">
                                  <button type="button" className="rounded bg-white/10 px-1 font-mono text-[9px] text-neutral-200 hover:bg-white/20" title="Diviser le BPM par 2" onClick={() => setTempo(det, Number((det.bpm! / 2).toFixed(1)))}>÷2</button>
                                  <button type="button" className="rounded bg-white/10 px-1 font-mono text-[9px] text-neutral-200 hover:bg-white/20" title="Multiplier le BPM par 2" onClick={() => setTempo(det, Number((det.bpm! * 2).toFixed(1)))}>×2</button>
                                </span>
                              )}
                            </div>
                            <div className="font-mono text-base font-black text-led">{det.bpm ? `${det.bpm.toFixed(1)} BPM` : "Non mesuré"}</div>
                            {det.bpm && (
                              <div className="font-mono text-[10px] text-neutral-400">
                                ½: {(det.bpm / 2).toFixed(0)} · ×2: {Math.round(det.bpm * 2)}
                              </div>
                            )}
                          </div>
                          <div className="rounded-lg border border-line bg-black/30 p-2">
                            <div className="flex items-center justify-between">
                              <span className="hw-cap">Tonalité</span>
                              <select
                                className="rounded bg-white/10 px-1 py-0.5 font-mono text-[10px] text-neutral-100"
                                aria-label="Modifier la tonalité Camelot"
                                value={det.camelot ?? ""}
                                onChange={(e) => updateDet({ camelot: e.target.value || undefined })}
                              >
                                <option value="">?</option>
                                {PREP_CAMELOT_KEYS.map((ck) => <option key={ck} value={ck}>{ck}</option>)}
                              </select>
                            </div>
                            <div className="mt-0.5 flex items-center gap-1.5">
                              <MiniKeyWheel camelot={det.camelot} size={26} label={false} />
                              <KeyBadge camelot={det.camelot} />
                            </div>
                            {harmonicKeys.length > 0 && (
                              <div className="mt-0.5 font-mono text-[10px] text-neutral-400">
                                Compat : {harmonicKeys.slice(1).join(" · ")}
                              </div>
                            )}
                          </div>
                          <div className="rounded-lg border border-line bg-black/30 p-2">
                            <div className="hw-cap">Durée &amp; Source</div>
                            <div className="font-mono text-sm font-bold text-white">{fmtDur(det.durationSec)}</div>
                            <div className="text-[10px] text-neutral-400">
                              {SRC_BADGE[det.source]?.label ?? det.source}
                              {det.quality ? ` · ${QUALITY_LABEL[det.quality]}` : ""}
                              {det.height ? ` · ${det.height}p` : ""}
                            </div>
                          </div>
                          <div className="rounded-lg border border-line bg-black/30 p-2">
                            <div className="hw-cap">Stems &amp; Calme</div>
                            <div className="mt-0.5 flex items-center gap-1.5">
                              <StemQuad state={stInfo.state} pct={stInfo.pct} />
                              <span className="text-xs font-bold text-neutral-200">{({ none: "À faire", queued: "En file", download: "Téléchargement", run: "Séparation", done: "Prêts", error: "Échec" })[stInfo.state]}</span>
                            </div>
                            <div className="text-[10px] text-neutral-400">
                              {calmVal !== null ? `Indice calme : ${Math.round(calmVal)} %` : "Analyse Remix non faite"}
                              {det.plays ? ` · Joué ${det.plays}×` : ""}
                            </div>
                          </div>
                        </div>

                        {/* Interactive Tags, Theme/Group & DJ Notes */}
                        <div className="mt-2.5 flex flex-col gap-2 rounded-lg border border-white/10 bg-black/25 p-2.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="hw-cap mr-1">Tags 1-clic</span>
                            {PREP_QUICK_TAGS.map((tg) => {
                              const on = (det.tags ?? []).includes(tg);
                              return (
                                <button
                                  key={tg}
                                  type="button"
                                  aria-pressed={on}
                                  onClick={() => toggleDetTag(tg)}
                                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold transition-colors ${on ? "bg-cyan-400 text-black" : "bg-white/10 text-neutral-300 hover:bg-white/20"}`}
                                >
                                  #{tg}
                                </button>
                              );
                            })}
                            {(det.tags ?? []).filter((t) => !PREP_QUICK_TAGS.includes(t)).map((tg) => (
                              <button
                                key={tg}
                                type="button"
                                onClick={() => toggleDetTag(tg)}
                                className="rounded-full bg-emerald-400/25 px-2 py-0.5 text-[11px] font-bold text-emerald-200"
                                title="Cliquer pour retirer ce tag"
                              >
                                #{tg} ×
                              </button>
                            ))}
                            <form
                              className="inline-flex items-center gap-1"
                              onSubmit={(e) => {
                                e.preventDefault();
                                const clean = newTagText.trim().slice(0, 24);
                                if (clean) {
                                  if (!(det.tags ?? []).includes(clean)) updateDet({ tags: [...(det.tags ?? []), clean] });
                                  setNewTagText("");
                                }
                              }}
                            >
                              <input
                                type="text"
                                className="prep-input h-6 w-24 px-1.5 text-[11px]"
                                placeholder="+ Tag…"
                                value={newTagText}
                                onChange={(e) => setNewTagText(e.target.value)}
                              />
                            </form>
                          </div>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                            <input
                              key={`theme-${det.id}`}
                              type="text"
                              className="prep-input h-7 px-2 text-xs"
                              placeholder="Thème (ex: Sunset, Peak…)"
                              defaultValue={det.theme ?? ""}
                              onBlur={(e) => updateDet({ theme: e.target.value.trim() || undefined })}
                            />
                            <input
                              key={`group-${det.id}`}
                              type="text"
                              className="prep-input h-7 px-2 text-xs"
                              placeholder="Groupe / Label (ex: Berlin, 80s…)"
                              defaultValue={det.group ?? ""}
                              onBlur={(e) => updateDet({ group: e.target.value.trim() || undefined })}
                            />
                            <input
                              key={`notes-${det.id}`}
                              type="text"
                              className="prep-input h-7 px-2 text-xs"
                              placeholder="Note DJ (ex: Intro 32 temps, cut sur break…)"
                              defaultValue={det.notes ?? ""}
                              onBlur={(e) => updateDet({ notes: e.target.value.trim() || undefined })}
                            />
                          </div>
                          {bestSt.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                              {bestSt.slice(0, 4).map((st) => (
                                <span key={st.id} className="rounded bg-emerald-500/15 px-2 py-0.5 text-emerald-200">
                                  Style : {STYLES.find((x) => x.id === st.id)?.label ?? st.id} ({st.score}%)
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="mt-3"><TrackSteps full missing={missing.get(det.id) ?? []} item={itemOf(det.id)} onRun={(only, again) => startPrep([det], only, again)} /></div>
                        <div className="mt-3"><MidiShelf key={det.id} track={det} engine={engine ?? null} /></div>
                        <div className="mt-3 flex flex-wrap items-center gap-1.5">
                          <button type="button" onClick={() => playOne(det)} disabled={!onLaunchSet} className="hw-go px-3 text-xs font-bold">
                            Jouer maintenant
                          </button>
                          <DeckSend engine={engine ?? null} track={det} long />
                          <button type="button" onClick={() => startPrep([det])} disabled={!missing.get(det.id)?.length} className="hw-btn px-3 text-xs">
                            {missing.get(det.id)?.length ? `Tout préparer (${missing.get(det.id)!.length} étapes)` : "Tout est lu"}
                          </button>
                          {det.bpm && (
                            <button
                              type="button"
                              className="hw-btn px-3 text-xs"
                              onClick={() => setTrayQuery(compatibleQuery(det))}
                            >
                              Filtrer les compatibles
                            </button>
                          )}
                          {lib.playlists.length > 0 && (
                            <select
                              value=""
                              aria-label="Ajouter ce titre à un set"
                              className="prep-input h-8 px-2 text-xs"
                              onChange={(e) => addTrackToSet(e.target.value, det.id)}
                            >
                              <option value="">+ Ajouter à un set…</option>
                              {lib.playlists.map((pl) => <option key={pl.id} value={pl.id}>{pl.name}</option>)}
                            </select>
                          )}
                        </div>

                        {compatPeers.length > 0 && (
                          <div className="mt-3 border-t border-line pt-2">
                            <span className="hw-cap">Titres harmoniquement compatibles dans ton bac ({compatPeers.length})</span>
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {compatPeers.map((peer) => (
                                <button
                                  key={peer.id}
                                  type="button"
                                  className="hw-btn inline-flex items-center gap-1.5 px-2 py-1 text-[11px]"
                                  onClick={() => setInspectedId(peer.id)}
                                >
                                  <Cover art={peer.art} name={peer.name} camelot={peer.camelot} size={24} rounded={4} />
                                  <span className="max-w-[160px] truncate">{peer.name}</span>
                                  <span className="font-mono text-[10px] text-led">{peer.bpm ? Math.round(peer.bpm) : ""} {peer.camelot ?? ""}</span>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {det.meta && Object.keys(det.meta).length > 0 && (
                          <div className="mt-2.5 border-t border-line pt-2">{renderMetaDetails(det.meta)}</div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {viewMode === "list" ? (
                <div className="@container flex flex-col p-2" style={{ ["--cover" as string]: `${listCoverPx}px` }}>
                  <div className={`grid items-center gap-3 hw-cap px-2 pb-1 max-sm:hidden ${ROW_COLS}`}>
                    <span />
                    <span />
                    <span>Titre</span>
                    <span className="text-right @4xl:text-left">
                      <span className="@4xl:hidden">BPM</span>
                      <span className="hidden @4xl:inline">Tempo · médiane {trayMedianBpm ? Math.round(trayMedianBpm) : "—"}</span>
                    </span>
                    <span>Ton.</span>
                    <span className="text-center @4xl:text-left">Stems</span>
                    <span className="hidden @4xl:block">Qualité · durée</span>
                    <span />
                  </div>
                  <div className="flex max-h-[62vh] flex-col gap-0.5 overflow-y-auto pr-1">
                    {filteredTracks.map(renderTrayRow)}
                    {filteredTracks.length === 0 && (
                      <div className="flex flex-col items-center gap-2 px-3 py-8 text-center">
                        <p className="text-[12px] text-neutral-500">Aucun titre ne correspond au filtre.</p>
                        <button onClick={resetTrayFilters} className="hw-btn prep-tap px-3">Réinitialiser les filtres</button>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className={`${GRID_CLASS[gridSize]} max-h-[62vh] p-3`}>
                  {filteredTracks.map(renderTrayCard)}
                  {filteredTracks.length === 0 && (
                    <div className="col-span-full flex flex-col items-center gap-2 px-3 py-8 text-center">
                      <p className="text-[12px] text-neutral-500">Aucun titre ne correspond au filtre.</p>
                      <button onClick={resetTrayFilters} className="hw-btn prep-tap px-3">Réinitialiser les filtres</button>
                    </div>
                  )}
                </div>
              )}
              <p className="prep-drag-hint flex items-center gap-1.5 border-t border-line px-3 py-2 text-[11px] text-neutral-600">
                <Icon name="grip" size={12} />
                Glisse un titre (ou les cochés) sur un set pour l&apos;y ranger.
              </p>
            </>
          )}
        </section>

        {/* les sets */}
        <aside className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto">
          {/* étape 3 : créateur de set, en haut de la colonne de droite (visible dès qu'on coche des titres) (source, forme d'énergie, durée, transitions, envoi sur les platines) */}
          <Section
            title="Créer un set"
            step={3}
            hint="titres, forme, ordre, envoi sur les platines"
            open={wizardOpen}
            onToggle={() => setWizardOpen(!wizardOpen)}
            sectionRef={setSectionRef}
          >
            <div className="p-3 pt-0">
              <SetWizard
                key={studio.nonce}
                bac={laterTracks}
                allTracks={lib.tracks}
                checkedIds={selectedLaterIds}
                playlists={lib.playlists}
                initial={studio.initial}
                poolLabel="le bac"
                isStemReady={(id) => stemOf(id).state === "done"}
                analyzing={busyWith("tempo")}
                onAnalyze={(ids) => startPrep(lib.tracks.filter((t) => ids.includes(t.id)), ["tempo"])}
                onPrepareStems={(ids) => queueStems(lib.tracks.filter(t => ids.includes(t.id)))}
                onSave={saveSet}
                onSend={(dest, id) => onLaunchSet?.(dest, id)}
                canSend={!!onLaunchSet}
              />
            </div>
          </Section>
          <Section title="Sets" count={lib.playlists.length} summary={`${lib.playlists.length} set(s)`} open={setsOpen} onToggle={() => setSetsOpen(!setsOpen)}>
            <div className="flex flex-col gap-3 p-3 pt-0">
              <div
                data-over={dragOverList === NEW_LIST}
                onDragOver={(e) => {
                  if (!acceptsDrag(e)) return;
                  e.preventDefault();
                  setDragOverList(NEW_LIST);
                }}
                onDragLeave={() => setDragOverList(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverList(null);
                  createPlaylistFrom(readDrag(e), newListName ?? "");
                }}
                className="prep-drop flex flex-col gap-2 rounded-xl border border-dashed border-line p-2.5"
              >
                <div className="flex gap-2">
                  <input
                    ref={newListInputRef}
                    value={newListName ?? ""}
                    onChange={(e) => setNewListName(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") createPlaylistFrom([...selectedLaterIds], newListName ?? ""); }}
                    placeholder="Nom du nouveau set"
                    aria-label="Nom du nouveau set"
                    className="prep-input prep-tap min-w-0 flex-1 px-2.5 py-1.5 text-xs"
                  />
                  <button onClick={() => createPlaylistFrom([...selectedLaterIds], newListName ?? "")} disabled={selectedLaterIds.size === 0} className="hw-go prep-tap flex items-center gap-1 px-3">
                    <Icon name="plus" size={12} />
                    Créer
                  </button>
                </div>
                <p className="text-[11px] text-neutral-500">
                  {selectedLaterIds.size > 0 ? `${selectedLaterIds.size} titre(s) coché(s) iront dans le set.` : "Coche des titres, ou glisse-les ici pour créer un set."}
                </p>
              </div>
              {lib.playlists.map((playlist, index) => renderListCard(playlist, index))}
              {lib.playlists.length === 0 && <p className="px-1 text-[12px] text-neutral-500">Aucun set pour l&apos;instant. Coche des titres du bac, puis « Créer un set » dans la barre qui apparaît.</p>}
            </div>
          </Section>
        </aside>
      </div>

      {/* barre de sélection collante : n'existe que si des titres sont cochés */}
      {selectedLaterIds.size > 0 && (
        <div role="toolbar" aria-label="Actions sur les titres cochés" className="prep-selbar sticky bottom-3 z-30 mx-auto flex w-full max-w-4xl flex-wrap items-center gap-2 rounded-2xl px-4 py-2.5 backdrop-blur">
          <span className="flex items-center gap-2 text-xs font-bold text-neutral-100">
            <span className="prep-accent"><Icon name="check" /></span>
            {selectedLaterIds.size} coché(s)
          </span>
          <span className="font-mono text-[11px] text-neutral-500">{formatDuration(selectedSec)}</span>
          <span className="mx-1 hidden h-5 w-px bg-white/10 sm:block" />
          <button onClick={() => openStudio({ source: "checked", autoBuild: selectedLaterIds.size >= 2 })} disabled={selectedLaterIds.size < 2} className="hw-go prep-tap flex items-center gap-1.5 px-3" title="Ordonner les titres cochés en set (forme, durée, transitions), puis l'envoyer sur les platines">
            <Icon name="bolt" size={12} />
            Créer un set
          </button>
          <button onClick={() => startPrep(selectedTracks)} className="hw-btn prep-tap flex items-center gap-1 px-3" title="Stems, lectures, pads et repères de ces titres"><Icon name="stems" size={12} />Tout préparer</button>
          <select value="" onChange={(e) => tagChecked(e.target.value)} className="prep-input prep-tap px-2 py-1 text-xs" aria-label="Étiqueter les titres cochés">
            <option value="">Étiqueter…</option>
            {PREP_QUICK_TAGS.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <select value="" onChange={(e) => { if (e.target.value) addCheckedToPlaylist(e.target.value); }} className="prep-input prep-tap px-2 py-1 text-xs" aria-label="Ajouter les titres cochés à un set">
            <option value="">Ajouter à un set…</option>
            {lib.playlists.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <button onClick={newEmptySet} className="hw-btn prep-tap px-3">Nouveau set vide…</button>
          <button onClick={dropChecked} className="hw-btn prep-tap px-3" title="Ils quittent le bac, pas la bibliothèque">Retirer du bac</button>
          <button onClick={() => setSelectedLaterIds(new Set())} className="hw-btn ml-auto px-3">Tout décocher</button>
        </div>
      )}

      {notice && (
        <div role="status" className={`fixed right-4 z-50 max-w-sm rounded-xl px-4 py-2.5 text-xs font-semibold text-neutral-100 sm:right-6 ${selectedLaterIds.size > 0 ? "bottom-28" : "bottom-6"}`} style={{ background: "var(--sk-group)", border: "1px solid var(--sk-led)", boxShadow: "0 10px 30px rgba(0,0,0,.6)" }}>
          {notice}
        </div>
      )}
    </div>
  );
}
