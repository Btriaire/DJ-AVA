"use client";
import { Glyph } from "./Icons";
import { soloVolumes } from "@/lib/stemSolo";
import { askText } from "@/lib/ask";
import { Fragment, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useIsClient } from "@/lib/useIsClient";
import { Deck } from "@/lib/audio/Deck";
import { JogDisc } from "./Turntable";
import { automationFor } from "@/lib/audio/deckAutomation";
import { VENUES, VENUE_IDS, type CrowdOpts, type VenueId } from "@/lib/audio/virtualCrowd";
import { HwKnob as Knob } from "./hw/HwKnob";
import { Fader } from "./Fader";
import { StemFxPanel } from "./StemFxPanel";
import { StemLoopPanel } from "./StemLoopPanel";
import { StemLanes } from "./StemLanes";
import { StemLiveMeter } from "./StemLiveMeter";
import { Waveform } from "./Waveform";
import { FxSection } from "./FxSection";
import dynamic from "next/dynamic";
import { vstFxRackOf, type Lane } from "@/lib/audio/vstFxRack";
import { DeckTransport } from "./DeckTransport";
import { deckStep } from "@/lib/deckStep";
import { DeckHotCues } from "./DeckHotCues";
import { DeckStage } from "./DeckStage";
import { DeckLoopPads } from "./DeckLoopPads";
import { HoldButton } from "./HoldButton";
import { saveFileToLibrary, enqueuePrep, getPrepState, subscribePrep } from "@/lib/stemPrep";
import { cropWav } from "@/lib/audio/wavEncode";
import { Spectrum } from "./Spectrum";
import { RackPanel } from "./RackPanel";
import { EqRackStrip } from "./EqRackStrip";
import { otherDeckOf } from "@/lib/audio/eqLab";

import { loadLibrary, saveLibrary, idbPutBlob, idbGetBlob, uid, LibTrack } from "@/lib/library";
import { encodeWav, type DJEngine } from "@/lib/audio/engine";

interface Props {
  engine: DJEngine;
  deck: Deck;
  side: "A" | "B";
  color: string;
  tick: number; // forces re-render from the rAF loop
  onLoaded: () => void;
  onSync: () => void;
  onSendToConverter: (link: string) => void; // push the deck's YT source to the MP3 converter
  otherBpm: () => number; // live effective BPM of the opposite deck (for auto-sync)
  onStems?: () => void; // fired when stems become available (refreshes the library badge)
  onLibraryChange?: () => void; // fired after the deck writes to the library (save to playlist)
  onClose?: () => void; // fully remove this deck's panel from the layout (parent handles reopening)
  forceTrim?: number; // externally imposed trim (normalize button); updates knob display
  activeModules?: {
    eq?: boolean;
    fxpad?: boolean;
    loudness?: boolean;
    surround?: boolean;
    exciter?: boolean;
    transient?: boolean;
    multiband?: boolean;
    comp?: boolean;
    drive?: boolean;
    wavefold?: boolean;
    crush?: boolean;
    robot?: boolean;
    ringmod?: boolean;
    voyelle?: boolean;
    isolator?: boolean;
    autowah?: boolean;
    resonator?: boolean;
    gate?: boolean;
    glitch?: boolean;
    shimmer?: boolean;
    delay?: boolean;
    reverb?: boolean;
    limiter?: boolean;
    autotune?: boolean;
  };
}

function fmtTime(s: number) {
  if (!isFinite(s)) return "0:00";
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, "0")}`;
}

// short label + French title per Demucs stem name (4- and 6-stem models)
export const STEM_INFO: Record<string, { label: string; title: string }> = {
  drums: { label: "Batterie", title: "Batterie" },
  bass: { label: "Basse", title: "Basse" },
  other: { label: "Autres", title: "Autres instruments" },
  vocals: { label: "Voix", title: "Voix" },
  guitar: { label: "Guitare", title: "Guitare" },
  piano: { label: "Piano", title: "Piano" },
};
// the three analysis qualities offered in the deck
const STEM_MODELS: { id: "htdemucs" | "htdemucs_ft" | "htdemucs_6s" | "fission"; label: string; title: string }[] = [
  { id: "htdemucs", label: "STD", title: "Standard — 4 pistes, rapide" },
  { id: "htdemucs_ft", label: "Fin", title: "Fine-tuned — 4 pistes, ~4× plus lent, plus net" },
  { id: "fission", label: "Fission", title: "Stem Fission de Meta — 4 pistes, à peu près la durée du morceau" },
  { id: "htdemucs_6s", label: "6 pistes", title: "6 pistes — ajoute guitare + piano" },
];
// names shown on the faders before the stems are actually separated, per model
const STEM_PREVIEW: Record<string, string[]> = {
  htdemucs: ["drums", "bass", "other", "vocals"],
  htdemucs_ft: ["drums", "bass", "other", "vocals"],
  fission: ["drums", "bass", "other", "vocals"],
  htdemucs_6s: ["drums", "bass", "other", "vocals", "guitar", "piano"],
};

// ---- global STEM templates (numbered 1-5): per-stem volumes + loops + FOULE + makeup,
// reusable across any track. Applied by index up to the current model's stem
// count, so a 4-stem template still works on a 6-stem split (extra stems left).
const STEM_LS_KEY = "djsynth.stemtemplates.v1";
type StemTpl = {
  name?: string;
  vol: number[];
  crowd: number;
  audience?: number;
  audienceOpts?: CrowdOpts;
  makeup: boolean;
  loops?: ({ active: boolean; beats: number | null; start: number; end: number; smoothMs: number; rollAt: number | null } | null)[];
};
const STEM_SLOTS = 5;
function loadStemTpls(): (StemTpl | null)[] {
  const empty: (StemTpl | null)[] = Array(STEM_SLOTS).fill(null);
  if (typeof window === "undefined") return empty;
  try {
    const arr = JSON.parse(localStorage.getItem(STEM_LS_KEY) || "[]");
    if (Array.isArray(arr)) for (let i = 0; i < STEM_SLOTS; i++) empty[i] = arr[i] ?? null;
  } catch {
    /* corrupt — keep empties */
  }
  return empty;
}
function saveStemTpls(arr: (StemTpl | null)[]) {
  try {
    localStorage.setItem(STEM_LS_KEY, JSON.stringify(arr));
  } catch {
    /* quota / private mode — ignore */
  }
}

// Mini LED "equalizer" voyant for a stem: a vertical stack of segments lighting
// from the bottom up with the stem's live level. Top segment red, next two
// amber, the rest the deck colour — a classic VU look. Purely presentational;
// the parent re-renders each animation frame (via `tick`) so it animates.

const DeckFx = dynamic(() => import("./jam/DeckFx").then((m) => m.DeckFx), { ssr: false });

export function DeckPanel({ engine, deck, side, color, tick, onLoaded, onSync, onSendToConverter, otherBpm, onStems, onLibraryChange, onClose, forceTrim, activeModules }: Props) {
  void tick;
  const fileRef = useRef<HTMLInputElement>(null);
  const [, force] = useState(0);
  const rerender = () => force((n) => n + 1);

  // per-deck power switch — mutes this deck's final output while leaving
  // playback/EQ/FX running underneath (unlike PANIC, which resets everything).
  // Flipping it back on restores full volume.
  const [fxLane, setFxLane] = useState<Lane | null>(null);
  const [deckOn, setDeckOn] = useState(true);
  function togglePower() {
    const next = !deckOn;
    setDeckOn(next);
    deck.setVolume(next ? 1 : 0);
    rerender();
  }

  // progressive auto-sync: ramp this deck's tempo toward the other deck's BPM
  const [autoSync, setAutoSync] = useState(false);
  const [autoReset, setAutoReset] = useState(false);
  const syncRaf = useRef<number | null>(null);
  const stopAutoSync = () => {
    if (syncRaf.current !== null) cancelAnimationFrame(syncRaf.current);
    syncRaf.current = null;
    setAutoSync(false);
    setAutoReset(false);
  };
  const startAutoSync = () => {
    const other = otherBpm();
    if (!other || !deck.bpm) return;
    stopAutoSync();
    const fromPct = deck.pitchPct;
    const toPct = Math.max(-50, Math.min(50, (other / deck.bpm - 1) * 100));
    const ms = 6000;
    const t0 = performance.now();
    setAutoSync(true);
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / ms);
      const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      const v = fromPct + (toPct - fromPct) * e;
      deck.setPitch(v);
      if (p < 1) {
        syncRaf.current = requestAnimationFrame(step);
      } else {
        syncRaf.current = null;
        setAutoSync(false);
      }
    };
    syncRaf.current = requestAnimationFrame(step);
  };

  // glide pitch smoothly back to normal (0%) over 5s
  const startPitchReset = () => {
    if (Math.abs(deck.pitchPct) < 0.05) return;
    stopAutoSync();
    const fromPct = deck.pitchPct;
    const toPct = 0;
    const ms = 5000;
    const t0 = performance.now();
    setAutoReset(true);
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / ms);
      const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      const v = fromPct + (toPct - fromPct) * e;
      deck.setPitch(v);
      if (p < 1) {
        syncRaf.current = requestAnimationFrame(step);
      } else {
        syncRaf.current = null;
        setAutoReset(false);
      }
    };
    syncRaf.current = requestAnimationFrame(step);
  };
  useEffect(() => stopAutoSync, []);

  const [trim, setTrim] = useState(1);
  const prevForceTrimRef = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (forceTrim !== undefined && forceTrim !== prevForceTrimRef.current) {
      prevForceTrimRef.current = forceTrim;
      setTrim(Math.min(1.5, Math.max(0, forceTrim)));
    }
  }, [forceTrim]);

  const pitch = deck.pitchPct; // read live: a MIDI controller or another module may move it
  const [scratch, setScratch] = useState(0);
  const [loading, setLoading] = useState(false);
  const [fxKey, setFxKey] = useState(0); // bump to remount the FX section on PANIC
  // long tracks (> 8 min) can still be separated, the user is only warned that it takes long
  const stemLongTrack = !!deck.name && deck.duration > 8 * 60 && !deck.stemReady;
  const [dragOver, setDragOver] = useState(false);

  // per-deck PANIC: eject the loaded song and return every control of THIS deck
  // to zero (EQ, gain, filter, pitch, scratch, loop, FX) — the other deck is
  // untouched.
  function panic() {
    stopAutoSync();
    deck.unload();
    setTrim(1);
    setScratch(0);
    setLoading(false);
    setFxKey((k) => k + 1); // remount FXPad so its sliders re-read the cleared deck
    onLoaded();
    rerender();
  }

  const pos = deck.position();
  const progress = deck.duration ? pos / deck.duration : 0;

  // Cuts the selected part of the track into its own library entry and queues its stems:
  // only that part is separated, and it then loads and plays like any other track.
  const [selTrackId, setSelTrackId] = useState<string | null>(null);
  const prep = useSyncExternalStore(subscribePrep, getPrepState, getPrepState);
  const selJob = selTrackId ? prep.jobs.find((j) => j.trackId === selTrackId) : undefined;
  const selReady = !!selTrackId && prep.ready.some((r) => r.trackId === selTrackId);
  const selMsg = loading
    ? "Découpe en cours…"
    : selReady
      ? "Stems prêts (dans la bibliothèque)"
      : selJob?.status === "error"
        ? `Échec : ${selJob.error ?? "erreur inconnue"}`
        : selJob?.status === "running"
          ? `Séparation ${selJob.progress} %`
          : selJob
            ? "En file d'attente"
            : null;

  async function separateSelection() {
    if (!sel || !deck.audioBuffer || !deck.duration) return;
    const from = Math.min(sel.start, sel.end) * deck.duration;
    const to = Math.max(sel.start, sel.end) * deck.duration;
    const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
    const name = `${deck.name || "Morceau"} [${fmt(from)}-${fmt(to)}]`;
    setLoading(true);
    try {
      const file = new File([cropWav(deck.audioBuffer, from, to)], `${name}.wav`, { type: "audio/wav" });
      const t = await saveFileToLibrary(file);
      setSelTrackId(t.id);
      enqueuePrep([t]);
      onLibraryChange?.();
    } catch (err) {
      alert("Découpage impossible: " + (err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function loadFile(file: File) {
    setLoading(true);
    setSel(null);
    try {
      // phase 1 starts the audio at once through the media element; the decode runs behind it
      const decoded = deck.loadStreaming(file, file.name.replace(/\.[^.]+$/, ""));
      deck.play();
      onLoaded();
      rerender();
      await decoded;
      void saveFileToLibrary(file)
        .then((t) => {
          enqueuePrep([t]);
          onLibraryChange?.();
        })
        .catch(() => {});
    } catch (err) {
      alert("Décodage impossible: " + (err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) await loadFile(file);
  }

  // --- previous / next single -------------------------------------------
  // Navigate the singles filed for THIS deck (t.deck === side) in the library,
  // looping the queue, and load+play the prev/next one. Position is taken from
  // the deck's current origin, so it works no matter how the track was loaded.
  const [stepping, setStepping] = useState(false);
  // ⏮ ⏭: the library follows the set sent to this deck (or the singles filed on it); this local walk is the fallback
  const [stepNote, setStepNote] = useState<string | null>(null);
  function stepTrack(dir: 1 | -1) {
    if (stepping) return;
    const asked = deckStep(side, dir);
    if (!asked) {
      void stepSingle(dir);
      return;
    }
    void asked.then((found) => {
      if (found) return;
      setStepNote("Rien en file : envoie un set ou classe des singles");
      setTimeout(() => setStepNote(null), 3500);
    });
  }
  async function stepSingle(dir: 1 | -1) {
    const q = loadLibrary().tracks.filter((t) => t.deck === side);
    if (!q.length || stepping) return;
    const cur = q.findIndex((t) => t.id === deck.origin?.id);
    const base = cur < 0 ? (dir > 0 ? -1 : 0) : cur;
    const t = q[(base + dir + q.length) % q.length];
    setStepping(true);
    // eslint-disable-next-line react-hooks/immutability -- objet audio externe mutable, hors état React
    deck.loading = true;
    deck.loadStartedAt = performance.now();
    try {
      if (t.source === "local") {
        const blob = await idbGetBlob(t.id);
        if (!blob) throw new Error("Fichier introuvable");
        // streaming: audio starts immediately; waveform/BPM arrive in the background
        void deck.loadStreaming(blob, t.name).then(() => onLoaded());
        deck.sourceLink = "";
      } else {
        const streamUrl = `/api/${t.source}/stream?id=${encodeURIComponent(t.url ?? "")}`;
        void deck.loadStreamingUrl(streamUrl, t.name, t.durationSec).then(() => onLoaded());
        deck.sourceLink =
          t.source === "youtube"
            ? `https://www.youtube.com/watch?v=${t.url}`
            : t.source === "soundcloud"
              ? t.url ?? ""
              : "";
      }
      deck.coverArt = t.art ?? "";
      deck.origin = { id: t.id, source: t.source, url: t.url, art: t.art };
      // start playing right away (streaming phase is already set up)
      deck.play();
      onLoaded();
    } catch {
      /* leave the previous track in place on failure */
    } finally {
      deck.loading = false;
      setStepping(false);
      rerender();
    }
  }

  // stems: remembered per-stem level so a mute toggle can restore it
  const stemPrev = useRef<number[]>([1, 1, 1, 1, 1, 1]);
  const [sel, setSel] = useState<{ start: number; end: number } | null>(null);
  // when the loaded track changes, probe the server cache so the button can
  // advertise an instant load if the stems were already computed before. This
  // is read-only (a cheap cache check) — preparation is launched on demand from
  // the library, never automatically on load, so it can't slow playback.
  useEffect(() => {
    if (!deck.name || deck.stemReady || loading) return; // a dropped file has no bytes to recognise before it is read
    let cancelled = false;
    deck.probeStems(true).then(() => {
      if (cancelled) return;
      rerender();
      if (deck.stemCached) onStems?.(); // already on disk -> badge the library
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deck.name, deck.stemModel, loading]);
  async function handleStems() {
    if (deck.stemStatus === "working") return;

    if (!deck.stemReady) {
      await deck.ensureStems();
      if (deck.stemReady) {
        deck.setStemsActive(true);
        onStems?.(); // freshly separated -> refresh the library badge
      }
    } else {
      deck.setStemsActive(!deck.stemsActive);
    }
    rerender();
  }
  function setStemModel(m: (typeof STEM_MODELS)[number]["id"]) {
    deck.setStemModel(m);
    stemPrev.current = [1, 1, 1, 1, 1, 1];
    rerender();
  }
  function toggleStemUltra() {
    deck.setStemUltra(!deck.stemUltra);
    rerender();
  }
  function toggleStemLossless() {
    deck.setStemLossless(!deck.stemLossless);
    rerender();
  }
  function toggleStemDenoise() {
    deck.setStemDenoiseVocals(!deck.stemDenoiseVocals);
    rerender();
  }
  function toggleStemMute(i: number) {
    if (deck.stemVol[i] > 0.001) {
      stemPrev.current[i] = deck.stemVol[i];
      deck.setStemVol(i, 0);
    } else {
      deck.setStemVol(i, stemPrev.current[i] || 1);
    }
    rerender();
  }
  // isolate one stem (mute every other) — lets a Rack FX enabled on this deck
  // audibly affect only that stem, since the others contribute silence to the
  // mix the FX chain processes. Clicking an already-soloed stem un-isolates
  // (gives back the mix as it was, muted stems included).
  // a rack module that is on is heard, so it must be on screen even when the Effets module is closed
  const rackOpen = deck.rack.order.some((id) => id !== "eq" && (activeModules as Record<string, boolean> | undefined)?.[id] === true);
  const soloBefore = useRef<number[] | null>(null);
  function soloStem(i: number) {
    for (let j = 0; j < deck.stemVol.length; j++) {
      if (deck.stemVol[j] > 0.001) stemPrev.current[j] = deck.stemVol[j];
    }
    const next = soloVolumes(deck.stemVol, i, soloBefore.current, stemPrev.current[i] || 1);
    soloBefore.current = next.before;
    next.vol.forEach((v, j) => deck.setStemVol(j, v));
    rerender();
  }
  // per-stem beat loop — a popover with every length the main Beat Loop row
  // offers, so you can jump straight to e.g. 1/8 or 8 without cycling through
  // everything in between. Only this one stem loops; the others play on.
  const STEM_LOOP_BEATS = [1 / 16, 1 / 8, 1 / 4, 1 / 2, 1, 2, 4, 8, 16, 32];
  const STEM_LOOP_LABELS = ["1/16", "1/8", "1/4", "1/2", "1", "2", "4", "8", "16", "32"];
  // read live off the deck (not a mirrored useState) so the UI can never show a
  // loop as engaged when the deck-side call actually silently no-op'd — same
  // fix pattern the earlier "ghost-loop" bug used for the outer LOOP button,
  // now applied to the length picker and ½/×2 buttons too.
  const stemLoopBeats = deck.stemLoopBeatsVal;
  const [openStemLoopMenu, setOpenStemLoopMenu] = useState<number | null>(null);
  // ½ / ×2 — resize the current loop live, snapped to the same preset ladder
  // so the button label always reads a clean value. No-ops at the ends.
  function resizeStemLoop(i: number, factor: 0.5 | 2) {
    const cur = stemLoopBeats[i];
    if (cur == null) return;
    const idx = STEM_LOOP_BEATS.indexOf(cur);
    const nextIdx = idx + (factor === 2 ? 1 : -1);
    if (nextIdx < 0 || nextIdx >= STEM_LOOP_BEATS.length) return;
    deck.resizeStemLoop(i, factor);
    rerender();
  }
  const [openSendMenu, setOpenSendMenu] = useState<number | null>(null);
  // bulk faders: drop everything to silence (remembering levels) or push it all up
  function allStems(up: boolean) {
    if (!deck.stemReady) return;
    for (let i = 0; i < deck.stemVol.length; i++) {
      if (up) {
        deck.setStemVol(i, stemPrev.current[i] || 1);
      } else {
        if (deck.stemVol[i] > 0.001) stemPrev.current[i] = deck.stemVol[i];
        deck.setStemVol(i, 0);
      }
    }
    rerender();
  }

  // --- global STEM templates (1-5 shortcut slots) --------------------------
  const isClient = useIsClient();
  const [stemTplsOverride, setStemTpls] = useState<(StemTpl | null)[] | null>(null);
  const storedStemTpls = useMemo(() => (isClient ? loadStemTpls() : null), [isClient]);
  const stemTpls = stemTplsOverride ?? storedStemTpls ?? Array<StemTpl | null>(STEM_SLOTS).fill(null);
  const [stemSaveMode, setStemSaveMode] = useState(false);
  const [stemActiveTpl, setStemActiveTpl] = useState<number | null>(null);
  function saveStemSlot(n: number) {
    const loops = deck.stemNames.map((_, i) => deck.getStemLoopState(i));
    const tpl: StemTpl = {
      vol: deck.stemVol.slice(),
      crowd: deck.crowd,
      audience: deck.audience,
      audienceOpts: deck.audienceOpts,
      makeup: deck.stemMakeup,
      loops,
    };
    const next = stemTpls.slice();
    next[n] = tpl;
    setStemTpls(next);
    saveStemTpls(next);
    setStemSaveMode(false);
    setStemActiveTpl(n);
  }
  function recallStemSlot(n: number) {
    const tpl = stemTpls[n];
    if (!tpl) return;
    for (let i = 0; i < deck.stemVol.length && i < tpl.vol.length; i++) {
      deck.setStemVol(i, tpl.vol[i]);
    }
    deck.setStemMakeup(tpl.makeup);
    deck.setCrowd(tpl.crowd);
    if (tpl.audienceOpts) deck.setAudienceOpts(tpl.audienceOpts);
    deck.setAudience(tpl.audience ?? 0);
    if (tpl.loops && Array.isArray(tpl.loops)) {
      tpl.loops.forEach((lp, i) => {
        if (!lp || !lp.active) {
          deck.clearStemLoop(i);
        } else {
          deck.recallStemLoop(i, lp);
        }
      });
    }
    setStemActiveTpl(n);
    rerender();
  }

  // Export the active loop of stem `i` as a downloadable WAV sample file
  function exportStemLoopWav(stemIdx: number) {
    const name = deck.stemNames[stemIdx] || `stem_${stemIdx + 1}`;
    const beats = deck.stemLoopBeatsVal[stemIdx] || 4;
    const buf = deck.captureStemSlice(stemIdx, beats);
    if (!buf) {
      alert(`Impossible d'exporter la boucle du stem ${name} : assure-toi que le stem est chargé et en lecture.`);
      return;
    }
    const blob = encodeWav(buf);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${deck.name ? deck.name.replace(/[^a-zA-Z0-9_-]/g, "_") : "loop"}_${name}_${beats}b.wav`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  }

  // --- save the track loaded on this deck into a playlist ------------------
  const [plMenu, setPlMenu] = useState(false);
  const [plFlash, setPlFlash] = useState("");
  function flashPl(m: string) {
    setPlFlash(m);
    setTimeout(() => setPlFlash((c) => (c === m ? "" : c)), 2000);
  }
  // ensure the deck's current track exists in the library, then add it to the
  // chosen playlist ("__new__" creates one). Writes straight to localStorage and
  // tells the parent so the Library panel reloads.
  async function addToPlaylist(target: string) {
    setPlMenu(false);
    if (!deck.name) return;
    const newName = target === "__new__" ? await askText("Nom de la playlist") : null; // asked before the library is read: it may change meanwhile
    if (target === "__new__" && !newName) return;
    const lib = loadLibrary();
    const o = deck.origin;
    let track = o ? lib.tracks.find((t) => t.id === o.id) : undefined;
    if (!track) {
      const id = o?.id ?? uid();
      const source = o?.source ?? "local";
      track = {
        id,
        name: deck.name,
        source,
        url: o?.url,
        art: o?.art ?? deck.coverArt ?? undefined,
        deck: null,
        // eslint-disable-next-line react-hooks/purity -- appel dans un gestionnaire d'événement, hors rendu
        addedAt: Date.now(),
      } as LibTrack;
      // a directly-loaded local file has no stored blob — persist its bytes so
      // it can be reloaded later from the playlist.
      if (source === "local") {
        const raw = deck.getRawBlob();
        if (raw) {
          try {
            await idbPutBlob(id, raw);
          } catch {
            /* metadata still saved even if the blob store is unavailable */
          }
        }
      }
      lib.tracks = [track, ...lib.tracks];
    }
    let plName = "";
    if (newName) {
      const name = newName;
      const pl = { id: uid(), name, trackIds: [track.id] };
      lib.playlists = [...lib.playlists, pl];
      plName = name;
    } else {
      let found = false;
      lib.playlists = lib.playlists.map((p) => {
        if (p.id !== target) return p;
        found = true;
        plName = p.name;
        return p.trackIds.includes(track!.id)
          ? p
          : { ...p, trackIds: [...p.trackIds, track!.id] };
      });
      if (!found) return;
    }
    saveLibrary(lib);
    onLibraryChange?.();
    flashPl(`Ajouté à « ${plName} »`);
  }

  const auto = automationFor(deck);

  return (
    <div className="zoom-zone hw-panel flex flex-col gap-3 self-start p-4" style={{ ["--led" as string]: color }}>
      {/* header */}
        <div className="flex items-center gap-2">
          <span className="shrink-0 rounded px-2 py-1 text-[13px] font-bold text-on" style={{ background: color }}>
            DECK {side}
          </span>
          <button
            type="button"
            className="hw-btn flex w-8 items-center justify-center"
            disabled={stepping}
            onClick={() => { stepTrack(-1); rerender(); }}
            title="Morceau précédent (le set envoyé sur ce deck, sinon les singles classés)"
            aria-label={`Morceau précédent sur le deck ${side}`}
          >
            <Glyph k="left" />
          </button>
          <span className="min-w-0 flex-1 truncate text-[14px] font-bold" title={deck.name || undefined}>
            {stepNote ? <span className="whitespace-normal text-[11px] leading-tight text-warn">{stepNote}</span> : deck.name || "— vide —"}
          </span>
          <button
            type="button"
            className="hw-btn flex w-8 items-center justify-center"
            disabled={stepping}
            onClick={() => { stepTrack(1); rerender(); }}
            title="Morceau suivant (le set envoyé sur ce deck, sinon les singles classés)"
            aria-label={`Morceau suivant sur le deck ${side}`}
          >
            <Glyph k="right" />
          </button>
          <span className="shrink-0 font-mono text-[18px] font-bold" style={{ color }}>
            {deck.effectiveBPM || "--"} <span className="text-[11px] text-soft">BPM</span>
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {deck.streamOnly && (
            <span className="text-[11px] text-warn" title="Morceau de plus de 20 min : lu en streaming pour économiser la mémoire (pas de forme d'onde, de boucles ni de stems)">
              Streaming · Morceau long
            </span>
          )}
          {/* loading indicator — two phases:
              1. "Chargement" (deck.loading) = fetch in flight, no audio yet
              2. "Décodage…" (deck.bufferLoading) = audio playing, waveform/BPM pending
              The bar fills during phase 1 (asymptotic trickle), then pulses during phase 2. */}
          {(deck.loading || deck.bufferLoading) && (
            <div className="flex flex-col items-center gap-0.5">
              <span className="text-[11px] leading-none text-soft">
                {deck.loading ? "Chargement" : "Décodage…"}
              </span>
              <div className="h-2 w-48 overflow-hidden rounded-full bg-black/60 ring-1 ring-black/40">
                {deck.loading ? (
                  <div
                    className="h-full rounded-full transition-[width] duration-150"
                    style={{
                      width: `${Math.round(
                        // eslint-disable-next-line react-hooks/purity -- temps de rendu pour une barre de chargement ; mis à jour à chaque rendu du composant
                        (1 - Math.exp(-(performance.now() - deck.loadStartedAt) / 900)) * 92
                      )}%`,
                      background: `linear-gradient(90deg, ${color}22 0%, ${color}88 55%, ${color} 100%)`,
                      boxShadow: `0 0 8px ${color}, inset 0 0 4px ${color}55` }}
                  />
                ) : (
                  // phase 2: stripe pulsing left-to-right while waveform/BPM decode
                  <div
                    className="h-full w-full animate-pulse rounded-full opacity-60"
                    style={{
                      background: `linear-gradient(90deg, transparent 0%, ${color} 50%, transparent 100%)` }}
                  />
                )}
              </div>
            </div>
          )}
          {/* REC: record what is done to this song, replayed next time it plays */}
            <div className="flex items-center gap-1">
              <button
                className={`hw-btn px-2.5 ${auto.recording ? "hw-btn-on animate-pulse" : ""}`}
                style={{ ["--led" as string]: "var(--sk-bad)" }}
                disabled={!deck.name}
                onClick={() => {
                  if (auto.recording) auto.stop();
                  else auto.start();
                  rerender();
                }}
                title={auto.recording
                  ? "Arrêter l'enregistrement et le garder pour ce morceau"
                  : auto.take
                    ? "Réenregistrer : remplace les actions sur la partie du morceau jouée pendant l'enregistrement"
                    : "Enregistrer tout ce que tu fais sur ce morceau (volume, EQ, filtre, effets, stems, boucles…) pour le rejouer quand tu le relances"}
              >
                <Glyph k="rec" /> REC{auto.recording ? ` ${auto.recordedCount}` : auto.take ? ` ${auto.take.events.length}` : ""}
              </button>
              {auto.take && !auto.recording && (
                <>
                  <button
                    className={`hw-btn px-2 ${auto.replay ? "hw-btn-on" : ""}`}
                    onClick={() => {
                      auto.toggleReplay();
                      rerender();
                    }}
                    title={auto.replay ? "Rejoue les actions enregistrées pendant la lecture — clique pour couper" : "Rejeu coupé — clique pour rejouer les actions enregistrées"}
                  >
                    Auto
                  </button>
                  <HoldButton
                    onConfirm={() => {
                      auto.clear();
                      rerender();
                    }}
                    holdMs={600}
                    className="hw-btn px-1.5"
                    label="×"
                    title="Maintiens 0,6 s pour effacer les actions enregistrées de ce morceau"
                  />
                </>
              )}
            </div>
          {/* whole-track loop, sitting next to the BPM */}
            <button
              className={`hw-btn px-2.5 ${deck.repeat ? "hw-btn-on" : ""}`}
              onClick={() => {
                deck.toggleRepeat();
                rerender();
              }}
              title="Relance la chanson automatiquement quand elle se termine"
            >
              Boucle
            </button>
          <button
            onClick={togglePower}
            className={`hw-btn ml-auto w-8 ${deckOn ? "hw-btn-on" : ""}`}
            aria-pressed={deckOn}
            title={deckOn ? `Éteindre le Deck ${side} (coupe le son, garde la lecture, masque les outils ci-dessous)` : `Allumer le Deck ${side}`}
          >
            ⏻
          </button>
          <HoldButton
            onConfirm={panic}
            holdMs={700}
            className="hw-panic"
            label="PANIC"
            title={`PANIC Deck ${side} : maintiens 0,7 s pour éjecter le morceau et remettre les commandes à zéro`}
          />
          {onClose && (
            <button
              onClick={onClose}
              className="hw-btn w-8"
              title={`Fermer complètement le Deck ${side} — libère la place, se rouvre depuis le Mixer`}
            >
              ×
            </button>
          )}
        </div>

      {/* jog + waveform */}
      <div className="flex items-center gap-4">
        <JogDisc engine={engine} deck={deck} side={side} color={color} progress={progress} onChange={rerender} />
        <div
          className={`hw-screen relative flex-1 p-2 ${dragOver ? "ring-2 ring-offset-0" : ""}`}
          style={dragOver ? { ["--tw-ring-color" as string]: color } : undefined}
          onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDragOver(true); } }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            const f = e.dataTransfer.files[0];
            if (f && f.type.startsWith("audio") || f && /\.(mp3|wav|flac|ogg|m4a|aac)$/i.test(f.name)) loadFile(f);
          }}
        >
          <div className="relative">
          {!deck.name && (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-1 rounded-[inherit] text-center"
              title="Glisse un morceau ici, ou clique pour choisir un fichier"
            >
              <span className="hw-cap">
                {dragOver ? "Relâche pour charger" : "Glisse un morceau ici"}
              </span>
              <span className="text-[11px] text-neutral-400">ou clique pour choisir un fichier audio</span>
            </button>
          )}
          <Waveform
            peaks={deck.peaks}
            progress={progress}
            cue={deck.duration ? deck.cuePoint / deck.duration : 0}
            color={color}
            bpm={deck.bpm}
            beatOffset={deck.beatGridOffset}
            duration={deck.duration}
            selection={sel}
            onSelect={(s, e) => setSel({ start: s, end: e })}
            onSeek={(n) => {
              deck.seek(n * deck.duration);
              rerender();
            }}
          />
          </div>
          {selMsg && <div className="mt-1 text-[11px] font-bold text-warn">{selMsg}</div>}
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="text-soft">
              {sel
                ? `Sélection ${fmtTime(Math.min(sel.start, sel.end) * deck.duration)} → ${fmtTime(Math.max(sel.start, sel.end) * deck.duration)} · ${fmtTime(Math.abs(sel.end - sel.start) * deck.duration)}${deck.bpm ? ` · ${(Math.abs(sel.end - sel.start) * deck.duration * deck.bpm / 60 / 4).toFixed(1)} mesures` : ""}`
                : deck.name ? "Glisse sur la forme d'onde pour choisir une partie" : ""}
            </span>
            <div className="flex gap-1">
              <button className="hw-btn px-2" disabled={!sel} onClick={() => setSel(null)}>
                Effacer
              </button>
              <button
                className="hw-btn px-2"
                disabled={!sel || !deck.audioBuffer}
                onClick={() => {
                  if (!sel) return;
                  deck.setLoopRange(Math.min(sel.start, sel.end) * deck.duration, Math.max(sel.start, sel.end) * deck.duration);
                  rerender();
                }}
                title="Boucle la partie sélectionnée sur le deck"
              >
                Boucler
              </button>
              <button
                className="hw-btn px-2"
                disabled={!sel || !deck.audioBuffer || loading}
                onClick={separateSelection}
                title="Découpe cette partie et la met en préparation des stems (seule cette partie est séparée)"
              >
                Stems de la sélection
              </button>
            </div>
          </div>
          <div className="mt-1 flex justify-between font-mono text-[11px] text-neutral-500">
            <span>{fmtTime(pos)}</span>
            <span>{fmtTime(deck.duration)}</span>
          </div>
        </div>
      </div>

      {/* live spectrum */}
      <Spectrum deck={deck} color={color} />

      {/* transport: cue & play, zone and tempo — the big buttons are the ones used in performance */}
      <DeckTransport
        deck={deck}
        color={color}
        side={side}
        stepping={stepping}
        onStep={stepTrack}
        onSync={onSync}
        autoSync={autoSync}
        autoReset={autoReset}
        pitch={pitch}
        onToggleAutoSync={() => (autoSync ? stopAutoSync() : startAutoSync())}
        onTogglePitchReset={() => (autoReset ? stopAutoSync() : startPitchReset())}
        onChange={rerender}
      />
      <DeckHotCues deck={deck} color={color} onChange={rerender} />
      <DeckStage engine={engine} side={side} color={color} />

      {/* pitch + scratch — two halves directly under the SYNC / Auto-sync buttons */}
      <div className="flex flex-wrap items-stretch gap-3">
        {/* left half: pitch / tempo */}
        <div className="flex min-w-[140px] flex-1 items-center gap-2">
          <button
            onClick={() => {
              deck.toggleKeyLock();
              rerender();
            }}
            className={`hw-btn px-1.5 ${deck.keyLock ? "hw-btn-on" : ""}`}
            title={deck.keyLock ? "Master Tempo (Key Lock) Actif : la tonalité musicale reste verrouillée malgré la variation de tempo" : "Master Tempo Inactif : variation de tonalité naturelle"}
          >
            MT
          </button>
          <span
            className="hw-screen shrink-0 px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums"
            style={{ color }}
            title="Variation de vitesse de la platine (0 % = vitesse d'origine)"
          >
            {pitch > 0 ? "+" : ""}
            {pitch.toFixed(1)}%
          </span>
          <Fader
            value={pitch}
            min={-8}
            max={8}
            step={0.1}
            className="flex-1"
            label="Vitesse (pitch)"
            led={color}
            neutral={0}
            onChange={(v) => {
              deck.setPitch(v);
            }}
          />
        </div>
        {/* right half: momentary scratch / pitch-bend (springs back to 0 on release) */}
        <div className="flex min-w-[140px] flex-1 items-center gap-2">
          <span className="hw-cap shrink-0" title="Scratch : tire le curseur, il revient à zéro quand tu relâches">Scratch</span>
          <Fader
            value={scratch}
            min={-1}
            max={1}
            step={0.01}
            className="flex-1"
            label="Scratch"
            led={color}
            neutral={0}
            onChange={(v) => {
              setScratch(v);
              deck.scratch(v);
            }}
            onRelease={() => {
              setScratch(0);
              deck.scratch(0);
            }}
          />
        </div>
      </div>

      {/* channel strip — always visible: Gain + 3-band EQ (same fader model as
          the 15-band rack EQ below, so every EQ in the app reads the same way)
          + Filter */}
      <div className="flex items-center justify-between px-1">
        <span className="hw-cap">Voie</span>
        {deck.fxMap && deck.fxMap.lufs > -70 && (() => {
          // match the other deck's real level when it is analysed too, else a club level of -12 LUFS
          const o = otherDeckOf(deck);
          const target = o?.fxMap && o.fxMap.lufs > -70 ? o.fxMap.lufs + 20 * Math.log10(Math.max(0.01, o.trimLevel)) : -12;
          const g = deck.autoTrim(target);
          return (
            <button
              type="button"
              onClick={() => { if (g !== null) { setTrim(g); deck.setTrim(g); } }}
              className="hw-btn px-1.5 normal-case"
              title={`Ce morceau est à ${deck.fxMap.lufs} LUFS (mesuré à la préparation). Clique pour l'amener au niveau ${o?.fxMap ? "de l'autre deck" : "club (-12 LUFS)"}`}
            >
              NIVEAU AUTO {deck.fxMap.lufs} LUFS
            </button>
          );
        })()}
      </div>
      <div className="hw-recess flex items-center justify-around py-3">
        <Knob
          label="Gain"
          value={trim}
          min={0}
          max={1.5}
          defaultValue={1}
          color={color}
          onChange={(v) => { setTrim(v); deck.setTrim(v); }}
        />
        {(["high", "mid", "low"] as const).map((b) => (
          <div key={b} className="flex flex-col items-center gap-1">
            <span
              className="hw-screen w-10 py-0.5 text-center font-mono text-[11px] font-bold"
              style={{ color }}
            >{deck.eqDb(b) > 0 ? "+" : ""}{Math.round(deck.eqDb(b))}</span>
            <Fader
              value={deck.eqDb(b)} min={-26} max={12} step={0.1} neutral={0}
              vertical label={`Égaliseur ${b}`} onChange={(v) => { deck.setEQ(b, v); rerender(); }}
              className="h-[86px]"
            />
            <span className="text-[11px] font-bold leading-none">{{ high: "Aigu", mid: "Médium", low: "Grave" }[b]}</span>
          </div>
        ))}
        <Knob label="Filtre" value={deck.filterLive} min={-1} max={1} defaultValue={0} color={color}
          onChange={(v) => deck.setFilter(v)}
        />
      </div>

      {/* everything below is the deck's "tool belt" — EQ rack, FX pad, stems,
          DSP rack, pro FX, beat loop — hidden while the deck is powered off to
          reclaim screen space (and stop rendering things like the RackPanel's
          spectrum/VU meters for a deck nobody's looking at). Playback itself
          keeps running underneath (POWER only mutes output), so flipping it
          back on doesn't lose anything — just re-shows the same live state. */}
      {!deckOn && (
        <button
          onClick={togglePower}
          className="hw-btn w-full"
          title={`Allumer le Deck ${side} pour retrouver EQ, FX, stems et Rack DSP`}
        >
          ⏻ Deck éteint — outils masqués, clique pour rallumer
        </button>
      )}
      {deckOn && (
      <>
      <DeckFx engine={engine} side={side} lane={fxLane} setLane={setFxLane} />

      {/* all-in-one FX unit — first tool, right under the channel strip */}
      {(activeModules?.fxpad !== false || rackOpen) && <div className="hw-recess p-3">
        <FxSection
          key={fxKey}
          deck={deck}
          rack={deck.fxRack}
          retouch={deck.retouchFx}
          color={color}
          storageKey={`deck${side}`}
          unit={activeModules?.fxpad !== false}
          rackOpen={rackOpen}
          dsp={<RackPanel deck={deck} color={color} activeModules={activeModules} />}
        />
      </div>}

      {/* 15-band rack EQ — independent from Rack DSP, own toggle */}
      {activeModules?.eq !== false && <EqRackStrip deck={deck} color={color} />}

      {deck.stemReady && <StemLanes deck={deck} color={color} />}

      {/* stem separation (Demucs) — split the track into live faders. Demucs on
          CPU can't realistically finish beyond ~8 min of audio, so the trigger
          is removed outright for long tracks instead of failing after a click. */}
      {/* up to 6 stem fader columns + controls don't fit an iPhone width —
          scroll horizontally instead of squishing/overflowing the panel */}
      {/* contain: inline-size = ce scroll ne doit pas imposer sa largeur au deck (613 px -> 520 px) */}
      <div className="hw-recess flex flex-col gap-3 overflow-x-auto p-3 [contain:inline-size]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span
            className="hw-cap leading-none"
            title="Choisis la qualité de séparation, puis clique Stems dans la platine. Le calcul se fait à l'arrêt de la lecture."
          >
            Séparation
          </span>
          {stemLongTrack && (
            <span className="text-[10px] leading-tight text-warn" title="Au-delà de 8 min, la séparation sur le processeur peut prendre plusieurs minutes">
              Morceau long ({Math.round(deck.duration / 60)} min) : séparation lente
            </span>
          )}
          {(
            <>
              {/* quality / channel-count selector — changing it drops loaded stems */}
              <div className="flex gap-0.5">
                {STEM_MODELS.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => setStemModel(m.id)}
                    disabled={deck.stemStatus === "working"}
                    className={`hw-btn px-2 ${deck.stemModel === m.id ? "hw-btn-on" : ""}`}
                    aria-pressed={deck.stemModel === m.id}
                    title={m.title}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              {/* orthogonal quality knobs — stack on top of whichever model is
                  chosen above; each drops any loaded stems on change */}
              <div className="flex gap-0.5">
                <button
                  onClick={toggleStemUltra}
                  disabled={deck.stemStatus === "working"}
                  className={`hw-btn px-2 ${deck.stemUltra ? "hw-btn-on" : ""}`}
                    aria-pressed={deck.stemUltra}
                  title="Mode Ultra : passes de précision supplémentaires, séparation plus propre, plusieurs fois plus lent"
                >
                  Ultra
                </button>
                <button
                  onClick={toggleStemLossless}
                  disabled={deck.stemStatus === "working"}
                  className={`hw-btn px-2 ${deck.stemLossless ? "hw-btn-on" : ""}`}
                    aria-pressed={deck.stemLossless}
                  title="Cache sans perte : stems en WAV au lieu de MP3 (plus lourd, aucun artefact de compression)"
                >
                  WAV
                </button>
                <button
                  onClick={toggleStemDenoise}
                  disabled={deck.stemStatus === "working"}
                  className={`hw-btn px-2 ${deck.stemDenoiseVocals ? "hw-btn-on" : ""}`}
                    aria-pressed={deck.stemDenoiseVocals}
                  title="Nettoyage vocal : réduction de bruit/souffle sur la piste voix (pas une vraie suppression de réverbe)"
                >
                  Débruiter
                </button>
              </div>
              <button
                className={`hw-btn px-2 ${deck.stemsActive ? "hw-btn-on" : ""}`}
                aria-pressed={deck.stemsActive}
                disabled={deck.stemStatus === "working" || !deck.name}
                onClick={handleStems}
                title={
                  deck.stemCached && !deck.stemReady
                    ? "Stems déjà calculés pour ce morceau — chargement instantané"
                    : "Sépare le morceau en pistes avec Demucs, puis les contrôle en direct"
                }
              >
                {deck.stemStatus === "working"
                  ? deck.stemCached
                    ? "chargement…"
                    : deck.stemProgress != null
                    ? `${deck.stemProgress}%`
                    : "…"
                  : "Stems"}
              </button>
              {deck.stemStatus === "working" && (
                <span className="text-[10px] leading-tight text-neutral-500">
                  {deck.stemCached
                    ? "depuis le cache, rien à calculer…"
                    : deck.stemModel === "htdemucs"
                      ? "peut prendre 1–2 min…"
                      : "qualité élevée — plus long…"}
                </span>
              )}
              {deck.stemCached && !deck.stemReady && deck.stemStatus !== "working" && (
                <span className="text-[10px] leading-tight text-neutral-500">en cache — instantané</span>
              )}
              {deck.stemStatus === "blocked" && (
                <span className="text-[10px] text-warn">mets les platines en pause pour séparer</span>
              )}
              {deck.stemStatus === "error" && (
                <span className="text-[10px] text-bad">échec — réessaie</span>
              )}
              {/* bulk: drop or raise every stem fader at once */}
              <div className="flex gap-1 inert:opacity-50" inert={!(deck.stemReady && deck.stemsActive)}>
                <button
                  className="hw-btn px-2"
                  onClick={() => allStems(false)}
                  title="Coupe toutes les pistes d'un coup"
                >
                  Tout bas
                </button>
                <button
                  className="hw-btn px-2"
                  onClick={() => allStems(true)}
                  title="Remonte toutes les pistes d'un coup"
                >
                  Tout haut
                </button>
              </div>
              {/* bulk: every stem effect or every stem loop off */}
              <div className="flex gap-1 inert:opacity-50" inert={!(deck.stemReady && deck.stemsActive)}>
                <button
                  className="hw-btn px-2"
                  disabled={!deck.hasStemFx}
                  onClick={() => {
                    deck.resetStemFx();
                    rerender();
                  }}
                  title="Coupe tous les effets des stems : filtre, saturation, envois reverb/delay, effets DJ et routage vers le rack"
                >
                  Sans effets
                </button>
                <button
                  className="hw-btn px-2"
                  disabled={!deck.stemLoopActive.some(Boolean)}
                  onClick={() => {
                    deck.clearAllStemLoops();
                    rerender();
                  }}
                  title="Coupe toutes les boucles de stems ; chaque stem reprend en place"
                >
                  Sans boucles
                </button>
              </div>
              {/* STEM templates 1-5 : réglages mémorisés, réutilisables sur tout morceau */}
              <div className="flex items-center gap-1 inert:opacity-50" inert={!deck.stemReady}>
                <span
                  className="hw-cap leading-none"
                  title="Réglages de stems mémorisés (1 à 5), réutilisables sur n'importe quel morceau"
                >
                  Mémoires
                </span>
                <div className="flex gap-0.5">
                  {stemTpls.map((t, n) => {
                    const filled = !!t;
                    const active = stemActiveTpl === n;
                    return (
                      <button
                        key={n}
                        onClick={() => (stemSaveMode ? saveStemSlot(n) : recallStemSlot(n))}
                        disabled={!stemSaveMode && !filled}
                        title={stemSaveMode ? `Enregistrer dans ${n + 1}` : filled ? `Rappeler ${n + 1}` : "Vide"}
                        className={`hw-btn w-7 ${active ? "hw-btn-on" : ""}`}
                        aria-pressed={active}
                      >
                        {n + 1}
                      </button>
                    );
                  })}
                </div>
                <button
                  onClick={() => setStemSaveMode((s) => !s)}
                  title="Mode sauvegarde : choisis ensuite un emplacement 1-5"
                  className={`hw-btn px-2 ${stemSaveMode ? "hw-btn-on" : ""}`}
                  aria-pressed={stemSaveMode}
                >
                  {stemSaveMode ? "Choisir…" : "Mémoriser"}
                </button>
              </div>
            </>
          )}
        </div>
        <div
          className="flex flex-1 items-stretch justify-around gap-1 inert:opacity-50"
          inert={!(deck.stemReady && deck.stemsActive)}
        >
          {(deck.stemReady ? deck.stemNames : STEM_PREVIEW[deck.stemModel]).map((name, i) => {
            const info = STEM_INFO[name] ?? { label: name.toUpperCase(), title: name };
            const lvl = deck.stemReady ? deck.stemVol[i] : 1;
            const muted = deck.stemReady && lvl <= 0.001;
            // live audio level of this stem (post-fader) -> mini LED equalizer

            return (
              <Fragment key={name}>
                <div className="flex flex-col items-center gap-1" title={info.title}>
                  {/* voyant équaliseur: barre de LED qui suit le niveau de la piste */}
                  <StemLiveMeter deck={deck} i={i} color={muted ? "#555" : color} />
                  <div className="flex items-stretch justify-center gap-0.5">
                    <Fader
                      value={deck.stemReady ? deck.stemVol[i] : 1}
                      min={0}
                      max={1}
                      step={0.01}
                      vertical
                      label={`Volume ${info.label}`}
                      onChange={(v) => {
                        deck.setStemVol(i, v);
                        rerender();
                      }}
                    />
                  </div>
                  <div className="flex flex-col items-center gap-1">
                    <button
                      className="hw-btn w-full px-1"
                      aria-pressed={!muted}
                      title={muted ? "Coupé : clique pour rendre la piste" : "Clique pour couper la piste"}
                      onClick={() => toggleStemMute(i)}
                    >
                      {info.label}
                    </button>
                    <div className="flex w-full gap-0.5">
                      <button
                        className={`hw-btn min-w-[28px] flex-1 px-1 ${deck.stemReady && lvl > 0.001 && deck.stemVol.every((v, j) => j === i || v <= 0.001) ? "hw-btn-on" : ""}`}
                        aria-pressed={deck.stemReady && lvl > 0.001 && deck.stemVol.every((v, j) => j === i || v <= 0.001)}
                        title="Isoler ce stem — coupe le son de tous les autres pour ne garder que celui-ci"
                        onClick={() => soloStem(i)}
                      >
                        S
                      </button>
                      <button
                        className={`hw-btn min-w-[28px] flex-1 px-1 ${deck.stemSynthIndex === i ? "hw-btn-on" : ""}`}
                        disabled={!deck.stemsActive}
                        aria-pressed={deck.stemSynthIndex === i}
                        title="Remplace ce stem par le Synthé DJ (il passe par les filtres et effets de ce stem). Clique à nouveau pour rendre le stem"
                        onClick={() => {
                          deck.setStemSynth(deck.stemSynthIndex === i ? null : i);
                          rerender();
                        }}
                      >
                        Syn
                      </button>
                    </div>
                    <button type="button" className={`hw-btn w-full px-1 ${deck.engraved.has(i) ? "hw-btn-on" : ""}`} disabled={!deck.stemReady} title={deck.engraved.has(i) ? "Ce stem joue ta version gravée. Ouvre l'instrument pour la changer ou rendre l'original" : "Ouvre un instrument qui rejoue ce stem à sa place, avec son propre son"} onClick={() => window.dispatchEvent(new CustomEvent("djsynth:replace-stem", { detail: { side, stem: deck.stemNames[i] } }))}>Remplacer</button>
                    <div className="relative w-full">
                      <button
                        className={`hw-btn w-full px-2 ${(deck.stemReverbSend[i] ?? 0) > 0.01 ||
                          (deck.stemDelaySend[i] ?? 0) > 0.01 ||
                          Math.abs(deck.stemFilterX[i] ?? 0) > 0.01 ||
                          (deck.stemDriveAmt[i] ?? 0) > 0.01 ||
                          deck.hasStemDjFx(i) ? "hw-btn-on" : ""}`}
                        disabled={!deck.stemReady}
                        aria-pressed={(deck.stemReverbSend[i] ?? 0) > 0.01 ||
                          (deck.stemDelaySend[i] ?? 0) > 0.01 ||
                          Math.abs(deck.stemFilterX[i] ?? 0) > 0.01 ||
                          (deck.stemDriveAmt[i] ?? 0) > 0.01 ||
                          deck.hasStemDjFx(i)}
                        title="FX de ce stem seul : filtre, drive, envois Reverb/Delay et effets DJ (écho, dub, mash, vowel…)"
                        onClick={() => {
                          setOpenStemLoopMenu(null);
                          setOpenSendMenu(openSendMenu === i ? null : i);
                        }}
                      >
                        {vstFxRackOf(engine).list(side, deck.stemNames[i] as Lane).length ? "Effets ●" : "Effets"}
                      </button>
                      {openSendMenu === i && (
                        <StemFxPanel
                          deck={deck}
                          i={i}
                          label={info.label}
                          color={color}
                          rerender={rerender}
                          onClose={() => setOpenSendMenu(null)}
                          more={() => { setOpenSendMenu(null); setFxLane(deck.stemNames[i] as Lane); document.querySelector(`[aria-label="Effets de la platine ${side}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" }); }}
                        />
                      )}
                    </div>
                    <div className="relative flex w-full flex-col gap-1">
                      <button
                        className={`hw-btn w-full px-1 ${stemLoopBeats[i] != null ? "hw-btn-on" : ""}`}
                        disabled={!deck.stemsActive || !deck.bpm}
                        aria-pressed={!!(stemLoopBeats[i] != null)}
                        title={
                          !deck.bpm
                            ? "BPM pas encore détecté — attends la fin de l'analyse pour boucler ce stem"
                            : "Boucle ce stem seul — choisis une longueur, les autres stems continuent normalement"
                        }
                        onClick={() => {
                          setOpenSendMenu(null);
                          setOpenStemLoopMenu(openStemLoopMenu === i ? null : i);
                        }}
                      >
                        {stemLoopBeats[i] != null
                          ? `⟳${STEM_LOOP_LABELS[STEM_LOOP_BEATS.indexOf(stemLoopBeats[i]!)]}`
                          : "Loop"}
                      </button>
                      <div className="flex gap-0.5">
                      <button
                        disabled={stemLoopBeats[i] == null || STEM_LOOP_BEATS.indexOf(stemLoopBeats[i]!) <= 0}
                        onClick={() => resizeStemLoop(i, 0.5)}
                        className="hw-btn flex-1 px-1"
                        title="Moitié — divise la longueur du loop par 2"
                      >
                        ½
                      </button>
                      <button
                        disabled={stemLoopBeats[i] == null || STEM_LOOP_BEATS.indexOf(stemLoopBeats[i]!) >= STEM_LOOP_BEATS.length - 1}
                        onClick={() => resizeStemLoop(i, 2)}
                        className="hw-btn flex-1 px-1"
                        title="Double — multiplie la longueur du loop par 2"
                      >
                        ×2
                      </button>
                      </div>
                      {openStemLoopMenu === i && (
                        <StemLoopPanel
                          deck={deck}
                          labels={deck.stemNames.map((n) => (STEM_INFO[n] ?? { label: n.toUpperCase() }).label)}
                          initial={i}
                          color={color}
                          rerender={rerender}
                          onExport={exportStemLoopWav}
                          onClose={() => setOpenStemLoopMenu(null)}
                        />
                      )}
                    </div>
                  </div>
                </div>
              </Fragment>
            );
          })}
        </div>
        {/* la foule du morceau et le public ajouté : ils agissent aussi sur le mix complet, donc même stems coupés */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-line pt-2">
          <div title="Foule — réduit le bruit de foule / l'ambiance d'un live (extraction du centre, mid-side). Marche sur n'importe quel morceau, avec ou sans stems."><Knob
                      label="Foule"
                      value={deck.crowd}
                      min={0}
                      max={1}
                      defaultValue={0}
                      size={40}
                      color={color}
                      format={(v) => (v < 0.005 ? "—" : `−${Math.round(v * 100)}%`)}
                      onChange={(v) => {
                        deck.setCrowd(v);
                        rerender();
                      }}
                    /></div>
          <div title="Public — ajoute une vraie foule de concert (enregistrements CC0) : brouhaha qui suit l'énergie, applaudissements sur les temps 2 et 4, cris aux montées, et le public qui chante avec la voix (même si tu coupes la voix). Choisis le lieu : club, salle, stade ou plein air."><Knob
                      label="Public"
                      value={deck.audience}
                      min={0}
                      max={1}
                      defaultValue={0}
                      size={40}
                      color={color}
                      format={(v) => (v < 0.005 ? "—" : `+${Math.round(v * 100)}%`)}
                      onChange={(v) => {
                        deck.setAudience(v);
                        rerender();
                      }}
                    /></div>
          <button
                      type="button"
                      disabled={deck.audience < 0.005}
                      onClick={() => deck.audienceCheer()}
                      className="hw-btn px-2"
                      title="Fait crier la foule maintenant"
                    >
                      Bravo
                    </button>
                    <select
                      aria-label="Lieu du public"
                      title={VENUES[deck.audienceOpts.venue].hint}
                      value={deck.audienceOpts.venue}
                      disabled={deck.audience < 0.005}
                      onChange={(e) => {
                        deck.setAudienceOpts({ venue: e.target.value as VenueId });
                        rerender();
                      }}
                      className="hw-btn px-1.5"
                    >
                      {VENUE_IDS.map((id) => (
                        <option key={id} value={id}>{VENUES[id].label}</option>
                      ))}
                    </select>
                    <label className="hw-cap flex items-center gap-2" title="Où tu te trouves par rapport à la foule : près, tu l'entends sèche et précise ; loin, c'est une masse sombre dans une grande salle">
                      Distance
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round((deck.audienceOpts.distance ?? 0.5) * 100)}
                        disabled={deck.audience < 0.005}
                        aria-label="Distance de la foule"
                        onChange={(e) => { deck.setAudienceOpts({ distance: Number(e.target.value) / 100 }); rerender(); }}
                        className="w-24 [--fd-n:4]"
                      />
                    </label>
                    <div className="flex gap-0.5">
                      {([
                        ["claps", "Claps", "Applaudissements en rythme sur les temps 2 et 4"],
                        ["cheers", "Cris", "Cris et ovations aux montées et à la fin"],
                        ["sing", "Chant", "Le public chante avec la voix du morceau"],
                      ] as const).map(([key, label, title]) => {
                        const on = deck.audienceOpts[key];
                        return (
                          <button
                            key={key}
                            type="button"
                            aria-pressed={on}
                            title={title}
                            disabled={deck.audience < 0.005}
                            onClick={() => {
                              deck.setAudienceOpts({ [key]: !on });
                              rerender();
                            }}
                            className={`hw-btn px-2 ${on ? "hw-btn-on" : ""}`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
        </div>
      </div>

      {/* beat loop + actions */}
      <DeckLoopPads deck={deck} color={color} onChange={rerender}>

        {/* save the loaded track into a playlist (menu of existing + new) */}
        <div className="relative">
          <button
            className="hw-btn px-3"
            disabled={!deck.name}
            onClick={() => setPlMenu((v) => !v)}
            title="Enregistrer le morceau chargé dans une playlist"
          >
            Vers une playlist
          </button>
          {plMenu && (
            <div
              className="absolute bottom-full left-0 z-20 mb-1 max-h-52 w-44 overflow-y-auto hw-panel p-1 shadow-xl"
              onMouseLeave={() => setPlMenu(false)}
            >
              {loadLibrary().playlists.map((p) => (
                <button
                  key={p.id}
                  onClick={() => addToPlaylist(p.id)}
                  className="prep-row block w-full truncate px-2 py-1 text-left text-xs"
                  title={`Ajouter à « ${p.name} »`}
                >
                  ≣ {p.name}{" "}
                  <span className="text-neutral-500">({p.trackIds.length})</span>
                </button>
              ))}
              <button
                onClick={() => addToPlaylist("__new__")}
                className="prep-row mt-0.5 block w-full px-2 py-1 text-left text-xs font-bold"
              >
                + Nouvelle playlist…
              </button>
            </div>
          )}
          {plFlash && (
            <span className="absolute bottom-full left-0 mb-1 whitespace-nowrap rounded bg-warn/15 px-2 py-1 text-[10px] text-warn">
              {plFlash}
            </span>
          )}
        </div>

        <button
          className="hw-btn px-3"
          disabled={!deck.sourceLink}
          onClick={() => deck.sourceLink && onSendToConverter(deck.sourceLink)}
          title={
            deck.sourceLink
              ? "Envoyer ce morceau YouTube vers le convertisseur MP3"
              : "Disponible seulement pour les morceaux chargés depuis YouTube"
          }
        >
          En MP3
        </button>
        <button
          className="hw-btn px-3"
          onClick={() => fileRef.current?.click()}
        >
          {loading ? "…" : "Charger"}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={handleFile}
        />
      </DeckLoopPads>
      </>
      )}
    </div>
  );
}
