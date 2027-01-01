"use client";
// AVA Music Studio (Atelier): songs written locally or imported from the library, on tracks, like in a recording studio.
// "En direct" is music without end, steered while it plays (Magenta RealTime 2). AVA Studio writes, goes on and rewrites; AVA Rapide restyles stems; AudioCraft adds loops.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { askText } from "@/lib/ask";
import { StudioAB, type AB } from "./StudioAB";
import type { DJEngine } from "@/lib/audio/engine";
import { detectBPM } from "@/lib/audio/bpm";
import { detectKey } from "@/lib/audio/key";
import { separateStems } from "@/lib/atelier/separate";
import { sha1Hex16 } from "@/lib/audio/stemHash";
import { getPrepState } from "@/lib/stemPrep";
import { findStems, openStems, stemList, titleOf, type StemsReady } from "@/lib/studioStems";
import { downloadBlob } from "@/lib/atelier/download";
import { STEM_FR } from "@/lib/atelier/types";
import { addLocalTrack, loadLibrary, trackBytes } from "@/lib/library";
import { searchTracks } from "@/lib/trackSearch";
import { planWait, REMAKE_MAX } from "@/lib/musicGenPlan";
import { clockText, remaining } from "@/lib/workClock";
import { create, stopCreation, useMusicGen, type Ask, type GenDone } from "@/lib/musicGenClient";
import { keyOf } from "@/lib/musicGenPresets";
import { addSong, changeSong, mixdown, removeSong, songList, songSound, stereo, toBuffer, wavOf } from "@/lib/studioClient";
import { matchGain, mixParts, snap, twice, without, type Song, type Stereo } from "@/lib/studioSong";
import { applyFx, beatGrid, FX, onPassage } from "@/lib/studioFx";
import { writeMelody } from "@/lib/studioMelody";
import { LiveMusic } from "@/lib/liveMusic";
import { renderMixOffline, StudioPlayer } from "@/lib/studioPlayer";
import { StudioMetronome, StudioMicRecorder } from "@/lib/studioMetronome";
import { buildAutoPreset, isStripActive, stripOf, type AutoPoint, type AutoPreset, type ChannelStrip } from "@/lib/studioStrip";
import { stretchBuffer } from "@/lib/audio/stretch";
import { normalizeTrackPeak } from "@/lib/studioTools";
import { personaFromSong, savePersona } from "@/lib/studioInspire";
import {
  applyClubMaster,
  applyFade,
  applyStereoWidth,
  barRange,
  loadMarkers,
  measureLoudness,
  normalizeStereo,
  saveMarkers,
  type StudioMarker,
} from "@/lib/studioMaster";
import { punchOutPassage, tileStereo } from "@/lib/studioCraft";
import { detectSectionMarkers, reverseStereo, trimSilence } from "@/lib/studioEdit";
import { resolveCraftTarget, resolveRemixSpan, shouldPunchTrack } from "@/lib/studioRemix";
import { clampHead, isEditableTarget } from "@/lib/uiHelpers";
import { StudioInspector, type StudioAct } from "./StudioInspector";
import { FindTool, type ToolHit } from "./FindTool";
import { MeterDesk } from "./MultiMeter";
import { RegionHost } from "./RegionHost";
import { SceneDesk } from "./SceneDesk";
import { DESK_TABS, StudioDesk, type DeskTab, type Pattern } from "./StudioDesk";
import ArrangeMap, { fitZoom } from "./ArrangeMap";
import { ChordLane } from "./ChordLane";
import { StudioVersions } from "./StudioVersions";
import { bytesOf, topsOf } from "@/lib/lightSound";
import { chordNotes, chordName } from "@/lib/studioChords";
import { writeMidi } from "@/lib/midiFile";
import { holdMemory, onFreeMemory } from "@/lib/memory";
import "./panels.css";
import { FxWindow, takeNotes, VstWindow, type Take } from "./PlugWindow";
import { type Insert } from "@/lib/fxPlugs";
import { ALL_VSTS, presetsFor, VST_META, type VstKind } from "@/lib/vstPresets";
import { nameSound, finger, fingersOff, flat, letGo, nothing, readLayer, takes, DRUMS_OF_FILES, type Beats } from "./clipSound";
import type { Cycle, Track } from "./track";
import { useClips, type Clips } from "./useClips";
import { ComposeDesk } from "./ComposeDesk";
import { forgetSong, useCompose } from "./useCompose";
import { MidiImport, openMidi, trackOf, type MidiFile } from "./MidiImport";
import Arrange, { type Act, type Tool } from "./Arrange";
import { HEAD_W } from "./Arrange";
import { AutoOverlay } from "./AutoOverlay";
import { BeatBar } from "./BeatBar";
import NoteEditor from "./NoteEditor";
import SoundShelf from "./SoundShelf";
import { TrackHead } from "./TrackHead";
import { DRUM_CHANNELS, DRUM_ROWS } from "@/lib/audio/vstDrumCore";
import { FAMILIES, familyOf, SHORT } from "@/lib/vstSounds";
import { VST_GATE } from "@/lib/vstGate";
import { beatList } from "@/lib/studioBeats";
import "./arrange.css";
import "./desk.css";
import "./shell.css";
import { newId, passes, type Clip } from "@/lib/studioClips";
import { perform, type Beat, type Shape } from "@/lib/studioBeats";
import { DRUM_KITS, type DrumKitId } from "@/lib/drumVoices";
import { keyOfNotes, renderLayer, type Layer, type LayerAt, type SongRead } from "@/lib/studioVstRender";
import { PIANO_CODES } from "../heldKeys";
import { Menu } from "./Menu";
import "./studio.css";
import "./styleMap.css";
import "./createLook.css";
import "./findTool.css";
import "./meter.css";
import "./scenes.css";
import "./region.css";

type DeckStemName = "drums" | "bass" | "vocals" | "other";
const grids = new WeakMap<AudioBuffer, { bpm: number; grid: { beat: number; phase: number } }>();
const gridOfSong = (b: AudioBuffer | null, s: Song | null): { beat: number; phase: number } => { // a song that is only silence starts on its first beat
  const bpm = s?.bpm || 124; if (!b || !s || isBlank(s)) return { beat: 60 / bpm, phase: 0 };
  const was = grids.get(b); if (was?.bpm === bpm) return was.grid; const grid = beatGrid(b.getChannelData(0), b.sampleRate, s.bpm); grids.set(b, { bpm, grid }); return grid;
};
const isBlank = (s: Song) => s.peaks.every((v) => v < 0.001), beatsOf = (g: { beat: number; phase: number }): Beats => ({ beat: g.beat, origin: g.phase % (4 * g.beat) });
const GHOST = "ghost";
const SHELF = FAMILIES.map(([f, name]) => ({ name, list: ALL_VSTS.filter((v) => familyOf(presetsFor(v)[0].category) === f).map((vst) => ({ vst, label: SHORT[vst] ?? VST_META[vst].title, hint: VST_META[vst].subtitle, hue: Number(/ ([\d.]+)\)?$/.exec(VST_META[vst].accent)?.[1] ?? 205) })) })).filter((f) => f.list.length);
const KITS = DRUM_KITS.map(({ id, label, hint }) => ({ id, label, hint })), BEATS = beatList(DRUM_ROWS), VOICES = DRUM_CHANNELS.map((c) => ({ midi: c.idx, name: c.name }));
const MACHINES = [{ id: "vstdrum", label: "Boîtes à rythmes", hint: "Treize machines, avec leur façade" }, { id: "vstplay", label: "Recréer un morceau", hint: "Un morceau entier rejoué par les instruments" }, { id: "vstremix", label: "Remix DM", hint: "Un morceau joué par les machines d'un album" }, { id: "vstfeed", label: "Vrais sons vers VST", hint: "Les vraies notes d'un morceau, dans un instrument" }, ...ALL_VSTS.map((v) => ({ id: VST_GATE[v], label: SHORT[v] ?? VST_META[v].title, hint: "La façade entière, avec les platines" }))];
const TOOLS: [Tool, string, string][] = [["pick", "Choisir et déplacer", "M5 3l13 8-6 1.500 3.500 6-2.500 1.500-3.500-6L5 18z"], ["pen", "Crayon : un clic crée un bloc", "M4 20l1-5L16 4l4 4L9 19zM14 6l4 4"], ["cut", "Ciseaux : un clic coupe un bloc", "M6 8a2.500 2.500 0 1 0 0-.1M6 16a2.500 2.500 0 1 0 0-.1M8 9l12 8M8 15l12-8"], ["erase", "Gomme : un clic efface un bloc", "M4 15l9-10 7 6-8 9H8zM9 10l7 6"], ["mute", "Muet : un clic éteint un bloc", "M4 10h4l5-4v12l-5-4H4zM16 9l5 6M21 9l-5 6"]];
const STEPS: [number, string][] = [[4, "Mesure"], [2, "2 temps"], [1, "1 temps"], [0.5, "1/2 temps"], [0.25, "1/4 de temps"], [0, "Libre"]];
const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"], FLATS: Record<string, string> = { Db: "C#", Eb: "D#", Gb: "F#", Ab: "G#", Bb: "A#" };
const scaleOf = (key?: string) => { const m = /^([A-G](?:#|b)?)\s*(m\b|min)?/i.exec(key ?? ""); if (!m) return null; const root = NAMES.indexOf(FLATS[m[1]] ?? m[1]); return root < 0 ? null : { root, steps: m[2] ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11], label: key! }; };
const recentOf = (): VstKind[] => { try { return (JSON.parse(localStorage.getItem("djsynth.studio.recent") ?? "[]") as VstKind[]).filter((v) => ALL_VSTS.includes(v)); } catch { return []; } }; // the track of an instrument that is only tried
const HUES: Record<string, number> = { vocals: 300, drums: 75, bass: 145, other: 245, guitar: 35, piano: 195 }, SONG = 245;
const OP: Record<Song["op"], string> = { new: "Créée", extend: "Prolongée", replace: "Passage refait", cut: "Montage", vary: "Variante", cover: "Reprise", import: "Vrai morceau", stems: "Mixage", inspired: "Inspirée", crop: "Extrait" };
const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
const why = (e: unknown, or: string) => (e instanceof Error && e.message ? e.message : or);
const track = (id: string, name: string, hue: number, buf: AudioBuffer, start = 0, p: Partial<Track> = {}): Track => ({ id, name, hue, buf, start, gain: 1, mute: false, solo: false, redo: false, stem: false, free: false, ...p });
const heard = (t: Track, all: Track[]) => (t.mute || (all.some((x) => x.solo) && !t.solo) ? 0 : t.gain);
const TRACK_HUES = [205, 150, 85, 35, 180, 120, 60, 15, 230]; // a colour for each track: the one that is used the least
const freeHue = (l: Track[]) => TRACK_HUES.reduce((a, h) => (l.filter((t) => t.hue === h).length < l.filter((t) => t.hue === a).length ? h : a));
const GM = [36, 38, 39, 37, 42, 46, 45, 49]; // the key of each drum in a MIDI file
interface Place { song: string; from?: string; keep?: Stereo; at: number; trim: number; redo: string[]; targetLen?: number; punchPassage?: boolean; matchRef?: Stereo; again?: StudioAct; nextTake?: { title: string; plan: Ask; source: Blob | null } }
const made: { place: Place | null; next: Ask | null; dnaParent: string | null } = { place: null, next: null, dnaParent: null }; // outlives screen
const setNext = (n: Ask | null) => { const was = made.next; made.next = n; return was; };
const setPlace = (p: Place | null) => { const was = made.place; made.place = p; return was; };
const setDnaParent = (id: string | null) => { const was = made.dnaParent; made.dnaParent = id; return was; };
const setBusMono = (node: AudioNode, mono: boolean) => {
  node.channelCount = mono ? 1 : 2;
  node.channelCountMode = mono ? "explicit" : "max";
};
const DNA_PARENTS_KEY = "djsynth.avastudio.dnalinks.v1";
const loadDnaLinks = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(DNA_PARENTS_KEY) ?? "{}"); } catch { return {}; } };
const saveDnaLink = (songId: string, parentId: string) => { try { const all = loadDnaLinks(); all[songId] = parentId; localStorage.setItem(DNA_PARENTS_KEY, JSON.stringify(all)); } catch { /* ignore */ } };

// time spent, time left and the hour it ends, while something is being made
function WorkClock({ since, expected, pct }: { since?: number; expected: number; pct: number }) {
  const [born] = useState(() => Date.now()), [now, setNow] = useState(born), from = since || born;
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  const spent = Math.max(0, (now - from) / 1000), left = remaining(spent, expected, pct), bar = Math.round(Math.min(97, Math.max(pct, expected ? (100 * spent) / (spent + left + 0.1) : 0)));
  return <><small className="lg-clock">{clockText(spent, expected, pct, new Date(now))}</small><div className="lg-progress" role="progressbar" aria-label="Avancement" aria-valuemin={0} aria-valuemax={100} aria-valuenow={bar}><i style={{ width: `${bar}%` }} /></div></>;
}

const DeckStems = ({ l, onPick }: { l: string; onPick: (k: DeckStemName) => void }) => (["drums", "bass", "vocals", "other"] as const).map((k) => <button key={k} type="button" className="hw-btn" onClick={() => onPick(k)}>Deck {l} : {STEM_FR[k] ?? k}</button>);
const wasOpen = (k: string, first = true) => { try { const v = localStorage.getItem(`djsynth.studio.${k}`); return v === null ? first : v !== "0"; } catch { return true; } };
type StudioProps = { engine: DJEngine; active?: boolean; onView?: (v: "tracks" | "cells") => void; machine?: ReactNode; onMachine: (id: string | null) => void; onLibraryChange: () => void; onOpen: (name: string, buf: AudioBuffer, bpm: number) => void };
const LAST = "djsynth.studio.last";
const desktop = { calm: () => true }, setCalm = (f: () => boolean) => { desktop.calm = f; }; // nothing is being made or recorded
// Out of sight for a minute and the Mac lacks memory: the studio is put away, and comes back on the same song. Only « Annuler » is lost.
export function AvaStudio(p: StudioProps) {
  const { active = true } = p, [asleep, setAsleep] = useState(false), left = useRef(0);
  useEffect(() => { left.current = Date.now(); }, [active]);
  if (active && asleep) setAsleep(false);
  useEffect(() => { if (active) return; const off = new AbortController(); onFreeMemory(() => { if (Date.now() - left.current > 60_000 && desktop.calm()) setAsleep(true); }, off.signal); return () => off.abort(); }, [active]);
  return asleep && !active ? null : <Studio {...p} />;
}
function Studio({ engine, active = true, onView, machine, onMachine, onLibraryChange, onOpen }: { engine: DJEngine; active?: boolean; onView?: (v: "tracks" | "cells") => void; machine?: ReactNode; onMachine: (id: string | null) => void; onLibraryChange: () => void; onOpen: (name: string, buf: AudioBuffer, bpm: number) => void }) {
  const [songs, setSongs] = useState<Song[]>([]), [encoder, setEncoder] = useState(false), [song, setSong] = useState<Song | null>(null), [tracks, setTracks] = useState<Track[]>([]);
  const [cycle, setCycle] = useState<Cycle | null>(null), [looping, setLooping] = useState(false), [head, setHead] = useState(0), [playing, setPlaying] = useState(false), [zoom, setZoom] = useState(24);
  const [busy, setBusy] = useState(""), [busyFor, setBusyFor] = useState(0), [past, setPast] = useState<{ song: string; tracks: Track[] }[]>([]), [future, setFuture] = useState<{ song: string; tracks: Track[] }[]>([]), [say, setSay] = useState(""), [find, setFind] = useState(""), [liked, setLiked] = useState(false), [real, setReal] = useState(false), [sure, setSure] = useState(""), [hush, setHush] = useState("");
  const [selectedTrackId, setSelectedTrackId] = useState<string | null>(null);
  const [side, setSide] = useState(() => wasOpen("side")), [tools, setTools] = useState(() => wasOpen("tools", false)); // the two panels, open or folded as they were left
  const fold = (k: "side" | "tools" | "wide", v: boolean) => { ({ side: setSide, tools: setTools, wide: setWide })[k](v); try { localStorage.setItem(`djsynth.studio.${k}`, v ? "1" : "0"); } catch { /* full */ } };
  const [metroOn, setMetroOn] = useState(false);
  const [countIn, setCountIn] = useState(true);
  const [monoCheck, setMonoCheck] = useState(false);
  useEffect(() => {
    setBusMono(engine.masterIn, monoCheck);
    return () => setBusMono(engine.masterIn, false);
  }, [engine, monoCheck]);
  const [recording, setRecording] = useState(false);
  const [showAuto, setShowAuto] = useState(false);
  const [midi, setMidi] = useState<MidiFile | null>(null), [shelf, setShelf] = useState<"sounds" | "beats" | "machines">("sounds"), [lib, setLib] = useState<"songs" | "shelf">("shelf"), [recent, setRecent] = useState<VstKind[]>(recentOf), [low, setLow] = useState<"notes" | "desk" | "block" | "scenes" | "meter" | null>(null), [jamming, setJamming] = useState(false), [lowH, setLowH] = useState(438), [desk, setDesk] = useState<DeskTab>("smart"), [tall, setTall] = useState(64), [follow, setFollow] = useState(true), [wide, setWide] = useState(() => wasOpen("wide")), [room, setRoom] = useState(1400), [trackMenu, setTrackMenu] = useState<{ x: number; y: number; id: string } | null>(null), [heardBeat, setHeardBeat] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null), beatNode = useRef<AudioBufferSourceNode | null>(null);
  useEffect(() => { // the whole window under the bar of the app, like any music program
    const el = root.current; if (!el || !active) return;
    const fit = () => { el.style.height = `${Math.max(480, innerHeight - (wide ? 0 : el.getBoundingClientRect().top + scrollY) - (wide ? 0 : 6))}px`; };
    const all = () => { fit(); setRoom(innerWidth); }; all(); addEventListener("resize", all); const o = new ResizeObserver(fit); o.observe(document.body.querySelector("header") ?? document.body); return () => { removeEventListener("resize", all); o.disconnect(); };
  }, [active, wide]);
  const [main, setMain] = useState<AudioBuffer | null>(null), [composing, setComposing] = useState(false), [opening, setOpening] = useState(0); // opening: one more each time a song is put on the table
  const [inspireSignal, setInspireSignal] = useState<{ songId: string; seq: number } | null>(null);
  const [personaSignal, setPersonaSignal] = useState<{ personaId: string; seq: number } | null>(null);
  const [personaRev, setPersonaRev] = useState(0);
  const [dnaLinks, setDnaLinks] = useState<Record<string, string>>(() => loadDnaLinks());
  const [markers, setMarkers] = useState<StudioMarker[]>([]);
  const [markerLabel, setMarkerLabel] = useState("Drop");
  const [player] = useState(() => new StudioPlayer(engine.ctx, engine.masterIn)), [live] = useState(() => new LiveMusic(engine.ctx, engine.masterIn)), [metro] = useState(() => new StudioMetronome(engine.ctx, engine.masterIn)), [mic] = useState(() => new StudioMicRecorder()), abort = useRef<AbortController | null>(null), opened = useRef<string | null>(null), sound = useRef<AudioBuffer | null>(null), heads = useRef(0);
  const blankSong = !!song && isBlank(song), sounding = Math.max(1, ...tracks.map((t) => t.start + t.buf.duration)), total = Math.max(sounding, blankSong ? song.seconds : 0), bpm = song?.bpm ?? 0, rate = engine.ctx.sampleRate;
  const activeTrackId = tracks.some((t) => t.id === selectedTrackId) ? selectedTrackId : (tracks[0]?.id ?? null);

  const refresh = useCallback(async () => { try { const d = await songList(); setSongs(d.songs); setEncoder(d.encoder); return d.songs; } catch (e) { setSay(why(e, "Le studio ne répond pas.")); return []; } }, []);
  const reopen = useRef<(s: Song) => void>(() => undefined);
  useEffect(() => { // the song of the last time is on the table again
    const id = setTimeout(() => void refresh().then((l) => { let last: string | null = null; try { last = localStorage.getItem(LAST); } catch { /* none */ } const s = l.find((y) => y.id === last); if (s && !opened.current && !made.place) reopen.current(s); }), 0); return () => clearTimeout(id);
  }, [refresh]);
  useEffect(() => { try { if (song) localStorage.setItem(LAST, song.id); } catch { /* full */ } }, [song]);
  useEffect(() => () => { player.stop(); live.stop(); metro.stop(); mic.abort(); abort.current?.abort(); }, [player, live, metro, mic]);
  useEffect(() => {
    if (active) return;
    player.stop();
    live.stop();
    metro.stop();
    mic.abort();
    const id = setTimeout(() => {
      setPlaying(false);
      setRecording(false);
    }, 0);
    return () => clearTimeout(id);
  }, [active, player, live, metro, mic]);

  // ---- transport
  const showPattern = (p: { id: string; of: Pattern }) => { setPattern(p); setDesk(p.of.roll ? "roll" : p.of.rack ? "rack" : "vst"); setLow("desk"); };
  const level = useCallback((t: Track, list: Track[]) => (hush.includes(t.id) ? 0 : heard(t, list)), [hush]);
  const gridOf = useRef(() => ({ beat: 0.5, phase: 0 })), [master, setMaster] = useState<Insert[]>([]), [plug, setPlug] = useState<{ id: string; uid: string } | null>(null); // master: the effects of the whole mix; plug: the window that is open, uid "vst" for the instrument, id "" for the whole mix
  const [hearing, setHearing] = useState(false), [ab, setAb] = useState<(AB & { of: string }) | null>(null), latest = useRef(tracks), songNow = useRef<Song | null>(null), bench = useRef<Clips | null>(null); // hearing: an instrument is tried over the song, on a track that is not laid
  useEffect(() => { latest.current = tracks; }, [tracks]);
  useEffect(() => { songNow.current = song; }, [song]);
  const show = (l: Track[]) => { latest.current = l; setTracks(l); };
  const start = useCallback((at: number, list = tracks, loop = looping ? cycle : null) => {
    player.setGrid(gridOf.current);
    player.play(list.map((t) => ({ id: t.id, buf: t.buf, start: t.start, level: level(t, list), strip: t.strip })), at, loop, bpm || 120);
    setPlaying(true); setJamming(false); setHearing(list.some((t) => t.id === GHOST));
  }, [player, tracks, looping, cycle, level, bpm, setJamming]);
  useEffect(() => { tracks.forEach((t) => player.level(t.id, level(t, tracks))); }, [player, tracks, level]);
  const stop = useCallback(() => { player.stop(); metro.stop(); const p = Math.min(player.position(), total); heads.current = p; setHead(p); setPlaying(false); setJamming(false); setHearing(false); }, [player, metro, total, setJamming]);
  const jam = () => { player.setGrid(gridOf.current); player.jam(tracks.map((t) => ({ id: t.id, buf: t.buf, start: t.start, level: level(t, tracks), strip: t.strip })), bpm || 120); setPlaying(true); setJamming(true); };
  const seek = (t: number) => { heads.current = t; setHead(t); if (playing) start(t); };
  const toggle = () => { if (playing) return stop(); if (tracks.length) start(looping && cycle ? cycle.a : head >= total - 0.1 ? 0 : head); };
  useEffect(() => { if (!playing) return; const id = setInterval(() => { const p = player.position(); if (p >= total) { player.stop(); metro.stop(); heads.current = 0; setHead(0); setPlaying(false); } else setHead(p); }, 100); return () => clearInterval(id); }, [playing, player, metro, total]);
  const put = (next: Track[]) => { // a track added, removed or moved needs the players again; a new sound only its own
    const now = latest.current, same = next.length === now.length && next.every((t, i) => t.id === now[i].id);
    show(next);
    if (player.playing && !same) start(player.position(), next);
    else next.forEach((t, i) => { if (t.buf !== now[i]?.buf || t.start !== now[i]?.start) player.swap(t.id, t.buf, t.start); if (t.strip !== now[i]?.strip) player.setStrip(t.id, t.strip); });
  };

  // ---- songs
  const open = async (s: Song, keep = false) => {
    const at = keep ? player.position() : 0, was = keep && playing;
    abort.current?.abort(); player.stop(); setPlaying(false); setSure("");
    setBusy(`Ouverture de « ${s.title} »…`); opened.current = s.id;
    try {
      const buf = await songSound(engine.ctx, s.id);
      if (opened.current !== s.id) return;
      sound.current = buf; setMain(buf); songNow.current = s; setPast([]); setFuture([]); nameSound(buf, `song:${s.id}`); letGo(bench.current!.kept());
      const list = isBlank(s) ? [] : [track("song", s.title, SONG, buf)], p = clampHead(at, buf.duration);
      setSong(s); show(list); setOpening((n) => n + 1); setSelectedTrackId("song"); setMarkers(loadMarkers(s.id)); setHead(p); heads.current = p; setSay("");
      if (!keep) { setCycle(null); setZoom(24); setMaster([]); player.setMaster([]); }
      setPlug(null);
      if (was) start(p, list, null);
    } catch (e) { setSay(why(e, "Cette chanson ne se lit pas.")); } finally { if (opened.current === s.id) setBusy(""); }
  };
  useEffect(() => { reopen.current = (s) => void open(s); });
  const bring = async (name: string, get: () => Promise<ArrayBuffer | AudioBuffer>, op: Song["op"] = "import", known: (string | undefined)[] = []) => { // a real song joins the studio
    setBusy(`Import de « ${name} »…`);
    try {
      const raw = await get(), sources = [...known, raw instanceof ArrayBuffer ? await sha1Hex16(raw) : ""].filter((h): h is string => !!h), sound = raw instanceof ArrayBuffer ? new Blob([raw.slice(0)]) : wavOf(stereo(raw), raw.sampleRate), buf = raw instanceof ArrayBuffer ? await engine.ctx.decodeAudioData(raw) : raw;
      const key = detectKey(buf), s = await addSong(sound, { title: titleOf(name), op, sources, bpm: detectBPM(buf), key: key ? keyOf(key.camelot) : "" });
      await refresh(); setReal(false); setBusy(""); await open(s);
    } catch (e) { setBusy(""); setSay(why(e, "Ce morceau ne se lit pas.")); }
  };
  const edit = async (s: Song, p: Parameters<typeof changeSong>[1]) => { try { const { song: n } = await changeSong(s.id, p); setSongs((l) => l.map((x) => (x.id === n.id ? n : x))); setSong((x) => (x?.id === n.id ? n : x)); } catch (e) { setSay(why(e, "Changement impossible.")); } };
  const erase = async (s: Song) => {
    if (sure !== s.id) return setSure(s.id);
    try { await removeSong(s.id); void forgetSong(s.id).catch(() => {}); if (song?.id === s.id) { stop(); setSong(null); show([]); opened.current = null; try { localStorage.removeItem(LAST); } catch { /* none */ } } setSure(""); await refresh(); setSay(`« ${s.title} » est effacée.`); } catch (e) { setSay(why(e, "Impossible de l'effacer.")); }
  };

  // ---- what the engines give back
  const ofOpen = song ? `${song.id}|${song.title}|${song.sources?.join() ?? ""}` : "", [ready, setReady] = useState<{ of: string; list: StemsReady[] }>({ of: "", list: [] }), stemsReady = ready.of === ofOpen ? ready.list : [];
  useEffect(() => { // stems made anywhere in DJSynth are used again
    if (!song) return;
    let gone = false;
    void findStems(song).then((list) => { if (!gone) setReady({ of: ofOpen, list }); });
    return () => { gone = true; };
  }, [song, ofOpen, busy]);
  const landed = async (d: GenDone) => {
    const list = await refresh();
    if (d.plan.studio) {
      if (d.plan.studio.op === "encode") { const s = list.find((x) => x.id === d.plan.studio!.song); if (s && opened.current === s.id) setSong(s); const next = setNext(null); if (next && next.studio?.song === s?.id) return void create("acemusic", `Étape 2 sur 2 : ${next.studio!.title}`, next, null); return setSay("Morceau analysé : tu peux le prolonger, refaire un passage ou le varier."); }
      const dnaFrom = setDnaParent(null);
      if (dnaFrom && list.length) {
        const count = d.plan.studio.count || 1;
        for (const created of list.slice(0, count)) saveDnaLink(created.id, dnaFrom);
        setDnaLinks(loadDnaLinks());
      }
      if (list[0]) { await open(list[0], list[0].parent !== null && list[0].parent === opened.current); setSay(dnaFrom ? "Nouveau morceau inspiré prêt : compare avec l'original." : "C'est prêt."); }
      return;
    }
    const w = setPlace(null);
    try {
      const buf = await engine.ctx.decodeAudioData(d.bytes.slice(0)), part = stereo(buf), skip = w ? Math.round(Math.min(w.trim, Math.max(0, buf.duration - 1)) * rate) : 0;
      const gain = d.plan.engine === "ace" && d.source ? matchGain(stereo(await engine.ctx.decodeAudioData(await d.source.arrayBuffer())), part) : 0.8;
      if (w?.song === "") {
        const whole = w.keep ? wavOf(mixParts([{ data: part, gain }, { data: w.keep, gain: 1 }]), rate) : new Blob([d.bytes]), s = await addSong(whole, { title: d.name.slice(0, 80), op: w.from ? "inspired" : "new", parent: w.from || null, style: d.plan.prompt, lyrics: d.plan.lyrics, language: d.plan.language, bpm: d.plan.bpm, key: d.plan.key });
        await refresh(); await open(s);
        if (w.nextTake) {
          const nt = w.nextTake;
          setPlace({ song: "", from: w.from, keep: w.keep, at: 0, trim: 0, redo: [] });
          void create("acemusic", nt.title, nt.plan, nt.source);
          return setSay("Version 1 prête — calcul de la version 2…");
        }
        return setSay(w.from ? "C'est prêt. « Écouter l'original » permet de comparer." : "C'est prêt.");
      }
      if (!w || w.song !== opened.current) { await addSong(new Blob([d.bytes]), { title: d.name, op: "stems", bpm: d.plan.bpm, key: d.plan.key }); await refresh(); return setSay(`« ${d.name} » est dans la bibliothèque du studio.`); }
      const rawPart: Stereo = [part[0].slice(skip), part[1].slice(skip)];
      const shaped: Stereo = w.targetLen && w.targetLen > 0 ? tileStereo(rawPart, Math.round(w.targetLen * rate)) : rawPart;
      const finalGain = w.matchRef ? matchGain(w.matchRef, shaped) : gain;
      const out = toBuffer(engine.ctx, shaped);
      const id = `made-${crypto.randomUUID()}`;
      {
        const all = latest.current;
        setPast((l) => [...l.filter((x) => x.song === w.song), { song: w.song, tracks: bench.current!.past(all) }].slice(-6));
        const updated = all.map((t) => {
          if (!w.redo.includes(t.id)) return t;
          if (shouldPunchTrack(t.start, t.buf.duration, w.at, out.duration, !!w.punchPassage)) {
            const fromSample = Math.round((w.at - t.start) * rate);
            const toSample = Math.round((w.at + out.duration - t.start) * rate);
            return { ...flat(t, toBuffer(engine.ctx, punchOutPassage(stereo(t.buf), fromSample, toSample))), redo: false };
          }
          return { ...t, mute: true, redo: false };
        });
        put([...updated, track(id, d.name, d.plan.engine === "ace" ? 330 : 100, out, w.at, { gain: finalGain, free: true })]);
        if (w.redo.length) setAb({ of: w.song, made: id, name: d.name, hear: "new", again: w.again, was: all.flatMap((t, i) => (w.redo.includes(t.id) ? [{ id: t.id, old: { buf: t.buf, mute: t.mute }, now: { buf: updated[i].buf, mute: updated[i].mute } }] : [])) }); // both can be heard, one after the other
      }
      stop();
      setSay(
        w.redo.length
          ? w.punchPassage && (w.at > 0.5 || w.at + out.duration < total - 0.5)
            ? `Remplacement posé sur le passage (${clock(w.at)}–${clock(w.at + out.duration)}). L'original reste intact avant/après (⌘Z pour annuler).`
            : "Piste remplacée sur tout le morceau ; l'originale est coupée (M) : compare avec M ou annule avec ⌘Z."
          : `Nouvelle couche « ${d.name} » posée à ${clock(w.at)} : glisse-la pour la déplacer.`,
      );
    } catch (e) { setSay(why(e, "Le son créé ne se lit pas.")); }
  };
  const gen = useMusicGen("acemusic", (d) => void landed(d));

  // ---- the beats of the open song, and what can be undone
  const place = useCallback((now?: number) => (player.playing ? player.position(now) : heads.current), [player]);
  const grid = () => gridOfSong(sound.current, songNow.current), beatsNow = (): Beats => beatsOf(grid()), g0 = beatsOf(gridOfSong(main, song));
  useEffect(() => { gridOf.current = grid; });
  const keepPast = () => { const s = songNow.current; if (s) { const was = bench.current!.past(latest.current); setPast((l) => [...l.filter((x) => x.song === s.id), { song: s.id, tracks: was }].slice(-40)); setFuture([]); } };
  const goBack = (l: Track[]) => { const { list, todo } = bench.current!.back(l); put(list); todo.forEach((id) => void bench.current!.remake(id)); };
  useEffect(() => {
    if (!playing || !metroOn) {
      metro.stop();
      return;
    }
    const g = gridOf.current();
    metro.start(() => player.position(), g.beat, g.phase);
    return () => metro.stop();
  }, [playing, metroOn, metro, player]);
  const bufferOf = (s: Stereo) => toBuffer(engine.ctx, s), [pattern, setPattern] = useState<{ id: string; of: Pattern } | null>(null);
  const first = () => { const g = grid(), bar = 4 * g.beat; return Math.max(0, g.phase + (cycle ? Math.round((cycle.a - g.phase) / g.beat) * g.beat : Math.floor((head - g.phase) / bar + 0.125) * bar)); }; // the beat where the passage starts, or the bar of the playhead
  const nameFor = (name: string, id = "") => { const used = tracks.flatMap((t) => (t.id === id ? [] : [t.name])); let n = 1, s = name; while (used.includes(s)) s = `${name} ${++n}`; return s; };
  const lay = (name: string, hue: number, make: (beat: number, bars: number) => Stereo, of: Pattern, heardAt: number | null): string | null => { // a pattern along the passage, on the real beats; heardAt: where its notes were taken from
    if (!song) { setSay("Ouvre d'abord une chanson."); return null; }
    const { beat } = grid(), at = cycle ? first() : (heardAt ?? first()), bars = Math.max(1, Math.round((cycle ? cycle.b - at : Math.min(8 * 4 * beat, total - at)) / (4 * beat))), t = track(`made-${crypto.randomUUID()}`, nameFor(name), hue, bufferOf(make(beat, bars)), at, { gain: 0.9, free: true, ...of });
    keepPast(); put([...tracks, t]);
    setSay(`${bars} mesure${bars > 1 ? "s" : ""} posée${bars > 1 ? "s" : ""}. Glisse la piste pour la déplacer, et change ton motif en bas : elle suit.`);
    return t.id;
  };

  // ---- the tools of the inspector
  const pass = cycle ?? { a: 0, b: total }, mix = (list: Track[], a = 0, b = total, all = list) => mixdown(list.map((t) => ({ buf: t.buf, start: t.start, gain: heard(t, all) })), a, b, rate);
  const mixAsync = (list: Track[], a = 0, b = total, all = list, o: { master?: Insert[]; tail?: boolean } = { master }) =>
    renderMixOffline(
      list.map((t) => ({ id: t.id, buf: t.buf, start: t.start, level: heard(t, all), strip: t.strip })),
      a,
      b,
      rate,
      60 / grid().beat,
      { phase: grid().phase, ...o },
    );
  const keepLive = async () => { // what was just played: a track of the open song, or a song of its own
    const buf = live.take(), name = `En direct · ${live.styles.map((s) => s.name).join(" + ")}`.slice(0, 80);
    if (!buf) return setSay("Laisse jouer au moins une seconde.");
    if (song) { put([...tracks, track(`made-${crypto.randomUUID()}`, name, 100, buf, playing ? Math.max(0, player.position() - buf.duration) : head, { free: true })]); return setSay("Nouvelle piste ajoutée : glisse-la pour la placer."); }
    live.stop(); await bring(name, async () => buf, "stems");
  };
  const stemsOf = async (six: boolean, from: number, to: number): Promise<Track[] | null> => { // those already made, or a new separation; they take the place of the song on the tracks
    const main = sound.current, ac = (abort.current = new AbortController());
    if (!song || !main) return null;
    const end = Math.min(main.duration, to), ready = stemsReady.some((s) => !six || s.model === "htdemucs_6s");
    setBusyFor(ready ? 6 : 10 + 0.4 * (end - from)); setBusy(ready ? "Ouverture des stems…" : "Séparation des stems…");
    try {
      let stems = await openStems(engine.ctx, stemsReady, six, main, from, end, song.sourceAt ?? 0, ac.signal);
      if (!stems) {
        const piece = engine.ctx.createBuffer(2, Math.round((end - from) * rate), rate);
        stereo(main).forEach((c, i) => piece.copyToChannel(c.slice(Math.round(from * rate), Math.round(end * rate)), i));
        const made = await separateStems(engine.ctx, piece, six ? "htdemucs_6s" : "htdemucs", ac.signal, (p) => setBusy(`Séparation des stems… ${p === null ? "" : `${Math.round(p)} %`}`));
        stems = made.stems;
        if (from === 0 && end === main.duration && !song.sourceAt) await edit(song, { sources: [made.hash, ...(song.sources ?? [])] }); // not separated again
      }
      if (opened.current !== song.id) return null;
      stems.forEach((s) => nameSound(s.buf, `stem:${six ? 6 : 4}:${s.name}:${from}:${end}`));
      const list = stems.map((s) => track(s.name, STEM_FR[s.name] ?? s.name, HUES[s.name] ?? 245, s.buf, from, { stem: true }));
      if (from > 0.1 || end < main.duration - 0.1) { // only a passage was opened: the rest of the song still plays around it
        const rest = engine.ctx.createBuffer(2, main.length, rate);
        stereo(main).forEach((c, i) => { rest.copyToChannel(c as Float32Array<ArrayBuffer>, i); rest.getChannelData(i).fill(0, Math.round(from * rate), Math.round(end * rate)); });
        nameSound(rest, `rest::${from}:${end}`);
        list.push(track("rest", "Reste du morceau", SONG, rest));
      }
      put([...list, ...latest.current.filter((t) => t.free || t.clips)]);
      return list;
    } catch (e) { if (!ac.signal.aborted) setSay(why(e, "La séparation a échoué.")); return null; } finally { setBusy(""); setBusyFor(0); }
  };
  const partsOf = async (names: string[], from: number, len: number): Promise<Track[] | null> => { // the tracks of these names, opened when they are not there or do not cover the passage
    const pick = (all: Track[]) => all.filter((t) => names.includes(t.id) || (names.includes("other") && t.stem && (t.id === "guitar" || t.id === "piano"))), have = pick(tracks);
    if (have.length && names.every((n) => tracks.some((t) => t.id === n)) && have.every((t) => t.free || (t.start <= from + 0.5 && t.start + t.buf.duration >= from + len - 0.5))) return have;
    const all = await stemsOf(names.some((n) => n === "guitar" || n === "piano"), from, pass.b - from - len < 1 ? pass.b : from + len);
    return all && pick([...all, ...tracks.filter((t) => t.free)]);
  };
  const studio = async (plan: Ask) => { // one press does it all: the mix is kept, the song is listened to, then the work is done
    const ask = plan.studio!;
    let on = song;
    if (song && ask.op !== "new" && ask.op !== "encode") {
      const whole = !master.some((x) => x.on) && tracks.every((t) => !t.free && !t.mute && !t.solo && t.gain === 1 && !isStripActive(t.strip)); // untouched stems are the song itself
      if (!whole) {
        setBusy("Enregistrement du mixage…");
        try { on = await addSong(wavOf(await mixAsync(tracks), rate), { title: `${song.title} · mixage`, op: "stems", parent: song.id, style: song.style, lyrics: song.lyrics, language: song.language, bpm: song.bpm, key: song.key }); await refresh(); setBusy(""); await open(on); } catch (e) { setBusy(""); return setSay(why(e, "Enregistrement impossible.")); }
      }
      if (!on!.editable) {
        setNext({ ...plan, studio: { ...ask, song: on!.id } });
        return void create("acemusic", `Étape 1 sur 2 : écoute de « ${on!.title} »`, { ...plan, studio: { ...ask, op: "encode", song: on!.id, count: 1 } }, null);
      }
    }
    void create("acemusic", ask.title, { ...plan, studio: { ...ask, song: ask.op === "new" ? "" : on!.id } }, null);
  };
  const act = async (a: StudioAct) => {
    setSay(""); setNext(null);
    if (a.do === "live") return void keepLive();
    if (a.do === "layer") return showPattern({ id: "", of: {} });
    if (a.do === "undo") {
      const last = past.findLast((x) => x.song === song?.id);
      if (last && song) {
        setPast((l) => l.filter((x) => x !== last));
        setFuture((f) => [...f.filter((x) => x.song === song.id), { song: song.id, tracks: bench.current!.past(latest.current) }].slice(-40));
        goBack(last.tracks);
        setSay("Changement annulé (⇧⌘Z pour rétablir).");
      }
      return;
    }
    if (a.do === "fx") { // heard at once, even while it plays
      const g = grid(), from = cycle?.a ?? 0, to = cycle?.b ?? total, on = a.ids.length ? a.ids : tracks.map((t) => t.id);
      keepPast();
      put(tracks.map((t) => { const x = Math.round((from - t.start) * rate), y = Math.round((to - t.start) * rate); if (!on.includes(t.id) || y <= 0 || x >= t.buf.length) return t; const first = t.start + Math.max(0, x) / rate; return { ...(t.clips ? flat(t, t.buf) : t), rack: undefined, roll: undefined, buf: bufferOf(onPassage(stereo(t.buf), x, y, (p) => applyFx(p, a.kind, a.amount, rate, { beat: g.beat, phase: (((g.phase - first) % (4 * g.beat)) + 4 * g.beat) % (4 * g.beat) - 4 * g.beat }), rate)) }; }));
      return setSay(`${FX.find(([k]) => k === a.kind)![1]} appliqué.`);
    }
    if (a.do === "master" || a.do === "normalize" || a.do === "width" || a.do === "fade" || a.do === "trim" || a.do === "reverse") {
      if (!song || !tracks.length) return;
      keepPast();
      const applyTransform = (st: Stereo): Stereo =>
        a.do === "master"
          ? applyClubMaster(st, rate, a.preset)
          : a.do === "normalize"
            ? normalizeStereo(st, a.ceilingDb)
            : a.do === "width"
              ? applyStereoWidth(st, a.width, rate)
              : a.do === "fade"
                ? applyFade(st, rate, a.fadeIn, a.fadeOut)
                : a.do === "trim"
                  ? trimSilence(st, rate)
                  : reverseStereo(st);
      if (a.do === "reverse" && cycle) {
        const from = cycle.a, to = cycle.b;
        put(tracks.map((t) => {
          const x = Math.round((from - t.start) * rate), y = Math.round((to - t.start) * rate);
          if (y <= 0 || x >= t.buf.length) return t;
          return flat(t, bufferOf(onPassage(stereo(t.buf), x, y, reverseStereo, rate)));
        }));
        return setSay(`Passage inversé (${clock(from)}–${clock(to)} · ⌘Z pour annuler).`);
      }
      if (tracks.length === 1) {
        put(tracks.map((t) => (flat(t, bufferOf(applyTransform(stereo(t.buf)))))));
      } else {
        const processed = applyTransform(mix(tracks));
        put([track("song", `${song.title} · master`, SONG, bufferOf(processed))]);
      }
      return setSay(
        a.do === "master"
          ? `Master « ${a.preset} » appliqué (⌘Z pour annuler).`
          : a.do === "normalize"
            ? `Normalisé à ${a.ceilingDb} dBFS.`
            : a.do === "width"
              ? `Largeur stéréo réglée à ${Math.round(a.width * 100)} %.`
              : a.do === "fade"
                ? `Fondus appliqués (${a.fadeIn}s / ${a.fadeOut}s).`
                : a.do === "trim"
                  ? "Silences d'intro/outro recadrés (⌘Z pour annuler)."
                  : "Audio inversé (⌘Z pour annuler).",
      );
    }
    if (playing) stop();
    if (a.do === "studio") {
      setDnaParent(a.refId ?? null);
      return void studio(a.plan);
    }
    if (a.do === "inspire") { // a new song from any studio song (audio-guided or fast standalone)
      if (!a.refId) {
        const nextTake = a.count > 1 ? { title: `${a.title} (2)`, plan: a.plan, source: null } : undefined;
        setPlace({ song: "", at: 0, trim: 0, redo: [], nextTake });
        return void create("acemusic", a.count > 1 ? `${a.title} (1)` : a.title, a.plan, null);
      }
      const refSong = songs.find((s) => s.id === a.refId) ?? song;
      if (!refSong) return;
      const isOpen = refSong.id === song?.id;
      let srcBlob: Blob | null = null;
      let keepAudio: Stereo | undefined;
      if (isOpen) {
        const names = Object.keys(a.use), kept = names.filter((n) => a.use[n] === "keep"), all = names.every((n) => a.use[n] === "in"), list = all ? tracks : await partsOf(names.filter((n) => a.use[n] !== "out"), pass.a, a.plan.seconds);
        if (!list) return;
        const isKept = (t: Track) => kept.includes(t.id) || (kept.includes("other") && (t.id === "guitar" || t.id === "piano")), some = (l: Track[]) => mixdown(l.map((t) => ({ buf: t.buf, start: t.start, gain: all ? heard(t, list) : 1 })), pass.a, pass.a + a.plan.seconds, rate);
        keepAudio = kept.length ? some(list.filter(isKept)) : undefined;
        srcBlob = wavOf(some(list.filter((t) => !isKept(t))), rate);
      } else {
        setBusy(`Lecture de « ${refSong.title} »…`);
        try {
          const refBuf = await songSound(engine.ctx, refSong.id);
          srcBlob = wavOf(mixdown([{ buf: refBuf, start: 0, gain: 1 }], 0, a.plan.seconds, rate), rate);
        } catch (e) {
          setBusy("");
          return setSay(why(e, "Impossible de lire le morceau de référence."));
        } finally {
          setBusy("");
        }
      }
      const baseTitle = a.title || `${refSong.title} · inspirée`;
      const nextTake = a.count > 1 ? { title: `${baseTitle} (2)`, plan: a.plan, source: srcBlob } : undefined;
      setPlace({ song: "", from: refSong.id, keep: keepAudio, at: 0, trim: 0, redo: [], nextTake });
      return void create("acemusic", a.count > 1 ? `${baseTitle} (1)` : baseTitle, a.plan, srcBlob);
    }
    if (!song) return;
    if (a.do === "separate") { if (await stemsOf(a.six, pass.a, pass.b)) setSay(stemsReady.length ? "Stems déjà prêts : rien n'a été recalculé." : "Règle chaque piste, ou refais-en une dans un autre style."); return; }
    if (a.do === "remake") {
      const span = resolveRemixSpan(a.scope ?? (cycle ? "passage" : "whole"), total, cycle, REMAKE_MAX);
      if (span.len < 10) return setSay("Choisis un passage d'au moins 10 secondes.");
      const own = a.ids?.length ? tracks.filter((t) => a.ids!.includes(t.id)) : tracks, list = a.parts.length ? await partsOf(a.parts, span.from, span.len) : own;
      if (list && !list.length) return setSay("Ces pistes ne sont plus dans le morceau.");
      if (!list) return;
      setPlace({ song: song.id, at: span.from, trim: 0, redo: list.map((t) => t.id), punchPassage: true, again: a });
      return void create("acemusic", `Refait · ${a.name}`, { engine: "ace", prompt: a.style, lyrics: "", language: "unknown", bpm: song.bpm, key: song.key, seconds: span.len, strength: a.near }, wavOf(mixdown(list.map((t) => ({ buf: t.buf, start: t.start, gain: a.parts.length ? t.gain : heard(t, list) })), span.from, span.from + span.len, rate), rate));
    }
    if (a.do === "melody") {
      const bar = bpm > 0 ? 240 / bpm : 2, at = cycle ? cycle.a : snap(head, bpm / 4), len = cycle ? cycle.b - cycle.a : Math.min(8 * bar, Math.max(bar, total - at));
      const s = writeMelody(a.play, a.voice, song.key, bpm, len, crypto.getRandomValues(new Uint32Array(1))[0], rate, a.octave), buf = engine.ctx.createBuffer(2, s[0].length, rate);
      s.forEach((c, i) => buf.copyToChannel(c as Float32Array<ArrayBuffer>, i));
      keepPast();
      put([...latest.current, track(`made-${crypto.randomUUID()}`, a.name, 190, buf, at, { gain: 0.8, free: true })]);
      return setSay("Nouvelle piste ajoutée : glisse-la pour la placer.");
    }
    if (a.do === "loop") {
      if (a.mode === "follow") {
        const after = Math.min(10, head);
        setPlace({ song: song.id, at: head, trim: after, redo: [] });
        return void create("acemusic", a.name, { engine: "musicgen", prompt: a.prompt, lyrics: "", language: "unknown", bpm: song.bpm, key: song.key, seconds: a.seconds, strength: 0 }, wavOf(mix(tracks, head - after, head), rate));
      }
      const craftPlan = resolveCraftTarget(a.mode, head, total, cycle, a.seconds, a.fillPassage);
      const { atPos, targetLen, punchPassage } = craftPlan;
      if (a.mode === "replace") {
        const replaceAll = !a.target || a.target === "__all__";
        const spanLen = targetLen ?? a.seconds;
        const targetTracks = replaceAll ? tracks : await partsOf([a.target], atPos, spanLen);
        if (!targetTracks || !targetTracks.length) return;
        const refSlice = mixdown(targetTracks.map((t) => ({ buf: t.buf, start: t.start, gain: replaceAll ? heard(t, targetTracks) : t.gain })), atPos, atPos + spanLen, rate);
        setPlace({
          song: song.id,
          at: atPos,
          trim: 0,
          redo: targetTracks.map((t) => t.id),
          targetLen,
          punchPassage,
          matchRef: refSlice,
        });
        return void create("acemusic", a.name, { engine: "musicgen", prompt: a.prompt, lyrics: "", language: "unknown", bpm: song.bpm, key: song.key, seconds: a.seconds, strength: 0 }, null);
      }
      setPlace({ song: song.id, at: atPos, trim: 0, redo: [], targetLen });
      return void create("acemusic", a.name, { engine: "musicgen", prompt: a.prompt, lyrics: "", language: "unknown", bpm: song.bpm, key: song.key, seconds: a.seconds, strength: 0 }, null);
    }
    // what needs no engine: the mix as a new song, the passage alone, the song without it
    setBusy("Enregistrement…");
    try {
      const all = await mixAsync(tracks), sound = a.do === "bounce" ? all : a.do === "crop" ? await mixAsync(tracks, pass.a, pass.b) : (a.do === "twice" ? twice : without)(all, Math.round(pass.a * rate), Math.round(pass.b * rate));
      const s = await addSong(wavOf(sound, rate), { title: `${song.title} · ${a.do === "bounce" ? "mixage" : a.do === "crop" ? "extrait" : a.do === "twice" ? "doublé" : "coupé"}`, op: a.do === "bounce" ? "stems" : a.do === "crop" ? "crop" : "cut", parent: song.id, style: song.style, lyrics: song.lyrics, language: song.language, bpm: song.bpm, key: song.key, ...(a.do === "crop" ? { sources: [...new Set([...stemsReady.map((x) => x.hash), ...(song.sources ?? [])])], sourceAt: (song.sourceAt ?? 0) + pass.a } : {}) });
      await refresh(); setBusy(""); await open(s);
    } catch (e) { setBusy(""); setSay(why(e, "Enregistrement impossible.")); }
  };

  // ---- the mix goes out
  const send = async (where: "A" | "B" | "lib" | "wav" | "mp3" | "midi" | "atelier" | "stems" | "clone") => {
    if (!song) return;
    const name = song.title;
    if (where === "midi") {
      let ch = 0;
      const parts = tracks.flatMap((t) => { const drums = takes(t) === "drums", notes = clips.clipsOf(t).filter((c) => !c.mute).flatMap((c) => passes(c).flatMap((q) => (c.notes ?? []).filter((n) => n.at >= q.skip && n.at < q.skip + q.len).map((n) => ({ t: q.at + n.at - q.skip, d: Math.min(n.len, q.len - (n.at - q.skip)), m: drums ? (GM[n.midi] ?? n.midi) : n.midi, v: n.vel })))); if (!notes.length) return []; if (!drums) { ch = (ch + 1) % 16; if (ch === 9) ch = 10; } return [{ name: t.name, channel: drums ? 9 : ch, program: 0, drums, notes }]; });
      if (!parts.length) return setSay("Aucune piste n'a de notes à écrire.");
      downloadBlob(new Blob([writeMidi({ bpm: bpm || 120, parts }) as BlobPart], { type: "audio/midi" }), `${name}.mid`);
      return setSay(`${parts.length} piste${parts.length > 1 ? "s" : ""} de notes dans « ${name}.mid ».`);
    }
    if (playing) stop();
    try {
      const rendered = await mixAsync(tracks, 0, sounding, tracks, { master, tail: true });
      const wav = wavOf(rendered, rate);
      if (where === "wav") return downloadBlob(wav, `${name}.wav`);
      if (where === "stems") {
        for (const t of tracks) {
          if (t.mute) continue;
          const stOut = isStripActive(t.strip) ? await renderMixOffline([{ id: t.id, buf: t.buf, start: 0, level: t.gain, strip: t.strip }], 0, t.buf.duration, rate, 60 / grid().beat, { phase: grid().phase - t.start, tail: true }) : stereo(t.buf);
          downloadBlob(wavOf(stOut, rate), `${name} - ${t.name}.wav`);
        }
        return setSay(`${tracks.filter((t) => !t.mute).length} piste(s) exportée(s) en WAV (avec tranches EQ/FX).`);
      }
      if (where === "clone") {
        setBusy("Duplication…");
        const s = await addSong(wav, { title: `${name} · copie`, op: "stems", parent: song.id, style: song.style, lyrics: song.lyrics, language: song.language, bpm: song.bpm, key: song.key, sources: song.sources, sourceAt: song.sourceAt });
        await refresh(); setBusy(""); await open(s);
        return setSay(`Copie « ${s.title} » créée.`);
      }
      if (where === "atelier") return onOpen(name, await engine.ctx.decodeAudioData(await wav.arrayBuffer()), song.bpm);
      if (where === "lib") { await addLocalTrack(wav, name, { group: "AVA Music Studio" }); onLibraryChange(); return setSay("Rangé dans ta bibliothèque DJSynth, groupe « AVA Music Studio »."); }
      if (where === "mp3") { setBusy("Encodage MP3…"); const r = await fetch("/api/audio/mp3", { method: "POST", body: wav }); if (!r.ok) throw new Error("Export MP3 impossible."); return downloadBlob(await r.blob(), `${name}.mp3`); }
      const deck = where === "A" ? engine.deckA : engine.deckB;
      if (deck.playing) return setSay(`Le deck ${where} joue : mets-le en pause d'abord.`);
      await deck.load(await wav.arrayBuffer(), name); setSay(`Posé sur le deck ${where}.`);
    } catch (e) { setSay(why(e, "Export impossible.")); } finally { setBusy(""); }
  };

  const loudness = useMemo(() => {
    if (!tracks.length) return null;
    try {
      return measureLoudness(mixdown(tracks.map((t) => ({ buf: t.buf, start: t.start, gain: heard(t, tracks) })), 0, Math.min(total, 60), rate));
    } catch {
      return null;
    }
  }, [tracks, total, rate]);

  const heardMix = useMemo(() => ({ rate, make: () => (tracks.length ? mixdown(tracks.map((t) => ({ buf: t.buf, start: t.start, gain: heard(t, tracks) })), 0, Math.min(total, 120), rate) : null) }), [tracks, total, rate]);
  const onMarkers = (l: StudioMarker[]) => { const s = songNow.current; setMarkers(l); if (s) saveMarkers(s.id, l); };
  const addMarkerAtHead = () => {
    if (!song) return;
    const at = Number(place().toFixed(2));
    onMarkers([...markers, { id: crypto.randomUUID(), at, label: markerLabel }].sort((a, b) => a.at - b.at));
    setSay(`Repère « ${markerLabel} » posé à ${clock(at)}.`);
  };

  const autoDetectMarkers = () => {
    if (!song || !tracks.length) return;
    const detected = detectSectionMarkers(mix(tracks), rate, bpm);
    setMarkers(detected);
    saveMarkers(song.id, detected);
    setSay(`${detected.length} repère(s) de structure détecté(s) — Maj+clic sur un repère pour sélectionner sa section.`);
  };

  const duplicateTrack = (t: Track) => { // the same instrument, the same blocks, on a track of its own
    keepPast(); const at = latest.current.findIndex((x) => x.id === t.id), two: Track = { ...t, id: `made-${crypto.randomUUID()}`, name: nameFor(t.name), free: true, role: undefined, clips: t.clips?.map((c) => ({ ...c, id: newId() })) };
    put([...latest.current.slice(0, at + 1), two, ...latest.current.slice(at + 1)]); setSelectedTrackId(two.id);
    setSay(`Piste « ${t.name} » doublée.`);
  };

  const redo = () => {
    if (!song) return;
    const next = future.findLast((x) => x.song === song.id);
    if (!next) return;
    setFuture((f) => f.filter((x) => x !== next));
    setPast((l) => [...l.filter((x) => x.song === song.id), { song: song.id, tracks: bench.current!.past(latest.current) }].slice(-40));
    goBack(next.tracks);
    setSay("Changement rétabli.");
  };

  const updateStrip = (id: string, patch: Partial<ChannelStrip>) => {
    setTracks((list) =>
      list.map((t) => {
        if (t.id !== id) return t;
        const nextStrip = stripOf({ ...t.strip, ...patch });
        player.setStrip(id, nextStrip);
        return { ...t, strip: nextStrip };
      }),
    );
  };

  // ---- instruments and effects, in their windows
  const setInserts = (id: string, l: Insert[]) => {
    if (l.length !== (id ? (tracks.find((t) => t.id === id)?.strip?.inserts ?? []) : master).length) keepPast();
    if (id) updateStrip(id, { inserts: l }); else { setMaster(l); player.setMaster(l); }
  };
  useEffect(() => { player.watch(plug && plug.uid !== "vst" ? plug.id : null); }, [player, plug, playing]);
  const plugged = plug ? tracks.find((t) => t.id === plug.id) : undefined, insert = plug ? (plug.id ? (plugged?.strip?.inserts ?? []) : master).find((x) => x.uid === plug.uid) : undefined, turned = useRef(new Map<string, number>());
  const applyLayer = async (id: string, r: Layer) => { // a knob of the instrument was turned, notes were played: its track is played again, without a gap
    const t = latest.current.find((x) => x.id === id), mine = (turned.current.get(id) ?? 0) + 1; if (!t) return;
    turned.current.set(id, mine); keepPast(); const label = VST_META[r.vst].title.replace(/ ·.*$/, "");
    if (t.clips) return bench.current!.voice(id, { layer: r, ...(t.layer?.vst !== r.vst && { name: nameFor(label, id) }) });
    try {
      const s = await playLayer(r, t.start, t.buf.duration); if (turned.current.get(id) !== mine || !latest.current.some((x) => x.id === id)) return;
      const buf = s ? bufferOf(s) : silence(t.buf.duration);
      show(latest.current.map((x) => (x.id === id ? { ...x, buf, layer: r, name: x.layer?.vst !== r.vst ? nameFor(label, id) : x.name } : x))); player.swap(id, buf);
    } catch (e) { setSay(why(e, "L'instrument n'a pas pu jouer.")); }
  };
  const silence = (sec: number) => engine.ctx.createBuffer(2, Math.max(1, Math.round(sec * rate)), rate);
  const showNotes = (id: string) => { bench.current!.edit(id); setLow("notes"); };
  const addTrack = (x: Track): Track => { const t = { ...x, hue: freeHue(latest.current) }; keepPast(); put([...latest.current, t]); setSelectedTrackId(t.id); return t; };
  const onSong = async (title: string, tempo = 120, key = "", sec = 64): Promise<boolean> => { if (songNow.current) return true; await blankOne(title, tempo, key, sec); return !!songNow.current; }; // nothing is open: a new empty song
  const addInstrument = async (vst: VstKind = ALL_VSTS[0], preset = presetsFor(vst)[0].id) => { // one press: an empty track, its instrument open, ready to be played
    const label = VST_META[vst].title.replace(/ ·.*$/, ""); if (!(await onSong(label))) return;
    const t = addTrack(track(`made-${crypto.randomUUID()}`, nameFor(label), 205, nothing(engine.ctx), 0, { gain: 0.75, free: true, kind: "vst", clips: [], layer: { vst, preset, from: "midi", play: "note", pattern: "house", octave: 0, midi: [], once: true } }));
    setPlug({ id: t.id, uid: "vst" }); setRecent((l) => { const n = [vst, ...l.filter((v) => v !== vst)].slice(0, 6); try { localStorage.setItem("djsynth.studio.recent", JSON.stringify(n)); } catch { /* full */ } return n; }); setSay("Joue avec le clavier, ou double-clique sur la piste pour écrire des notes.");
  };
  const FRESH: Shape = { bars: 4, busy: 0.5, loud: 0.7, human: 0.25, fill: 4, half: false };
  const beatClip = (b: Beat, shape: Shape, seed: number, at: number, len: number): Clip => ({ id: newId(), at, len, turn: shape.bars * 4, name: b.label, notes: perform(b, shape, seed), drum: { beat: b.id, shape, seed } });
  const addBeat = async (b: Beat) => { // on the drum track that is chosen, or on a new one: over the passage, or the whole song
    if (!(await onSong(b.label, b.bpm))) return;
    const g = beatsNow(), from = cycle ? Math.round((cycle.a - g.origin) / g.beat) : 0, to = cycle ? Math.round((cycle.b - g.origin) / g.beat) : Math.max(16, Math.round((total - g.origin) / g.beat / 4) * 4), clip = beatClip(b, FRESH, 1, Math.max(0, from), Math.max(4, to - from));
    const cur = latest.current.find((t) => t.id === activeTrackId), kit = (DRUM_KITS.find((k) => k.id === b.kit)?.id ?? "909") as DrumKitId;
    if (cur && takes(cur) === "drums" && !(cur.clips ?? [clip]).some((c) => c.at < clip.at + clip.len && c.at + c.len > clip.at)) { bench.current!.add(cur.id, clip); showNotes(clip.id); return setSay(`« ${b.label} » est posé sur « ${cur.name} ».`); }
    const t = addTrack(track(`made-${crypto.randomUUID()}`, nameFor(b.label), 35, nothing(engine.ctx), 0, { gain: 0.85, free: true, kind: "drums", kit, clips: [clip] })); void bench.current!.remake(t.id); showNotes(clip.id);
    setSay(`« ${b.label} » joue ${cycle ? "sur le passage" : "sur tout le morceau"}. Change la batterie et le jeu en bas.`);
  };
  const addKit = async (id: DrumKitId) => { // another kit for the drum track that is chosen, or a new empty one
    const k = DRUM_KITS.find((x) => x.id === id)!, cur = latest.current.find((t) => t.id === activeTrackId);
    if (cur && takes(cur) === "drums") { keepPast(); bench.current!.voice(cur.id, { kit: id }); return setSay(`« ${cur.name} » joue maintenant avec la batterie ${k.label}.`); }
    if (!(await onSong(k.label))) return;
    const clip: Clip = { id: newId(), at: 0, len: 16, turn: 16, name: k.label, notes: [] }, t = addTrack(track(`made-${crypto.randomUUID()}`, nameFor(k.label), 35, nothing(engine.ctx), 0, { gain: 0.85, free: true, kind: "drums", kit: id, clips: [clip] })); showNotes(clip.id); setSay(`Clique dans la grille pour poser les coups de « ${t.name} », ou choisis un rythme à gauche.`);
  };
  const reshape = (id: string, b: Beat, shape: Shape, seed: number) => bench.current!.change(id, { name: b.label, turn: shape.bars * 4, notes: perform(b, shape, seed), drum: { beat: b.id, shape, seed } });
  const askMidi = async (f: File) => { try { setMidi(openMidi(f.name.replace(/\.midi?$/i, ""), await f.arrayBuffer())); } catch (e) { setSay(why(e, "Ce fichier MIDI ne se lit pas.")); } };
  const takeMidi = async (f: MidiFile, o: { at: "start" | "head"; tempo: "file" | "song" }) => { // each part on its track, with its instrument
    setMidi(null); const fresh = !songNow.current; if (!f.rows.length || !(await onSong(f.name, Math.round(f.bpm * 100) / 100, f.key ?? "", (f.beats * 60) / f.bpm + 2))) return;
    if (!fresh && o.tempo === "file") setTempo(f.bpm);
    const g = beatsNow(), at = o.at === "head" ? Math.max(0, Math.floor((place() - g.origin) / (4 * g.beat)) * 4) : 0, l = f.rows.map((r) => { const t = trackOf(f, r, at, nothing(engine.ctx)); return { ...t, name: nameFor(t.name) }; });
    keepPast(); put([...latest.current, ...l]); setSelectedTrackId(l[0].id); showNotes(l[0].clips![0].id); setBusy(`${l.length} partie${l.length > 1 ? "s" : ""} : les instruments jouent…`);
    for (const t of l) { setBusy(`« ${t.name} » joue…`); await bench.current!.remake(t.id); }
    setBusy(""); setSay(`« ${f.name} » : ${l.length} piste${l.length > 1 ? "s" : ""}, chacune avec son instrument. Clique sur l'icône d'une piste pour en changer.`);
  };
  const taps = useRef<number[]>([]), tapped = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tap = (at: number) => { // the tempo beaten by hand: taken once the hand stops
    const l = (taps.current = [...taps.current.filter((t) => at - t < 8000 && at - (taps.current.at(-1) ?? at) < 2000), at]), v = l.length > 1 ? 60000 / ((at - l[0]) / (l.length - 1)) : 0;
    if (tapped.current) clearTimeout(tapped.current);
    if (l.length < 4) return setSay(`Encore ${4 - l.length} fois, en rythme…`);
    setSay(`${v.toFixed(1)} battements par minute`);
    tapped.current = setTimeout(() => { taps.current = []; if (v >= 40 && v <= 240) setTempo(Math.round(v * 10) / 10); }, 1300);
  };
  const [finding, setFinding] = useState(false), hits = useRef(new Map<string, () => void>()); // any tool, found by its name: what the menus hold, and what the chosen block can do
  const listTools = (): ToolHit[] => {
    const to = new Map<string, () => void>(), out: ToolHit[] = [], add = (label: string, where: string, run: () => void, off = false, keys?: string) => { const id = `${where}|${label}`; if (label && !to.has(id)) { to.set(id, run); out.push({ id, label, where, off, keys }); } };
    for (const a of clips.acts([...clips.picked], activeTrackId ?? "", Math.max(0, toBeat(heads.current)))) add(a.label, clips.picked.size ? "Bloc choisi" : "Piste choisie", a.run, a.off, a.keys);
    root.current?.querySelectorAll<HTMLButtonElement>(".lg-menu button, .lg-lowbar .prep-seg button, .lg-rail button, .lg-tools .prep-seg button").forEach((b) => add((b.textContent?.trim() || b.getAttribute("aria-label") || "").slice(0, 70), b.closest(".lg-menu")?.querySelector("summary")?.textContent ?? (b.closest(".lg-lowbar") ? "Panneau du bas" : b.closest(".lg-rail") ? "Panneau de droite" : "Outils"), () => b.click(), b.disabled));
    hits.current = to; return out;
  };
  const setTempo = (v: number) => { // the notes follow; a recording keeps its length in seconds
    const s = songNow.current, was = beatsNow().beat; if (!s || !(v >= 40 && v <= 240) || v === s.bpm) return;
    const blank = isBlank(s); songNow.current = { ...s, bpm: v }; setSong(songNow.current); const k = was / beatsNow().beat;
    if (blank && markers.length) onMarkers(markers.map((m) => ({ ...m, at: m.at / k }))); // the marks stay on their bars
    show(latest.current.map((t) => (t.clips ? { ...t, clips: t.clips.map((c) => (c.src ? { ...c, ...(!blank && { at: c.at * k }), len: c.len * k, turn: c.turn * k, off: (c.off ?? 0) * k } : c)) } : t))); letGo(bench.current!.kept());
    latest.current.forEach((t) => { if (t.clips) void bench.current!.remake(t.id); else if (t.layer) void applyLayer(t.id, { ...t.layer }); }); setSay(`Tempo : ${v} BPM. Les instruments suivent.`);
  };
  const takeIn = async (id: string, l: Take[], step: number) => { // what was played by hand is a block, from the start of its first bar to the end of its last
    const t = latest.current.find((x) => x.id === id); if (!t?.layer) return;
    const g = beatsNow(), all = takeNotes(l, g.origin, g.beat, step); if (!all.length) return setSay("Rien à garder : aucune note n'a été jouée pendant l'enregistrement.");
    const from = Math.floor(Math.min(...all.map((n) => n.startBeat)) / 4 + 0.02) * 4, len = Math.max(4, Math.ceil((Math.max(...all.map((n) => n.startBeat + n.durBeat)) - from) / 4 - 0.02) * 4), clip: Clip = { id: newId(), at: from, len, turn: len, name: "Prise", notes: all.map((n) => ({ at: Math.max(0, n.startBeat - from), len: n.durBeat, midi: n.midi, vel: n.vel })) };
    if (t.clips) bench.current!.add(id, clip); else { const two = addTrack({ ...t, id: `made-${crypto.randomUUID()}`, name: nameFor(t.name), buf: nothing(engine.ctx), start: 0, role: undefined, clips: [clip], layer: { ...t.layer, from: "midi", once: true, octave: 0, midi: [], file: undefined } }); void bench.current!.remake(two.id); }
    showNotes(clip.id); setSay(`${all.length} note${all.length > 1 ? "s" : ""} gardée${all.length > 1 ? "s" : ""} dans un nouveau bloc. ⌘Z pour revenir.`);
  };

  const resetStrip = (id: string) => {
    setTracks((list) => list.map((t) => (t.id === id ? { ...t, strip: undefined } : t)));
    player.setStrip(id, undefined);
    setSay("Tranche de console réinitialisée.");
  };

  const splitTrack = (id: string) => { setSelectedTrackId(id); bench.current!.split(undefined, bench.current!.clipsOf(latest.current.find((t) => t.id === id)!).map((c) => c.id)); };

  const bend = async (id: string, factor: number, semitones: number, done: string) => { // Flex: the length and the pitch, each without the other
    const t = tracks.find((x) => x.id === id); if (!song || !t) return;
    setBusy(`Flex sur « ${t.name} »…`);
    try {
      const buf = await stretchBuffer(engine.ctx, t.buf, factor, () => opened.current !== song.id, semitones); if (!buf) return;
      keepPast(); put(tracks.map((x) => (x.id === id ? { ...flat(x, buf), ...(factor !== 1 && { free: true }) } : x))); setSay(done);
    } catch (e) { setSay(why(e, "Le Flex a échoué.")); } finally { setBusy(""); }
  };
  const pitchTrack = (id: string, st: number) => void bend(id, 1, st, `Hauteur changée de ${st > 0 ? `+${st}` : st} demi-tons, durée gardée.`), flexTrack = (id: string, speed: number) => void bend(id, 1 / speed, 0, `Vitesse ${speed}×, hauteur gardée.`);

  const normalizeTrack = (id: string) => {
    if (!song) return;
    const t = tracks.find((x) => x.id === id);
    if (!t) return;
    keepPast();
    put(tracks.map((x) => (x.id === id ? flat(x, bufferOf(normalizeTrackPeak(stereo(x.buf), -1))) : x)));
    setSay(`Piste « ${t.name} » normalisée à -1 dBFS.`);
  };

  const reverseTrack = (id: string) => {
    if (!song) return;
    const t = tracks.find((x) => x.id === id);
    if (!t) return;
    keepPast();
    put(tracks.map((x) => (x.id === id ? flat(x, bufferOf(reverseStereo(stereo(x.buf)))) : x)));
    setSay(`Piste « ${t.name} » inversée.`);
  };

  const setTrackAutomation = (id: string, pts: AutoPoint[]) => {
    updateStrip(id, { auto: pts });
  };

  const applyAutoPreset = (id: string, kind: AutoPreset) => {
    const t = tracks.find((x) => x.id === id);
    if (!t) return;
    const pts = buildAutoPreset(kind, t.start, t.buf.duration, grid().beat, cycle);
    updateStrip(id, { auto: pts });
    if (kind !== "flat") setShowAuto(true);
    setSay(kind === "flat" ? `Automation effacée sur « ${t.name} ».` : `Automation « ${kind} » appliquée sur « ${t.name} ».`);
  };

  const bounceInPlace = async () => {
    if (!song || tracks.length < 1) return;
    setBusy("Bounce-in-place (tranches + bus FX)…");
    try {
      keepPast();
      const rendered = await mixAsync(tracks, 0, sounding, tracks, { tail: true }); // the effects of the whole mix stay on it
      const id = "song";
      put([track(id, `${song.title} · bounce`, SONG, bufferOf(rendered))]);
      setSelectedTrackId(id);
      setSay("Toutes les pistes (EQ, Comp, Reverb, Delay, Automation) fusionnées sur place (⌘Z pour revenir).");
    } catch (e) {
      setSay(why(e, "Bounce impossible."));
    } finally {
      setBusy("");
    }
  };

  const toggleMic = async () => {
    if (recording) {
      try {
        const res = await mic.stop(engine.ctx);
        setRecording(false);
        if (playing) stop();
        if (!res) return setSay("Enregistrement vide.");
        if (!song) {
          await bring(`Prise micro ${clock(res.buf.duration)}`, async () => res.buf, "import");
          return;
        }
        keepPast();
        const id = `made-${crypto.randomUUID()}`;
        const label = nameFor("Prise micro");
        put([...tracks, track(id, label, 18, res.buf, res.start, { free: true, kind: "mic" })]);
        setSelectedTrackId(id);
        setSay(`« ${label} » enregistrée (${clock(res.buf.duration)}) à ${clock(res.start)}.`);
      } catch (e) {
        setRecording(false);
        setSay(why(e, "Impossible de décoder la prise micro."));
      }
      return;
    }
    try {
      const at = place();
      if (countIn) {
        const beatSec = grid().beat || 0.5;
        setSay("Décompte 1… 2… 3… 4…");
        const now = engine.ctx.currentTime;
        for (let b = 0; b < 4; b++) {
          const osc = engine.ctx.createOscillator();
          const g = engine.ctx.createGain();
          osc.frequency.value = b === 0 ? 1280 : 880;
          g.gain.setValueAtTime(0.18, now + b * beatSec);
          g.gain.exponentialRampToValueAtTime(0.0001, now + b * beatSec + 0.06);
          osc.connect(g).connect(engine.masterIn);
          osc.start(now + b * beatSec);
          osc.stop(now + b * beatSec + 0.07);
        }
        await new Promise((r) => setTimeout(r, Math.round(beatSec * 4 * 1000)));
      }
      await mic.start(at);
      setRecording(true);
      if (tracks.length && !playing) start(at);
      setSay("Enregistrement micro en cours… appuie sur Rec (ou R) pour arrêter.");
    } catch (e) {
      setRecording(false);
      setSay(why(e, "Accès micro refusé ou indisponible."));
    }
  };

  const skipBar = (dir: -1 | 1) => {
    const step = grid().beat * 4;
    seek(Math.max(0, Math.min(total, place() + dir * step)));
  };

  const removeMarker = (id: string) => {
    if (!song) return;
    const next = markers.filter((m) => m.id !== id);
    setMarkers(next);
    saveMarkers(song.id, next);
  };

  const selectBars = (bars: number) => {
    const g = grid();
    const range = barRange(place(), bars, g.beat, g.phase, total);
    if (range.b - range.a > 0.2) setCycle(range);
  };

  // ---- an instrument over the song
  const songRead = useRef<{ of: string; is: SongRead | null }>({ of: "", is: null }), turn = useRef(0), [notesKey, setNotesKey] = useState({ of: "", is: "" });
  const readSong = async (from: Layer["from"]): Promise<SongRead | null> => { // the notes of its stems, kept while it is open; the line of the voice only when it is asked
    const s = stemsReady[0];
    if (!s || from === "midi") return null;
    if (songRead.current.of !== s.hash) songRead.current = { of: s.hash, is: null };
    const kept = songRead.current;
    if (!kept.is) { const d = await stemList(s, "notes"); if (d) { kept.is = { notes: d, voice: null, tuning: d.tuning ?? 0, key: keyOfNotes(d) }; setNotesKey({ of: s.hash, is: kept.is.key ? keyOf(kept.is.key) : "" }); } }
    if (from === "vocals" && kept.is && !kept.is.voice) { const v = await stemList(s, "pitch"); if (v?.contour) kept.is.voice = { contour: v.contour, step: v.hop * 4 }; } // the contour keeps one point in four
    return kept.is;
  };
  const songEnd = () => Math.max(1, sound.current?.duration ?? 0, ...latest.current.filter((t) => !t.layer).map((t) => t.start + t.buf.duration));
  const playLayer = async (r: Layer, at: number, sec: number) => renderLayer(r, await readSong(r.from), { at, sec, end: Math.max(songEnd(), at + 1), ...grid(), key: song?.key, shift: song?.sourceAt ?? 0 } satisfies LayerAt, rate);
  const hearLayer = async (r: Layer | null, edited: string | null) => { // eight bars of the song that turn, with the instrument over them; a new sound comes in without a gap
    const mine = ++turn.current;
    if (!r) return hearing ? stop() : undefined;
    try {
      const bar = 4 * grid().beat, at = hearing ? heads.current : first(), sec = Math.max(bar, Math.min(8 * bar, songEnd() - at)), s = await playLayer(r, at, sec);
      if (mine !== turn.current) return; // another sound was asked meanwhile
      if (!s) { setSay("Rien n'est joué à cet endroit : place la tête de lecture plus loin, ou choisis une autre source de notes."); return hearing ? stop() : undefined; }
      if (hearing) return player.swap(GHOST, bufferOf(s));
      heads.current = at;
      start(at, [...tracks.filter((t) => t.id !== edited), track(GHOST, "Essai", 205, bufferOf(s), at, { gain: 0.75, solo: tracks.some((t) => t.solo) })], { a: at, b: at + sec });
    } catch (e) { setSay(why(e, "L'instrument n'a pas pu jouer.")); }
  };
  const layLayer = async (r: Layer, name: string, whole: boolean, edited: string | null) => {
    if (hearing) stop();
    setBusy(`${name} : l'instrument joue…`); setBusyFor(4);
    try {
      const was = tracks.find((t) => t.id === edited), { beat, phase } = grid(), bar = 4 * beat, at = was ? was.start : whole ? phase % bar : first(), sec = was ? Math.max(1, Math.min(was.buf.duration, songEnd() - at)) : whole ? songEnd() - at : cycle ? cycle.b - at : Math.min(8 * bar, songEnd() - at);
      const s = await playLayer(r, at, Math.max(1, sec));
      if (!s) return setSay("Rien n'est joué à cet endroit : choisis une autre source de notes, ou un autre passage.");
      const id = was?.id ?? `made-${crypto.randomUUID()}`, label = nameFor(name, id), buf = bufferOf(s);
      keepPast();
      put(was ? tracks.map((t) => (t.id === id ? { ...t, name: label, buf, layer: r } : t)) : [...tracks, track(id, label, 205, buf, at, { gain: 0.75, free: true, kind: "vst", layer: r })]);
      setSelectedTrackId(id); if (!was) setPlug({ id, uid: "vst" }); setSay(was ? `« ${label} » remplace l'ancien son, à la même place.` : `« ${label} » joue avec le morceau. Pour changer son son plus tard, double-clique sur son clip.`);
    } catch (e) { setSay(why(e, "L'instrument n'a pas pu jouer.")); } finally { setBusy(""); setBusyFor(0); }
  };
  const layBand = (l: Track[], play: boolean) => { // parts of the band: new ones join, those already there change their sound without a gap
    const now = latest.current, next = [...now.map((t) => l.find((n) => n.id === t.id) ?? t), ...l.filter((n) => !now.some((t) => t.id === n.id))], more = next.length !== now.length;
    show(next);
    if (player.playing && !more) l.forEach((t) => player.swap(t.id, t.buf)); else if (player.playing) start(player.position(), next); else if (play) start(heads.current, next, null);
  };
  const clips = useClips({ engine, tracks, latest, g: g0, beats: beatsNow, total, markers, place, selected: activeTrackId, put, set: show, swap: (id, buf, at) => player.swap(id, buf, at), keepPast: () => keepPast(), onMarkers, say: setSay, select: setSelectedTrackId, cycle: setCycle,
    read: async (t) => { const g = grid(); await readLayer(t, await readSong(t.layer!.from), { at: t.start, sec: t.buf.duration, end: songEnd(), ...g, key: song?.key, shift: song?.sourceAt ?? 0 }, beatsNow()); },
    open: (c, t) => { if (c.notes) setLow("notes"); else if (t.rack || t.roll) showPattern({ id: t.id, of: { rack: t.rack, roll: t.roll } }); else setSay("Ce bloc est un son enregistré : ses bords se tirent, un clic droit montre tout ce qu'on peut en faire."); } });
  useEffect(() => { bench.current = clips; setCalm(() => !busy && !gen.busy && !recording); });
  useEffect(() => holdMemory("Studio", () => bytesOf([main, ...latest.current.map((t) => t.buf)]) / 1048576), [main]);
  const { edit: openNotes } = clips;
  const { props: compose, blank: blankOne, versions } = useCompose({ master, onMaster: (l) => { setMaster(l); player.setMaster(l); }, engine, rate, song, opening, tracks, hasNotes: !!stemsReady.length, busy: !!busy, grid, beats: beatsNow, songEnd, readSong, setTracks: (f) => put(f(latest.current)), keepPast, bufferOf, lay: layBand, setBusy, say: setSay, openSong: open, refresh, plug: (id) => setPlug({ id, uid: "vst" }), select: setSelectedTrackId, onMidi: (f) => void askMidi(f), onInstrument: (v) => void addInstrument(v),
    tempo: (v) => { const w = songNow.current; if (w && v > 0 && v !== w.bpm) { songNow.current = { ...w, bpm: v }; setSong(songNow.current); } },
    lost: async (src) => { // a sound of another song, or of its stems
      const [kind, a, name, from, to] = src.split(":"); if (kind === "song") { const l = await songList(), one = l.songs.find((y) => y.id === a); return one ? await songSound(engine.ctx, one.id) : null; }
      const w = songNow.current; if (kind !== "stem" || !w || !sound.current) return null; const l = await openStems(engine.ctx, await findStems(w), a === "6", sound.current, +from, +to, w.sourceAt ?? 0, new AbortController().signal); l?.forEach((y) => nameSound(y.buf, `stem:${a}:${y.name}:${from}:${to}`)); return l?.find((y) => y.name === name)?.buf ?? null;
    } });
  const hearAb = (hear: "new" | "old") => { // the song as it was, or as it was made again: at the same place, without a gap
    if (!ab) return;
    put(tracks.map((t) => { const x = ab.was.find((y) => y.id === t.id); return t.id === ab.made ? { ...t, mute: hear === "old" } : x ? { ...t, ...(hear === "old" ? x.old : x.now) } : t; }));
    setAb({ ...ab, hear });
  };
  const acts = useRef(act);
  useEffect(() => { acts.current = act; });

  const addAudioFileAsTrack = async (file: File) => {
    setBusy(`Import piste « ${file.name} »…`);
    try {
      const raw = await file.arrayBuffer();
      const buf = await engine.ctx.decodeAudioData(raw);
      if (!song) {
        await bring(file.name, async () => buf, "import");
        return;
      }
      const at = cycle ? first() : place();
      const id = `made-${crypto.randomUUID()}`;
      const label = nameFor(titleOf(file.name));
      keepPast();
      put([...tracks, track(id, label, 160, buf, at, { gain: 0.92, free: true, kind: "audio" })]);
      setSelectedTrackId(id);
      setSay(`Piste Audio « ${label} » posée à ${clock(at)}.`);
    } catch (e) {
      setSay(why(e, "Impossible de décoder ce fichier audio."));
    } finally {
      setBusy("");
    }
  };

  const addDeckAsTrack = (side: "A" | "B", stem?: DeckStemName) => {
    const d = side === "A" ? engine.deckA : engine.deckB;
    const stemBuf = stem && d.stemReady ? d.getStemBuffer(d.stemIndex(stem)) : null;
    const buf = stemBuf ?? d.audioBuffer;
    if (!buf) return setSay(`Le Deck ${side} ne contient pas de son.`);
    if (!song) {
      void bring(stem ? `${d.name || `Deck ${side}`} (${STEM_FR[stem] ?? stem})` : (d.name || `Deck ${side}`), async () => buf, "import");
      return;
    }
    const at = cycle ? first() : place();
    const id = `made-${crypto.randomUUID()}`;
    const baseName = d.name ? titleOf(d.name).slice(0, 26) : `Deck ${side}`;
    const label = nameFor(stem && stemBuf ? `${STEM_FR[stem] ?? stem} · ${baseName}` : `${baseName} (Deck ${side})`);
    const hue = stem ? (HUES[stem] ?? 270) : 165;
    keepPast();
    put([...tracks, track(id, label, hue, buf, at, { gain: 0.92, free: true, stem: !!(stem && stemBuf), kind: stem && stemBuf ? "stem" : "audio" })]);
    setSelectedTrackId(id);
    setSay(`Piste « ${label} » importée depuis Deck ${side} à ${clock(at)}.`);
  };

  const fadeActiveTrack = () => {
    const cur = tracks.find((t) => t.id === activeTrackId);
    if (!cur || cur.locked) return;
    keepPast();
    const fadeSec = Math.min(2.5, cur.buf.duration * 0.15);
    const faded = applyFade(stereo(cur.buf), rate, fadeSec, fadeSec);
    put(tracks.map((t) => (t.id === cur.id ? flat(t, bufferOf(faded)) : t)));
    setSay(`Fondu entrée/sortie (${fadeSec.toFixed(1)}s) appliqué sur « ${cur.name} ».`);
  };

  const sendActiveTrackToDeck = async (side: "A" | "B") => {
    const cur = tracks.find((t) => t.id === activeTrackId);
    if (!cur) return;
    const deck = side === "A" ? engine.deckA : engine.deckB;
    if (deck.playing) return setSay(`Le deck ${side} joue : mets-le en pause d'abord.`);
    setBusy(`Export piste « ${cur.name} » → Deck ${side}…`);
    try {
      const rendered = isStripActive(cur.strip)
        ? await renderMixOffline([{ id: cur.id, buf: cur.buf, start: 0, level: cur.gain, strip: cur.strip }], 0, cur.buf.duration, rate, 60 / grid().beat, { phase: grid().phase - cur.start, tail: true })
        : stereo(cur.buf);
      const wav = wavOf(rendered, rate);
      await deck.load(await wav.arrayBuffer(), `${cur.name} (AVA Studio)`);
      setSay(`Piste « ${cur.name} » chargée sur le Deck ${side}.`);
    } catch (e) {
      setSay(why(e, "Envoi de la piste impossible."));
    } finally {
      setBusy("");
    }
  };

  // Pro studio keyboard shortcuts (inactive while typing in inputs/textareas or hidden)
  const whole = () => { const el = root.current?.querySelector(".ar"); if (el) { setZoom(fitZoom(el.clientWidth - HEAD_W, Math.max(4, (total - g0.origin) / g0.beat))); el.scrollLeft = 0; } }; // the whole song on the screen
  const shortcutRef = useRef({ toggle, cycle, looping, place, total, act, redo, tracks, playing, start, player, activeTrackId, splitTrack, duplicateTrack, skipBar, toggleMic, plug, clips, whole });
  useEffect(() => {
    shortcutRef.current = { toggle, cycle, looping, place, total, act, redo, tracks, playing, start, player, activeTrackId, splitTrack, duplicateTrack, skipBar, toggleMic, plug, clips, whole };
  });
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target)) return;
      const s = shortcutRef.current;
      if (s.plug?.uid === "vst" && !e.metaKey && !e.ctrlKey && PIANO_CODES.includes(e.code)) return; // the letters play the instrument that is open
      if (e.key === "r" || e.key === "R") {
        if (!e.metaKey && !e.ctrlKey && !e.altKey) {
          e.preventDefault();
          void s.toggleMic();
          return;
        }
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setFinding(true); return; }
      if (!s.tracks.length) return;
      if (e.target instanceof Element && e.target.closest(".ng, .plugw")) { if (e.code !== "Space" && !((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z")) return; }
      else if (s.clips.key(e)) return e.preventDefault();
      if (e.code === "Space") { e.preventDefault(); s.toggle(); }
      else if (e.key === "k" || e.key === "K") {
        e.preventDefault();
        setMetroOn((m) => !m);
      } else if (e.key === "a" || e.key === "A") {
        if (!e.metaKey && !e.ctrlKey && !e.altKey) {
          e.preventDefault();
          setShowAuto((v) => !v);
        }
      } else if ((e.key === "z" || e.key === "Z") && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault(); s.whole();
      } else if (e.key === ",") {
        e.preventDefault();
        s.skipBar(-1);
      } else if (e.key === ".") {
        e.preventDefault();
        s.skipBar(1);
      } else if (e.key === "l" || e.key === "L") {
        if (!s.cycle) return;
        e.preventDefault();
        const nextLoop = !s.looping;
        setLooping(nextLoop);
        if (s.playing) s.start(s.player.position(), s.tracks, nextLoop ? s.cycle : null);
      } else if (e.key === "[") {
        e.preventDefault();
        const a = s.place();
        const b = s.cycle && s.cycle.b > a + 0.3 ? s.cycle.b : Math.min(s.total, a + 16);
        setCycle({ a, b });
      } else if (e.key === "]") {
        e.preventDefault();
        const b = s.place();
        const a = s.cycle && s.cycle.a < b - 0.3 ? s.cycle.a : Math.max(0, b - 16);
        setCycle({ a, b });
      } else if (e.key === "Escape" && s.clips.picked.size) {
        s.clips.setPicked(new Set());
      } else if (e.key === "Escape" && s.cycle) {
        setCycle(null);
        setLooping(false);
      } else if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "z") {
        e.preventDefault();
        s.redo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        s.redo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        void s.act({ do: "undo" });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active]);

  const parentId = song ? (song.parent ?? dnaLinks[song.id] ?? null) : null;
  const parent = songs.find((s) => s.id === parentId);
  const children = song ? songs.filter((s) => s.parent === song.id || dnaLinks[s.id] === song.id) : [];
  const child = children[0];
  const bar = bpm > 0 ? (head * bpm) / 60 : 0, q = find.trim().toLowerCase();
  const list = songs.filter((s) => (!liked || s.liked) && (!q || `${s.title} ${s.style} ${s.lyrics}`.toLowerCase().includes(q))), library = useMemo(() => (real ? loadLibrary().tracks : []), [real]), found = real ? searchTracks(library, find).slice(0, 60) : [];
  const state = gen.mine ? (gen.waits ? "En attente : un autre calcul se termine…" : gen.pct ? `${gen.name} : ${gen.pct} %` : "Le moteur se prépare…") : busy || gen.msg || say || (gen.busy ? "Une création est déjà en cours." : song ? "Glisse sur la règle pour choisir un passage." : "Crée une chanson, ou ouvre un morceau.");

  const saveSongAsPersona = () => {
    if (!song) return;
    const saved = savePersona(personaFromSong(song));
    const createdId = saved[0]?.id ?? "";
    setPersonaRev((n) => n + 1);
    if (createdId) setPersonaSignal((s) => ({ personaId: createdId, seq: (s?.seq ?? 0) + 1 }));
    setSay(`Persona « ${song.title} » créé et activé dans Créer.`);
  };

  const toBeat = (sec: number) => (sec - g0.origin) / g0.beat, toSec = (b: number) => g0.origin + b * g0.beat;
  const spans = clips.chords();
  const meterOf = (t: Track) => { // what is heard now, on the lamp of the track
    if (!player.playing) return 0; const [l, r] = topsOf(t.buf, Math.floor((player.position() - t.start) * t.buf.sampleRate), 1500); return Math.max(l, r) * level(t, tracks);
  };
  const soundOfTrack = (t: Track) => (t.layer ? `${SHORT[t.layer.vst] ?? ""} · ${(t.layer.sound ? "Vrais sons" : undefined) ?? presetsFor(t.layer.vst).find((p) => p.id === t.layer!.preset)?.name ?? ""}` : t.kit ? (KITS.find((k) => k.id === t.kit)?.label ?? "") : "");
  const openInstrument = (t: Track) => { if (t.layer) return setPlug(plug?.id === t.id && plug.uid === "vst" ? null : { id: t.id, uid: "vst" }); const c = clips.clipsOf(t)[0]; if (c?.notes) clips.open(c, t); };
  const chosenTrack = tracks.find((t) => t.id === activeTrackId), written = clips.opened;
  const trackActs = (t: Track): Act[] => [
    ...(t.layer ? [{ label: "Ouvrir l'instrument", run: () => openInstrument(t) }] : []), { label: "Renommer…", run: () => void askText("Nom de la piste", t.name).then((n) => { if (n?.trim()) put(latest.current.map((x) => (x.id === t.id ? { ...x, name: nameFor(n.trim(), t.id) } : x))); }) },
    { label: "Dupliquer la piste", run: () => duplicateTrack(t) }, { label: "Scinder à la tête de lecture", run: () => splitTrack(t.id) }, { label: "Répéter jusqu'à la fin", run: () => clips.stretch(clips.clipsOf(t).map((c) => c.id)) },
    { label: "Copier tous ses blocs", run: () => clips.copy(clips.clipsOf(t).map((c) => c.id)) }, { label: "Fondu au début et à la fin", run: fadeActiveTrack }, { label: "Figer en son (allège l'ordinateur)", off: takes(t) === "audio" && !t.rack && !t.roll, run: () => { keepPast(); put(latest.current.map((x) => (x.id === t.id ? flat(x, x.buf) : x))); setSay(`« ${t.name} » est maintenant un son. ⌘Z rend ses notes.`); } },
    { label: t.locked ? "Déverrouiller" : "Verrouiller", run: () => put(latest.current.map((x) => (x.id === t.id ? { ...x, locked: !x.locked } : x))) },
    { label: "Envoyer sur le deck A", run: () => void sendActiveTrackToDeck("A") }, { label: "Envoyer sur le deck B", run: () => void sendActiveTrackToDeck("B") },
    { label: "Supprimer la piste", danger: true, off: t.locked, run: () => { keepPast(); put(latest.current.filter((x) => x.id !== t.id)); if (plug?.id === t.id) setPlug(null); } },
  ];
  const hearBeat = async (b: Beat | null) => { // two bars of a rhythm, before it is chosen
    try { beatNode.current?.stop(); } catch { /* over */ } beatNode.current = null; setHeardBeat(b?.id ?? null); if (!b) return;
    const { strike } = await import("./clipSound"), beat = 60 / (song?.bpm || b.bpm), kit = (DRUM_KITS.find((k) => k.id === b.kit)?.id ?? "909") as DrumKitId, l = await strike(engine, kit, perform(b, { ...FRESH, bars: 2, fill: 0 }, 1), beat, 8 * beat, rate), n = engine.ctx.createBufferSource();
    beatNode.current = null; n.buffer = bufferOf(l); n.connect(engine.masterIn); n.onended = () => { if (beatNode.current === n) { beatNode.current = null; setHeardBeat(null); } }; void engine.ctx.resume(); n.start(); beatNode.current = n;
  };
  const dropFiles = (l: FileList | null) => { for (const f of l ?? []) { if (/\.midi?$/i.test(f.name)) void askMidi(f); else void addAudioFileAsTrack(f); } };
  const audioTypes = "audio/*,.mp3,.wav,.flac,.aif,.aiff,.m4a,.ogg,.opus,.aac", midiFile = (label: string, cls = "hw-btn lg-file") => <label className={cls}>{label}<input type="file" accept=".mid,.midi,audio/midi" disabled={!!busy} onChange={(e) => { dropFiles(e.target.files); e.target.value = ""; }} /></label>;
  const [decks, setDecks] = useState({ A: { song: false, stems: false }, B: { song: false, stems: false } }), lookDecks = () => { const of = (d: typeof engine.deckA) => ({ song: !!d.audioBuffer, stems: d.stemReady }); setDecks({ A: of(engine.deckA), B: of(engine.deckB) }); };
  const newTrack = <Menu onOpen={lookDecks} label="+ Piste" title="Ajouter une piste : instrument, batterie, son, MIDI, micro, platine">
    <button type="button" className="hw-btn" onClick={() => void addInstrument(recent[0])}>Instrument{recent[0] ? ` (${SHORT[recent[0]]})` : ""}</button>
    <button type="button" className="hw-btn" onClick={() => { fold("side", true); setLib("shelf"); setShelf("sounds"); }}>Choisir un instrument…</button>
    <button type="button" className="hw-btn" onClick={() => { fold("side", true); setLib("shelf"); setShelf("beats"); }}>Batterie : choisir un rythme…</button>
    <button type="button" className="hw-btn" onClick={() => void addKit("909")}>Batterie vide, à écrire</button>
    {midiFile("Fichier MIDI, une ou plusieurs pistes…")}
    <label className="hw-btn lg-file">Fichier son…<input type="file" multiple accept={audioTypes} disabled={!!busy} onChange={(e) => { dropFiles(e.target.files); e.target.value = ""; }} /></label>
    <button type="button" className="hw-btn" onClick={() => void toggleMic()}>Micro : enregistrer</button>
    {(["A", "B"] as const).map((l) => decks[l].song && <button key={l} type="button" className="hw-btn" onClick={() => addDeckAsTrack(l)}>Le morceau du deck {l}</button>)}
    {decks.A.stems && <DeckStems l="A" onPick={(k) => addDeckAsTrack("A", k)} />}
    {decks.B.stems && <DeckStems l="B" onPick={(k) => addDeckAsTrack("B", k)} />}
  </Menu>;

  return (
    <div ref={root} className="lg lg-full" data-wide={wide || undefined} role="region" aria-label="AVA Music Studio" onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); }} onDrop={(e) => { if (e.dataTransfer.files.length && !e.defaultPrevented) { e.preventDefault(); dropFiles(e.dataTransfer.files); } }}>
      <header className="lg-bar">
        <button type="button" className="hw-btn lg-key lg-leave" title={wide ? "Montre à nouveau la barre de DJ-AVA : console, explorer, sets…" : "Le studio seul, sur toute la fenêtre"} onClick={() => fold("wide", !wide)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={wide ? "M9 3v6H3M15 3v6h6M9 21v-6H3M15 21v-6h6" : "M3 9V3h6M21 9V3h-6M3 15v6h6M21 15v6h-6"} /></svg>{wide ? "Menu DJ-AVA" : "Plein écran"}</button>
        <button type="button" className="hw-btn lg-key" aria-pressed={side} title="Tes chansons, les instruments, les rythmes et les machines" onClick={() => fold("side", !side)}>Bibliothèque</button>
        <div className="lg-transport" role="group" aria-label="Lecture et enregistrement">
          <button type="button" className="hw-btn" aria-label="Retour au début" title="Retour au début" onClick={() => seek(0)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h2.5v14H6zM19 5v14L9.5 12z" /></svg></button>
          <button type="button" className="hw-btn" aria-label="Reculer d'une mesure" title="Reculer d'1 mesure (touche ,)" disabled={!tracks.length} onClick={() => skipBar(-1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 6v12l-7-6zm9 0v12l-7-6z" /></svg></button>
          <button type="button" className="hw-btn lg-play" aria-pressed={playing} data-stop={playing || undefined} aria-label={playing ? "Arrêter" : "Lire"} title="Lire / Arrêter (Espace)" disabled={!tracks.length} onClick={toggle}><svg viewBox="0 0 24 24" aria-hidden="true">{playing ? <path d="M6 6h12v12H6z" /> : <path d="M7 4v16l13-8z" />}</svg></button>
          <button type="button" className="hw-btn" aria-label="Avancer d'une mesure" title="Avancer d'1 mesure (touche .)" disabled={!tracks.length} onClick={() => skipBar(1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6v12l7-6zm9 0v12l7-6z" /></svg></button>
          <button type="button" className="hw-btn lg-loop" aria-pressed={looping} aria-label="Lire le passage en boucle" title="Cycle / Boucle (touche L)" disabled={!cycle} onClick={() => { setLooping(!looping); if (playing) start(player.position(), tracks, looping ? null : cycle); }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h9V4l5 4.5L16 13v-3H7v4H4v-4a3 3 0 0 1 3-3zm10 10H8v3l-5-4.5L8 11v3h9v-4h3v4a3 3 0 0 1-3 3z" /></svg></button>
          <button type="button" className={`hw-btn lg-rec ${recording ? "hw-btn-on" : ""}`} aria-pressed={recording} aria-label={recording ? "Arrêter la prise micro" : "Enregistrer au micro"} title="Prise micro directe sur nouvelle piste (touche R)" onClick={() => void toggleMic()}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="6" /></svg></button>
        </div>
        <div className="lg-lcd" aria-label="Position, tempo et tonalité">
          <span><b>{clock(head)}</b><small>temps</small></span>
          <span><b>{bpm > 0 ? `${Math.floor(bar / 4) + 1}.${Math.floor(bar % 4) + 1}.${String(Math.floor((bar % 1) * 4) + 1).padStart(2, "0")}` : "—"}</b><small>mesure</small></span>
          <span>
            {song ? (
              <input type="number" className="lg-bpm" min={40} max={240} step={0.1} defaultValue={bpm || 120} key={song.id + "-" + bpm} aria-label="Tempo du morceau" title="Le tempo : les instruments et les batteries suivent" onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} onBlur={(e) => setTempo(Number(e.currentTarget.value))} />
            ) : (
              <b>{bpm || "—"}</b>
            )}
            <small>tempo</small>
          </span>
          <span><b>{song?.key ? song.key.replace(" minor", "m").replace(" major", "") : "—"}</b><small>tonalité</small></span>
        </div>
        <div className="lg-transport" role="group" aria-label="Annuler et rétablir">
          <button type="button" className="hw-btn" disabled={!past.some((x) => x.song === song?.id)} title="Annuler (⌘Z)" onClick={() => void act({ do: "undo" })} aria-label="Annuler"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4v4h5a6 6 0 0 1 0 12H8v-3h6a3 3 0 0 0 0-6H9v4L3 9.500z" /></svg></button>
          <button type="button" className="hw-btn" disabled={!future.some((x) => x.song === song?.id)} title="Rétablir (⇧⌘Z)" onClick={redo} aria-label="Rétablir"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4v4h-5a6 6 0 0 0 0 12h6v-3h-6a3 3 0 0 1 0-6h5v4l6-5.500z" /></svg></button>
        </div>
        <button type="button" className="hw-btn lg-key lg-find" aria-label="Chercher un outil" title="Chercher n'importe quel outil par son nom (⌘K)" onClick={() => setFinding(true)}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6" /><path d="M15 15l5.5 5.5" /></svg></button>
        {wide && <button type="button" className="hw-btn lg-key" title="Le son a coupé ou grésille ? Relance le moteur audio en gardant ta chanson" onClick={() => dispatchEvent(new Event("djsynth:sound"))}>Relancer le son</button>}
        <Menu label="Réglages" title="Métronome, décompte, aimant, écoute mono" hot={metroOn || monoCheck}>
          <button type="button" className={`hw-btn ${metroOn ? "hw-btn-on" : ""}`} aria-pressed={metroOn} title="Métronome / Clic calé sur le tempo (touche K)" onClick={() => setMetroOn((m) => !m)}>Clic du métronome (K)</button>
          <button type="button" className={`hw-btn ${countIn ? "hw-btn-on" : ""}`} aria-pressed={countIn} title="Décompte 1 mesure avant enregistrement micro (Logic Count-in)" onClick={() => setCountIn((c) => !c)}>Décompte avant la prise</button>
          <button type="button" className="hw-btn" title="Frappe ce bouton au moins quatre fois en rythme" onClick={(e) => tap(e.timeStamp)}>Taper le tempo</button>
          <button type="button" className={`hw-btn ${follow ? "hw-btn-on" : ""}`} aria-pressed={follow} onClick={() => setFollow((v) => !v)}>L&apos;écran suit la lecture</button>
          {onView && <><button type="button" className="hw-btn" onClick={() => onView("tracks")}>Aller à : Morceaux et stems</button><button type="button" className="hw-btn" onClick={() => onView("cells")}>Aller à : Cellules sauvées</button></>}
          <button type="button" className={`hw-btn ${showAuto ? "hw-btn-on" : ""}`} aria-pressed={showAuto} title="Afficher / dessiner les courbes d'automation volume sur la timeline (touche A)" onClick={() => setShowAuto((v) => !v)}>Courbes de volume (A)</button>
          <button type="button" className={`hw-btn ${monoCheck ? "hw-btn-on" : ""}`} aria-pressed={monoCheck} title="Écoute Mono pour vérifier la compatibilité club (Logic Gain Mono)" onClick={() => setMonoCheck((v) => !v)}>Écoute en mono</button>
          {tracks.some((t) => t.solo) && (
            <button type="button" className="hw-btn hw-btn-on" title="Désactiver tous les Solos (Logic Clear Solo)" onClick={() => put(tracks.map((t) => ({ ...t, solo: false })))}>Plus aucune piste seule</button>
          )}
          {tracks.some((t) => t.mute) && (
            <button type="button" className="hw-btn" title="Réactiver toutes les pistes muettes" onClick={() => put(tracks.map((t) => ({ ...t, mute: false })))}>Rallumer toutes les pistes</button>
          )}
        </Menu>
        <div className="lg-state"><p role="status">{state}</p>{gen.mine ? !gen.waits && <WorkClock key={gen.since} since={gen.since} expected={gen.plan ? planWait(gen.plan) : 0} pct={gen.pct} /> : busy ? <WorkClock key={busy.split("…")[0]} expected={busyFor} pct={Number(/(\d+) %/.exec(busy)?.[1] ?? 0)} /> : null}</div>
        {(gen.mine || /^(Séparation|Ouverture des stems)/.test(busy)) && <button type="button" className="hw-btn lg-key" onClick={() => { if (gen.mine) stopCreation(); else abort.current?.abort(); }}>Arrêter</button>}
      </header>

      <div className="lg-body" data-side={side || undefined}>
        {side && <aside className="lg-side" aria-label="Bibliothèque du studio">
          <div className="prep-seg lg-tabs" role="group" aria-label="Ce qui est listé"><button type="button" aria-pressed={lib === "shelf"} onClick={() => setLib("shelf")}>Sons</button><button type="button" aria-pressed={lib === "songs" && !real} onClick={() => { setLib("songs"); setReal(false); }}>Chansons</button><button type="button" aria-pressed={lib === "songs" && real} onClick={() => { setLib("songs"); setReal(true); }}>Morceaux</button></div>
          {lib === "shelf" ? <SoundShelf families={SHELF} recent={recent} kits={KITS} beats={BEATS} machines={MACHINES} playing={heardBeat} onOpen={(v) => void addInstrument(v)} onKit={(id) => void addKit(id as DrumKitId)} onBeat={(b) => { void hearBeat(null); void addBeat(b); }} onHearBeat={(b) => void hearBeat(b)} onMachine={onMachine} tab={shelf} onTab={setShelf} /> : <>
          <input className="prep-input lg-field" type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder={real ? "Chercher dans ta bibliothèque DJSynth" : "Chercher une chanson"} aria-label="Chercher" />
          {real ? (
            <>
              <div className="lg-row">
                {(["A", "B"] as const).map((l) => { const d = l === "A" ? engine.deckA : engine.deckB; return <button key={l} type="button" className="hw-btn lg-key" disabled={!!busy} title={`Le morceau du deck ${l}`} onClick={() => { const b = d.audioBuffer; if (b) void (async () => { const p = await d.probeStems(); await bring(d.name || `Deck ${l}`, async () => b, "import", [p?.hash ?? d.stemHash]); })(); else setSay(`Le deck ${l} est vide.`); }}>Deck {l}</button>; })}
                <label className="hw-btn lg-key lg-file">Fichier…<input type="file" accept="audio/*,.mp3,.wav,.flac,.aif,.aiff,.m4a,.ogg,.opus,.aac" disabled={!!busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void bring(f.name, () => f.arrayBuffer()); }} /></label>
              </div>
              <ul className="lg-list">{found.map((t) => <li key={t.id}><button type="button" className="lg-song" disabled={!!busy} onClick={() => void bring(t.name, () => trackBytes(t), "import", [t.stemHash, ...getPrepState().ready.filter((r) => r.trackId === t.id).map((r) => r.hash)])}><strong>{t.name}</strong><small>{[t.durationSec && clock(t.durationSec), t.source].filter(Boolean).join(" · ")}</small></button></li>)}{!found.length && <li className="lg-note">Aucun morceau trouvé.</li>}</ul>
            </>
          ) : (
            <>
              <label className="lg-check"><input type="checkbox" checked={liked} onChange={(e) => setLiked(e.target.checked)} /> Seulement celles que j&apos;aime</label>
              <ul className="lg-list">
                {list.map((s) => (
                  <li key={s.id} data-on={song?.id === s.id || undefined}>
                    <button type="button" className="lg-song" aria-current={song?.id === s.id || undefined} onClick={() => void open(s)}>
                      <strong>{s.title}</strong><small>{OP[s.op]} · {clock(s.seconds)}{s.bpm ? ` · ${s.bpm} BPM` : ""}</small>
                      <svg viewBox="0 0 120 20" preserveAspectRatio="none" aria-hidden="true"><path d={Array.from({ length: 120 }, (_, i) => { const h = Math.max(0.04, ...s.peaks.slice(i * 5, i * 5 + 5)) * 10; return `M${i} ${10 - h}V${10 + h}`; }).join("")} /></svg>
                    </button>
                    <button type="button" className="hw-flat lg-heart" aria-pressed={s.liked} aria-label={`J'aime ${s.title}`} onClick={() => void edit(s, { liked: !s.liked })}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7.5-4.6-9.3-9A5 5 0 0 1 12 6.6 5 5 0 0 1 21.300 11C19.500 15.400 12 20 12 20z" /></svg></button>
                  </li>
                ))}
                {!list.length && <li className="lg-note">{songs.length ? "Aucune chanson ne correspond." : "Tes chansons seront gardées ici."}</li>}
              </ul>
            </>
          )}</>}
        </aside>}

        <main className="lg-main">
          {song ? (
            <>
              <div className="lg-title">
                <input key={song.id + song.title} className="prep-input lg-field" defaultValue={song.title} maxLength={80} aria-label="Titre" onBlur={(e) => { if (e.target.value.trim() && e.target.value !== song.title) void edit(song, { title: e.target.value }); }} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
                {parent && <button type="button" className="hw-btn lg-key" title="Au même endroit, pour comparer" onClick={() => void open(parent, true)}>Original</button>}
                {children.length === 1 && child && <button type="button" className="hw-btn lg-key" title="Au même endroit, pour comparer" onClick={() => void open(child, true)}>Version dérivée</button>}
                {children.length > 1 && (
                  <select className="prep-input lg-field lg-narrow" value="" aria-label="Ouvrir une version dérivée" onChange={(e) => { const c = children.find((x) => x.id === e.target.value); if (c) void open(c, true); }}>
                    <option value="">Dérivées ({children.length})…</option>
                    {children.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                  </select>
                )}
                <button type="button" className="hw-go lg-key" aria-expanded={composing} title="Un groupe complet en un clic, tous les instruments, tes vrais sons et tes fichiers MIDI" onClick={() => setComposing(!composing)}>{composing ? "Fermer Composer" : "Composer"}</button>
                {newTrack}
                <Menu label="Édition" title="Copier, coller, étendre, scinder les blocs choisis" hot={clips.picked.size > 0}>
                  {clips.acts([...clips.picked], activeTrackId ?? "", toBeat(head)).map((a) => <button key={a.label} type="button" className="hw-btn lg-act" disabled={a.off} data-danger={a.danger || undefined} onClick={a.run}><span>{a.label}</span>{a.keys && <kbd>{a.keys}</kbd>}</button>)}
                  <button type="button" className="hw-btn" disabled={!!busy || tracks.length < 1} title="Toutes les pistes, avec leurs effets, sur une seule" onClick={() => void bounceInPlace()}>Fondre toutes les pistes en une</button>
                </Menu>
                <Menu label={cycle ? `Passage ${clock(cycle.a)} – ${clock(cycle.b)}` : "Passage"} title="La partie du morceau sur laquelle les outils travaillent" hot={!!cycle}>
                  {[4, 8, 16].map((b) => <button key={b} type="button" className="hw-btn" title={`Sélectionner ${b} mesures à partir de la tête`} onClick={() => selectBars(b)}>{b} mesures</button>)}
                  <button type="button" className="hw-btn" title="Marquer le début du passage (touche [)" onClick={() => { const a = place(); setCycle({ a, b: cycle && cycle.b > a + 0.3 ? cycle.b : Math.min(total, a + 16) }); }}>Commence ici ( [ )</button>
                  <button type="button" className="hw-btn" title="Marquer la fin du passage (touche ])" onClick={() => { const b = place(); setCycle({ a: cycle && cycle.a < b - 0.3 ? cycle.a : Math.max(0, b - 16), b }); }}>Finit ici ( ] )</button>
                  {cycle && <button type="button" className="hw-btn" onClick={() => { setCycle(null); setLooping(false); }}>Oublier ce passage</button>}
                </Menu>
                <Menu label={markers.length ? `Repères ${markers.length}` : "Repères"} title="Intro, couplet, refrain : aller à un endroit du morceau">
                  <select className="prep-input lg-field lg-narrow" value={markerLabel} aria-label="Nom du repère" onChange={(e) => setMarkerLabel(e.target.value)}>
                    {["Intro", "Couplet", "Refrain", "Drop", "Pont", "Outro"].map((l) => <option key={l} value={l}>{l}</option>)}
                  </select>
                  <button type="button" className="hw-btn" onClick={addMarkerAtHead}>Poser un repère ici</button>
                  <button type="button" className="hw-btn" title="Détecter automatiquement Intro, Couplet, Drop, Break et Outro" onClick={autoDetectMarkers}>Les trouver tout seul</button>
                  {markers.map((mk, idx) => (
                    <span key={mk.id} className="lg-mkchip">
                      <button type="button" onClick={() => seek(mk.at)} title={`Aller à ${mk.label} (${clock(mk.at)})`}>{mk.label} {clock(mk.at)}</button>
                      <button type="button" onClick={() => { const nextAt = markers[idx + 1]?.at ?? total; if (nextAt - mk.at > 0.2) setCycle({ a: mk.at, b: nextAt }); }} title="Sélectionner toute la section">⇔</button>
                      <button type="button" aria-label={`Supprimer ${mk.label}`} onClick={() => removeMarker(mk.id)}>×</button>
                    </span>
                  ))}
                </Menu>
                <Menu label="Chanson" title="S'en inspirer, garder son style, raccourcis du clavier">
                <button type="button" className="hw-btn" title="Créer un nouveau morceau original en s'inspirant de celui-ci" onClick={() => { fold("tools", true); setInspireSignal((s) => ({ songId: song.id, seq: (s?.seq ?? 0) + 1 })); }}>En créer une autre qui lui ressemble</button>
                <button type="button" className="hw-btn" title="Enregistrer l'ADN de ce morceau comme Persona réutilisable" onClick={saveSongAsPersona}>Garder sa voix et son style (Persona)</button>
                  <button type="button" className="hw-btn" title="Un projet vide, à remplir d'instruments. La chanson ouverte est gardée" onClick={() => void blankOne("Nouveau morceau", 120, "", 64)}>Nouveau morceau vide</button>
                  <p className="lg-note">Espace : lire · virgule et point : une mesure · K : clic · R : prise micro · A : courbes · Z : tout voir · ⌘C ⌘X ⌘V : copier, couper, coller · ⌘D : doubler · E : étendre jusqu&apos;à la fin · T : scinder · J : coller ensemble · flèches : déplacer · ⌘Z : annuler</p>
                </Menu>
                <StudioVersions {...versions} busy={!!busy} />
                <Menu label="Terminer" title="Envoyer le mixage sur un deck, dans la bibliothèque, ou en fichier">
                  {([["A", "Sur le deck A"], ["B", "Sur le deck B"], ["lib", "Dans la bibliothèque"], ["wav", "Fichier WAV"], ["mp3", "Fichier MP3"], ["midi", "Fichier MIDI : les notes de toutes les pistes"], ...(tracks.length > 1 ? [["stems", "Une piste par fichier (WAV)"] as const] : []), ["atelier", "Ouvrir dans Morceaux et stems"], ["clone", "Copier la chanson"]] as const).map(([k, l]) => <button key={k} type="button" className="hw-btn" disabled={!!busy || !tracks.length} onClick={() => void send(k)}>{l}</button>)}
                  <button type="button" className="hw-btn" data-danger onBlur={() => setSure("")} onClick={() => void erase(song)}>{sure === song.id ? "Effacer pour de bon ?" : "Effacer cette chanson"}</button>
                </Menu>
              </div>
              {composing && <ComposeDesk {...compose} busy={!!busy} />}
              {ab && ab.of === song.id && tracks.some((t) => t.id === ab.made) && <StudioAB ab={ab} playing={playing} busy={!!busy || gen.busy} onHear={hearAb} onKeep={() => setAb(null)} onBack={() => { put(tracks.filter((t) => t.id !== ab.made).map((t) => { const x = ab.was.find((y) => y.id === t.id); return x ? { ...t, ...x.old } : t; })); setAb(null); setSay("L'original est de retour."); }} onAgain={ab.again ? () => { hearAb("old"); setAb(null); setTimeout(() => void acts.current(ab.again!), 0); } : null} onLayer={() => void act({ do: "layer" })} />}
              <div className="lg-tools" role="toolbar" aria-label="Outils de l'arrangeur">
                <div className="prep-seg">{TOOLS.map(([id, name, d]) => <button key={id} type="button" aria-pressed={clips.tool === id} aria-label={name} title={name} onClick={() => clips.setTool(id)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg></button>)}</div>
                <label>Aimant <select className="prep-input" value={clips.step} onChange={(e) => clips.setStep(+e.target.value)}>{STEPS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
                <label>Largeur <input type="range" min={3} max={64} step={1} value={zoom} onChange={(e) => setZoom(+e.target.value)} /></label>
                <label>Hauteur <input type="range" min={60} max={150} step={2} value={tall} onChange={(e) => setTall(+e.target.value)} /></label>
                <span className="lg-hint">{clips.picked.size ? `${clips.picked.size} bloc${clips.picked.size > 1 ? "s" : ""} choisi${clips.picked.size > 1 ? "s" : ""} · clic droit pour tout ce qu’on peut faire` : "Double-clic sur une piste : nouveau bloc. Tire le coin haut droit d’un bloc : il se répète."}</span>
              </div>
              <ArrangeMap tracks={tracks} clipsOf={clips.clipsOf} sections={clips.sections} size={Math.max(clips.size, Math.ceil(room / zoom / 4) * 4)} end={Math.max(4, toBeat(total))} zoom={zoom} head={HEAD_W} position={() => toBeat(place())} onZoom={setZoom} onSeek={(b) => seek(Math.max(0, Math.min(total, toSec(b))))} />
              <div className="lg-stage">
                <Arrange tracks={tracks} clipsOf={clips.clipsOf} peaksOf={clips.peaksOf} size={Math.max(clips.size, Math.ceil(room / zoom / 4) * 4)} zoom={zoom} tall={tall} step={clips.step} tool={clips.tool} picked={clips.picked} onPicked={clips.setPicked} selected={activeTrackId} onSelect={(id) => { setSelectedTrackId(id); if (plug?.uid === "vst" && plug.id !== id && tracks.some((t) => t.id === id && t.layer)) setPlug({ id, uid: "vst" }); }} onShow={(t) => { if (t.layer) setPlug({ id: t.id, uid: "vst" }); }} sections={clips.sections} onSection={clips.section}
                  cycle={cycle && { a: toBeat(cycle.a), b: toBeat(cycle.b) }} onCycle={(c) => setCycle(c && { a: Math.max(0, toSec(c.a)), b: toSec(c.b) })} position={() => toBeat(place())} follow={follow && playing} onSeek={(b) => seek(Math.max(0, Math.min(total, toSec(b))))}
                  onShift={clips.shift} onHead={clips.head} onTail={clips.tail} onLoop={clips.loop} onCut={clips.cutAt} onErase={clips.erase} onMute={clips.mute} onNew={(id, b) => { clips.blank(id, b); const t = tracks.find((x) => x.id === id); if (t && takes(t) !== "audio") setLow("notes"); }} onOpen={clips.open} acts={clips.acts}
                  onOrder={(id, to) => { const l = tracks.filter((t) => t.id !== id); l.splice(to, 0, tracks.find((t) => t.id === id)!); put(l); }}
                  renderHead={(t) => <TrackHead t={t} sound={soundOfTrack(t)} level={() => meterOf(t)} onTrack={(p) => put(latest.current.map((x) => (x.id === t.id ? { ...x, ...p } : x)))} onName={() => trackActs(t).find((a) => a.label.startsWith("Renommer"))!.run()} onInstrument={() => openInstrument(t)} onPan={(pan) => updateStrip(t.id, { pan })} onMenu={(e) => { setSelectedTrackId(t.id); setTrackMenu({ x: e.clientX, y: e.clientY, id: t.id }); }} />}
                  overlay={showAuto ? (t) => <AutoOverlay track={t} total={toSec(clips.size)} onChange={(pts) => setTrackAutomation(t.id, pts)} /> : undefined}
                  chords={spans.length ? <ChordLane spans={spans} zoom={zoom} size={Math.max(clips.size, Math.ceil(room / zoom / 4) * 4)} left={HEAD_W} onChange={(sp, to) => { clips.rechord(sp, to); setSay(`${chordName(sp)} devient ${chordName(to)} : toutes les pistes de notes suivent.`); }}
                    onHear={(c) => { const t = tracks.find((x) => x.id === activeTrackId && x.layer) ?? tracks.find((x) => x.layer && !x.mute); if (t) { const l = chordNotes(c); l.forEach((m) => void finger(engine, t, m, 0.7, true)); setTimeout(() => l.forEach((m) => void finger(engine, t, m, 0, false)), 900); } }} onWrite={() => setComposing(true)} /> : undefined}
                  foot={<div className="lg-row">{newTrack}{!tracks.length && <p className="lg-note">Le morceau est vide : ajoute une piste, prends un instrument ou un rythme à gauche, ou dépose ici un fichier son ou MIDI.</p>}</div>} />
              </div>
              <div className="lg-lowbar" role="group" aria-label="Panneau du bas">
                <i role="separator" aria-label="Hauteur du panneau du bas" aria-orientation="horizontal" tabIndex={0} onKeyDown={(e) => { const d = e.key === "ArrowUp" ? 30 : e.key === "ArrowDown" ? -30 : 0; if (d) { e.preventDefault(); e.stopPropagation(); setLowH((h) => Math.max(180, Math.min(innerHeight * 0.7, h + d))); } }} onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)} onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) setLowH((h) => Math.max(180, Math.min(innerHeight * 0.7, h - e.movementY))); }} />
                <div className="prep-seg"><button type="button" aria-pressed={low === "notes"} onClick={() => { if (low === "notes") return setLow(null); if (!written && chosenTrack) { const l = clips.clipsOf(chosenTrack), c = l.find((x) => clips.picked.has(x.id)) ?? l[0]; if (c?.notes) openNotes(c.id); } setLow("notes"); }}>Notes</button><button type="button" aria-pressed={low === "block"} title="Caler, humaniser, transposer, fondre, couper les silences du bloc choisi" onClick={() => setLow(low === "block" ? null : "block")}>Bloc</button><button type="button" aria-pressed={low === "scenes"} title="Lancer les parties du morceau comme des pads, et en faire un nouvel arrangement" onClick={() => setLow(low === "scenes" ? null : "scenes")}>Scènes</button>{DESK_TABS.map(([k, l]) => <button key={k} type="button" aria-pressed={low === "desk" && desk === k} onClick={() => { if (low === "desk" && desk === k) return setLow(null); setDesk(k); setLow("desk"); }}>{l}</button>)}<button type="button" aria-pressed={low === "meter"} title="Spectre, largeur stéréo, mono, volume perçu" onClick={() => setLow(low === "meter" ? null : "meter")}>Mesures</button></div>
                {low && <button type="button" className="hw-btn" onClick={() => setLow(null)}>Replier</button>}
              </div>
              {low && <div className="lg-low" style={{ height: lowH }}>
              {low === "notes" && (written ? <NoteEditor key={written.clip.id} clip={written.clip} name={written.t.name} sound={soundOfTrack(written.t)} hue={written.t.hue} drums={takes(written.t) === "drums" ? VOICES : undefined} scale={scaleOf(song.key)} ghosts={tracks.filter((t) => t.id !== written.t.id && takes(t) === "notes" && !t.mute).map((t) => ({ hue: t.hue, notes: clips.clipsOf(t).flatMap((c) => passes(c).flatMap((q) => (c.notes ?? []).filter((n) => n.at >= q.skip && n.at < q.skip + q.len).map((n) => ({ ...n, at: q.at + n.at - q.skip - written.clip.at })))).filter((n) => n.at >= 0 && n.at < written.clip.turn) }))} beatsPerBar={4}
                  playhead={() => { if (!player.playing) return null; const b = toBeat(place()) - written.clip.at; return b < 0 || b >= written.clip.len ? null : b % written.clip.turn; }} onNotes={(l) => clips.notes(written.clip.id, l)} onClip={(p) => clips.change(written.clip.id, p)} onHear={(m, v, on) => void finger(engine, written.t, m, v, on)} onInstrument={() => openInstrument(written.t)} onClose={() => { fingersOff(engine); clips.close(); setLow(null); }}
                  extra={takes(written.t) === "drums" ? <BeatBar beats={BEATS} beat={written.clip.drum?.beat ?? null} shape={written.clip.drum?.shape ?? FRESH} kits={KITS} kit={written.t.kit ?? DRUMS_OF_FILES} onKit={(id) => { keepPast(); clips.voice(written.t.id, { kit: id as DrumKitId }); }} onBeat={(id) => { const b = BEATS.find((x) => x.id === id); if (b) reshape(written.clip.id, b, written.clip.drum?.shape ?? FRESH, written.clip.drum?.seed ?? 1); }} onShape={(q) => { const b = BEATS.find((x) => x.id === written.clip.drum?.beat); if (b) reshape(written.clip.id, b, q, written.clip.drum!.seed); else setSay("Choisis d'abord un rythme : ces réglages le font vivre."); }} onDice={() => { const b = BEATS.find((x) => x.id === written.clip.drum?.beat); if (b) reshape(written.clip.id, b, written.clip.drum!.shape, 1 + Math.floor(Math.random() * 1e6)); }} /> : undefined} />
                : <p className="lg-note lg-pad">Double-clique sur un bloc de notes pour voir et changer ce qu&apos;il joue, ou sur une piste d&apos;instrument vide pour en écrire un.</p>)}
              {low === "meter" && <MeterDesk ctx={engine.ctx} from={player.master.output} mix={heardMix} />}
              {low === "block" && (() => { const ids = clips.picked.size ? [...clips.picked] : written ? [written.clip.id] : [], list = tracks.flatMap((t) => (t.locked ? [] : clips.clipsOf(t).filter((c) => ids.includes(c.id)).map((clip) => ({ clip, kind: takes(t), hue: t.hue, name: t.name })))), same = list.filter((x) => x.kind === list[0].kind);
                return <RegionHost key={same.map((x) => x.clip.id).join()} list={same} peaksOf={clips.peaksOf} onChange={clips.patch} onPieces={clips.pieces} />; })()}
              {low === "scenes" && <SceneDesk player={player} tracks={tracks} sections={clips.sections} g={g0} jamming={jamming && playing} peaksOf={clips.peaksOf} onJam={jam} onStop={stop} onWrite={(l, marks) => { clips.lay(l); onMarkers(marks.map((m) => ({ id: crypto.randomUUID(), at: toSec(m.at), label: m.label }))); setSay("Ton jeu est écrit : c'est le nouvel arrangement. Annuler (⌘Z) rend l'ancien."); }} />}
              {low === "desk" &&               <StudioDesk
                ctx={engine.ctx}
                out={engine.masterIn}
                tracks={tracks}
                selectedId={activeTrackId}
                onSelect={setSelectedTrackId}
                tab={desk}
                onTab={setDesk}
                grid={grid}
                position={place}
                playing={playing}
                songKey={song.key}
                stems={stemsReady}
                sourceAt={song.sourceAt ?? 0}
                first={first}
                edit={pattern}
                heard={(t) => (playing ? level(t, tracks) : 0)}
                busy={!!busy}
                from={cycle ? cycle.a : null}
                onTrack={(id, p) => put(tracks.map((t) => (t.id === id ? { ...t, ...p, name: p.name ? nameFor(p.name, id) : t.name } : t)))}
                onStrip={updateStrip}
                onResetStrip={resetStrip}
                onSplit={splitTrack}
                onPitch={pitchTrack}
                onFlex={flexTrack}
                onNormalizeTrack={normalizeTrack}
                onReverseTrack={reverseTrack}
                onAutoPreset={applyAutoPreset}
                onTracks={put}
                onHush={setHush}
                onLay={lay}
                master={master}
                plug={plug}
                onInserts={setInserts}
                onPlug={(id, uid) => setPlug(plug?.id === id && plug.uid === uid ? null : { id, uid })}
                onPattern={(t) => { setSelectedTrackId(t.id); showPattern({ id: t.id, of: { rack: t.rack, roll: t.roll, layer: t.layer } }); }}
                monoCheck={monoCheck}
                onToggleMono={() => setMonoCheck((v) => !v)}
                onClubMaster={() => void act({ do: "master", preset: "club" })}
                onWidenMaster={() => void act({ do: "width", width: 1.25 })}
                onBounceAll={() => void bounceInPlace()}
                layer={{ songKey: (notesKey.of === stemsReady[0]?.hash && notesKey.is) || song.key, hearing, cycle: !!cycle, onHear: (r, id) => void hearLayer(r, id), onLay: (r, name, whole, id) => void layLayer(r, name, whole, id), onSeparate: () => void act({ do: "separate", six: false }) }}
              />}
              </div>}
              {plug && insert && <FxWindow key={`${plug.id}${plug.uid}`} x={insert} track={plugged?.name ?? "Tout le mixage"} bpm={bpm || 120} chain={() => player.fxOf(plug.id)} onChange={(x) => setInserts(plug.id, (plug.id ? (latest.current.find((t) => t.id === plug.id)?.strip?.inserts ?? []) : master).map((y) => (y.uid === x.uid ? x : y)))} onClose={() => setPlug(null)} />}
              {plug?.uid === "vst" && plugged?.layer && <VstWindow key={plug.id} engine={engine} r={plugged.layer} track={plugged.name} bpm={bpm || 120} playing={playing} into={(open) => player.playInto(open ? { id: plugged.id, level: plugged.gain, strip: plugged.strip } : null)} onLayer={(r) => void applyLayer(plug.id, r)} onTake={(l, step) => void takeIn(plug.id, l, step)} onRecord={() => start(head >= total - 0.1 ? 0 : head)} clock={() => player.position()} onClose={() => setPlug(null)} />}
              {trackMenu && (() => { const t = tracks.find((x) => x.id === trackMenu.id); return t && <div className="ar-menu" role="menu" tabIndex={-1} ref={(el) => { if (el && !el.contains(document.activeElement)) el.focus({ preventScroll: true }); }} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setTrackMenu(null); }} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setTrackMenu(null); } }} style={{ left: Math.min(trackMenu.x, innerWidth - 300), top: Math.max(8, Math.min(trackMenu.y, innerHeight - 380)) }}>{trackActs(t).map((a) => <button key={a.label} type="button" role="menuitem" disabled={a.off} data-danger={a.danger || undefined} onClick={() => { setTrackMenu(null); a.run(); }}><span>{a.label}</span></button>)}</div>; })()}
            </>
          ) : (
            <div className="lg-start"><div className="lg-empty"><h3>Par quoi commencer ?</h3><div className="lg-row">
              <button type="button" className="hw-go lg-key" onClick={() => void blankOne("Nouveau morceau", 120, "", 64)}>Morceau vide</button>{midiFile("Fichier MIDI…", "hw-btn lg-key lg-file")}
              <button type="button" className="hw-btn lg-key" onClick={() => { fold("side", true); setLib("songs"); setReal(true); }}>Un vrai morceau</button><button type="button" className="hw-btn lg-key" onClick={() => { fold("side", true); setLib("songs"); setReal(false); }}>Une de mes chansons</button></div><p>Un clic sur un instrument ou un rythme, à gauche, suffit aussi : le morceau se crée tout seul.</p></div><ComposeDesk {...compose} busy={!!busy} /></div>
          )}
        </main>

        <StudioInspector open={tools} onOpen={(v) => fold("tools", v)} song={song} songs={songs} tracks={tracks} total={total} head={head} cycle={cycle} encoder={encoder} stems={stemsReady.map((s) => s.model === "htdemucs_6s")} busy={!!busy || gen.busy} canUndo={past.some((x) => x.song === song?.id)} loudness={loudness} live={live} installed={gen.installed} inspireSignal={inspireSignal} personaSignal={personaSignal} personaRev={personaRev} onAct={(a) => void act(a)} onLevels={(g) => put(tracks.map((t, i) => ({ ...t, gain: g[i] ?? t.gain })))} onRedo={(ids) => setTracks((l) => l.map((t) => ({ ...t, redo: ids.includes(t.id) })))} onWords={(p) => { if (song) void edit(song, p); }} onNotice={setSay} />
      </div>
      {finding && <FindTool list={listTools} onRun={(id) => hits.current.get(id)?.()} onClose={() => setFinding(false)} />}
      {midi && <MidiImport engine={engine} file={midi} songBpm={song ? bpm : null} onGo={(f, o) => void takeMidi(f, o)} onClose={() => setMidi(null)} />}
      {machine && <div className="lg-machine" role="dialog" aria-label="Machine"><header><strong>Machine</strong><button type="button" className="hw-btn lg-key" onClick={() => onMachine(null)}>Fermer</button></header><div>{machine}</div></div>}
    </div>
  );
}

export { AvaStudio as AceStudio };
