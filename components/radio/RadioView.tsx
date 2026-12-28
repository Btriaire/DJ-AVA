"use client";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { loadLibrary, uid, type LibTrack } from "@/lib/library";
import { OneClick } from "../OneClick";
import {
  cancelPrep,
  enqueuePrep,
  getPrepState,
  getPrepWait,
  subscribePrep,
} from "@/lib/stemPrep";
import {
  cancelRadio,
  getRadioState,
  loadStations,
  prepareShow,
  regenerateArtist,
  moreOfArtist,
  canExtendArtist,
  analyzeAndRecompose,
  radioBusy,
  recomposeRadio,
  renameShow,
  resetRadio,
  saveShow,
  setStep,
  saveStations,
  startRadio,
  subscribeRadio,
  suggestArtists,
  updateShow,
  wantedCount,
  DEFAULT_PREFS,
  DURATION_CHOICES,
  MAX_ARTISTS,
  type RadioPrefs,
  type StationsData,
} from "@/lib/radio";
import { ARC_LABEL, durationLabel } from "@/lib/setWizard";
import { Icon, Mosaic, stemInfoFrom } from "../prep/parts";
import { AdvancedPanel } from "./AdvancedPanel";
import { ClassicalPanel } from "./ClassicalPanel";
import { CatalogPanel } from "./CatalogPanel";
import { IDEAS, isTopic } from "@/lib/radioPick";
import { curatedFor } from "@/lib/styles";
import { PrepDock, type PrepRow } from "./PrepDock";
import { padJob, padReady, runStemsPad, subscribePadJob } from "@/lib/stemsPadPrep";
import { findComposer } from "@/lib/classical";
import { pickTech } from "@/lib/stemMix";
import { useStemsShared } from "@/lib/stemsShared";
import { ArtistsPanel } from "./ArtistsPanel";
import { StationBar } from "./StationBar";
import { ProgramPanel } from "./ProgramPanel";
import { RunPanel } from "./RunPanel";
import { RadioHero } from "./RadioHero";
import { RadioSearch } from "./RadioSearch";
import { ShowCard } from "./ShowCard";
import { pickTopLibraryArtists } from "@/lib/radioPresets";
import type { CopilotPlan } from "@/lib/radioCopilot";
import { RadioCopilot } from "./RadioCopilot";
import { RadioQuickMode, type QuickLaunchOpts } from "./RadioQuickMode";
import "./radio.css";

const ACCENTS = [
  "#22d3ee",
  "#a78bfa",
  "#34d399",
  "#ffcc00",
  "#f97316",
  "#fdba74",
];

export type RadioDest = "relay" | "A" | "B" | "open";

// Radio-AVA: favourite artists in, ready-to-play sets out. The search and the analysis run in the background
// (lib/radio.ts), so leaving this view does not stop them.
export default function RadioView({
  onLaunchSet,
  onOpenSets,
}: {
  onOpenSets?: () => void;
  onLaunchSet?: (dest: RadioDest, playlistId: string) => void;
}) {
  // several radios: each station has its own artists and settings; `prefs` is the one on screen
  const [book, setBook] = useState<StationsData>(() => loadStations());
  const station =
    book.stations.find((st) => st.id === book.current) ?? book.stations[0];
  const prefs = station.prefs;
  const classical = prefs.mode === "classical";
  const gentleCatalog = prefs.mode === "zen" || prefs.mode === "calm"; // soft radios: titles by name, soft blends, almost no DJ effect
  // leaving zen / calm: the DJ goes back to its normal force, blends and style
  const normalDj = (dj: RadioPrefs["dj"]): RadioPrefs["dj"] => (dj.genre === "zen" || dj.genre === "calm" ? { ...dj, genre: "auto", force: 3, blend: "normal", stems: "punchy" } : dj);
  const commit = (next: StationsData) => {
    setBook(next);
    saveStations(next);
  };
  const radio = useSyncExternalStore(
    subscribeRadio,
    getRadioState,
    getRadioState,
  );
  const prep = useSyncExternalStore(subscribePrep, getPrepState, getPrepState);

  // a short message that confirms what a click did
  const [notice, setNotice] = useState<string | null>(null);
  const flash = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((n) => (n === msg ? null : n)), 7000);
  };

  const busy = radio.phase === "search" || radio.phase === "analyze";
  // Express ("rapid") mode by default for 1-click flow; switches cleanly to Copilot, Shows, or Expert
  const [folded, setFolded] = useState(false), [modeTab, setModeTab] = useState<"express" | "copilot" | "expert">("express"), [quick, setQuick] = useState(false);
  const expert = modeTab === "expert";
  const setupVisible = !folded || radio.phase === "idle";

  // a finished radio brings its sets into view
  useEffect(() => {
    if (radio.phase !== "done") return;
    const t = setTimeout(
      () =>
        document
          .getElementById("radio-shows")
          ?.scrollIntoView({ behavior: "smooth", block: "start" }),
      200,
    );
    return () => clearTimeout(t);
  }, [radio.phase]);
  const launch = (fresh = false) => {
    setFolded(true);
    void startRadio(prefs, { fresh });
    setTimeout(
      () =>
        document
          .getElementById("radio-run")
          ?.scrollIntoView({ behavior: "smooth", block: "start" }),
      120,
    );
  };
  // Cmd/Ctrl + Enter launches the radio from anywhere on the page
  useEffect(() => {
    if (!setupVisible || busy || prefs.artists.length === 0) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        launch();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setupVisible, busy, prefs]);
  // the library changes under our feet while the radio runs: read it again on every radio update
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const lib = useMemo(() => loadLibrary(), [radio]);
  const byId = useMemo(() => new Map(lib.tracks.map((t) => [t.id, t])), [lib]);

  const change = (patch: Partial<RadioPrefs>) =>
    commit({
      ...book,
      stations: book.stations.map((st) =>
        st.id === station.id ? { ...st, prefs: { ...st.prefs, ...patch } } : st,
      ),
    });

  const selectStation = (id: string) => {
    if (busy) return;
    if (radio.phase !== "idle") resetRadio(); // the results belong to the radio that made them
    setFolded(false);
    commit({ ...book, current: id });
  };
  const addStation = () => {
    if (busy) return;
    const id = uid();
    let n = book.stations.length + 1;
    while (book.stations.some((st) => st.name === `Radio ${n}`)) n++;
    const name = `Radio ${n}`;
    commit({
      current: id,
      stations: [
        ...book.stations,
        {
          id,
          name,
          prefs: {
            ...DEFAULT_PREFS,
            artists: [],
            classical: { ...DEFAULT_PREFS.classical, eras: [] },
            dj: normalDj({ ...DEFAULT_PREFS.dj }),
          },
        },
      ],
    });
    resetRadio();
    setFolded(false);
    flash(`Nouvelle radio « ${name} » créée — choisis un style ou tes artistes.`);
  };
  const duplicateStation = (id: string) => {
    const src = book.stations.find((st) => st.id === id);
    if (!src) return;
    const copy = uid();
    commit({
      current: copy,
      stations: [
        ...book.stations,
        {
          id: copy,
          name: `${src.name} (copie)`,
          prefs: JSON.parse(JSON.stringify(src.prefs)) as RadioPrefs,
        },
      ],
    });
    resetRadio();
  };
  const deleteStation = (id: string) => {
    if (book.stations.length < 2) return;
    const left = book.stations.filter((st) => st.id !== id);
    commit({ current: left[0].id, stations: left });
    resetRadio();
  };

  // quick moods: one click sets the shape, the length and the advanced options together
  const MOODS: {
    key: string;
    label: string;
    hint: string;
    patch: Partial<RadioPrefs>;
  }[] = [
    {
      key: "party",
      label: "Soirée",
      hint: "Monte jusqu'au pic, 1 h 30",
      patch: {
        arc: "peak",
        durationMin: 90,
        tempoSpread: 15,
        tempoMin: 0,
        tempoMax: 0,
        harmony: "balanced",
        maxShows: 2,
      },
    },
    {
      key: "warm",
      label: "Échauffement",
      hint: "Tempo qui monte, 45 min",
      patch: {
        arc: "rise",
        durationMin: 45,
        tempoSpread: 8,
        tempoMin: 0,
        tempoMax: 0,
        harmony: "balanced",
      },
    },
    {
      key: "chill",
      label: "Chill",
      hint: "Doux et accordé, 1 h",
      patch: {
        arc: "flow",
        durationMin: 60,
        tempoSpread: 4,
        tempoMin: 0,
        tempoMax: 115,
        harmony: "strict",
      },
    },
    {
      key: "sport",
      label: "Sport",
      hint: "120 à 160 BPM qui montent",
      patch: {
        arc: "rise",
        durationMin: 45,
        tempoSpread: 15,
        tempoMin: 120,
        tempoMax: 160,
        harmony: "free",
      },
    },
    {
      key: "discover",
      label: "Découverte",
      hint: "Des titres pas encore rangés",
      patch: {
        avoidUsed: true,
        version: "any",
        maxShows: 3,
        mixArtists: "alternate",
      },
    },
  ];
  const MOODS_CLASSICAL: typeof MOODS = [
    {
      key: "focus",
      label: "Concentration",
      hint: "Piano et cordes calmes, 1 h",
      patch: {
        arc: "flow",
        durationMin: 60,
        classical: { ...prefs.classical, mood: "calme", instrument: "all" },
      },
    },
    {
      key: "dinner",
      label: "Dîner",
      hint: "Calme et joyeux, 1 h",
      patch: {
        arc: "flow",
        durationMin: 60,
        classical: { ...prefs.classical, mood: "joyeux", instrument: "all" },
      },
    },
    {
      key: "drama",
      label: "Grand frisson",
      hint: "Dramatique et intense qui monte",
      patch: {
        arc: "rise",
        durationMin: 45,
        classical: {
          ...prefs.classical,
          mood: "intense",
          instrument: "orchestre",
        },
      },
    },
    {
      key: "sleep",
      label: "Sommeil",
      hint: "Calme qui descend, 45 min",
      patch: {
        arc: "fall",
        durationMin: 45,
        classical: { ...prefs.classical, mood: "calme", instrument: "piano" },
      },
    },
  ];
  const moods = classical ? MOODS_CLASSICAL : MOODS;
  const applyMood = (m: (typeof MOODS)[number]) => {
    change(m.patch);
    flash(`Ambiance « ${m.label} » appliquée`);
  };

  // several names typed in one go are added one after the other: each call must see the previous ones
  const addMany = (names: string[], extra: Partial<RadioPrefs> = {}, topics: ReadonlySet<string> = new Set()) => {
    const have = new Set(prefs.artists.map((a) => a.name.toLowerCase()));
    const fresh = names
      .map((n) => n.replace(/\s+/g, " ").trim().slice(0, 60))
      .filter(
        (n) => n && !have.has(n.toLowerCase()) && have.add(n.toLowerCase()),
      )
      .slice(0, MAX_ARTISTS - prefs.artists.length);
    const asked = new Set(names.map((n) => n.replace(/\s+/g, " ").trim().toLowerCase()).filter(Boolean)).size;
    if (fresh.length >= 2 || asked > fresh.length) flash(`${fresh.length} ajouté(s)${asked > fresh.length ? ` sur ${asked} (doublons écartés${prefs.artists.length + fresh.length >= MAX_ARTISTS ? ", radio pleine" : ""})` : ""}`);
    if (fresh.length || Object.keys(extra).length)
      change({
        ...extra,
        artists: [
          ...prefs.artists,
          ...fresh.map((name) => ({ id: uid(), name, love: 2 as const, ...(topics.has(name) && { topic: true }) })),
        ],
      });
  };

  // the settings of a zen or calm radio: soft blends, one decision for the whole set, almost no DJ effect, no analysis
  const gentlePatch = (m: "zen" | "calm"): Partial<RadioPrefs> => ({
    mode: m,
    content: "studio",
    arc: "flow",
    maxTrackMin: 12,
    mixArtists: "alternate",
    analysis: "none",
    dj: { ...prefs.dj, genre: m, force: 1, blend: m === "zen" ? "xlong" : "long", stems: "off", voice: "off" },
  });
  // What is typed: names of artists, or styles. A style the app knows brings its best-known songs or artists (lists
  // made for that); any other one is searched by popularity. All in one change: the last one would erase the others.
  const addWords = (words: string[]) => {
    const names: string[] = [], topics = new Set<string>(), told: string[] = [];
    let extra: Partial<RadioPrefs> = {};
    for (const w of words) {
      if (classical || !isTopic(w)) { names.push(w); continue; }
      const hit = curatedFor(w), kind = hit.collections[0]?.genre;
      if (kind) { names.push(...hit.collections.map((c) => c.label)); extra = kind === "zen" || kind === "calm" ? gentlePatch(kind) : { ...extra, dj: { ...prefs.dj, genre: kind } }; told.push(`« ${w} » : ${hit.collections.length} liste(s) de titres connus`); }
      else if (hit.style) { names.push(...hit.style.artists.slice(0, 5)); extra = { ...extra, dj: { ...prefs.dj, genre: hit.style.genre } }; told.push(`« ${hit.style.label} » : ses artistes les plus connus`); }
      else { const n = w.slice(0, 60); names.push(n); topics.add(n); }
    }
    addMany(names, extra, topics);
    if (told.length) flash(`Ajouté. ${told.join(", ")}`);
  };

  // the radio looks for 2 spare songs per artist: the sets keep the best chains among them
  const wantedTotal = prefs.artists.reduce(
    (sum, a) => sum + wantedCount(a, prefs.perArtist) + 2,
    0,
  );
  const suggestions = useMemo(
    () =>
      suggestArtists(
        lib.tracks,
        prefs.artists.map((a) => a.name),
      ),
    [lib.tracks, prefs.artists],
  );

  const libraryAll = useMemo(
    () => suggestArtists(lib.tracks, prefs.artists.map((a) => a.name), 500),
    [lib.tracks, prefs.artists],
  );

  // stems made anywhere (the preparation, a deck of the Console, the Playlist) count here too
  const shared = useStemsShared();
  const padRun = useSyncExternalStore(subscribePadJob, padJob, padJob);
  const [padSet, setPadSet] = useState<Set<string>>(() => new Set());
  const [padTick, setPadTick] = useState(0);
  const stemReady = (id: string) => shared.has(byId.get(id));
  // state of the stems of a song, from the preparation queue
  const stemOf = (id: string) => {
    const job = prep.jobs.find((j) => j.trackId === id);
    if (!job) return stemInfoFrom(stemReady(id) ? "done" : "none");
    if (job.status === "error") return stemInfoFrom("error", job.error);
    if (job.status === "running")
      return stemInfoFrom(
        job.phase === "download"
          ? "download"
          : `separate ${Math.round(job.progress)}`,
      );
    return stemInfoFrom("queued");
  };

  const items = radio.items.filter((i) => !(i.spare && i.status === "found"));
  const analysed = items.filter((i) => i.status === "ready").length;
  const scrollTo = (id: string) =>
    document
      .getElementById(id)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  // ---- the preparation dock: songs on disk, DJ voice clips, stems, each with its own bar ----
  const allIds = [...new Set(radio.shows.flatMap((sh) => sh.trackIds))];
  const preps = Object.values(radio.prep);
  const dockRows: PrepRow[] = [];
  if (preps.length) {
    const warmed = preps.reduce((n, pp) => n + pp.warmed, 0);
    const wTotal = preps.reduce((n, pp) => n + pp.total, 0);
    dockRows.push({
      key: "audio",
      label: "Titres téléchargés",
      done: warmed,
      total: wTotal,
      state: warmed < wTotal ? "running" : "done",
      color: "#38bdf8",
      detail:
        warmed < wTotal
          ? `Copie sur le disque pour un démarrage instantané : encore ${wTotal - warmed} titre(s)`
          : "Tous les titres démarrent sans attente",
    });
    const vTotal = preps.reduce((n, pp) => n + pp.voiceTotal, 0);
    if (vTotal > 0) {
      const voiced = preps.reduce((n, pp) => n + pp.voiced, 0);
      const failed = preps.some((pp) => pp.voiceFailed);
      const left = vTotal - voiced;
      dockRows.push({
        key: "voice",
        label: "Voix du DJ (anglais)",
        done: voiced,
        total: vTotal,
        state: failed ? "warn" : left > 0 ? "running" : "done",
        color: "#fbbf24",
        detail: failed
          ? "Le serveur de voix ne répond pas : l'émission jouera sans annonces"
          : left > 0
            ? `Fabriquée sur le serveur MaRuche : encore ${left} phrase(s), environ ${Math.ceil((left * 105) / 60)} min`
            : "Toutes les annonces sont prêtes",
      });
    }
  }
  const stemJobs = prep.jobs.filter((j) => allIds.includes(j.trackId));
  const stemsDone = allIds.filter(stemReady).length;
  if (
    allIds.length &&
    (stemJobs.length > 0 || stemsDone > 0) &&
    (preps.length > 0 || stemJobs.length > 0)
  ) {
    const running = stemJobs.find((j) => j.status === "running");
    const queuedN = stemJobs.filter((j) => j.status === "queued").length;
    const errorsN = stemJobs.filter((j) => j.status === "error").length;
    dockRows.push({
      key: "stems",
      label: "Stems (batterie, basse, voix, autres)",
      done: stemsDone,
      total: allIds.length,
      state: running || queuedN > 0 ? "running" : errorsN > 0 ? "warn" : "done",
      color: "#ffcc00",
      detail: running
        ? `En cours : ${running.name.slice(0, 48)} · ${running.phase === "download" ? "téléchargement" : `séparation ${Math.round(running.progress)} %`}${queuedN ? ` · ${queuedN} en file` : ""}`
        : queuedN > 0
          ? `${queuedN} titre(s) en file`
          : errorsN > 0
            ? `${errorsN} titre(s) en erreur : relance « Préparer les stems »`
            : "Tous les stems sont prêts",
    });
  }
  // Stems Pad: the in-depth samples of the pads, made by itself after the stems (the button runs the ones still missing)
  const stemTracks = allIds.filter(stemReady).map((id) => byId.get(id)).filter((t): t is NonNullable<typeof t> => !!t?.stemHash);
  if (stemTracks.length) {
    const ready = stemTracks.filter((t) => padSet.has(t.stemHash!)).length;
    const left = stemTracks.length - ready;
    dockRows.push({
      key: "stemspad",
      label: "Stems Pad (samples des pads)",
      done: padRun.running ? Math.max(ready, padRun.ok) : ready,
      total: stemTracks.length,
      state: padRun.running ? "running" : "done",
      color: "#5ef2ff",
      detail: padRun.running
        ? `Recherche en profondeur : ${padRun.done}/${padRun.total} titre(s)`
        : left > 0
          ? `${left} titre(s) sans samples de pads : ils se font tout seuls après les stems, ou lance-les maintenant`
          : "Tous les titres ont leurs boucles et coups pour le Stems Pad",
      action: left > 0 && !padRun.running
        ? { label: "Stems Pad", title: "Cherche en profondeur les boucles (1, 2 et 4 mesures) et les coups de chaque titre dont les stems sont prêts", onClick: () => void runStemsPad(stemTracks.filter((t) => !padSet.has(t.stemHash!))).then(() => setPadTick((n) => n + 1)) }
        : undefined,
    });
  }
  const padKey = stemTracks.map((t) => t.stemHash).join(",");
  useEffect(() => {
    // which songs already have their pad samples, checked again every 10 s (they are made in the background)
    let live = true;
    const check = () => { if (padKey) void padReady(padKey.split(",")).then((r) => { if (live) setPadSet(r); }); };
    check();
    const t = setInterval(check, 10000);
    return () => { live = false; clearInterval(t); };
  }, [padKey, padTick, padRun.done]);
  const dockTotal = dockRows.reduce((n, r) => n + r.total, 0);
  const dockPct = dockTotal
    ? Math.round(
        (dockRows.reduce((n, r) => n + Math.min(r.done, r.total), 0) /
          dockTotal) *
          100,
      )
    : 0;
  const dockDone =
    dockRows.length > 0 && dockRows.every((r) => r.state === "done");
  const waitMsg = getPrepWait();
  const prepareAll = async () => {
    for (const sh of radio.shows)
      if (!radio.prep[sh.key]) await prepareShow(sh.key);
  };
  const regen = async (artistId: string) => {
    const name =
      prefs.artists.find((a) => a.id === artistId)?.name ?? "cet artiste";
    flash(`${name} : recherche de nouveaux titres…`);
    const n = await regenerateArtist(artistId);
    flash(
      n > 0
        ? `${name} : ${n} nouveau(x) titre(s), les sets sont recomposés`
        : `${name} : aucun nouveau titre trouvé pour l'instant`,
    );
  };
  const more = async (artistId: string) => {
    const name = prefs.artists.find((a) => a.id === artistId)?.name ?? "cet artiste";
    flash(`${name} : recherche de titres supplémentaires…`);
    const n = await moreOfArtist(artistId);
    flash(n > 0 ? `${name} : ${n} titre(s) ajouté(s)` : `${name} : aucun autre titre trouvé pour l'instant`);
  };
  const tracksOf = (ids: string[]) =>
    ids.map((id) => byId.get(id)).filter((t): t is LibTrack => !!t);
  const move = (key: string, ids: string[], i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= ids.length) return;
    const next = [...ids];
    [next[i], next[j]] = [next[j], next[i]];
    updateShow(key, next);
  };
  const send = (key: string, dest: RadioDest) => {
    const id = saveShow(key);
    if (id) onLaunchSet?.(dest, id);
  };

  const buildPrefsFromCopilot = (plan: CopilotPlan, fast: boolean): RadioPrefs => {
    const isGentle = plan.style.mode === "zen" || plan.style.mode === "calm";
    const djBase = isGentle
      ? gentlePatch(plan.style.mode as "zen" | "calm").dj!
      : { ...normalDj(prefs.dj), genre: plan.style.genre };
    return {
      ...prefs,
      ...plan.prefsPatch,
      durationMin: plan.durationMin,
      analysis: fast || isGentle ? "none" : "full",
      dj: djBase,
      artists: plan.artists.map((name) => ({
        id: uid(),
        name,
        love: 2 as const,
        ...(plan.style.mode === "zen" && !plan.blendStyle ? { topic: true } : {}),
      })),
    };
  };

  const launchCopilotPlan = (plan: CopilotPlan, fast: boolean) => {
    const nextPrefs = buildPrefsFromCopilot(plan, fast);
    commit({
      ...book,
      stations: book.stations.map((st) =>
        st.id === station.id ? { ...st, name: plan.title.slice(0, 40), prefs: nextPrefs } : st,
      ),
    });
    setFolded(true);
    void startRadio(nextPrefs, { fresh: false });
    flash(`Copilote : « ${plan.title} » lancée${fast ? " (instantané)" : ""} !`);
  };

  const customizeCopilotPlan = (plan: CopilotPlan) => {
    const nextPrefs = buildPrefsFromCopilot(plan, false);
    commit({
      ...book,
      stations: book.stations.map((st) =>
        st.id === station.id ? { ...st, name: plan.title.slice(0, 40), prefs: nextPrefs } : st,
      ),
    });
    setModeTab("expert");
    setFolded(false);
    flash(`Proposition « ${plan.title} » chargée en mode expert.`);
  };

  const launchQuickExpress = (opts: QuickLaunchOpts) => {
    const isGentle = opts.genre === "calm" || opts.genre === "zen";
    const baseDj = isGentle ? gentlePatch("calm").dj! : { ...normalDj(prefs.dj), genre: opts.genre };
    const perArtist: RadioPrefs["perArtist"] = opts.artists.length === 1 ? 8 : opts.artists.length <= 3 ? 5 : 3;
    const nextPrefs: RadioPrefs = {
      ...DEFAULT_PREFS,
      ...prefs,
      mode: "artists",
      durationMin: opts.durationMin,
      analysis: opts.fast ? "none" : "full",
      perArtist,
      dj: baseDj,
      artists: opts.artists.map((name) => ({
        id: uid(),
        name,
        love: 2 as const,
        ...(opts.topic ? { topic: true } : {}),
      })),
    };
    commit({
      ...book,
      stations: book.stations.map((st) =>
        st.id === station.id ? { ...st, name: opts.label.slice(0, 40), prefs: nextPrefs } : st,
      ),
    });
    setFolded(true);
    void startRadio(nextPrefs, { fresh: false });
    setTimeout(
      () => document.getElementById("radio-run")?.scrollIntoView({ behavior: "smooth", block: "start" }),
      120,
    );
    flash(`Mode Rapide : « ${opts.label} » lancée${opts.fast ? " (instantané)" : " (analysé)"} !`);
  };

  const launchSurpriseLibrary = (durationMin: number, fast: boolean) => {
    const top = pickTopLibraryArtists(libraryAll, 5);
    if (!top.length) {
      flash("Ajoute d'abord quelques titres dans ta bibliothèque.");
      return;
    }
    launchQuickExpress({
      label: "Surprise Bibliothèque",
      artists: top,
      genre: "auto",
      durationMin,
      fast,
    });
  };

  const saveAllShows = () => {
    let added = 0;
    for (const sh of radio.shows) {
      if (radio.savedShows[sh.key] === undefined && saveShow(sh.key)) added++;
    }
    flash(added > 0 ? `${added} émission(s) enregistrée(s) dans Sets.` : "Toutes les émissions sont déjà dans Sets.");
  };

  return (
    <div className="prep hw-panel flex flex-1 flex-col gap-4 p-4 sm:p-5">
      <RadioHero
        name={station.name}
        artists={prefs.artists.length}
        summary={`${prefs.artists.length} dans ta radio · ${ARC_LABEL[prefs.arc]} · ${durationLabel(prefs.durationMin)} · ${wantedTotal} titres à chercher, environ ${Math.max(1, Math.round(wantedTotal / 12))} min`}
        facts={`${radio.shows.length} émission${radio.shows.length > 1 ? "s" : ""} · ${items.length} titres trouvés · ${analysed} analysés${dockRows.length ? ` · préparation ${dockDone ? "terminée" : `${dockPct} %`}` : ""}`}
        busy={busy}
        progress={radio.phase === "analyze" && items.length ? `${analysed} titres analysés sur ${items.length}` : "Je cherche les titres sur YouTube…"}
        ratio={items.length ? analysed / items.length : 0}
        shows={radio.shows.length}
        prepDone={dockDone}
        canSend={!!onLaunchSet}
        setupVisible={setupVisible}
        hideIdleLaunch={setupVisible && !expert && radio.shows.length === 0}
        cover={allIds.length > 0 && <Mosaic tracks={tracksOf(allIds).slice(0, 4)} size={148} accent="var(--sk-led)" />}
        onLaunch={(fresh) => launch(fresh)}
        onCancel={cancelRadio}
        onEdit={() => setFolded(false)}
        onPlayFirst={() => { const k = radio.shows[0]?.key; if (k) send(k, "relay"); }}
        onSeeShows={() => scrollTo("radio-shows")}
        onPrepareAll={() => void prepareAll()}
      />

      <div className="hw-panel flex flex-col gap-2.5 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <StationBar
            stations={book.stations.map((st) => ({
              id: st.id,
              name: st.name,
              artistCount: st.prefs.artists.length,
            }))}
            currentId={station.id}
            locked={busy}
            onSelect={selectStation}
            onCreate={addStation}
            onRename={(id, name) =>
              commit({
                ...book,
                stations: book.stations.map((st) =>
                  st.id === id ? { ...st, name: name.slice(0, 40) } : st,
                ),
              })
            }
            onDuplicate={duplicateStation}
            onDelete={deleteStation}
          />
          <div className="prep-seg inline-flex shrink-0" role="tablist" aria-label="Mode Radio-AVA">
            <button
              type="button"
              role="tab"
              className="px-3 text-xs font-black"
              aria-selected={setupVisible && modeTab === "express"}
              onClick={() => {
                setFolded(false);
                setModeTab("express");
              }}
            >
              Mode rapide
            </button>
            <button
              type="button"
              role="tab"
              className="px-3 text-xs font-bold"
              aria-selected={setupVisible && modeTab === "copilot"}
              onClick={() => {
                setFolded(false);
                setModeTab("copilot");
              }}
            >
              Copilote &amp; Styles
            </button>
            {radio.shows.length > 0 && (
              <button
                type="button"
                role="tab"
                className="px-3 text-xs font-bold"
                aria-selected={!setupVisible}
                onClick={() => setFolded(true)}
              >
                Émissions ({radio.shows.length})
              </button>
            )}
            <button
              type="button"
              role="tab"
              className="px-3 text-xs font-bold"
              aria-selected={setupVisible && modeTab === "expert"}
              onClick={() => {
                setFolded(false);
                setModeTab("expert");
              }}
            >
              Mode expert
            </button>
          </div>
        </div>
        {setupVisible && expert && <RadioSearch composer={classical} library={libraryAll.map((x) => x.name)} locked={busy} full={prefs.artists.length >= MAX_ARTISTS} onAdd={addWords} />}
      </div>

      {setupVisible && modeTab === "express" ? (
        <RadioQuickMode
          busy={busy}
          hasLibrary={libraryAll.length > 0}
          onQuickLaunch={launchQuickExpress}
          onSurpriseLibrary={launchSurpriseLibrary}
          onSwitchMode={(m) => setModeTab(m)}
        />
      ) : setupVisible && modeTab === "copilot" ? (
        <RadioCopilot
          key={station.id}
          libraryArtists={pickTopLibraryArtists(libraryAll, 8)}
          locked={busy}
          onLaunchPlan={launchCopilotPlan}
          onCustomizePlan={customizeCopilotPlan}
        />
      ) : setupVisible && expert ? (
        <div className="ra-cols">
          <div className="flex min-w-0 flex-col gap-4">
            <section className="hw-panel flex flex-col gap-3 p-3.5" aria-label="Trouver des idées">
              <h2 className="hw-cap">Trouver des idées</h2>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Type de radio">
                <button type="button" className="hw-btn inline-flex items-center gap-1.5 px-3" aria-pressed={prefs.mode === "artists"} disabled={busy} onClick={() => change({ mode: "artists", dj: normalDj(prefs.dj) })}>
                  Artistes
                </button>
                <button
                  type="button"
                  className="hw-btn inline-flex items-center gap-1.5 px-3"
                  aria-pressed={prefs.mode === "style"}
                  disabled={busy}
                  onClick={() => {
                    change({ mode: "style", dj: normalDj(prefs.dj) });
                    flash("Radio par style : touche un style pour ajouter ses artistes");
                  }}
                  title="Un style de musique apporte ses artistes typiques"
                >
                  Style
                </button>
                <button
                  type="button"
                  className="hw-btn inline-flex items-center gap-1.5 px-3"
                  aria-pressed={prefs.mode === "collection"}
                  disabled={busy}
                  onClick={() => {
                    change({ mode: "collection", dj: normalDj(prefs.dj) });
                    flash("Radio par collection : choisis des listes de titres");
                  }}
                  title="Des listes de titres précis : hits d'une époque, soirée disco..."
                >
                  Collection
                </button>
                <button
                  type="button"
                  className="hw-btn inline-flex items-center gap-1.5 px-3"
                  aria-pressed={prefs.mode === "zen"}
                  disabled={busy}
                  onClick={() => {
                    change(gentlePatch("zen"));
                    flash("Radio Zen : choisis des ambiances. Fondus très longs, presque aucun effet.");
                  }}
                  title="Ambient et méditation : des titres très calmes, enchaînés par de longs fondus, presque sans effet DJ"
                >
                  Zen
                </button>
                <button
                  type="button"
                  className="hw-btn inline-flex items-center gap-1.5 px-3"
                  aria-pressed={prefs.mode === "calm"}
                  disabled={busy}
                  onClick={() => {
                    change(gentlePatch("calm"));
                    flash("Radio Calm : choisis un style de piano. Fondus doux, réverb légère seulement.");
                  }}
                  title="Piano calme : fondus doux, juste une réverb ou un écho léger"
                >
                  Calm
                </button>
                <button
                  type="button"
                  className="hw-btn inline-flex items-center gap-1.5 px-3"
                  aria-pressed={classical}
                  disabled={busy}
                  onClick={() => {
                    change({
                      mode: "classical",
                      content: "studio",
                      arc: "flow",
                      maxTrackMin: 12,
                      mixArtists: "alternate",
                      dj: normalDj(prefs.dj),
                    });
                    flash(
                      "Radio classique : choisis des compositeurs (la liste d'artistes actuelle est conservée)",
                    );
                  }}
                  title="Compositeurs et leurs pièces les plus connues, enchaînées en douceur"
                >
                  Musique classique
                </button>
              </div>
              {!classical && (
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Styles à essayer">
                  {IDEAS[prefs.mode as keyof typeof IDEAS].map((t) => <button key={t} type="button" className="hw-btn px-3" disabled={busy || prefs.artists.some((a) => a.name.toLowerCase() === t.toLowerCase())} onClick={() => addWords([t])}>{t}</button>)}
                </div>
              )}
              {!classical && suggestions.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Dans ta bibliothèque">
                  <span className="mr-1 text-[13px] text-neutral-200">Chez toi</span>
                  {suggestions.map((x) => <button key={x.name} type="button" className="hw-btn px-3" disabled={busy} onClick={() => addMany([x.name])} title={`${x.count} titre(s) dans ta bibliothèque`}>{x.name}</button>)}
                  {libraryAll.length > suggestions.length && <button type="button" className="hw-btn px-3" disabled={busy} onClick={() => addMany(libraryAll.map((x) => x.name))} title={`Dans la limite de ${MAX_ARTISTS}`}>Tous ({libraryAll.length})</button>}
                </div>
              )}
            </section>
              {(prefs.mode === "style" || prefs.mode === "collection" || gentleCatalog) && (
                <CatalogPanel
                  kind={prefs.mode as "style" | "collection" | "zen" | "calm"}
                  chosen={prefs.artists.map((a) => a.name)}
                  locked={busy}
                  onToggleStyle={(names, on, genre) => {
                    if (on) addMany(names, { dj: { ...prefs.dj, genre } }); // the DJ plays the effects of that style
                    else change({ artists: prefs.artists.filter((a) => !names.some((n) => n.toLowerCase() === a.name.toLowerCase())) });
                  }}
                  onToggleCollection={(label, genre) => {
                    const have = prefs.artists.find((a) => a.name.toLowerCase() === label.toLowerCase());
                    if (have) change({ artists: prefs.artists.filter((a) => a.id !== have.id) });
                    else addMany([label], { dj: { ...prefs.dj, genre } });
                  }}
                />
              )}
              {classical && (
                <ClassicalPanel
                  chosen={prefs.artists.map((a) => a.name)}
                  eras={prefs.classical.eras}
                  instrument={prefs.classical.instrument}
                  mood={prefs.classical.mood}
                  locked={busy}
                  onToggleComposer={(name) => {
                    const have = prefs.artists.find(
                      (a) => a.name.toLowerCase() === name.toLowerCase(),
                    );
                    change({
                      artists: have
                        ? prefs.artists.filter((a) => a.id !== have.id)
                        : [
                            ...prefs.artists,
                            {
                              id: uid(),
                              name: findComposer(name)?.name ?? name,
                              love: 2,
                            },
                          ],
                    });
                  }}
                  onEras={(eras) =>
                    change({ classical: { ...prefs.classical, eras } })
                  }
                  onInstrument={(instrument) =>
                    change({ classical: { ...prefs.classical, instrument } })
                  }
                  onMood={(mood) =>
                    change({ classical: { ...prefs.classical, mood } })
                  }
                />
              )}
            <section className="hw-panel flex flex-col gap-3 p-3.5" aria-label="Ambiance">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="hw-cap">{gentleCatalog ? "Durée" : "Ambiance"}</h2>
                <label className="flex items-center gap-2 text-[13px] text-neutral-100">Durée <select className="prep-input h-9 px-2 text-[13px]" value={prefs.durationMin} disabled={busy} onChange={(e) => change({ durationMin: Number(e.target.value) })}>{DURATION_CHOICES.map((m) => <option key={m} value={m}>{durationLabel(m)}</option>)}</select></label>
              </div>
              {!gentleCatalog && <div className="ra-moods" role="group" aria-label="Ambiances rapides">
                {moods.map((m) => { const on = Object.entries(m.patch).every(([k, v]) => JSON.stringify(prefs[k as keyof RadioPrefs]) === JSON.stringify(v)); return <button key={m.key} type="button" className="ra-mood hw-btn" aria-pressed={on} disabled={busy} onClick={() => applyMood(m)}><b>{m.label}</b><span>{m.hint}</span></button>; })}
              </div>}
            </section>
          </div>
          <aside className="ra-aside">
              <ArtistsPanel
                variant={classical ? "composer" : prefs.mode === "collection" || gentleCatalog ? "collection" : "artist"}
                onRegenerate={
                  radio.phase === "done" || radio.phase === "cancelled"
                    ? (id) => void regen(id)
                    : undefined
                }
                onMore={
                  radio.phase === "done" || radio.phase === "cancelled"
                    ? (id) => void more(id)
                    : undefined
                }
                artists={prefs.artists}
                max={MAX_ARTISTS}
                locked={busy}
                onRemove={(id) =>
                  change({ artists: prefs.artists.filter((a) => a.id !== id) })
                }
                onLove={(id, love) =>
                  change({
                    artists: prefs.artists.map((a) =>
                      a.id === id ? { ...a, love } : a,
                    ),
                  })
                }
                onClear={() => change({ artists: [] })}
                onTopic={(id) => change({ artists: prefs.artists.map((a) => (a.id === id ? { ...a, topic: !a.topic } : a)) })}
                durationMin={prefs.durationMin}
                durationChoices={DURATION_CHOICES}
                durationLabel={durationLabel}
                onDuration={(durationMin) => change({ durationMin })}
                fastMode={prefs.analysis === "none"}
                onToggleFast={(fast) => change({ analysis: fast ? "none" : "full" })}
                wantedTotal={wantedTotal}
                onLaunch={() => launch(false)}
              />
          </aside>
          <details className="hw-panel ra-all col-span-full">
            <summary>Toutes les options<span>{`${ARC_LABEL[prefs.arc]} · ${prefs.perArtist} titres par artiste · ${({ studio: "Studio", live: "Live / concert", instrumental: "Instrumental", acapella: "Voix seule", acoustic: "Acoustique" } as const)[prefs.content]} · ${prefs.analysis === "full" ? "avec analyse" : "sans analyse"}${prefs.dj.auto ? " · DJ intelligent" : ""}`}</span></summary>
            <div>
              <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-2">
            <ProgramPanel
              arc={prefs.arc}
              perArtist={prefs.perArtist}
              soloSets={prefs.soloSets}
              busy={busy}
              onArc={(arc) => change({ arc })}
              onPerArtist={(perArtist) => change({ perArtist })}
              onSolo={(soloSets) => change({ soloSets })}
            />
                <section className="hw-panel flex flex-col gap-3 p-4">
                  <h2 className="hw-cap">Recherche des titres</h2>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <span className="hw-cap">Création de la liste</span>
              <div className="prep-seg" role="group" aria-label="Création de la liste">
                <button type="button" aria-pressed={prefs.analysis === "full"} disabled={busy} onClick={() => change({ analysis: "full" })} title="Mesure le tempo et la tonalité : les sets s'enchaînent au mieux">
                  Avec analyse
                </button>
                <button type="button" aria-pressed={prefs.analysis === "none"} disabled={busy} onClick={() => change({ analysis: "none" })} title="Instantané : les titres sont alternés entre artistes, sans mesurer tempo ni tonalité (tu peux analyser après)">
                  Sans analyse
                </button>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <span className="hw-cap">
                Type de titres
              </span>
              <div
                className="prep-seg"
                role="group"
                aria-label="Type de titres"
              >
                {(
                  [
                    ["studio", "Studio"],
                    ["live", "Live / concert"],
                    ["instrumental", "Instrumental"],
                    ["acapella", "Voix seule"],
                    ["acoustic", "Acoustique"],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={prefs.content === k}
                    disabled={busy}
                    onClick={() => change({ content: k })}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <p className="text-[12px] text-neutral-200">
              {prefs.content === "live"
                ? "Enregistrements de concerts : plus longs, le tempo est moins régulier, l'analyse est moins sûre."
                : prefs.content === "instrumental"
                  ? "Versions sans chant (les karaokés sont écartés)."
                  : prefs.content === "acapella"
                    ? "Voix seule, sans musique : pas de tempo fiable, les enchaînements se font surtout à la tonalité."
                    : prefs.content === "acoustic"
                      ? "Versions acoustiques et unplugged."
                      : "Versions studio officielles."}
            </p>
                </section>
              </div>
              <AdvancedPanel prefs={prefs} busy={busy} onChange={change} />
            </div>
          </details>
        </div>
      ) : (
        <section
          className="hw-panel flex flex-wrap items-center gap-x-3 gap-y-2 p-3"
          aria-label="Résumé de la radio"
        >
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            {prefs.artists.slice(0, 6).map((a) => (
              <span
                key={a.id}
                className="flex items-center gap-1 rounded-full bg-white/5 py-1 pl-2.5 pr-1 text-[12px] font-semibold text-neutral-200"
              >
                {a.name}
                {(radio.phase === "done" || radio.phase === "cancelled") && (
                  <button
                    type="button"
                    className="hw-flat"
                    onClick={() => void regen(a.id)}
                    aria-label={`Régénérer la liste de ${a.name}`}
                    title={`Régénérer : une nouvelle liste de titres pour ${a.name}`}
                  >
                    <Icon name="refresh" size={11} />
                  </button>
                )}
              </span>
            ))}
            {prefs.artists.length > 6 && (
              <span className="text-[12px] text-neutral-200">{`+${prefs.artists.length - 6}`}</span>
            )}
            <span className="text-[12px] text-neutral-200">{`${ARC_LABEL[prefs.arc]} · ${durationLabel(prefs.durationMin)} · ${prefs.perArtist} ${classical ? "pièces par compositeur" : "titres par artiste"}${prefs.content !== "studio" ? ` · ${prefs.content}` : ""}${prefs.dj.auto ? " · DJ intelligent" : ""}`}</span>
          </div>
        </section>
      )}

      <div id="radio-run" className="scroll-mt-4 empty:hidden">
        <RunPanel
          state={radio}
          onCancel={cancelRadio}
          onRegenerate={(id) => void regen(id)}
          onMore={(id) => void more(id)}
          canExtend={canExtendArtist}
          onAnalyze={() => void analyzeAndRecompose()}
        />
      </div>

      {radio.shows.length > 0 && (
        <section
          id="radio-shows"
          className="flex scroll-mt-4 flex-col gap-3"
          aria-label="Émissions composées"
        >
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="hw-cap">
              Émissions
            </h2>
            <span className="rounded bg-white/5 px-2 py-px font-mono text-[12px] text-neutral-200">
              {radio.shows.length}
            </span>
            <span className="text-[12px] text-neutral-200">
              chaque set enchaîne tempos et tonalités compatibles
            </span>
            <div className="ml-auto flex flex-wrap gap-1.5">
              {radio.shows.length >= 2 && (
                <button
                  type="button"
                  className="hw-btn flex items-center gap-1.5 px-3 text-xs"
                  onClick={saveAllShows}
                  disabled={radioBusy()}
                  title="Enregistre toutes les émissions composées dans ton onglet Sets"
                >
                  <Icon name="save" size={13} />
                  Tout sauver dans Sets
                </button>
              )}
              <button
                type="button"
                className="hw-btn flex items-center gap-1.5 px-3"
                onClick={recomposeRadio}
                disabled={radioBusy()}
                title="Recompose les sets avec les mêmes titres, dans un autre ordre"
              >
                <Icon name="refresh" size={13} />
                Recomposer
              </button>
              <button
                type="button"
                className="hw-btn flex items-center gap-1.5 px-3"
                onClick={resetRadio}
                disabled={radioBusy()}
                title="Efface le résultat (les titres restent dans ta bibliothèque)"
              >
                <Icon name="x" size={13} />
                Effacer
              </button>
            </div>
          </div>
          <div className="grid items-start gap-4 xl:grid-cols-2">
            {radio.shows.map((show, i) => (
              <ShowCard
                key={show.key}
                show={show}
                tracks={tracksOf(show.trackIds)}
                saved={radio.savedShows[show.key] !== undefined}
                accent={ACCENTS[i % ACCENTS.length]}
                isStemReady={stemReady}
                canSend={!!onLaunchSet}
                defaultOpen={i === 0}
                onMove={(idx, dir) => move(show.key, show.trackIds, idx, dir)}
                onRemove={(idx) =>
                  updateShow(
                    show.key,
                    show.trackIds.filter((_, k) => k !== idx),
                  )
                }
                onSave={() => void saveShow(show.key)}
                onSend={(dest) => send(show.key, dest)}
                onPrepareStems={(ids) => {
                  const list = tracksOf(ids);
                  const n = list.length ? enqueuePrep(list) : 0;
                  flash(
                    n > 0
                      ? `Stems : ${n} titre(s) mis en file, la séparation prend quelques minutes par titre`
                      : "Ces stems sont déjà prêts ou en file",
                  );
                }}
                onStepSec={(idx, sec) => setStep(show.key, idx, { sec })}
                stemOf={stemOf}
                stemTech={(i) => {
                  const a = byId.get(show.trackIds[i]);
                  const b = byId.get(show.trackIds[i + 1]);
                  const step = show.plan[i];
                  // the first song plays before it can be switched to stems: it only leaves with its stems from the second song on
                  return a && b && step ? pickTech({ outStems: i > 0 && stemReady(a.id), inStems: stemReady(b.id), index: i, mode: prefs.dj.stems ?? "punchy", type: step.type, sec: step.sec, rules: prefs.dj.rules }) : null;
                }}
                stemWait={getPrepWait()}
                onRename={(name) => renameShow(show.key, name)}
                onRegenerate={
                  show.artist
                    ? () => {
                        const a = prefs.artists.find(
                          (x) => x.name === show.artist,
                        );
                        if (a) void regen(a.id);
                      }
                    : undefined
                }
                prep={radio.prep[show.key]}
                onPrepare={() => {
                  void prepareShow(show.key);
                  setTimeout(() => scrollTo("radio-prep"), 150);
                }}
                onStepType={(idx, type) =>
                  setStep(
                    show.key,
                    idx,
                    type === "cut"
                      ? { type, sec: 0, sync: false, bassSwap: false }
                      : { type, sec: show.plan[idx]?.sec || 8 },
                  )
                }
              />
            ))}
          </div>
        </section>
      )}

      {radio.shows.length > 0 && (
        <div id="radio-prep" className="scroll-mt-4">
          <PrepDock
            rows={dockRows}
            wait={
              waitMsg === "memory"
                ? "Les stems attendent : la mémoire est presque pleine, ils repartent dès qu'elle se libère."
                : waitMsg === "playback"
                  ? "Les stems attendent : une platine joue, la séparation reprend à l'arrêt de la lecture."
                  : null
            }
            canPrepare={radio.shows.some((sh) => !radio.prep[sh.key])}
            onPrepareAll={() => void prepareAll()}
            queuedStems={stemJobs.filter((j) => j.status === "queued").length}
            onCancelStems={() =>
              stemJobs
                .filter((j) => j.status === "queued")
                .forEach((j) => cancelPrep(j.trackId))
            }
          />
        </div>
      )}

      {radio.phase === "done" && radio.shows.length === 0 && (
        <div className="hw-panel px-4 py-6 text-center text-[12px] text-neutral-200">
          Pas assez de titres analysés pour composer un set (il en faut au moins
          2). Essaie d&apos;autres artistes, ou relance la radio.
        </div>
      )}
      {expert && (
        <details className="hw-panel ra-all" onToggle={(e) => setQuick(e.currentTarget.open)}>
          <summary>One click<span>un set tiré de ta bibliothèque ou du catalogue, sans rien chercher</span></summary>
          {quick && <div><OneClick onOpenSets={() => onOpenSets?.()} /></div>}
        </details>
      )}
      {notice && (
        <div
          role="status"
          className="fixed bottom-6 right-6 z-50 max-w-sm rounded-xl px-4 py-2.5 text-xs font-semibold text-neutral-100"
          style={{
            background: "var(--sk-group)",
            border: "1px solid var(--sk-led)",
            boxShadow: "0 10px 30px rgba(0,0,0,.6)" }}
        >
          {notice}
        </div>
      )}
    </div>
  );
}
