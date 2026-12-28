"use client";
import { startPlayCount } from "@/lib/playCount";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useModules } from "@/components/useModules";
import { ModuleRack } from "@/components/ModuleRack";
import { skinOf } from "@/lib/moduleCatalog";
import { useIsClient } from "@/lib/useIsClient";
import {
  DJEngine,
  getEngine,
  rebuildEngine,
  saveEngineState,
  loadEngineState,
  hasSavedState,
} from "@/lib/audio/engine";
import { DeckPanel } from "@/components/DeckPanel";
import { Fader } from "@/components/Fader";
import { ConsolePanel } from "@/components/ConsolePanel";
import { SettingsBackup } from "@/components/SettingsBackup";
import { RhythmLinks, RhythmRunner } from "@/components/RhythmLinks";
import { MediaLibrary } from "@/components/MediaLibrary";
import ModulePicker from "@/components/ModulePicker";
import { BossFxPanel } from "@/components/BossFxPanel";
import { LibraryPanel } from "@/components/LibraryPanel";
import { LcdClock } from "@/components/LcdClock";
import { MasterRecorder } from "@/components/MasterRecorder";
import { useAutoFit } from "@/lib/useAutoFit";
import { DeckTimers } from "@/components/DeckTimers";
import { MemoryGauge } from "@/components/MemoryGauge";
import { RecoveryNotice } from "@/components/RecoveryNotice";
import { DjLiveControl } from "@/components/DjLiveControl";
import { NextUpBar } from "@/components/NextUpBar";
import { OneClick } from "@/components/OneClick";
import { DeckMaps } from "@/components/DeckMaps";
import { DjSynthLogo } from "@/components/DjSynthLogo";
import { MixScope } from "@/components/MixScope";
import { CpuMeter } from "@/components/CpuMeter";
import { JamMacroBar, JamKeysHost } from "@/components/jam/JamMacroBar";
import { HoldButton } from "@/components/HoldButton";
import { Splash } from "@/components/Splash";
import { ShortcutHelp } from "@/components/ShortcutHelp";
import { isEditableTarget } from "@/lib/uiHelpers";
import type { AtelierMode } from "@/components/atelier/AtelierView";
import {
  IconMixer,
  IconRadio,
  IconCompass,
  IconDisc,
  IconPlay,
  IconPlaylist,
  IconMusic,
  IconRefresh,
  IconSave,
  IconDownload,
  IconLayers,
  IconSettings,
  IconAlertTriangle,
  IconPower,
  IconMonitor,
  IconSmartphone,
  IconSidebar,
  IconChevronLeft,
  IconChevronRight,
  IconWaveform,
} from "@/components/Icons";
import dynamic from "next/dynamic";

// module panels and side views load their code the first time they are opened (the page bundle was 2.2 MB)
const AcidPanel = dynamic(() => import("@/components/jam/AcidPanel").then((m) => m.AcidPanel), { ssr: false });
const KickLabPanel = dynamic(() => import("@/components/jam/KickLabPanel").then((m) => m.KickLabPanel), { ssr: false });
const BreaksPanel = dynamic(() => import("@/components/jam/BreaksPanel").then((m) => m.BreaksPanel), { ssr: false });
const NuagesPanel = dynamic(() => import("@/components/jam/NuagesPanel").then((m) => m.NuagesPanel), { ssr: false });
const BillesPanel = dynamic(() => import("@/components/jam/BillesPanel").then((m) => m.BillesPanel), { ssr: false });
const MakerPanel = dynamic(() => import("@/components/jam/MakerPanel").then((m) => m.MakerPanel), { ssr: false });
const KontraPanel = dynamic(() => import("@/components/jam/KontraPanel").then((m) => m.KontraPanel), { ssr: false });
const CroisePanel = dynamic(() => import("@/components/jam/CroisePanel").then((m) => m.CroisePanel), { ssr: false });
const MetalPanel = dynamic(() => import("@/components/jam/MetalPanel").then((m) => m.MetalPanel), { ssr: false });
const DubPanel = dynamic(() => import("@/components/jam/DubPanel").then((m) => m.DubPanel), { ssr: false });
const GelPanel = dynamic(() => import("@/components/jam/GelPanel").then((m) => m.GelPanel), { ssr: false });
const VjPanel = dynamic(() => import("@/components/jam/VjPanel").then((m) => m.VjPanel), { ssr: false });
const PhonePanel = dynamic(() => import("@/components/jam/PhonePanel").then((m) => m.PhonePanel), { ssr: false });
const CopilotPanel = dynamic(() => import("@/components/jam/CopilotPanel").then((m) => m.CopilotPanel), { ssr: false });
const StemSwapPanel = dynamic(() => import("@/components/jam/StemSwapPanel").then((m) => m.StemSwapPanel), { ssr: false });
const ScratchPanel = dynamic(() => import("@/components/jam/ScratchPanel").then((m) => m.ScratchPanel), { ssr: false });
const DjMidiPanel = dynamic(() => import("@/components/jam/DjMidiPanel").then((m) => m.DjMidiPanel), { ssr: false });
const StudioPanel = dynamic(() => import("@/components/jam/StudioPanel").then((m) => m.StudioPanel), { ssr: false });
const StemSamplePadPanel = dynamic(() => import("@/components/jam/StemSamplePadPanel").then((m) => m.StemSamplePadPanel), { ssr: false });
const DrumLabPanel = dynamic(() => import("@/components/jam/DrumLabPanel").then((m) => m.DrumLabPanel), { ssr: false });
const VoiceChopPanel = dynamic(() => import("@/components/jam/VoiceChopPanel").then((m) => m.VoiceChopPanel), { ssr: false });
const AcoustiquePanel = dynamic(() => import("@/components/jam/AcoustiquePanel").then((m) => m.AcoustiquePanel), { ssr: false });
const SerenitePanel = dynamic(() => import("@/components/jam/SerenitePanel").then((m) => m.SerenitePanel), { ssr: false });
const TenebresPanel = dynamic(() => import("@/components/jam/TenebresPanel").then((m) => m.TenebresPanel), { ssr: false });
const SoloPanel = dynamic(() => import("@/components/jam/SoloPanel").then((m) => m.SoloPanel), { ssr: false });
const MashupPanel = dynamic(() => import("@/components/jam/MashupPanel").then((m) => m.MashupPanel), { ssr: false });
const RemixPanel = dynamic(() => import("@/components/jam/RemixPanel").then((m) => m.RemixPanel), { ssr: false });
const MicroStemsPanel = dynamic(() => import("@/components/jam/MicroStemsPanel").then((m) => m.MicroStemsPanel), { ssr: false });
const LauncherPanel = dynamic(() => import("@/components/jam/LauncherPanel").then((m) => m.LauncherPanel), { ssr: false });
const StemSlicePanel = dynamic(() => import("@/components/jam/StemSlicePanel").then((m) => m.StemSlicePanel), { ssr: false });
const BassLabPanel = dynamic(() => import("@/components/jam/BassLabPanel").then((m) => m.BassLabPanel), { ssr: false });
const VoxFxPanel = dynamic(() => import("@/components/jam/VoxFxPanel").then((m) => m.VoxFxPanel), { ssr: false });
const VocoderPanel = dynamic(() => import("@/components/jam/VocoderPanel").then((m) => m.VocoderPanel), { ssr: false });
const HarmoSynthPanel = dynamic(() => import("@/components/jam/HarmoSynthPanel").then((m) => m.HarmoSynthPanel), { ssr: false });
const BeatLabPanel = dynamic(() => import("@/components/jam/BeatLabPanel").then((m) => m.BeatLabPanel), { ssr: false });
const DJKeyboard = dynamic(() => import("@/components/DJKeyboard").then((m) => m.DJKeyboard), { ssr: false });
const DancePanel = dynamic(() => import("@/components/DancePanel").then((m) => m.DancePanel), { ssr: false });
const SuperSampler = dynamic(() => import("@/components/SuperSampler").then((m) => m.SuperSampler), { ssr: false });
const DrumMachinePanel = dynamic(() => import("@/components/DrumMachinePanel").then((m) => m.DrumMachinePanel), { ssr: false });
const DjSynthPanel = dynamic(() => import("@/components/DjSynthPanel").then((m) => m.DjSynthPanel), { ssr: false });
const SlicerPanel = dynamic(() => import("@/components/SlicerPanel").then((m) => m.SlicerPanel), { ssr: false });
const HarmonyPanel = dynamic(() => import("@/components/HarmonyPanel").then((m) => m.HarmonyPanel), { ssr: false });
const SynthPanel = dynamic(() => import("@/components/SynthPanel").then((m) => m.SynthPanel), { ssr: false });
const SamplerPanel = dynamic(() => import("@/components/SamplerPanel").then((m) => m.SamplerPanel), { ssr: false });
const SoundFxPanel = dynamic(() => import("@/components/SoundFxPanel").then((m) => m.SoundFxPanel), { ssr: false });
const Dx7LabPanel = dynamic(() => import("@/components/jam/Dx7LabPanel").then((m) => m.Dx7LabPanel), { ssr: false });
const SolarLabPanel = dynamic(() => import("@/components/jam/SolarLabPanel").then((m) => m.SolarLabPanel), { ssr: false });
const SerumVstPanel = dynamic(() => import("@/components/jam/VstSynthPanel").then((m) => m.SerumVstPanel), { ssr: false });
const JunoVstPanel = dynamic(() => import("@/components/jam/VstSynthPanel").then((m) => m.JunoVstPanel), { ssr: false });
const MoogVstPanel = dynamic(() => import("@/components/jam/VstSynthPanel").then((m) => m.MoogVstPanel), { ssr: false });
const AlchemyVstPanel = dynamic(() => import("@/components/jam/VstSynthPanel").then((m) => m.AlchemyVstPanel), { ssr: false });
const Tb303VstPanel = dynamic(() => import("@/components/jam/VstSynthPanel").then((m) => m.Tb303VstPanel), { ssr: false });
const Fm8VstPanel = dynamic(() => import("@/components/jam/VstSynthPanel").then((m) => m.Fm8VstPanel), { ssr: false });
const OrganVstPanel = dynamic(() => import("@/components/jam/VstSynthPanel").then((m) => m.OrganVstPanel), { ssr: false });
const PluckVstPanel = dynamic(() => import("@/components/jam/VstSynthPanel").then((m) => m.PluckVstPanel), { ssr: false });
const ProphetVstPanel = dynamic(() => import("@/components/jam/VstSynthPanel").then((m) => m.ProphetVstPanel), { ssr: false });
const ObxaVstPanel = dynamic(() => import("@/components/jam/VstSynthPanel").then((m) => m.ObxaVstPanel), { ssr: false });
const Cs80VstPanel = dynamic(() => import("@/components/jam/VstSynthPanel").then((m) => m.Cs80VstPanel), { ssr: false });
const SolinaVstPanel = dynamic(() => import("@/components/jam/VstSynthPanel").then((m) => m.SolinaVstPanel), { ssr: false });
const Arp2600VstPanel = dynamic(() => import("@/components/jam/VstSynthPanel").then((m) => m.Arp2600VstPanel), { ssr: false });
const Stage73VstPanel = dynamic(() => import("@/components/jam/VstSynthPanel").then((m) => m.Stage73VstPanel), { ssr: false });
const Ms20VstPanel = dynamic(() => import("@/components/jam/VstSynthPanel").then((m) => m.Ms20VstPanel), { ssr: false });
const BuchlaVstPanel = dynamic(() => import("@/components/jam/VstSynthPanel").then((m) => m.BuchlaVstPanel), { ssr: false });
const Jupiter8VstPanel = dynamic(() => import("@/components/jam/VstSynthPanel").then((m) => m.Jupiter8VstPanel), { ssr: false });
const SynclavierVstPanel = dynamic(() => import("@/components/jam/VstSynthPanel").then((m) => m.SynclavierVstPanel), { ssr: false });
const EmulatorVstPanel = dynamic(() => import("@/components/jam/VstSynthPanel").then((m) => m.EmulatorVstPanel), { ssr: false });
const MellotronVstPanel = dynamic(() => import("@/components/jam/VstSynthPanel").then((m) => m.MellotronVstPanel), { ssr: false });
const PigmentsVstPanel = dynamic(() => import("@/components/jam/VstSynthPanel").then((m) => m.PigmentsVstPanel), { ssr: false });
const WavestationVstPanel = dynamic(() => import("@/components/jam/VstSynthPanel").then((m) => m.WavestationVstPanel), { ssr: false });
const PpgWaveVstPanel = dynamic(() => import("@/components/jam/VstSynthPanel").then((m) => m.PpgWaveVstPanel), { ssr: false });
const BasildonVstPanel = dynamic(() => import("@/components/jam/VstSynthPanel").then((m) => m.BasildonVstPanel), { ssr: false });
const HansaVstPanel = dynamic(() => import("@/components/jam/VstSynthPanel").then((m) => m.HansaVstPanel), { ssr: false });
const ViolatorVstPanel = dynamic(() => import("@/components/jam/VstSynthPanel").then((m) => m.ViolatorVstPanel), { ssr: false });
const DrumVstPanel = dynamic(() => import("@/components/jam/VstDrumPanel").then((m) => m.DrumVstPanel), { ssr: false });
const VoiceLabPanel = dynamic(() => import("@/components/jam/VoiceLabPanel").then((m) => m.VoiceLabPanel), { ssr: false });
const RadioView = dynamic(() => import("@/components/radio/RadioView"), { ssr: false });
const ExploreView = dynamic(() => import("@/components/explore/ExploreView"), { ssr: false });
const PrepView = dynamic(() => import("@/components/PrepView"), { ssr: false });
const AtelierView = dynamic(() => import("@/components/atelier/AtelierView").then((m) => m.AtelierView), { ssr: false });
const PlatineView = dynamic(() => import("@/components/PlatineView").then((m) => m.PlatineView), { ssr: false });
const YouTubeDeck = dynamic(() => import("@/components/YouTubeDeck").then((m) => m.YouTubeDeck), { ssr: false });
const Mp3Converter = dynamic(() => import("@/components/Mp3Converter").then((m) => m.Mp3Converter), { ssr: false });
const StemsMidiConverter = dynamic(() => import("@/components/StemsMidiConverter").then((m) => m.StemsMidiConverter), { ssr: false });
const StemPrepPanel = dynamic(() => import("@/components/StemPrepPanel").then((m) => m.StemPrepPanel), { ssr: false });

// the pages of the app, in the order of the tabs
const VIEWS = [
  ["console", "Console", IconMixer, "Le contrôleur DJ complet (decks, mixer, synthé, pads)"],
  ["explorer", "Explorer", IconCompass, "Explorer : chercher dans tout le catalogue avec spotDL, écouter des extraits, passer d'un artiste à l'autre sur une carte"],
  ["radio", "Radio-AVA", IconRadio, "Radio-AVA : donne tes artistes préférés, elle cherche sur YouTube, analyse les BPM et compose des sets qui s'enchaînent"],
  ["platine", "Platines", IconDisc, "Deux platines vinyles qui tournent : crossfade, Autofade et Autoplay pour un mix live simple"],
  ["playlist", "Sets", IconPlaylist, "Sets en 4 étapes : choisir, ajouter des titres, régler le mix, lancer"],
  ["preparation", "Préparation", IconMusic, "Préparation : recherche YouTube, morceaux à jouer plus tard, stems, BPM, thèmes et listes"],
  ["atelier", "AVA Studio", IconWaveform, "AVA Music Studio : studio multipiste façon Logic Pro, morceaux & stems et cellules sauvées"],
] as const;

export default function Home() {
  const engineRef = useRef<DJEngine | null>(null);
  const [engine, setEngine] = useState<DJEngine | null>(null); // mirrors engineRef for render
  // hidden <audio> mirroring the master mix — see DJEngine.backgroundAudioStream
  // for why: an actively-playing HTMLMediaElement is what stops iOS Safari
  // from suspending the whole page (and its AudioContext) once backgrounded.
  const bgAudioRef = useRef<HTMLAudioElement | null>(null);
  function attachBackgroundAudio(eng: DJEngine) {
    const el = bgAudioRef.current;
    if (!el) return;
    // MUST stay muted: this element exists purely to keep iOS from suspending
    // the page in the background (see field comment) — it is NOT meant to be
    // heard. Unmuted, it doubles the exact same mix through a second,
    // slightly-delayed path (its own audio pipeline vs. the direct
    // AudioContext→destination one), which is audible as a faint echo/slap-
    // back on every track. That bug shipped once already; don't repeat it.
    el.muted = true;
    el.srcObject = eng.backgroundAudioStream;
    el.play().catch(() => {
      /* needs a user gesture — init()/recoverSound() are both click-triggered, so this should succeed */
    });
  }
  // animated opening screen — shown once per browser session
  const isClient = useIsClient();
  const [splashDone, setSplashDone] = useState(false);
  const splashSeen = useMemo(() => {
    try {
      return isClient && sessionStorage.getItem("djsynth.splashSeen") !== null;
    } catch {
      return false;
    }
  }, [isClient]);
  const splash = !splashDone && !splashSeen;
  function dismissSplash() {
    setSplashDone(true);
    try {
      sessionStorage.setItem("djsynth.splashSeen", "1");
    } catch {
      /* ignore */
    }
  }
  const [ready, setReady] = useState(false);
  const [tick, setTick] = useState(0);
  const [crossfade, setCrossfade] = useState(0.5);
  const [master, setMaster] = useState(0.9);
  const [view, setView] = useState<(typeof VIEWS)[number][0]>("console"); // top-level workspace
  const [launchTick, setLaunchTick] = useState(0);
  const [atelierSeen, setAtelierSeen] = useState(false); // the Atelier stays mounted (hidden) once opened, so its session survives tab switches
  const [atelierMode, setAtelierMode] = useState<AtelierMode>("ace");
  const [atelierModeSignal, setAtelierModeSignal] = useState<{ mode: AtelierMode; seq: number } | null>(null);
  const [engineGen, setEngineGen] = useState(0); // bumps on each new engine: remounts the Atelier on fresh audio objects
  const [oneClick, setOneClick] = useState(false);
  const [explorerSeen, setExplorerSeen] = useState(false), [exploreAsk, setExploreAsk] = useState({ q: "", n: 0 }); // the Explorer keeps its pages too
  const [openMenu, setOpenMenu] = useState<"config" | "modules" | "help" | null>(null);
  const headerMenusRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => { // any search field may continue in the Explorer
    const open = (e: Event) => {
      setOneClick(false);
      setExplorerSeen(true);
      setExploreAsk((a) => ({ q: String((e as CustomEvent).detail ?? ""), n: a.n + 1 }));
      setView("explorer");
    };
    window.addEventListener("djsynth:explore", open);
    return () => window.removeEventListener("djsynth:explore", open);
  }, []);
  const [showLibrary, setShowLibrary] = useState(false);
  const [sidebarLibrary, setSidebarLibrary] = useState(() => {
    try {
      const saved = localStorage.getItem("djsynth.sidebarLibrary");
      return saved !== null ? saved === "1" : window.innerWidth >= 1700; // ouverte par défaut seulement si l'écran a la place : 1696 px nécessaires
    } catch {
      return true;
    }
  });
  function toggleSidebarLibrary() {
    setSidebarLibrary((v) => {
      const next = !v;
      try {
        localStorage.setItem("djsynth.sidebarLibrary", next ? "1" : "0");
      } catch {
        /* ignore */
      }
      return next;
    });
  }
  function readShowYouTube(): boolean {
    try {
      const raw = localStorage.getItem("djsynth.config.v1");
      return raw ? !!JSON.parse(raw).showYouTube : false;
    } catch {
      return false;
    }
  }
  const [ytFlag, setShowYouTube] = useState<boolean | null>(null); // bottom YouTube video tool (optional)
  const showYouTube = ytFlag ?? (isClient && readShowYouTube());
  const [resetKey, setResetKey] = useState(0);
  // fully close a deck's whole panel (not just POWER, which only mutes output
  // and hides its tools — this removes it from the layout entirely so the
  // remaining deck + mixer get the freed-up width). Always keep at least one
  // open — closing both would leave nothing to mix.
  const [deckClosed, setDeckClosed] = useState<{ A: boolean; B: boolean }>({ A: false, B: false });
  function toggleDeckClosed(side: "A" | "B") {
    setDeckClosed((c) => {
      const wasClosed = c[side];
      const next = { ...c, [side]: !c[side] };
      if (next.A && next.B) return c; // never close both
      if (wasClosed && engineRef.current) {
        // reopening: the fresh DeckPanel's local POWER toggle defaults to
        // "on" (a brand-new mount has no memory of a prior mute) — force the
        // deck's actual volume to match so it isn't silently still muted
        // from before it was closed, with the panel showing no sign of it.
        const deck = side === "A" ? engineRef.current.deckA : engineRef.current.deckB;
        deck.setVolume(1);
      }
      return next;
    });
  }
  // device mode chosen at launch — "iphone" starts compact (single deck,
  // library collapsed) so the whole console fits without horizontal scroll;
  // "desktop" (PC/iPad) keeps both decks side by side as before. Persisted
  // and pre-guessed from screen width so returning visitors aren't asked
  // again, but always overridable from the launch screen.
  const [deviceMode, setDeviceMode] = useState<"desktop" | "iphone" | null>(null);
  // Resolved client-side only, after mount: reading localStorage/innerWidth in
  // the useState initializer would return a different value on the server
  // (no window) vs. the client, causing a hydration mismatch on first paint.
  // The one-tick "neither button highlighted yet" flash this causes instead
  // is invisible in practice — it resolves within the same frame.
  useEffect(() => {
    try {
      const saved = localStorage.getItem("djsynth.deviceMode");
      if (saved === "desktop" || saved === "iphone") {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- deliberate client-only init, see comment above
        setDeviceMode(saved);
        return;
      }
    } catch {
      /* ignore */
    }
    setDeviceMode(window.innerWidth < 700 ? "iphone" : "desktop");
  }, []);
  function chooseDeviceMode(mode: "desktop" | "iphone") {
    setDeviceMode(mode);
    try {
      localStorage.setItem("djsynth.deviceMode", mode);
    } catch {
      /* ignore */
    }
  }

  useAutoFit(deviceMode === "desktop", `${view}|${sidebarLibrary}|${deckClosed.A}|${deckClosed.B}|${ready}`);
  const [skin, setSkin] = useState<"carbon" | "vinyl" | "neon">("carbon");
  useEffect(() => {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem("djsynth.skin");
    } catch {
      /* ignore */
    }
    if (saved === "vinyl" || saved === "neon") {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- deliberate client-only init, same pattern as deviceMode
      setSkin(saved);
      document.documentElement.setAttribute("data-skin", saved);
    }
  }, []);
  function chooseSkin(next: "carbon" | "vinyl" | "neon") {
    setSkin(next);
    if (next === "carbon") document.documentElement.removeAttribute("data-skin");
    else document.documentElement.setAttribute("data-skin", next);
    try {
      localStorage.setItem("djsynth.skin", next);
    } catch {
      /* ignore */
    }
  }
  const [autoDur, setAutoDur] = useState(8); // seconds-before-end trigger + fade length
  const [autoArmed, setAutoArmed] = useState(false); // "Auto-fade" toggle — watches for track-end
  const [autoRunning, setAutoRunning] = useState(false); // a sweep is actively animating right now
  const [autoFadeSync, setAutoFadeSync] = useState(false); // also glide tempo onto the incoming deck
  const autoRaf = useRef<number | null>(null);
  const [convLink, setConvLink] = useState(""); // shared MP3-converter input
  const [convFlash, setConvFlash] = useState(0); // bumps to flash the converter
  const [normTrimA, setNormTrimA] = useState<number | undefined>(undefined);
  const [normTrimB, setNormTrimB] = useState<number | undefined>(undefined);
  const [normFlash, setNormFlash] = useState(false);

  // --- Optional modules: all hidden by default, added on-the-fly ---------------
  const layout = useModules({ view, setView, deckClosed, setDeckClosed }), { modules, rack } = layout;
  // Stable callback so the memoized MediaLibrary isn't re-rendered (and its rows
  // remounted) by the 60fps `tick` loop — remounting mid-click was cancelling
  // real mouse clicks on the delete / send-to-deck buttons.
  const bumpTick = useCallback(() => setTick((t) => t + 1), []);

  // bumped whenever a deck probes/finishes a stem separation, so the (memoized)
  // MediaLibrary re-fetches the cached-hash set and re-badges its rows.
  const [stemRefresh, setStemRefresh] = useState(0);
  const bumpStems = useCallback(() => setStemRefresh((n) => n + 1), []);

  // bumped when a deck writes to the library (save-to-playlist) so the memoized
  // MediaLibrary reloads its in-memory copy from localStorage.
  const [libRefresh, setLibRefresh] = useState(0);
  const bumpLib = useCallback(() => setLibRefresh((n) => n + 1), []);

  const goView = useCallback((next: (typeof VIEWS)[number][0], opts?: { atelierMode?: AtelierMode }) => {
    setView(next);
    setOpenMenu(null);
    if (next === "atelier") {
      setAtelierSeen(true);
      if (opts?.atelierMode) {
        setAtelierMode(opts.atelierMode);
        setAtelierModeSignal((s) => ({ mode: opts.atelierMode!, seq: (s?.seq ?? 0) + 1 }));
      }
    } else if (next === "explorer") {
      setExplorerSeen(true);
    }
    if (next === "playlist") setLibRefresh((n) => n + 1);
    else if (next !== "console" && next !== "atelier") setShowLibrary(false);
  }, []);

  // a set made in Préparation or Radio-AVA: the Playlist view opens it (and starts it, unless dest is "open")
  function launchSet(dest: "relay" | "A" | "B" | "open", id: string) {
    try {
      localStorage.setItem("djsynth.pendingSet", JSON.stringify({ side: dest, id }));
    } catch {
      // storage blocked: the set is still saved, just not auto-started
    }
    setLibRefresh((n) => n + 1); // the Playlist view reads the library again (it may have been hidden for a while)
    setLaunchTick((n) => n + 1);
    setView("playlist");
  }

  // a deck hands its YouTube source off to the converter
  function sendToConverter(link: string) {
    setConvLink(link);
    setConvFlash((n) => n + 1);
  }

  // live mirror of `crossfade` — the position watcher runs in a setInterval
  // whose closure would otherwise see a stale value from whenever the effect
  // last (re)ran, not the current fader position.
  const crossfadeRef = useRef(crossfade);
  useEffect(() => {
    crossfadeRef.current = crossfade;
  }, [crossfade]);

  function stopAuto() {
    autoArmedRef.current = false;
    setAutoArmed(false);
    if (autoRaf.current !== null) cancelAnimationFrame(autoRaf.current);
    autoRaf.current = null;
    setAutoRunning(false);
  }

  // the crossfade sweep animation itself, from `from` toward the opposite side
  function runAutoSweep(from: number, secs: number) {
    const eng = engineRef.current;
    if (!eng || autoRaf.current !== null) return; // a sweep is already in flight
    const to = from < 0.5 ? 1 : 0;
    // the deck we're fading TOWARD (to=1 → B, to=0 → A) and the one we're leaving.
    const target = to === 1 ? eng.deckB : eng.deckA;
    const source = to === 1 ? eng.deckA : eng.deckB;
    // If the incoming deck has a track but isn't playing yet, start it so the
    // single is live for the blend.
    if (target.name && !target.playing) {
      eng.resume(); // make sure the audio context is awake
      target.play();
    }
    // Optional: progressively glide the INCOMING deck's tempo onto the outgoing
    // deck's BPM, finishing right as the crossfade completes (beat-matched mix).
    let tempoFromPct = 0;
    let tempoToPct = 0;
    const tempoAlign = autoFadeSync && !!target.bpm && !!source.effectiveBPM;
    if (tempoAlign) {
      tempoFromPct = target.pitchPct;
      tempoToPct = Math.max(-50, Math.min(50, (source.effectiveBPM / target.bpm - 1) * 100));
    }
    const t0 = performance.now();
    const ms = Math.max(0.2, secs) * 1000;
    setAutoRunning(true);
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / ms);
      // ease-in-out for a musical blend
      const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      const v = from + (to - from) * e;
      setCrossfade(v);
      eng.setCrossfade(v);
      if (tempoAlign) {
        target.setPitch(tempoFromPct + (tempoToPct - tempoFromPct) * e);
      }
      if (p < 1) {
        autoRaf.current = requestAnimationFrame(step);
      } else {
        autoRaf.current = null;
        setAutoRunning(false);
      }
    };
    autoRaf.current = requestAnimationFrame(step);
  }

  // arm/disarm Auto-fade. While armed, a watcher (below) checks whichever
  // deck the crossfader currently favors and swaps to the other one `autoDur`
  // seconds before that track ends — same idea as the Playlist relay, but for
  // two manually-loaded singles instead of a queued set.
  const autoArmedRef = useRef(false);
  function toggleAutoArm() {
    const next = !autoArmedRef.current;
    autoArmedRef.current = next;
    setAutoArmed(next);
    if (!next && autoRaf.current !== null) {
      cancelAnimationFrame(autoRaf.current);
      autoRaf.current = null;
      setAutoRunning(false);
    }
  }
  // double-click: force the switch right now, regardless of position
  function forceAutoSwitch() {
    runAutoSweep(crossfadeRef.current, autoDur);
  }
  useEffect(() => {
    const id = window.setInterval(() => {
      if (!autoArmedRef.current || autoRaf.current !== null) return;
      const eng = engineRef.current;
      if (!eng) return;
      const fg = crossfadeRef.current < 0.5 ? "A" : "B";
      const deck = fg === "A" ? eng.deckA : eng.deckB;
      if (!deck.playing || deck.duration <= 0) return;
      const remain = deck.duration - deck.position();
      if (remain > autoDur + 0.3) return;
      runAutoSweep(crossfadeRef.current, Math.min(autoDur, Math.max(2, remain)));
    }, 300);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoDur, autoFadeSync]);

  function panic() {
    engineRef.current?.panic();
    stopAuto();
    setMaster(0.9);
    setCrossfade(0.5);
    setResetKey((k) => k + 1); // remount decks + synth so their local state re-reads defaults
  }

  // SON: reliably bring the audio back when it's stuck for good. A wedged
  // AudioContext (e.g. a sample-rate change after switching output device) often
  // still reports "running" while playing to nothing, so resume()/setSinkId()
  // can't be trusted — we rebuild the whole engine on a FRESH AudioContext,
  // carrying the loaded tracks + mixer/FX across. Same effect as restarting the
  // app, without a page reload.
  const [recovering, setRecovering] = useState(false);
  const recoveringRef = useRef(false); // gesture-independent re-entry guard (engine can call this)
  // eslint-disable-next-line react-hooks/preserve-manual-memoization -- calls itself and helpers that only touch refs and setters
  const recoverSound = useCallback(async () => {
    if (recoveringRef.current) return;
    recoveringRef.current = true;
    setRecovering(true);
    try {
      stopAuto();
      const next = await rebuildEngine();
      next.onFatalSilence = () => { void recoverSound(); }; // keep auto-heal wired on the new engine
      engineRef.current = next;
      setEngine(next);
      setEngineGen((g) => g + 1);
      attachBackgroundAudio(next); // fresh engine = fresh MediaStream, re-attach
      setCrossfade(0.5);
      setMaster(next.getMaster());
      setResetKey((k) => k + 1); // remount every panel onto the new decks
    } finally {
      recoveringRef.current = false;
      setRecovering(false);
    }
  }, []);

  // --- Save State: persist the whole mix (both decks + all params + crossfader
  // + master) to disk so it can be restored after closing the session.
  const [stateBusy, setStateBusy] = useState<"" | "save" | "load">("");
  const [stateFlash, setStateFlash] = useState("");
  const [savedFlag, setSavedExists] = useState<boolean | null>(null);
  const savedExists = savedFlag ?? (isClient && hasSavedState());
  function flashState(m: string) {
    setStateFlash(m);
    setTimeout(() => setStateFlash((c) => (c === m ? "" : c)), 2200);
  }
  async function saveState() {
    const eng = engineRef.current;
    if (!eng || stateBusy) return;
    setStateBusy("save");
    try {
      await saveEngineState(eng);
      setSavedExists(true);
      flashState("État sauvegardé");
    } catch {
      flashState("Échec sauvegarde");
    } finally {
      setStateBusy("");
    }
  }
  async function restoreState() {
    const eng = engineRef.current;
    if (!eng || stateBusy) return;
    setStateBusy("load");
    try {
      stopAuto();
      const ok = await loadEngineState(eng);
      if (ok) {
        // the saved state doesn't include the per-deck POWER mute (that's
        // DeckPanel-local UI state, not part of the mix) — but resetKey below
        // remounts the panels, which resets their POWER toggle display back to
        // "on" regardless. Without this, a deck muted (volume 0) via POWER
        // before saving/restoring would silently stay muted while its panel
        // looks perfectly normal — audible only as "no sound, nothing wrong
        // on screen".
        eng.deckA.setVolume(1);
        eng.deckB.setVolume(1);
        setCrossfade(eng.getCrossfade());
        setMaster(eng.getMaster());
        setResetKey((k) => k + 1); // remount panels onto the restored decks
        flashState("État restauré");
      } else {
        flashState("Aucun état sauvegardé");
      }
    } catch {
      flashState("Échec restauration");
    } finally {
      setStateBusy("");
    }
  }

  function normalizeLevels() {
    const eng = engineRef.current;
    if (!eng) return;
    // Loudness proxy: average of top-10% waveform peaks (stable across the whole track).
    // Falls back to live level if the buffer isn't decoded yet.
    function loudness(peaks: Float32Array, liveLevel: number): number {
      if (peaks.length === 0) return liveLevel;
      const sorted = Float32Array.from(peaks).sort();
      const topStart = Math.floor(sorted.length * 0.9);
      let sum = 0;
      for (let i = topStart; i < sorted.length; i++) sum += sorted[i];
      return sum / (sorted.length - topStart);
    }
    const lA = loudness(eng.deckA.peaks, eng.deckA.getLevel());
    const lB = loudness(eng.deckB.peaks, eng.deckB.getLevel());
    if (lA < 0.001 || lB < 0.001) return; // at least one deck silent/empty
    const tA = eng.deckA.trimValue;
    const tB = eng.deckB.trimValue;
    // Meet in the middle: both decks get trim so their effective level equals the average
    const target = (lA * tA + lB * tB) / 2;
    const newA = Math.min(4, Math.max(0.05, target / lA));
    const newB = Math.min(4, Math.max(0.05, target / lB));
    eng.deckA.setTrim(newA);
    eng.deckB.setTrim(newB);
    setNormTrimA(newA);
    setNormTrimB(newB);
    setNormFlash(true);
    setTimeout(() => setNormFlash(false), 600);
  }

  function init() {
    if (!engineRef.current) {
      const eng = getEngine();
      eng.onFatalSilence = () => { void recoverSound(); }; // let the engine self-heal silence
      engineRef.current = eng;
      setEngine(eng);
      setEngineGen((g) => g + 1);
      setReady(true);
      // iPhone mode used to auto-close Deck B here to save width — dropped:
      // a deck vanishing right after launch, with no visible cue why, read as
      // broken rather than a space-saving feature. Both decks now start open
      // in every mode; the × close button (added for this) is still there
      // for whoever wants to close one deliberately.
      attachBackgroundAudio(eng);
      startPlayCount(() => [eng.deckA, eng.deckB]);
    }
    engineRef.current.resume();
  }

  useEffect(() => {
    if (!ready) return;

    let raf = 0;
    let lastTick = 0;
    let lastInput = 0;
    let lastPlaying = 0;

    // 60 Hz unnecessary at rest, expensive for re-rendering the entire tree
    const loop = (now: number) => {
      const engine = engineRef.current;
      const isPlaying = !!engine?.deckA.playing || !!engine?.deckB.playing;
      if (isPlaying) lastPlaying = now;
      const isActive = isPlaying || now - lastPlaying < 1500 || now - lastInput < 2000;

      const interval = isActive ? 33 : 250; // at rest the whole tree re-rendered 10 times a second for nothing
      if (now - lastTick >= interval) {
        setTick((t) => (t + 1) % 1_000_000);
        lastTick = now;
        // a tool (MONTÉE & DROP's BASCULE) may move the crossfader: follow the engine
        const xf = engine?.getCrossfade();
        if (xf !== undefined && xf !== crossfadeRef.current) setCrossfade(xf);
      }

      raf = requestAnimationFrame(loop);
    };

    const handleInput = () => {
      lastInput = performance.now();
    };

    window.addEventListener("pointerdown", handleInput, { passive: true });
    window.addEventListener("pointermove", handleInput, { passive: true });
    window.addEventListener("keydown", handleInput, { passive: true });
    window.addEventListener("wheel", handleInput, { passive: true });
    window.addEventListener("touchstart", handleInput, { passive: true });

    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointerdown", handleInput);
      window.removeEventListener("pointermove", handleInput);
      window.removeEventListener("keydown", handleInput);
      window.removeEventListener("wheel", handleInput);
      window.removeEventListener("touchstart", handleInput);
    };
  }, [ready]);

  function toggleYouTube() {
    const next = !showYouTube;
    try {
      localStorage.setItem("djsynth.config.v1", JSON.stringify({ showYouTube: next }));
    } catch {
      /* ignore */
    }
    setShowYouTube(next);
  }

  // clear the converter highlight a moment after a deck pushes a track in
  useEffect(() => {
    if (!convFlash) return;
    const t = setTimeout(() => setConvFlash(0), 1200);
    return () => clearTimeout(t);
  }, [convFlash]);

  // bring the audio back automatically when the tab/window regains focus —
  // the OS often suspends the AudioContext while we're in the background.
  useEffect(() => {
    const wake = () => {
      if (document.visibilityState === "visible") engineRef.current?.resume();
    };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("focus", wake);
    return () => {
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("focus", wake);
    };
  }, []);

  // Screen Wake Lock: stop iOS/Android from auto-locking the screen while the
  // console is running, so playback never gets backgrounded/suspended in the
  // first place. Honest limits: this only prevents the AUTO-lock timeout —
  // it can't stop the user manually pressing the side button, and there is
  // no web API to keep audio running once iOS Safari actually backgrounds a
  // tab (that needs a native app). The wake lock itself is also released by
  // the OS whenever the tab goes hidden, so it's re-requested on return.
  useEffect(() => {
    if (!ready || !("wakeLock" in navigator)) return;
    let sentinel: WakeLockSentinel | null = null;
    let cancelled = false;
    const acquire = async () => {
      try {
        sentinel = await navigator.wakeLock.request("screen");
      } catch {
        /* denied / unsupported in this context — playback still works, screen may just sleep */
      }
    };
    acquire();
    const reacquire = () => {
      if (!cancelled && document.visibilityState === "visible" && !sentinel) acquire();
    };
    document.addEventListener("visibilitychange", reacquire);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", reacquire);
      sentinel?.release().catch(() => {});
    };
  }, [ready]);

  // double-click the "metal" of a zone (deck, FX, synth, pad, boss) to pop it to
  // the centre, magnified; double-click again (or press Esc) to put it back.
  useEffect(() => {
    const clearZoom = () => {
      document.querySelectorAll(".zoom-zone.zoomed").forEach((z) => z.classList.remove("zoomed"));
      document.body.classList.remove("has-zoom");
    };
    const onDbl = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      // ignore double-clicks on controls — only the chassis/metal zooms
      if (t.closest("input, button, select, textarea, a, canvas, .dj-fader, [data-no-zoom]")) return;
      const zone = t.closest<HTMLElement>(".zoom-zone");
      if (!zone) {
        if (document.body.classList.contains("has-zoom")) clearZoom();
        return;
      }
      const already = zone.classList.contains("zoomed");
      clearZoom();
      if (!already) {
        zone.classList.add("zoomed");
        document.body.classList.add("has-zoom");
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        clearZoom();
        setOpenMenu(null);
      }
    };
    const onOutside = (e: PointerEvent) => {
      if (headerMenusRef.current && !headerMenusRef.current.contains(e.target as Node)) {
        setOpenMenu((m) => (m === "config" || m === "modules" ? null : m));
      }
    };
    document.addEventListener("dblclick", onDbl);
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onOutside);
    return () => {
      document.removeEventListener("dblclick", onDbl);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onOutside);
    };
  }, []);

  // Global keyboard shortcuts: ? (help), Alt+1..8 (switch views)
  useEffect(() => {
    if (!ready) return;
    const onKey = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target)) return;
      if (e.key === "?" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setOpenMenu((m) => (m === "help" ? null : "help"));
        return;
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key >= "1" && e.key <= "8") {
        e.preventDefault();
        const idx = Number(e.key) - 1;
        if (idx === 7) goView("atelier", { atelierMode: "ace" });
        else if (VIEWS[idx]) {
          goView(VIEWS[idx][0]);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ready, goView, atelierMode]);

  function startAndGo(next: (typeof VIEWS)[number][0], opts?: { atelierMode?: AtelierMode }) {
    init();
    goView(next, opts);
  }

  const rackNodes: Record<string, ReactNode> = !engine ? {} : {
    stemprep: modules.stemprep && <StemPrepPanel engine={engine} />,
    copilot: modules.copilot && <CopilotPanel key={`copilot-${resetKey}`} engine={engine} />,
    stemswap: modules.stemswap && <StemSwapPanel key={`stemswap-${resetKey}`} engine={engine} />,
    acid: modules.acid && <AcidPanel key={`acid-${resetKey}`} engine={engine} />,
    kicklab: modules.kicklab && <KickLabPanel key={`kicklab-${resetKey}`} engine={engine} />,
    breaks: modules.breaks && <BreaksPanel key={`breaks-${resetKey}`} engine={engine} />,
    nuages: modules.nuages && <NuagesPanel key={`nuages-${resetKey}`} engine={engine} />,
    maker: modules.maker && <MakerPanel key={`maker-${resetKey}`} engine={engine} onLibraryChange={bumpLib} />,
    kontra: modules.kontra && <KontraPanel key={`kontra-${resetKey}`} engine={engine} />,
    billes: modules.billes && <BillesPanel key={`billes-${resetKey}`} engine={engine} />,
    croise: modules.croise && <CroisePanel key={`croise-${resetKey}`} engine={engine} />,
    metal: modules.metal && <MetalPanel key={`metal-${resetKey}`} engine={engine} />,
    dub: modules.dub && <DubPanel key={`dub-${resetKey}`} engine={engine} />,
    gel: modules.gel && <GelPanel key={`gel-${resetKey}`} engine={engine} />,
    vj: modules.vj && <VjPanel key={`vj-${engineGen}`} engine={engine} />,
    phone: modules.phone && <PhonePanel key={`phone-${resetKey}`} engine={engine} />,
    scratch: modules.scratch && <ScratchPanel key={`scratch-${resetKey}`} engine={engine} />,
    djmidi: modules.djmidi && <DjMidiPanel key={`djmidi-${resetKey}`} engine={engine} />,
    studio: modules.studio && <StudioPanel key={`studio-${resetKey}`} engine={engine} />,
    samplepad: modules.samplepad && <StemSamplePadPanel key={`samplepad-${resetKey}`} engine={engine} />,
    drumlab: modules.drumlab && <DrumLabPanel key={`drumlab-${resetKey}`} engine={engine} />,
    voicechop: modules.voicechop && <VoiceChopPanel key={`voicechop-${resetKey}`} engine={engine} />,
    session: modules.session && <AcoustiquePanel key={`session-${resetKey}`} engine={engine} />,
    serenite: modules.serenite && <SerenitePanel key={`serenite-${resetKey}`} engine={engine} />,
    tenebres: modules.tenebres && <TenebresPanel key={`tenebres-${resetKey}`} engine={engine} />,
    solos: modules.solos && <SoloPanel key={`solos-${resetKey}`} engine={engine} />,
    mashup: modules.mashup && <MashupPanel key={`mashup-${resetKey}`} engine={engine} />,
    remix: modules.remix && <RemixPanel key={`remix-${resetKey}`} engine={engine} />,
    microstems: modules.microstems && <MicroStemsPanel key={`microstems-${resetKey}`} engine={engine} />,
    launcher: modules.launcher && <LauncherPanel key={`launcher-${resetKey}`} engine={engine} />,
    bassslice: modules.bassslice && <StemSlicePanel key={`bassslice-${resetKey}`} engine={engine} role="bass" />,
    otherslice: modules.otherslice && <StemSlicePanel key={`otherslice-${resetKey}`} engine={engine} role="other" />,
    guitarslice: modules.guitarslice && <StemSlicePanel key={`guitarslice-${resetKey}`} engine={engine} role="guitar" />,
    pianoslice: modules.pianoslice && <StemSlicePanel key={`pianoslice-${resetKey}`} engine={engine} role="piano" />,
    jambass: modules.jambass && <BassLabPanel engine={engine} />,
    jamvox: modules.jamvox && <VoxFxPanel engine={engine} />,
    vocoder: modules.vocoder && <VocoderPanel key={`vocoder-${resetKey}`} engine={engine} />,
    jamsynth: modules.jamsynth && <HarmoSynthPanel engine={engine} />,
    jambeat: modules.jambeat && <BeatLabPanel engine={engine} />,
    rhythm: modules.rhythm && <RhythmLinks engine={engine} />,
    djkbd: modules.djkbd && <DJKeyboard engine={engine} />,
    dance: modules.dance && <DancePanel engine={engine} />,
    supersampler: modules.supersampler && <SuperSampler engine={engine} onLibraryChange={bumpLib} />,
    drums: modules.drums && <DrumMachinePanel engine={engine} />,
    djsynth: modules.djsynth && <DjSynthPanel engine={engine} />,
    slicer: modules.slicer && <SlicerPanel engine={engine} />,
    harmony: modules.harmony && <HarmonyPanel engine={engine} />,
    synth: modules.synth && <SynthPanel key={`synth-${resetKey}`} engine={engine} />,
    sampler: modules.sampler && <SamplerPanel engine={engine} />,
    soundfx: modules.soundfx && <SoundFxPanel engine={engine} />,
    dx7: modules.dx7 && <Dx7LabPanel key={`dx7-${resetKey}`} engine={engine} />,
    solar42: modules.solar42 && <SolarLabPanel key={`solar42-${resetKey}`} engine={engine} />,
    vstserum: modules.vstserum && <SerumVstPanel key={`vstserum-${resetKey}`} engine={engine} />,
    vstjuno: modules.vstjuno && <JunoVstPanel key={`vstjuno-${resetKey}`} engine={engine} />,
    vstmoog: modules.vstmoog && <MoogVstPanel key={`vstmoog-${resetKey}`} engine={engine} />,
    vstalchemy: modules.vstalchemy && <AlchemyVstPanel key={`vstalchemy-${resetKey}`} engine={engine} />,
    vsttb303: modules.vsttb303 && <Tb303VstPanel key={`vsttb303-${resetKey}`} engine={engine} />,
    vstfm8: modules.vstfm8 && <Fm8VstPanel key={`vstfm8-${resetKey}`} engine={engine} />,
    vstorgan: modules.vstorgan && <OrganVstPanel key={`vstorgan-${resetKey}`} engine={engine} />,
    vstpluck: modules.vstpluck && <PluckVstPanel key={`vstpluck-${resetKey}`} engine={engine} />,
    vstprophet: modules.vstprophet && <ProphetVstPanel key={`vstprophet-${resetKey}`} engine={engine} />,
    vstobxa: modules.vstobxa && <ObxaVstPanel key={`vstobxa-${resetKey}`} engine={engine} />,
    vstcs80: modules.vstcs80 && <Cs80VstPanel key={`vstcs80-${resetKey}`} engine={engine} />,
    vstsolina: modules.vstsolina && <SolinaVstPanel key={`vstsolina-${resetKey}`} engine={engine} />,
    vstarp: modules.vstarp && <Arp2600VstPanel key={`vstarp-${resetKey}`} engine={engine} />,
    vstpiano: modules.vstpiano && <Stage73VstPanel key={`vstpiano-${resetKey}`} engine={engine} />,
    vstms20: modules.vstms20 && <Ms20VstPanel key={`vstms20-${resetKey}`} engine={engine} />,
    vstbuchla: modules.vstbuchla && <BuchlaVstPanel key={`vstbuchla-${resetKey}`} engine={engine} />,
    vstjup8: modules.vstjup8 && <Jupiter8VstPanel key={`vstjup8-${resetKey}`} engine={engine} />,
    vstsync: modules.vstsync && <SynclavierVstPanel key={`vstsync-${resetKey}`} engine={engine} />,
    vstemu: modules.vstemu && <EmulatorVstPanel key={`vstemu-${resetKey}`} engine={engine} />,
    vstmello: modules.vstmello && <MellotronVstPanel key={`vstmello-${resetKey}`} engine={engine} />,
    vstpigments: modules.vstpigments && <PigmentsVstPanel key={`vstpigments-${resetKey}`} engine={engine} />,
    vstwave: modules.vstwave && <WavestationVstPanel key={`vstwave-${resetKey}`} engine={engine} />,
    vstppg: modules.vstppg && <PpgWaveVstPanel key={`vstppg-${resetKey}`} engine={engine} />,
    vstbasildon: modules.vstbasildon && <BasildonVstPanel key={`vstbasildon-${resetKey}`} engine={engine} />,
    vsthansa: modules.vsthansa && <HansaVstPanel key={`vsthansa-${resetKey}`} engine={engine} />,
    vstviolator: modules.vstviolator && <ViolatorVstPanel key={`vstviolator-${resetKey}`} engine={engine} />,
    vstdrum: modules.vstdrum && <DrumVstPanel key={`vstdrum-${resetKey}`} engine={engine} />,
    voicelab: modules.voicelab && <VoiceLabPanel key={`voicelab-${resetKey}`} engine={engine} />,
  };
  return (
    <main className="hw-body min-h-screen p-4 text-neutral-100">
      {/* silent mirror of the master mix — keeps iOS Safari from suspending
          playback in the background, see attachBackgroundAudio() above */}
      <audio ref={bgAudioRef} playsInline muted className="hidden" />
      {splash && <Splash onDone={dismissSplash} />}
      <header className="hw-panel mb-4 flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-black tracking-tight">
            DJ-AVA
            <span className="ml-2 hw-cap">
              Pro Console
            </span>
          </h1>
          {ready && (
            <div className="flex items-center gap-1.5 text-[11px] font-bold">
              <i aria-hidden className="hw-lamp" data-on style={{ ["--led" as string]: "var(--sk-ok)" }} />
              Live
            </div>
          )}
        </div>

        {ready && (
          <nav className="flex max-w-full gap-1 overflow-x-auto p-0.5" aria-label="Pages">
            {VIEWS.map(([id, name, Icon, title], idx) => {
              const activePage = view === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-current={activePage ? "page" : undefined}
                  className={`hw-btn inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap px-3 ${activePage ? "hw-btn-on" : ""}`}
                  title={`${title} (Alt+${idx + 1})`}
                  onClick={() => goView(id)}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{name}</span>
                </button>
              );
            })}
          </nav>
        )}

        <div ref={headerMenusRef} className="flex flex-wrap items-center gap-1.5">
          {ready && engine && (
            <DeckTimers deckA={engine.deckA} deckB={engine.deckB} colorA="#38bdf8" colorB="#f59e0b" />
          )}

          {(view === "console" || view === "platine") && <DjLiveControl />}
          <RecoveryNotice />

          {ready && engine && (view === "console" || view === "platine") && <MasterRecorder engine={engine} />}

          {ready && (view === "console" || view === "platine") && (
            <HoldButton
              onConfirm={panic}
              holdMs={700}
              className="hw-panic inline-flex items-center gap-1"
              label={<><IconAlertTriangle className="w-3.5 h-3.5" /><span>PANIC</span></>}
              title="Tout remettre à zéro : maintiens 0,7 s (garde les morceaux chargés)"
            />
          )}

          {ready && view === "console" && (
            <button
              onClick={toggleSidebarLibrary}
              className={`hw-btn inline-flex items-center gap-1.5 px-2.5 ${sidebarLibrary ? "hw-btn-on" : ""}`}
              title="Afficher / masquer la bibliothèque à gauche de la console"
            >
              <IconSidebar className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Bibliothèque</span>
            </button>
          )}

          {ready && view !== "radio" && (
            <button onClick={() => setOneClick(true)} className="hw-btn hw-btn-on inline-flex items-center gap-1.5 px-2.5" title="One click : choisir une ambiance et lancer un set entier">
              <IconPlay className="w-3.5 h-3.5" />
              <span>One click</span>
            </button>
          )}
          {ready && view !== "platine" && (
            <button
              onClick={() => setShowLibrary(true)}
              className="hw-btn inline-flex items-center gap-1.5 px-2.5"
              title="Ouvrir la recherche et bibliothèque en fenêtre rapide"
            >
              <IconMusic className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Bibliothèque</span>
            </button>
          )}

          {ready && view === "console" && (
            <div className="relative">
              <button
                onClick={() => setOpenMenu((m) => (m === "modules" ? null : "modules"))}
                aria-expanded={openMenu === "modules"}
                className={`hw-btn inline-flex items-center gap-1.5 px-2.5 ${openMenu === "modules" ? "hw-btn-on" : ""}`}
                title="Choisir les modules : par usage, favoris, dispositions toutes prêtes"
              >
                <IconLayers className="w-3.5 h-3.5" />
                <span>Modules</span>
              </button>
              {openMenu === "modules" && (
                <ModulePicker layout={layout} onClose={() => setOpenMenu(null)} />
              )}
            </div>
          )}

          {ready && (
            <div className="relative">
              <button
                onClick={() => setOpenMenu((m) => (m === "config" ? null : "config"))}
                aria-expanded={openMenu === "config"}
                className={`hw-btn inline-flex items-center gap-1.5 px-2.5 ${openMenu === "config" ? "hw-btn-on" : ""}`}
                title="Configuration, apparence, sauvegarde du mix et réinitialisation audio"
              >
                <IconSettings className="w-3.5 h-3.5" />
                <span>Config</span>
              </button>
              {openMenu === "config" && (
                <div className="hw-panel absolute right-0 top-full z-50 mt-2 flex w-72 flex-col gap-3 p-3 text-sm shadow-2xl">
                  <div className="flex items-center justify-between gap-2">
                    <span className="hw-cap">Console &amp; Système</span>
                    <LcdClock />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span className="hw-cap">Apparence</span>
                    <div className="flex gap-1" role="group" aria-label="Apparence">
                      {(
                        [
                          ["carbon", "Carbone"],
                          ["vinyl", "Vinyle"],
                          ["neon", "Néon"],
                        ] as const
                      ).map(([key, label]) => (
                        <button
                          key={key}
                          onClick={() => chooseSkin(key)}
                          aria-pressed={skin === key}
                          className={`hw-btn flex-1 px-2 text-xs ${skin === key ? "hw-btn-on" : ""}`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5 border-t border-white/10 pt-2">
                    <div className="flex items-center justify-between">
                      <span className="hw-cap">Session mix</span>
                      {stateFlash && <span className="text-[10px] font-bold text-led">{stateFlash}</span>}
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        onClick={saveState}
                        disabled={!!stateBusy}
                        className="hw-btn inline-flex flex-1 items-center justify-center gap-1 px-2 text-xs"
                        title="Sauvegarder l'état complet du mix"
                      >
                        <IconSave className="w-3.5 h-3.5" />
                        <span>{stateBusy === "save" ? "Save…" : "Sauver"}</span>
                      </button>
                      {savedExists && (
                        <button
                          onClick={restoreState}
                          disabled={!!stateBusy}
                          className="hw-btn inline-flex flex-1 items-center justify-center gap-1 px-2 text-xs"
                          title="Restaurer le dernier état sauvegardé"
                        >
                          <IconDownload className="w-3.5 h-3.5" />
                          <span>{stateBusy === "load" ? "Charger…" : "Charger"}</span>
                        </button>
                      )}
                    </div>
                    <button
                      onClick={recoverSound}
                      disabled={recovering}
                      className="hw-btn inline-flex items-center justify-center gap-1.5 px-2.5 text-xs"
                      title="Le son a coupé ? Recrée le moteur audio en gardant tes morceaux"
                    >
                      <IconRefresh className={`w-3.5 h-3.5 ${recovering ? "animate-spin" : ""}`} />
                      <span>{recovering ? "Relance audio…" : "Réinitialiser le moteur audio"}</span>
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-2">
                    <span className="text-xs text-neutral-300">Mémoire</span>
                    <MemoryGauge />
                  </div>

                  <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-white/10 pt-2">
                    <span className="text-xs text-neutral-200">
                      Outil Vidéo YouTube
                    </span>
                    <button
                      onClick={toggleYouTube}
                      className={`hw-btn px-2 text-xs ${showYouTube ? "hw-btn-on" : ""}`}
                      style={{ ["--led" as string]: "var(--sk-bad)" }}
                    >
                      {showYouTube ? "On" : "Off"}
                    </button>
                  </label>
                  <SettingsBackup />
                </div>
              )}
            </div>
          )}

          {ready && (
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === "help" ? null : "help"))}
              aria-pressed={openMenu === "help"}
              aria-label="Raccourcis clavier"
              title="Raccourcis clavier (?)"
              className={`hw-btn px-2.5 font-mono text-xs font-bold ${openMenu === "help" ? "hw-btn-on" : ""}`}
            >
              ?
            </button>
          )}

          {!ready && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex overflow-hidden rounded-lg ring-1 ring-white/10">
                <button
                  onClick={() => chooseDeviceMode("desktop")}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold ${deviceMode === "desktop" ? "hw-btn-on" : "text-neutral-400"}`}
                  title="Console complète, les deux decks côte à côte"
                >
                  <IconMonitor className="w-3.5 h-3.5" />
                  <span>PC / iPad</span>
                </button>
                <button
                  onClick={() => chooseDeviceMode("iphone")}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold ${deviceMode === "iphone" ? "hw-btn-on" : "text-neutral-400"}`}
                  title="Interface compacte adaptée aux écrans mobiles"
                >
                  <IconSmartphone className="w-3.5 h-3.5" />
                  <span>Mobile</span>
                </button>
              </div>
              <button
                onClick={init}
                className="hw-btn hw-btn-on inline-flex items-center gap-1.5 px-4"
              >
                <IconPower className="w-4 h-4" />
                <span>Démarrer l&apos;audio</span>
              </button>
            </div>
          )}
        </div>
      </header>

      <ShortcutHelp
        open={openMenu === "help"}
        activeSection={
          view === "atelier" && atelierMode === "ace"
            ? "studio"
            : view === "radio"
              ? "radio"
              : view === "playlist"
                ? "sets"
                : "global"
        }
        onClose={() => setOpenMenu(null)}
      />

      {ready && engine && (view === "console" || view === "platine") && <><NextUpBar />{view === "console" && <DeckMaps engine={engine} />}</>}

      {ready && engine && oneClick && (
        <dialog ref={(d) => { if (d && !d.open) d.showModal(); }} className="oc-pop" aria-label="One click" onClose={() => setOneClick(false)} onClick={(e) => { if (e.target === e.currentTarget) setOneClick(false); }}>
          <form method="dialog"><button className="hw-btn px-3">Fermer</button></form>
          <OneClick onOpenSets={() => { setOneClick(false); setView("playlist"); }} />
        </dialog>
      )}
      {ready && engine && showLibrary && view !== "platine" && (
        <LibraryPanel
          engine={engine}
          onClose={() => setShowLibrary(false)}
          onLoaded={() => setTick((t) => t + 1)}
        />
      )}

      {!ready ? (
        <div className="flex min-h-[65vh] items-center justify-center p-4">
          <div className="hw-panel flex w-full max-w-xl flex-col items-center gap-5 p-6 text-center sm:p-8">
            <div className="flex flex-col items-center gap-1.5">
              <span className="hw-cap">DJ-AVA · Studio &amp; Console</span>
              <h2 className="text-2xl font-black tracking-tight text-white">Prêt à mixer ou créer</h2>
              <p className="text-xs text-neutral-400">
                Un clic active le moteur audio et ouvre directement l&apos;espace de ton choix.
              </p>
            </div>

            <button
              type="button"
              onClick={init}
              autoFocus
              className="hw-go inline-flex min-h-12 items-center gap-2 px-7 text-sm font-black"
            >
              <IconPower className="h-4 w-4" />
              <span>Démarrer DJ-AVA</span>
            </button>

            <div className="grid w-full grid-cols-2 gap-2.5 sm:grid-cols-4">
              <button
                type="button"
                onClick={() => startAndGo("console")}
                className="hw-btn flex flex-col items-center gap-1.5 py-3 text-xs font-bold"
              >
                <IconMixer className="h-5 w-5 text-led" />
                <span>Console DJ</span>
              </button>
              <button
                type="button"
                onClick={() => startAndGo("radio")}
                className="hw-btn flex flex-col items-center gap-1.5 py-3 text-xs font-bold"
              >
                <IconRadio className="h-5 w-5 text-led" />
                <span>Radio-AVA</span>
              </button>
              <button
                type="button"
                onClick={() => startAndGo("playlist")}
                className="hw-btn flex flex-col items-center gap-1.5 py-3 text-xs font-bold"
              >
                <IconPlaylist className="h-5 w-5 text-led" />
                <span>Sets DJ</span>
              </button>
              <button
                type="button"
                onClick={() => startAndGo("atelier", { atelierMode: "ace" })}
                className="hw-btn flex flex-col items-center gap-1.5 py-3 text-xs font-bold"
              >
                <IconWaveform className="h-5 w-5 text-led" />
                <span>AVA Studio</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        engine && (<>{explorerSeen && (<div hidden={view !== "explorer"}><ExploreView key={engineGen} engine={engine} active={view === "explorer"} asked={exploreAsk} onLibrary={bumpLib} onOpenSet={(id) => launchSet("open", id)} /></div>)}{atelierSeen && (<div hidden={view !== "atelier"}><AtelierView onLibrary={bumpLib} key={engineGen} engine={engine} active={view === "atelier"} modeSignal={atelierModeSignal} onModeChange={setAtelierMode} /></div>)}<div hidden={view !== "playlist"}><MediaLibrary key={engineGen} engine={engine} onLoaded={bumpTick} stemRefresh={stemRefresh} libRefresh={libRefresh} launchTick={launchTick} splitLayout /></div>{view === "platine" ? (
          <PlatineView engine={engine} />
        ) : view === "radio" ? (
          <RadioView onLaunchSet={launchSet} onOpenSets={() => setView("playlist")} />
        ) : view === "atelier" || view === "explorer" ? null : view === "preparation" ? (
          <PrepView onLaunchSet={launchSet} />
        ) : view === "playlist" ? null : (
          <div className="flex flex-col lg:flex-row items-start gap-4">
            {/* Left Sidebar Library Dock (Option 3) */}
            {sidebarLibrary && (
              <aside className="w-full lg:w-80 xl:w-96 shrink-0 flex flex-col gap-2">
                <div className="hw-plate flex items-center justify-between px-3 py-1">
                  <span className="text-[14px] font-bold">Bibliothèque à gauche</span>
                  <button
                    onClick={toggleSidebarLibrary}
                    className="hw-flat"
                    title="Replier la bibliothèque gauche"
                  >
                    <IconChevronLeft className="w-4 h-4" />
                  </button>
                </div>
                <div className="max-h-[calc(100vh-140px)] overflow-y-auto">
                  <MediaLibrary
                    engine={engine}
                    onLoaded={bumpTick}
                    stemRefresh={stemRefresh}
                    libRefresh={libRefresh}
                    defaultExpanded={true}
                  />
                </div>
              </aside>
            )}

            {!sidebarLibrary && (
              <div className="hidden lg:flex flex-col shrink-0">
                <button
                  onClick={toggleSidebarLibrary}
                  className="hw-btn flex flex-col items-center gap-2 px-1.5 py-2"
                  title="Déplier la bibliothèque sur la gauche"
                >
                  <IconChevronRight className="w-4 h-4" />
                  <span className="[writing-mode:vertical-lr]">Bibliothèque</span>
                </button>
              </div>
            )}

            {/* Right main area: Decks & Mixer */}
            <div
              className={`flex-1 min-w-0 w-full grid grid-cols-1 gap-4 ${
                deckClosed.A ? "lg:grid-cols-[auto_1fr]" : deckClosed.B ? "lg:grid-cols-[1fr_auto]" : "lg:grid-cols-[1fr_auto_1fr]"
              }`}
            >
            {/* everything above the rack wears its skin too, when asked; the rack itself is dressed module by module */}
            <div className="contents" data-rs={rack.rack.skinDecks ? skinOf(rack.rack, "") : undefined}>
              {/* Edjay-style master screen: both tracks' spectra blended live */}
            <div
              className={`zoom-zone hw-panel flex items-stretch gap-3 p-3 ${
                deckClosed.A || deckClosed.B ? "lg:col-span-2" : "lg:col-span-3"
              }`}
            >
              <div className="min-w-0 flex-1">
                <MixScope
                  deckA={engine.deckA}
                  deckB={engine.deckB}
                  colorA="#38bdf8"
                  colorB="#f59e0b"
                  crossfade={crossfade}
                  onCrossfade={(v) => {
                    stopAuto();
                    setCrossfade(v);
                    engine.setCrossfade(v);
                  }}
                />
              </div>
              <CpuMeter engine={engine} />
            </div>

            {!deckClosed.A && (
            <DeckPanel
              key={`A-${resetKey}`}
              engine={engine}
              deck={engine.deckA}
              side="A"
              color="#38bdf8"
              tick={tick}
              onClose={() => toggleDeckClosed("A")}
              onLoaded={() => setTick((t) => t + 1)}
              onSync={() => engine.sync("A")}
              onSendToConverter={sendToConverter}
              otherBpm={() => engine.deckB.effectiveBPM}
              onStems={bumpStems}
              onLibraryChange={bumpLib}
              forceTrim={normTrimA}
              activeModules={{
                eq: modules.eq,
                fxpad: modules.fxpad,
                loudness: modules.loudness,
                surround: modules.surround,
                exciter: modules.exciter,
                transient: modules.transient,
                multiband: modules.multiband,
                comp: modules.comp,
                drive: modules.drive,
                wavefold: modules.wavefold,
                crush: modules.crush,
                ringmod: modules.ringmod,
                voyelle: modules.voyelle,
                isolator: modules.isolator,
                autowah: modules.autowah,
                resonator: modules.resonator,
                gate: modules.gate,
                glitch: modules.glitch,
                shimmer: modules.shimmer,
                delay: modules.delay,
                reverb: modules.reverb,
                autotune: modules.autotune }}
            />
            )}

            <div className="hw-panel flex flex-col items-center gap-3 self-start p-4 lg:w-52">
              <span className="hw-cap">
                Mixer
              </span>
              {/* reopen a fully-closed deck — always at least one stays visible */}
              {(deckClosed.A || deckClosed.B) && (
                <div className="flex w-full gap-1.5">
                  {deckClosed.A && (
                    <button
                      onClick={() => toggleDeckClosed("A")}
                      className="hw-btn flex-1 px-2"
                      title="Rouvrir le Deck A"
                    >
                      + Deck A
                    </button>
                  )}
                  {deckClosed.B && (
                    <button
                      onClick={() => toggleDeckClosed("B")}
                      className="hw-btn flex-1 px-2"
                      title="Rouvrir le Deck B"
                    >
                      + Deck B
                    </button>
                  )}
                </div>
              )}
              <div className="hw-recess flex w-full flex-col items-center gap-2 px-4 py-3">
                <span className="hw-cap">Master</span>
                <Fader
                  value={master}
                  min={0}
                  max={1}
                  onChange={(v) => {
                    setMaster(v);
                    engine.setMaster(v);
                  }}
                  label="Volume général"
                  className="fd-alu w-32"
                />
              </div>

              {/* club mixer: headphones (CUE), crossfader curve, microphone, set history */}
              <ConsolePanel engine={engine} />

              {/* The DJ-SYNTH sign: lit when the intelligent DJ is on */}
              <DjSynthLogo />

              {/* Normalize: match the gain of both decks */}
              <button
                onClick={normalizeLevels}
                className={`hw-btn w-full px-3 ${normFlash ? "hw-btn-on" : ""}`}
                title="Égalise automatiquement le volume des deux decks (ajuste le Gain)"
              >
                Égaliser les niveaux
              </button>

              <div className="flex w-full flex-col items-center gap-2">
                <span className="hw-cap">
                  Crossfader
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={crossfade}
                  onChange={(e) => {
                    stopAuto();
                    const v = parseFloat(e.target.value);
                    setCrossfade(v);
                    engine.setCrossfade(v);
                  }}
                  aria-label="Crossfader" className="dj-fader fd-cross w-full"
                />
                <div className="flex w-full justify-between text-xs font-black">
                  <span className="text-[#38bdf8]">A</span>
                  <span className="text-[#f59e0b]">B</span>
                </div>

                {/* automatic progressive crossfade */}
                <div className="mt-1 flex w-full items-stretch gap-1.5">
                  <button
                    onClick={toggleAutoArm}
                    onDoubleClick={forceAutoSwitch}
                    aria-pressed={autoArmed}
                    className={`hw-btn flex-1 whitespace-nowrap px-1 ${autoArmed ? "hw-btn-on" : ""}`}
                    title={`Bascule automatiquement vers l'autre platine ${autoDur}s avant la fin du morceau en cours — double-clic pour forcer maintenant`}
                  >
                    {autoRunning ? "Transition…" : "Auto-fade"}
                  </button>
                  <button
                    onClick={() => setAutoFadeSync((s) => !s)}
                    aria-pressed={autoFadeSync}
                    className={`hw-btn px-2 ${autoFadeSync ? "hw-btn-on" : ""}`}
                    title="Aligner aussi le tempo : la platine entrante glisse progressivement sur le BPM de l'autre pendant le fondu"
                  >
                    SYNC
                  </button>
                  <button
                    onClick={() => setAutoDur((d) => (d >= 16 ? 4 : d * 2))}
                    className="hw-btn px-2 font-mono"
                    title="Déclenche le fondu N secondes avant la fin du morceau (aussi la durée du fondu)"
                  >
                    {autoDur}s
                  </button>
                </div>
              </div>

              {/* vertical BOSS master-FX / metering unit tucked under the mixer */}
              {modules.boss && <BossFxPanel engine={engine} tick={tick} />}

              {/* YouTube → MP3 converter, placed right under the effects unit */}
              <Mp3Converter link={convLink} onLinkChange={setConvLink} flash={convFlash} />

              {/* Stems → MIDI: separate + transcribe a track to one multi-track MIDI */}
              <StemsMidiConverter />
            </div>

            {!deckClosed.B && (
            <DeckPanel
              key={`B-${resetKey}`}
              engine={engine}
              deck={engine.deckB}
              side="B"
              color="#f59e0b"
              tick={tick}
              onClose={() => toggleDeckClosed("B")}
              onLoaded={() => setTick((t) => t + 1)}
              onSync={() => engine.sync("B")}
              onSendToConverter={sendToConverter}
              otherBpm={() => engine.deckA.effectiveBPM}
              onStems={bumpStems}
              onLibraryChange={bumpLib}
              forceTrim={normTrimB}
              activeModules={{
                eq: modules.eq,
                fxpad: modules.fxpad,
                loudness: modules.loudness,
                surround: modules.surround,
                exciter: modules.exciter,
                transient: modules.transient,
                multiband: modules.multiband,
                comp: modules.comp,
                drive: modules.drive,
                wavefold: modules.wavefold,
                crush: modules.crush,
                ringmod: modules.ringmod,
                voyelle: modules.voyelle,
                isolator: modules.isolator,
                autowah: modules.autowah,
                resonator: modules.resonator,
                gate: modules.gate,
                glitch: modules.glitch,
                shimmer: modules.shimmer,
                delay: modules.delay,
                reverb: modules.reverb,
                autotune: modules.autotune }}
            />
            )}

            {/* Media Database / Crates: shown directly under the decks only when the left sidebar is collapsed (avoids duplicate mount) */}
            {!sidebarLibrary && (
              <div className={deckClosed.A || deckClosed.B ? "lg:col-span-2" : "lg:col-span-3"}>
                <MediaLibrary
                  engine={engine}
                  onLoaded={bumpTick}
                  stemRefresh={stemRefresh}
                  libRefresh={libRefresh}
                />
              </div>
            )}

            </div>

            {/* the module rack: a bar that follows the page, then the open modules in the user's order */}
            <div className={`hw-rack flex flex-col gap-4 ${deckClosed.A || deckClosed.B ? "lg:col-span-2" : "lg:col-span-3"}`}>
              <ModuleRack nodes={rackNodes} control={rack} onClose={layout.toggle} onAdd={() => setOpenMenu("modules")} top={(seen) => {
                const jam = ["jambass", "jamvox", "jamsynth", "jambeat"], keys = ["drumlab", "voicechop", "bassslice", "otherslice"], on = (k: string) => modules[k];
                return jam.some(on) ? <div hidden={!jam.some((k) => seen.includes(k))}><JamMacroBar engine={engine} /></div> : keys.some(on) && <JamKeysHost engine={engine} />;
              }} />
              <RhythmRunner engine={engine} />
            </div>

            {/* optional video tool — toggled in Config */}
            {showYouTube && (
              <div className={deckClosed.A || deckClosed.B ? "lg:col-span-2" : "lg:col-span-3"}>
                <YouTubeDeck />
              </div>
            )}
            </div>
          </div>
        )}</>)
      )}

    </main>
  );
}
