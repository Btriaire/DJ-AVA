"use client";
// AVA Music Studio (Atelier): songs written locally or imported from the library, on tracks, like in a recording studio.
// "En direct" is music without end, steered while it plays (Magenta RealTime 2). AVA Studio writes, goes on and rewrites; AVA Rapide restyles stems; AudioCraft adds loops.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { detectBPM } from "@/lib/audio/bpm";
import { detectKey } from "@/lib/audio/key";
import { separateStems } from "@/lib/atelier/separate";
import { sha1Hex16 } from "@/lib/audio/stemHash";
import { getPrepState } from "@/lib/stemPrep";
import { findStems, openStems, titleOf, type StemsReady } from "@/lib/studioStems";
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
import { normalizeTrackPeak, pitchShiftStereo, splitStereo, timeStretchStereo } from "@/lib/studioTools";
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
import { StudioDesk, type Pattern } from "./StudioDesk";
import { StudioTimeline, type Cycle, type Track } from "./StudioTimeline";
import { StudioTrackWizard, type DeckStemName } from "./StudioTrackWizard";
import { PATTERNS as RACK_PATTERNS, renderRack } from "@/lib/studioRack";
import { rootOf } from "@/lib/studioMelody";
import { renderVstTrackStereo } from "@/lib/studioVstRender";
import { presetsFor, VST_META, type PatternPresetId, type VstKind } from "@/lib/vstPresets";
import "./studio.css";

const HUES: Record<string, number> = { vocals: 300, drums: 75, bass: 145, other: 245, guitar: 35, piano: 195 }, SONG = 245;
const OP: Record<Song["op"], string> = { new: "Créée", extend: "Prolongée", replace: "Passage refait", cut: "Montage", vary: "Variante", cover: "Reprise", import: "Vrai morceau", stems: "Mixage", inspired: "Inspirée", crop: "Extrait" };
const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
const why = (e: unknown, or: string) => (e instanceof Error && e.message ? e.message : or);
const track = (id: string, name: string, hue: number, buf: AudioBuffer, start = 0, p: Partial<Track> = {}): Track => ({ id, name, hue, buf, start, gain: 1, mute: false, solo: false, redo: false, stem: false, free: false, ...p });
const heard = (t: Track, all: Track[]) => (t.mute || (all.some((x) => x.solo) && !t.solo) ? 0 : t.gain);
interface Place { song: string; from?: string; keep?: Stereo; at: number; trim: number; redo: string[]; targetLen?: number; punchPassage?: boolean; matchRef?: Stereo; nextTake?: { title: string; plan: Ask; source: Blob | null } }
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

export function AvaStudio({ engine, active = true, onLibraryChange, onOpen }: { engine: DJEngine; active?: boolean; onLibraryChange: () => void; onOpen: (name: string, buf: AudioBuffer, bpm: number) => void }) {
  const [songs, setSongs] = useState<Song[]>([]), [encoder, setEncoder] = useState(false), [song, setSong] = useState<Song | null>(null), [tracks, setTracks] = useState<Track[]>([]);
  const [cycle, setCycle] = useState<Cycle | null>(null), [looping, setLooping] = useState(false), [head, setHead] = useState(0), [playing, setPlaying] = useState(false), [zoom, setZoom] = useState(1);
  const [busy, setBusy] = useState(""), [busyFor, setBusyFor] = useState(0), [past, setPast] = useState<{ song: string; tracks: Track[] }[]>([]), [future, setFuture] = useState<{ song: string; tracks: Track[] }[]>([]), [say, setSay] = useState(""), [find, setFind] = useState(""), [liked, setLiked] = useState(false), [real, setReal] = useState(false), [sure, setSure] = useState(""), [hush, setHush] = useState("");
  const [selectedTrackId, setSelectedTrackId] = useState<string | null>(null);
  const [metroOn, setMetroOn] = useState(false);
  const [countIn, setCountIn] = useState(true);
  const [snapGrid, setSnapGrid] = useState<"off" | "beat" | "bar">("beat");
  const [monoCheck, setMonoCheck] = useState(false);
  useEffect(() => {
    setBusMono(engine.masterIn, monoCheck);
    return () => setBusMono(engine.masterIn, false);
  }, [engine, monoCheck]);
  const [recording, setRecording] = useState(false);
  const [showAuto, setShowAuto] = useState(false);
  const [trackWizardOpen, setTrackWizardOpen] = useState(false);
  const [inspireSignal, setInspireSignal] = useState<{ songId: string; seq: number } | null>(null);
  const [personaSignal, setPersonaSignal] = useState<{ personaId: string; seq: number } | null>(null);
  const [personaRev, setPersonaRev] = useState(0);
  const [dnaLinks, setDnaLinks] = useState<Record<string, string>>(() => loadDnaLinks());
  const [markers, setMarkers] = useState<StudioMarker[]>([]);
  const [markerLabel, setMarkerLabel] = useState("Drop");
  const [player] = useState(() => new StudioPlayer(engine.ctx, engine.masterIn)), [live] = useState(() => new LiveMusic(engine.ctx, engine.masterIn)), [metro] = useState(() => new StudioMetronome(engine.ctx, engine.masterIn)), [mic] = useState(() => new StudioMicRecorder()), abort = useRef<AbortController | null>(null), opened = useRef<string | null>(null), sound = useRef<AudioBuffer | null>(null), heads = useRef(0);
  const total = Math.max(1, ...tracks.map((t) => t.start + t.buf.duration)), bpm = song?.bpm ?? 0, rate = engine.ctx.sampleRate;
  const activeTrackId = tracks.some((t) => t.id === selectedTrackId) ? selectedTrackId : (tracks[0]?.id ?? null);

  const refresh = useCallback(async () => { try { const d = await songList(); setSongs(d.songs); setEncoder(d.encoder); return d.songs; } catch (e) { setSay(why(e, "Le studio ne répond pas.")); return []; } }, []);
  useEffect(() => { const id = setTimeout(() => void refresh(), 0); return () => clearTimeout(id); }, [refresh]);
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
  const level = useCallback((t: Track, list: Track[]) => (hush.includes(t.id) ? 0 : heard(t, list)), [hush]);
  const start = useCallback((at: number, list = tracks, loop = looping ? cycle : null) => {
    player.play(list.map((t) => ({ id: t.id, buf: t.buf, start: t.start, level: level(t, list), strip: t.strip })), at, loop, bpm || 120);
    setPlaying(true);
  }, [player, tracks, looping, cycle, level, bpm]);
  useEffect(() => { tracks.forEach((t) => player.level(t.id, level(t, tracks))); }, [player, tracks, level]);
  const stop = useCallback(() => { player.stop(); metro.stop(); const p = Math.min(player.position(), total); heads.current = p; setHead(p); setPlaying(false); }, [player, metro, total]);
  const seek = (t: number) => { heads.current = t; setHead(t); if (playing) start(t); };
  const toggle = () => { if (playing) return stop(); if (tracks.length) start(looping && cycle ? cycle.a : head >= total - 0.1 ? 0 : head); };
  useEffect(() => { if (!playing) return; const id = setInterval(() => { const p = player.position(); if (p >= total) { player.stop(); metro.stop(); heads.current = 0; setHead(0); setPlaying(false); } else setHead(p); }, 100); return () => clearInterval(id); }, [playing, player, metro, total]);
  const put = (next: Track[]) => { // a track added, removed or moved needs the players again; a new sound only its own
    const same = next.length === tracks.length && next.every((t, i) => t.id === tracks[i].id && t.start === tracks[i].start);
    setTracks(next);
    if (playing && !same) start(player.position(), next);
    else next.forEach((t, i) => { if (t.buf !== tracks[i]?.buf) player.swap(t.id, t.buf); });
  };

  // ---- songs
  const open = async (s: Song, keep = false) => {
    const at = keep ? player.position() : 0, was = keep && playing;
    abort.current?.abort(); player.stop(); setPlaying(false); setSure("");
    setBusy(`Ouverture de « ${s.title} »…`); opened.current = s.id;
    try {
      const buf = await songSound(engine.ctx, s.id);
      if (opened.current !== s.id) return;
      sound.current = buf; setPast([]); setFuture([]);
      const list = [track("song", s.title, SONG, buf)], p = clampHead(at, buf.duration);
      setSong(s); setTracks(list); setSelectedTrackId("song"); setMarkers(loadMarkers(s.id)); setHead(p); heads.current = p; setSay("");
      if (!keep) { setCycle(null); setZoom(1); }
      if (was) start(p, list, null);
    } catch (e) { setSay(why(e, "Cette chanson ne se lit pas.")); } finally { if (opened.current === s.id) setBusy(""); }
  };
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
    try { await removeSong(s.id); if (song?.id === s.id) { stop(); setSong(null); setTracks([]); opened.current = null; } setSure(""); await refresh(); setSay(`« ${s.title} » est effacée.`); } catch (e) { setSay(why(e, "Impossible de l'effacer.")); }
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
      setTracks((all) => {
        if (opened.current) setPast((l) => [...l.filter((x) => x.song === opened.current), { song: opened.current!, tracks: all }].slice(-4));
        const updated = all.map((t) => {
          if (!w.redo.includes(t.id)) return t;
          if (shouldPunchTrack(t.start, t.buf.duration, w.at, out.duration, !!w.punchPassage)) {
            const fromSample = Math.round((w.at - t.start) * rate);
            const toSample = Math.round((w.at + out.duration - t.start) * rate);
            return { ...t, redo: false, rack: undefined, roll: undefined, buf: toBuffer(engine.ctx, punchOutPassage(stereo(t.buf), fromSample, toSample)) };
          }
          return { ...t, mute: true, redo: false };
        });
        return [...updated, track(id, d.name, d.plan.engine === "ace" ? 330 : 100, out, w.at, { gain: finalGain, free: true })];
      });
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
  const place = useCallback((now?: number) => (player.playing ? player.position(now) : heads.current), [player]), grids = useRef<{ of: AudioBuffer | null; grid: { beat: number; phase: number } }>({ of: null, grid: { beat: 0.5, phase: 0 } });
  const grid = useCallback(() => { const b = sound.current; if (b && grids.current.of !== b) grids.current = { of: b, grid: beatGrid(b.getChannelData(0), b.sampleRate, bpm) }; return b ? grids.current.grid : { beat: 60 / (bpm || 124), phase: 0 }; }, [bpm]);
  const keepPast = () => { if (song) { setPast((l) => [...l.filter((x) => x.song === song.id), { song: song.id, tracks }].slice(-12)); setFuture([]); } };
  useEffect(() => {
    if (!playing || !metroOn) {
      metro.stop();
      return;
    }
    const g = grid();
    metro.start(() => player.position(), g.beat, g.phase);
    return () => metro.stop();
  }, [playing, metroOn, metro, grid, player]);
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
  const mixAsync = (list: Track[], a = 0, b = total, all = list) =>
    renderMixOffline(
      list.map((t) => ({ id: t.id, buf: t.buf, start: t.start, level: heard(t, all), strip: t.strip })),
      a,
      b,
      rate,
      bpm || 120,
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
      const list = stems.map((s) => track(s.name, STEM_FR[s.name] ?? s.name, HUES[s.name] ?? 245, s.buf, from, { stem: true }));
      if (from > 0.1 || end < main.duration - 0.1) { // only a passage was opened: the rest of the song still plays around it
        const rest = engine.ctx.createBuffer(2, main.length, rate);
        stereo(main).forEach((c, i) => { rest.copyToChannel(c as Float32Array<ArrayBuffer>, i); rest.getChannelData(i).fill(0, Math.round(from * rate), Math.round(end * rate)); });
        list.push(track("rest", "Reste du morceau", SONG, rest));
      }
      setTracks((l) => [...list, ...l.filter((t) => t.free)]);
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
      const whole = tracks.every((t) => !t.free && !t.mute && !t.solo && t.gain === 1 && !isStripActive(t.strip)); // untouched stems are the song itself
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
    if (a.do === "undo") {
      const last = past.findLast((x) => x.song === song?.id);
      if (last && song) {
        setPast((l) => l.filter((x) => x !== last));
        setFuture((f) => [...f.filter((x) => x.song === song.id), { song: song.id, tracks }].slice(-12));
        put(last.tracks);
        setSay("Changement annulé (⇧⌘Z pour rétablir).");
      }
      return;
    }
    if (a.do === "fx") { // heard at once, even while it plays
      const g = grid(), from = cycle?.a ?? 0, to = cycle?.b ?? total, on = a.ids.length ? a.ids : tracks.map((t) => t.id);
      keepPast();
      put(tracks.map((t) => { const x = Math.round((from - t.start) * rate), y = Math.round((to - t.start) * rate); if (!on.includes(t.id) || y <= 0 || x >= t.buf.length) return t; const first = t.start + Math.max(0, x) / rate; return { ...t, rack: undefined, roll: undefined, buf: bufferOf(onPassage(stereo(t.buf), x, y, (p) => applyFx(p, a.kind, a.amount, rate, { beat: g.beat, phase: (((g.phase - first) % (4 * g.beat)) + 4 * g.beat) % (4 * g.beat) - 4 * g.beat }), rate)) }; }));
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
          return { ...t, rack: undefined, roll: undefined, buf: bufferOf(onPassage(stereo(t.buf), x, y, reverseStereo, rate)) };
        }));
        return setSay(`Passage inversé (${clock(from)}–${clock(to)} · ⌘Z pour annuler).`);
      }
      if (tracks.length === 1) {
        put(tracks.map((t) => ({ ...t, rack: undefined, roll: undefined, buf: bufferOf(applyTransform(stereo(t.buf))) })));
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
      const list = a.parts.length ? await partsOf(a.parts, span.from, span.len) : tracks;
      if (!list) return;
      setPlace({ song: song.id, at: span.from, trim: 0, redo: list.map((t) => t.id), punchPassage: true });
      return void create("acemusic", `Refait · ${a.name}`, { engine: "ace", prompt: a.style, lyrics: "", language: "unknown", bpm: song.bpm, key: song.key, seconds: span.len, strength: a.near }, wavOf(mixdown(list.map((t) => ({ buf: t.buf, start: t.start, gain: a.parts.length ? t.gain : heard(t, list) })), span.from, span.from + span.len, rate), rate));
    }
    if (a.do === "melody") {
      const bar = bpm > 0 ? 240 / bpm : 2, at = cycle ? cycle.a : snap(head, bpm / 4), len = cycle ? cycle.b - cycle.a : Math.min(8 * bar, Math.max(bar, total - at));
      const s = writeMelody(a.play, a.voice, song.key, bpm, len, crypto.getRandomValues(new Uint32Array(1))[0], rate, a.octave), buf = engine.ctx.createBuffer(2, s[0].length, rate);
      s.forEach((c, i) => buf.copyToChannel(c as Float32Array<ArrayBuffer>, i));
      keepPast();
      setTracks((l) => [...l, track(`made-${crypto.randomUUID()}`, a.name, 190, buf, at, { gain: 0.8, free: true })]);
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
  const send = async (where: "A" | "B" | "lib" | "wav" | "mp3" | "atelier" | "stems" | "clone") => {
    if (!song) return;
    const name = song.title;
    if (playing) stop();
    try {
      const rendered = await mixAsync(tracks);
      const wav = wavOf(rendered, rate);
      if (where === "wav") return downloadBlob(wav, `${name}.wav`);
      if (where === "stems") {
        for (const t of tracks) {
          if (t.mute) continue;
          const stOut = isStripActive(t.strip) ? await renderMixOffline([{ id: t.id, buf: t.buf, start: 0, level: t.gain, strip: t.strip }], 0, t.buf.duration, rate, bpm || 120) : stereo(t.buf);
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

  const addMarkerAtHead = () => {
    if (!song) return;
    const at = Number(place().toFixed(2));
    const next = [...markers, { id: crypto.randomUUID(), at, label: markerLabel }].sort((a, b) => a.at - b.at);
    setMarkers(next);
    saveMarkers(song.id, next);
    setSay(`Repère « ${markerLabel} » posé à ${clock(at)}.`);
  };

  const autoDetectMarkers = () => {
    if (!song || !tracks.length) return;
    const detected = detectSectionMarkers(mix(tracks), rate, bpm);
    setMarkers(detected);
    saveMarkers(song.id, detected);
    setSay(`${detected.length} repère(s) de structure détecté(s) — Maj+clic sur un repère pour sélectionner sa section.`);
  };

  const duplicateTrack = (t: Track) => {
    if (!song) return;
    keepPast();
    const nextStart = t.start + t.buf.duration < total - 0.5 ? t.start + t.buf.duration : t.start;
    put([...tracks, track(`made-${crypto.randomUUID()}`, nameFor(t.name), t.hue, t.buf, nextStart, { gain: t.gain, free: true, rack: t.rack, roll: t.roll, strip: t.strip })]);
    setSay(`Piste « ${t.name} » dupliquée à ${clock(nextStart)}.`);
  };

  const redo = () => {
    if (!song) return;
    const next = future.findLast((x) => x.song === song.id);
    if (!next) return;
    setFuture((f) => f.filter((x) => x !== next));
    setPast((l) => [...l.filter((x) => x.song === song.id), { song: song.id, tracks }].slice(-12));
    put(next.tracks);
    setSay("Changement rétabli.");
  };

  const updateStrip = (id: string, patch: Partial<ChannelStrip>) => {
    const autoChanged = patch.auto !== undefined;
    setTracks((list) =>
      list.map((t) => {
        if (t.id !== id) return t;
        const nextStrip = stripOf({ ...t.strip, ...patch });
        player.setStrip(id, nextStrip);
        return { ...t, strip: nextStrip };
      }),
    );
    if (autoChanged && playing) {
      const nextList = tracks.map((t) => (t.id === id ? { ...t, strip: stripOf({ ...t.strip, ...patch }) } : t));
      start(player.position(), nextList);
    }
  };

  const resetStrip = (id: string) => {
    setTracks((list) => list.map((t) => (t.id === id ? { ...t, strip: undefined } : t)));
    player.setStrip(id, undefined);
    setSay("Tranche de console réinitialisée.");
  };

  const splitTrack = (id: string) => {
    if (!song) return;
    const t = tracks.find((x) => x.id === id);
    if (!t) return;
    const at = place();
    const rel = at - t.start;
    const parts = splitStereo(stereo(t.buf), rate, rel);
    if (!parts) return setSay("Place la tête de lecture à l'intérieur de la région pour scinder.");
    keepPast();
    const leftId = t.id;
    const rightId = `made-${crypto.randomUUID()}`;
    const leftTrack: Track = { ...t, id: leftId, buf: bufferOf(parts[0]), free: true, rack: undefined, roll: undefined };
    const rightTrack: Track = { ...t, id: rightId, name: nameFor(`${t.name} (2)`), start: t.start + parts[0][0].length / rate, buf: bufferOf(parts[1]), free: true, rack: undefined, roll: undefined };
    const idx = tracks.findIndex((x) => x.id === id);
    const next = [...tracks.slice(0, idx), leftTrack, rightTrack, ...tracks.slice(idx + 1)];
    put(next);
    setSelectedTrackId(rightId);
    setSay(`Piste « ${t.name} » scindée à ${clock(at)} (⌘Z pour annuler).`);
  };

  const pitchTrack = (id: string, semitones: number) => {
    if (!song) return;
    const t = tracks.find((x) => x.id === id);
    if (!t) return;
    keepPast();
    const shifted = pitchShiftStereo(stereo(t.buf), semitones, rate);
    put(tracks.map((x) => (x.id === id ? { ...x, rack: undefined, roll: undefined, buf: bufferOf(shifted) } : x)));
    setSay(`Flex Pitch ${semitones > 0 ? `+${semitones}` : semitones} st appliqué sur « ${t.name} ».`);
  };

  const flexTrack = (id: string, speed: number) => {
    if (!song) return;
    const t = tracks.find((x) => x.id === id);
    if (!t) return;
    keepPast();
    const stretched = timeStretchStereo(stereo(t.buf), speed, rate);
    put(tracks.map((x) => (x.id === id ? { ...x, free: true, rack: undefined, roll: undefined, buf: bufferOf(stretched) } : x)));
    setSay(`Flex Time ${speed}× appliqué sur « ${t.name} » (hauteur préservée).`);
  };

  const normalizeTrack = (id: string) => {
    if (!song) return;
    const t = tracks.find((x) => x.id === id);
    if (!t) return;
    keepPast();
    put(tracks.map((x) => (x.id === id ? { ...x, rack: undefined, roll: undefined, buf: bufferOf(normalizeTrackPeak(stereo(x.buf), -1)) } : x)));
    setSay(`Piste « ${t.name} » normalisée à -1 dBFS.`);
  };

  const reverseTrack = (id: string) => {
    if (!song) return;
    const t = tracks.find((x) => x.id === id);
    if (!t) return;
    keepPast();
    put(tracks.map((x) => (x.id === id ? { ...x, rack: undefined, roll: undefined, buf: bufferOf(reverseStereo(stereo(x.buf))) } : x)));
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
      const rendered = await mixAsync(tracks);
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

  const createDrummerTrack = (patternName: string, bars: number) => {
    const found = RACK_PATTERNS.find(([n]) => n === patternName) ?? RACK_PATTERNS[1];
    const rack = found[1];
    const g = grid();
    const hz = rootOf(song?.key ?? "").hz;
    const st = renderRack(rack, g.beat || 0.5, bars, rate, hz);
    const at = cycle ? first() : first();
    const id = `made-${crypto.randomUUID()}`;
    const label = nameFor(`Drummer · ${patternName}`);
    keepPast();
    put([...tracks, track(id, label, 35, bufferOf(st), at, { gain: 0.92, free: true, kind: "drums", rack })]);
    setSelectedTrackId(id);
    setSay(`Piste Drummer « ${label} » (${bars} mesures) posée à ${clock(at)} — double-clique pour éditer ses pas.`);
  };

  const createVstTrack = async (vst: VstKind, patternId: PatternPresetId, bars: number) => {
    setBusy(`Rendu VST ${VST_META[vst].title}…`);
    try {
      const firstPreset = presetsFor(vst)[0];
      const st = await renderVstTrackStereo({
        vst,
        presetId: firstPreset?.id ?? "",
        bpm: bpm || 124,
        bars,
        camelot: song?.key ?? "8A",
        patternId,
        arpMode: "chord",
        arpRate: "1/8",
      });
      const at = cycle ? first() : first();
      const id = `made-${crypto.randomUUID()}`;
      const label = nameFor(`${VST_META[vst].title} · ${firstPreset?.name ?? "VST"}`);
      keepPast();
      put([...tracks, track(id, label, 205, bufferOf(st), at, { gain: 0.9, free: true, kind: "vst" })]);
      setSelectedTrackId(id);
      setSay(`Piste VST « ${label} » (${bars} mesures) ajoutée à ${clock(at)}.`);
    } catch (e) {
      setSay(why(e, "Rendu VST impossible."));
    } finally {
      setBusy("");
    }
  };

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
    put(tracks.map((t) => (t.id === cur.id ? { ...t, buf: bufferOf(faded) } : t)));
    setSay(`Fondu entrée/sortie (${fadeSec.toFixed(1)}s) appliqué sur « ${cur.name} ».`);
  };

  // Seamlessly tile a free loop/VST/Drummer track across the entire song length with 4ms click-free crossfade (Dr Falken DSP)
  const tileTrackToSong = (t: Track) => {
    if (t.locked) return;
    const targetSec = Math.max(total - t.start, t.buf.duration * 2);
    const clampedSec = Math.min(600, targetSec);
    const totalSamples = Math.ceil(clampedSec * rate);
    const srcLen = t.buf.length;
    if (srcLen < 64 || totalSamples <= srcLen) return;
    const xf = Math.min(Math.round(0.004 * rate), Math.floor(srcLen / 4));
    const srcL = t.buf.getChannelData(0);
    const srcR = t.buf.numberOfChannels > 1 ? t.buf.getChannelData(1) : srcL;
    const outL = new Float32Array(totalSamples);
    const outR = new Float32Array(totalSamples);
    for (let i = 0; i < totalSamples; i++) {
      const idx = i % srcLen;
      const distEnd = srcLen - 1 - idx;
      if (xf > 0 && distEnd < xf && i + distEnd + 1 < totalSamples) {
        const w = (xf - distEnd) / (xf + 1);
        const nextIdx = xf - 1 - distEnd;
        outL[i] = srcL[idx] * (1 - w) + srcL[nextIdx] * w;
        outR[i] = srcR[idx] * (1 - w) + srcR[nextIdx] * w;
      } else {
        outL[i] = srcL[idx];
        outR[i] = srcR[idx];
      }
    }
    keepPast();
    put(tracks.map((x) => (x.id === t.id ? { ...x, buf: bufferOf([outL, outR]) } : x)));
    setSay(`« ${t.name} » bouclée sans clic sur ${clock(clampedSec)} (⌘Z pour annuler).`);
  };

  const sendActiveTrackToDeck = async (side: "A" | "B") => {
    const cur = tracks.find((t) => t.id === activeTrackId);
    if (!cur) return;
    const deck = side === "A" ? engine.deckA : engine.deckB;
    if (deck.playing) return setSay(`Le deck ${side} joue : mets-le en pause d'abord.`);
    setBusy(`Export piste « ${cur.name} » → Deck ${side}…`);
    try {
      const rendered = isStripActive(cur.strip)
        ? await renderMixOffline([{ id: cur.id, buf: cur.buf, start: 0, level: cur.gain, strip: cur.strip }], 0, cur.buf.duration, rate, bpm || 120)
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
  const shortcutRef = useRef({ toggle, cycle, looping, place, total, act, redo, tracks, playing, start, player, activeTrackId, splitTrack, duplicateTrack, skipBar, toggleMic });
  useEffect(() => {
    shortcutRef.current = { toggle, cycle, looping, place, total, act, redo, tracks, playing, start, player, activeTrackId, splitTrack, duplicateTrack, skipBar, toggleMic };
  });
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target)) return;
      const s = shortcutRef.current;
      if (e.key === "r" || e.key === "R") {
        if (!e.metaKey && !e.ctrlKey && !e.altKey) {
          e.preventDefault();
          void s.toggleMic();
          return;
        }
      }
      if (!s.tracks.length) return;
      if (e.code === "Space") { e.preventDefault(); s.toggle(); }
      else if (e.key === "k" || e.key === "K") {
        e.preventDefault();
        setMetroOn((m) => !m);
      } else if (e.key === "a" || e.key === "A") {
        if (!e.metaKey && !e.ctrlKey && !e.altKey) {
          e.preventDefault();
          setShowAuto((v) => !v);
        }
      } else if ((e.key === "t" || e.key === "T") && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (s.activeTrackId) {
          e.preventDefault();
          s.splitTrack(s.activeTrackId);
        }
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
      } else if (e.key === "Escape" && s.cycle) {
        setCycle(null);
        setLooping(false);
      } else if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "z") {
        e.preventDefault();
        s.redo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        s.redo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "d") {
        const cur = s.tracks.find((t) => t.id === s.activeTrackId);
        if (cur) {
          e.preventDefault();
          s.duplicateTrack(cur);
        }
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

  return (
    <div className="lg" role="region" aria-label="AVA Music Studio">
      <header className="lg-bar hw-plate">
        <strong className="lg-name">AVA Music Studio</strong>
        <div className="lg-transport" role="group" aria-label="Lecture et enregistrement">
          <button type="button" className="hw-btn" aria-label="Retour au début" title="Retour au début" onClick={() => seek(0)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h2.5v14H6zM19 5v14L9.5 12z" /></svg></button>
          <button type="button" className="hw-btn" aria-label="Reculer d'une mesure" title="Reculer d'1 mesure (touche ,)" disabled={!tracks.length} onClick={() => skipBar(-1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 6v12l-7-6zm9 0v12l-7-6z" /></svg></button>
          <button type="button" className="hw-btn lg-play" aria-pressed={playing} aria-label={playing ? "Arrêter" : "Lire"} title="Lire / Arrêter (Espace)" disabled={!tracks.length} onClick={toggle}><svg viewBox="0 0 24 24" aria-hidden="true">{playing ? <path d="M6 6h12v12H6z" /> : <path d="M7 4v16l13-8z" />}</svg></button>
          <button type="button" className="hw-btn" aria-label="Avancer d'une mesure" title="Avancer d'1 mesure (touche .)" disabled={!tracks.length} onClick={() => skipBar(1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6v12l7-6zm9 0v12l7-6z" /></svg></button>
          <button type="button" className="hw-btn lg-loop" aria-pressed={looping} aria-label="Lire le passage en boucle" title="Cycle / Boucle (touche L)" disabled={!cycle} onClick={() => { setLooping(!looping); if (playing) start(player.position(), tracks, looping ? null : cycle); }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h9V4l5 4.5L16 13v-3H7v4H4v-4a3 3 0 0 1 3-3zm10 10H8v3l-5-4.5L8 11v3h9v-4h3v4a3 3 0 0 1-3 3z" /></svg></button>
          <button type="button" className={`hw-btn lg-rec ${recording ? "hw-btn-on" : ""}`} aria-pressed={recording} aria-label={recording ? "Arrêter la prise micro" : "Enregistrer au micro"} title="Prise micro directe sur nouvelle piste (touche R)" onClick={() => void toggleMic()}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="6" /></svg></button>
        </div>
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Outils Logic Pro rapides">
          <button type="button" className={`hw-btn px-2 text-xs font-bold ${metroOn ? "hw-btn-on" : ""}`} aria-pressed={metroOn} title="Métronome / Clic calé sur le tempo (touche K)" onClick={() => setMetroOn((m) => !m)}>Clic</button>
          <button type="button" className={`hw-btn px-2 text-xs font-bold ${countIn ? "hw-btn-on" : ""}`} aria-pressed={countIn} title="Décompte 1 mesure avant enregistrement micro (Logic Count-in)" onClick={() => setCountIn((c) => !c)}>1-2-3-4</button>
          <button type="button" className={`hw-btn px-2 text-xs font-bold ${snapGrid !== "off" ? "hw-btn-on" : ""}`} title="Aimant sur la grille (Off / Temps / Mesure)" onClick={() => setSnapGrid((g) => (g === "off" ? "beat" : g === "beat" ? "bar" : "off"))}>
            Aimant: {snapGrid === "off" ? "Off" : snapGrid === "beat" ? "Temps" : "Mes."}
          </button>
          <button type="button" className={`hw-btn px-2 text-xs font-bold ${showAuto ? "hw-btn-on" : ""}`} aria-pressed={showAuto} title="Afficher / dessiner les courbes d'automation volume sur la timeline (touche A)" onClick={() => setShowAuto((v) => !v)}>Auto</button>
          <button type="button" className={`hw-btn px-2 text-xs font-bold ${monoCheck ? "hw-btn-on" : ""}`} aria-pressed={monoCheck} title="Écoute Mono pour vérifier la compatibilité club (Logic Gain Mono)" onClick={() => setMonoCheck((v) => !v)}>Mono</button>
          {tracks.some((t) => t.solo) && (
            <button type="button" className="hw-btn hw-btn-on px-2 text-xs font-bold" title="Désactiver tous les Solos (Logic Clear Solo)" onClick={() => put(tracks.map((t) => ({ ...t, solo: false })))}>Clear S</button>
          )}
          {tracks.some((t) => t.mute) && (
            <button type="button" className="hw-btn px-2 text-xs font-bold" title="Réactiver toutes les pistes muettes" onClick={() => put(tracks.map((t) => ({ ...t, mute: false })))}>Tout M</button>
          )}
          <button type="button" className="hw-btn px-2 text-xs" disabled={!past.some((x) => x.song === song?.id)} title="Annuler (⌘Z)" onClick={() => void act({ do: "undo" })}>↶</button>
          <button type="button" className="hw-btn px-2 text-xs" disabled={!future.some((x) => x.song === song?.id)} title="Rétablir (⇧⌘Z)" onClick={redo}>↷</button>
        </div>
        <div className="lg-lcd" aria-label="Position, tempo et tonalité">
          <span><b>{clock(head)}</b><small>temps</small></span>
          <span><b>{bpm > 0 ? `${Math.floor(bar / 4) + 1}.${Math.floor(bar % 4) + 1}.${String(Math.floor((bar % 1) * 4) + 1).padStart(2, "0")}` : "—"}</b><small>mesure</small></span>
          <span>
            {song ? (
              <input
                type="number"
                className="w-14 bg-transparent text-center font-mono text-sm font-black text-white outline-none"
                min={50}
                max={210}
                defaultValue={bpm || 120}
                key={song.id + "-" + bpm}
                aria-label="Tempo BPM du morceau"
                title="Modifier le BPM du projet"
                onBlur={(e) => {
                  const v = Math.round(Number(e.currentTarget.value));
                  if (v >= 50 && v <= 210 && v !== song.bpm) {
                    setSong((cur) => (cur && cur.id === song.id ? { ...cur, bpm: v } : cur));
                    setSay(`Tempo grille réglé à ${v} BPM.`);
                  }
                }}
              />
            ) : (
              <b>{bpm || "—"}</b>
            )}
            <small>tempo</small>
          </span>
          <span><b>{song?.key ? song.key.replace(" minor", "m").replace(" major", "") : "—"}</b><small>tonalité</small></span>
        </div>
        <div className="lg-state"><p role="status">{state}</p>{gen.mine ? !gen.waits && <WorkClock key={gen.since} since={gen.since} expected={gen.plan ? planWait(gen.plan) : 0} pct={gen.pct} /> : busy ? <WorkClock key={busy.split("…")[0]} expected={busyFor} pct={Number(/(\d+) %/.exec(busy)?.[1] ?? 0)} /> : null}</div>
        {(gen.mine || /^(Séparation|Ouverture des stems)/.test(busy)) && <button type="button" className="hw-btn lg-key" onClick={() => { if (gen.mine) stopCreation(); else abort.current?.abort(); }}>Arrêter</button>}
      </header>

      <div className="lg-body">
        <aside className="lg-side" aria-label="Bibliothèque du studio">
          <div className="prep-seg lg-tabs" role="group" aria-label="Ce qui est listé"><button type="button" aria-pressed={!real} onClick={() => setReal(false)}>Mes chansons</button><button type="button" aria-pressed={real} onClick={() => setReal(true)}>Vrai morceau</button></div>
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
          )}
        </aside>

        <main className="lg-main">
          {song ? (
            <>
              <div className="lg-title">
                <input key={song.id + song.title} className="prep-input lg-field" defaultValue={song.title} maxLength={80} aria-label="Titre" onBlur={(e) => { if (e.target.value.trim() && e.target.value !== song.title) void edit(song, { title: e.target.value }); }} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
                <button type="button" className="hw-btn hw-btn-on lg-key" title="Créer un nouveau morceau original en s'inspirant de celui-ci" onClick={() => setInspireSignal((s) => ({ songId: song.id, seq: (s?.seq ?? 0) + 1 }))}>S&apos;inspirer → Nouveau</button>
                <button type="button" className="hw-btn lg-key" title="Enregistrer l'ADN de ce morceau comme Persona réutilisable" onClick={saveSongAsPersona}>+ Persona</button>
                {parent && <button type="button" className="hw-btn lg-key" title="Au même endroit, pour comparer" onClick={() => void open(parent, true)}>Original</button>}
                {children.length === 1 && child && <button type="button" className="hw-btn lg-key" title="Au même endroit, pour comparer" onClick={() => void open(child, true)}>Version dérivée</button>}
                {children.length > 1 && (
                  <select className="prep-input lg-field lg-narrow" value="" aria-label="Ouvrir une version dérivée" onChange={(e) => { const c = children.find((x) => x.id === e.target.value); if (c) void open(c, true); }}>
                    <option value="">Dérivées ({children.length})…</option>
                    {children.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                  </select>
                )}
                {cycle && <button type="button" className="hw-btn hw-btn-on lg-key" title="Oublier ce passage" onClick={() => { setCycle(null); setLooping(false); }}>Passage {clock(cycle.a)} – {clock(cycle.b)} ×</button>}
                <label className="lg-zoom">Zoom <input type="range" min={1} max={8} step={0.5} value={zoom} onChange={(e) => setZoom(+e.target.value)} /></label>
              </div>
              <div className="lg-quickbar" role="toolbar" aria-label="Sélection rapide, édition Logic et repères">
                <span className="lg-qgroup">
                  <b>Pistes</b>
                  <button
                    type="button"
                    className={`hw-go px-2.5 text-xs font-black ${trackWizardOpen ? "hw-btn-on" : ""}`}
                    title="Ajouter une piste VST, Drummer, Audio, Stem ou Micro (style Logic Pro)"
                    onClick={() => setTrackWizardOpen((v) => !v)}
                  >
                    + Nouvelle piste
                  </button>
                </span>
                <span className="lg-qgroup">
                  <b>Édition</b>
                  <button type="button" className="hw-btn" disabled={!activeTrackId || !!busy} title="Scinder la piste sélectionnée à la tête de lecture (touche T)" onClick={() => { if (activeTrackId) splitTrack(activeTrackId); }}>Scinder (T)</button>
                  <button type="button" className="hw-btn" disabled={!activeTrackId || !!busy} title="Dupliquer la piste sélectionnée (⌘D)" onClick={() => { const cur = tracks.find((t) => t.id === activeTrackId); if (cur) duplicateTrack(cur); }}>Dupliquer (⌘D)</button>
                  <button type="button" className="hw-btn" disabled={!activeTrackId || !!busy} title="Appliquer un fondu entrée/sortie doux sur la piste sélectionnée" onClick={fadeActiveTrack}>Fade In/Out</button>
                  <button type="button" className="hw-btn" disabled={!activeTrackId || !!busy} title="Boucler la piste sélectionnée sur tout le morceau (sans clic)" onClick={() => { const cur = tracks.find((t) => t.id === activeTrackId); if (cur) tileTrackToSong(cur); }}>Boucler ∞</button>
                  <button type="button" className="hw-btn" disabled={!activeTrackId || !!busy} title="Envoyer uniquement la piste sélectionnée sur Deck A" onClick={() => void sendActiveTrackToDeck("A")}>Piste → A</button>
                  <button type="button" className="hw-btn" disabled={!activeTrackId || !!busy} title="Envoyer uniquement la piste sélectionnée sur Deck B" onClick={() => void sendActiveTrackToDeck("B")}>Piste → B</button>
                  <button type="button" className={`hw-btn ${showAuto ? "hw-btn-on" : ""}`} aria-pressed={showAuto} title="Courbes d'automation volume sur la timeline (touche A)" onClick={() => setShowAuto((v) => !v)}>Automation (A)</button>
                  <button type="button" className="hw-btn" disabled={!!busy || tracks.length < 1} title="Fusionner toutes les pistes avec EQ, Comp, Reverb, Delay et Automation sur une piste unique" onClick={() => void bounceInPlace()}>Bounce pistes</button>
                </span>
                <span className="lg-qgroup">
                  <b>Passage</b>
                  {[4, 8, 16].map((b) => <button key={b} type="button" className="hw-btn" title={`Sélectionner ${b} mesures à partir de la tête`} onClick={() => selectBars(b)}>{b} mes.</button>)}
                  <button type="button" className="hw-btn" title="Marquer le début du passage (touche [)" onClick={() => { const a = place(); setCycle({ a, b: cycle && cycle.b > a + 0.3 ? cycle.b : Math.min(total, a + 16) }); }}>[ Début</button>
                  <button type="button" className="hw-btn" title="Marquer la fin du passage (touche ])" onClick={() => { const b = place(); setCycle({ a: cycle && cycle.a < b - 0.3 ? cycle.a : Math.max(0, b - 16), b }); }}>] Fin</button>
                </span>
                <span className="lg-qgroup">
                  <b>Repères</b>
                  <select className="prep-input lg-field lg-narrow" value={markerLabel} aria-label="Nom du repère" onChange={(e) => setMarkerLabel(e.target.value)}>
                    {["Intro", "Couplet", "Refrain", "Drop", "Pont", "Outro"].map((l) => <option key={l} value={l}>{l}</option>)}
                  </select>
                  <button type="button" className="hw-btn" onClick={addMarkerAtHead}>+ Poser</button>
                  <button type="button" className="hw-btn" title="Détecter automatiquement Intro, Couplet, Drop, Break et Outro" onClick={autoDetectMarkers}>Auto-repères</button>
                  {markers.map((mk, idx) => (
                    <span key={mk.id} className="lg-mkchip">
                      <button type="button" onClick={() => seek(mk.at)} title={`Aller à ${mk.label} (${clock(mk.at)})`}>{mk.label} {clock(mk.at)}</button>
                      <button type="button" onClick={() => { const nextAt = markers[idx + 1]?.at ?? total; if (nextAt - mk.at > 0.2) setCycle({ a: mk.at, b: nextAt }); }} title="Sélectionner toute la section">⇔</button>
                      <button type="button" aria-label={`Supprimer ${mk.label}`} onClick={() => removeMarker(mk.id)}>×</button>
                    </span>
                  ))}
                </span>
                <span className="lg-hints">Espace · ,/. Mesure · K Clic · R Rec · A Auto · T Scinder · ⌘Z/⇧⌘Z</span>
              </div>
              <StudioTrackWizard
                open={trackWizardOpen}
                bpm={bpm || 124}
                hasDeckA={!!engine.deckA.audioBuffer}
                hasDeckB={!!engine.deckB.audioBuffer}
                hasDeckAStems={engine.deckA.stemReady}
                hasDeckBStems={engine.deckB.stemReady}
                busy={!!busy}
                onClose={() => setTrackWizardOpen(false)}
                onCreateDrummer={createDrummerTrack}
                onCreateVst={(v, pId, b) => void createVstTrack(v, pId, b)}
                onImportFile={(f) => void addAudioFileAsTrack(f)}
                onCaptureDeck={addDeckAsTrack}
                onStartMic={() => void toggleMic()}
              />
              <StudioTimeline
                tracks={tracks}
                total={total}
                bpm={bpm}
                zoom={zoom}
                cycle={cycle}
                markers={markers}
                selectedId={activeTrackId}
                showAuto={showAuto}
                position={place}
                onSeek={(sec) => {
                  if (snapGrid === "off") return seek(sec);
                  const g = grid();
                  const unit = snapGrid === "bar" ? g.beat * 4 : g.beat;
                  const snapped = Math.max(0, Math.min(total, g.phase + Math.round((sec - g.phase) / unit) * unit));
                  seek(snapped);
                }}
                onCycle={setCycle}
                onSelect={setSelectedTrackId}
                onTrack={(id, p) => put(tracks.map((t) => (t.id === id ? { ...t, ...p } : t)))}
                onRemove={(id) => put(tracks.filter((t) => t.id !== id))}
                onDuplicate={duplicateTrack}
                onTileLoop={tileTrackToSong}
                onSplit={splitTrack}
                onAutomation={setTrackAutomation}
                onPattern={(t) => setPattern({ id: t.id, of: { rack: t.rack, roll: t.roll } })}
              />
              <StudioDesk
                ctx={engine.ctx}
                out={engine.masterIn}
                tracks={tracks}
                selectedId={activeTrackId}
                onSelect={setSelectedTrackId}
                bpm={bpm}
                head={head}
                cycle={cycle}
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
                monoCheck={monoCheck}
                onToggleMono={() => setMonoCheck((v) => !v)}
                onClubMaster={() => void act({ do: "master", preset: "club" })}
                onWidenMaster={() => void act({ do: "width", width: 1.25 })}
                onBounceAll={() => void bounceInPlace()}
                onAddVstTrack={(name, data) => {
                  keepPast();
                  const at = cycle ? first() : first();
                  const id = `made-${crypto.randomUUID()}`;
                  const t = track(id, nameFor(name), 205, bufferOf(data), at, { gain: 0.9, free: true, kind: "vst" });
                  put([...tracks, t]);
                  setSelectedTrackId(id);
                  setSay(`Piste VST « ${t.name} » ajoutée à ${clock(at)}.`);
                }}
              />
              <div className="lg-row lg-out" role="group" aria-label="Envoyer le mixage">
                <b>Envoyer</b>
                {([["A", "Deck A"], ["B", "Deck B"], ["lib", "Bibliothèque"], ["atelier", "Atelier"], ["wav", "WAV"], ["mp3", "MP3"], ...(tracks.length > 1 ? [["stems", "Stems WAV"] as const] : []), ["clone", "Dupliquer"]] as const).map(([k, l]) => <button key={k} type="button" className="hw-btn lg-key" disabled={!!busy} onClick={() => void send(k)}>{l}</button>)}
                <button type="button" className="hw-btn lg-key ml-auto" data-danger onBlur={() => setSure("")} onClick={() => void erase(song)}>{sure === song.id ? "Effacer pour de bon ?" : "Effacer"}</button>
              </div>
            </>
          ) : (
            <div className="lg-empty"><h3>Ta table est vide</h3><p>À droite, décris une chanson et lance « Créer ». Ou prends un vrai morceau, à gauche, pour travailler ses stems.</p><button type="button" className="hw-btn lg-key" onClick={() => setReal(true)}>Ouvrir un vrai morceau</button></div>
          )}
        </main>

        <StudioInspector song={song} songs={songs} tracks={tracks} total={total} head={head} cycle={cycle} encoder={encoder} stems={stemsReady.map((s) => s.model === "htdemucs_6s")} busy={!!busy || gen.busy} canUndo={past.some((x) => x.song === song?.id)} loudness={loudness} live={live} installed={gen.installed} inspireSignal={inspireSignal} personaSignal={personaSignal} personaRev={personaRev} onAct={(a) => void act(a)} onLevels={(g) => put(tracks.map((t, i) => ({ ...t, gain: g[i] ?? t.gain })))} onRedo={(ids) => setTracks((l) => l.map((t) => ({ ...t, redo: ids.includes(t.id) })))} onWords={(p) => { if (song) void edit(song, p); }} onNotice={setSay} />
      </div>
    </div>
  );
}

export { AvaStudio as AceStudio };
