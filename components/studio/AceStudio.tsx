"use client";
// ACE Music Studio (Atelier): songs written by ACE Music or taken from the library, on tracks, like in a recording studio.
// "En direct" is music without end, steered while it plays (Magenta RealTime 2). ACE Music writes, goes on and rewrites; ACE-Step restyles the stems marked R; AudioCraft adds loops and carries on.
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
import { StudioPlayer } from "@/lib/studioPlayer";
import { StudioInspector, type StudioAct } from "./StudioInspector";
import { StudioDesk, type Pattern } from "./StudioDesk";
import { StudioTimeline, type Cycle, type Track } from "./StudioTimeline";
import "./studio.css";

const HUES: Record<string, number> = { vocals: 300, drums: 75, bass: 145, other: 245, guitar: 35, piano: 195 }, SONG = 245;
const OP: Record<Song["op"], string> = { new: "Créée", extend: "Prolongée", replace: "Passage refait", cut: "Montage", vary: "Variante", cover: "Reprise", import: "Vrai morceau", stems: "Mixage", inspired: "Inspirée", crop: "Extrait" };
const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
const why = (e: unknown, or: string) => (e instanceof Error && e.message ? e.message : or);
const track = (id: string, name: string, hue: number, buf: AudioBuffer, start = 0, p: Partial<Track> = {}): Track => ({ id, name, hue, buf, start, gain: 1, mute: false, solo: false, redo: false, stem: false, free: false, ...p });
const heard = (t: Track, all: Track[]) => (t.mute || (all.some((x) => x.solo) && !t.solo) ? 0 : t.gain);
interface Place { song: string; from?: string; keep?: Stereo; at: number; trim: number; redo: string[] }
const made: { place: Place | null; next: Ask | null } = { place: null, next: null }; // next: what to do once the song is analysed. // where the sound being made goes: outlives the screen
const setNext = (n: Ask | null) => { const was = made.next; made.next = n; return was; };
const setPlace = (p: Place | null) => { const was = made.place; made.place = p; return was; };

// time spent, time left and the hour it ends, while something is being made
function WorkClock({ since, expected, pct }: { since?: number; expected: number; pct: number }) {
  const [born] = useState(() => Date.now()), [now, setNow] = useState(born), from = since || born;
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  const spent = Math.max(0, (now - from) / 1000), left = remaining(spent, expected, pct), bar = Math.round(Math.min(97, Math.max(pct, expected ? (100 * spent) / (spent + left + 0.1) : 0)));
  return <><small className="lg-clock">{clockText(spent, expected, pct, new Date(now))}</small><div className="lg-progress" role="progressbar" aria-label="Avancement" aria-valuemin={0} aria-valuemax={100} aria-valuenow={bar}><i style={{ width: `${bar}%` }} /></div></>;
}

export function AceStudio({ engine, onLibraryChange, onOpen }: { engine: DJEngine; onLibraryChange: () => void; onOpen: (name: string, buf: AudioBuffer, bpm: number) => void }) {
  const [songs, setSongs] = useState<Song[]>([]), [encoder, setEncoder] = useState(false), [song, setSong] = useState<Song | null>(null), [tracks, setTracks] = useState<Track[]>([]);
  const [cycle, setCycle] = useState<Cycle | null>(null), [looping, setLooping] = useState(false), [head, setHead] = useState(0), [playing, setPlaying] = useState(false), [zoom, setZoom] = useState(1);
  const [busy, setBusy] = useState(""), [busyFor, setBusyFor] = useState(0), [past, setPast] = useState<{ song: string; tracks: Track[] }[]>([]), [say, setSay] = useState(""), [find, setFind] = useState(""), [liked, setLiked] = useState(false), [real, setReal] = useState(false), [sure, setSure] = useState(""), [hush, setHush] = useState("");
  const [player] = useState(() => new StudioPlayer(engine.ctx, engine.masterIn)), [live] = useState(() => new LiveMusic(engine.ctx, engine.masterIn)), abort = useRef<AbortController | null>(null), opened = useRef<string | null>(null), sound = useRef<AudioBuffer | null>(null), heads = useRef(0);
  const total = Math.max(1, ...tracks.map((t) => t.start + t.buf.duration)), bpm = song?.bpm ?? 0, rate = engine.ctx.sampleRate;

  const refresh = useCallback(async () => { try { const d = await songList(); setSongs(d.songs); setEncoder(d.encoder); return d.songs; } catch (e) { setSay(why(e, "Le studio ne répond pas.")); return []; } }, []);
  useEffect(() => { const id = setTimeout(() => void refresh(), 0); return () => clearTimeout(id); }, [refresh]);
  useEffect(() => () => { player.stop(); live.stop(); abort.current?.abort(); }, [player, live]);

  // ---- transport
  const level = useCallback((t: Track, list: Track[]) => (hush.includes(t.id) ? 0 : heard(t, list)), [hush]);
  const start = useCallback((at: number, list = tracks, loop = looping ? cycle : null) => {
    player.play(list.map((t) => ({ id: t.id, buf: t.buf, start: t.start, level: level(t, list) })), at, loop);
    setPlaying(true);
  }, [player, tracks, looping, cycle, level]);
  useEffect(() => { tracks.forEach((t) => player.level(t.id, level(t, tracks))); }, [player, tracks, level]);
  const stop = useCallback(() => { player.stop(); const p = Math.min(player.position(), total); heads.current = p; setHead(p); setPlaying(false); }, [player, total]);
  const seek = (t: number) => { heads.current = t; setHead(t); if (playing) start(t); };
  const toggle = () => { if (playing) return stop(); if (tracks.length) start(looping && cycle ? cycle.a : head >= total - 0.1 ? 0 : head); };
  useEffect(() => { if (!playing) return; const id = setInterval(() => { const p = player.position(); if (p >= total) { player.stop(); heads.current = 0; setHead(0); setPlaying(false); } else setHead(p); }, 100); return () => clearInterval(id); }, [playing, player, total]);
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
      sound.current = buf; setPast([]);
      const list = [track("song", s.title, SONG, buf)], p = Math.min(at, buf.duration - 0.1);
      setSong(s); setTracks(list); setHead(p); heads.current = p; setSay("");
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
      if (list[0]) { await open(list[0], list[0].parent !== null && list[0].parent === opened.current); setSay("C'est prêt."); }
      return;
    }
    const w = setPlace(null);
    try {
      const buf = await engine.ctx.decodeAudioData(d.bytes.slice(0)), part = stereo(buf), skip = w ? Math.round(Math.min(w.trim, Math.max(0, buf.duration - 1)) * rate) : 0;
      const gain = d.plan.engine === "ace" && d.source ? matchGain(stereo(await engine.ctx.decodeAudioData(await d.source.arrayBuffer())), part) : 0.8;
      if (w?.song === "") {
        const whole = w.keep ? wavOf(mixParts([{ data: part, gain }, { data: w.keep, gain: 1 }]), rate) : new Blob([d.bytes]), s = await addSong(whole, { title: d.name.slice(0, 80), op: "inspired", parent: w.from, style: d.plan.prompt, lyrics: d.plan.lyrics, language: d.plan.language, bpm: d.plan.bpm, key: d.plan.key });
        await refresh(); await open(s); return setSay("C'est prêt. « Écouter l'original » permet de comparer.");
      }
      if (!w || w.song !== opened.current) { await addSong(new Blob([d.bytes]), { title: d.name, op: "stems", bpm: d.plan.bpm, key: d.plan.key }); await refresh(); return setSay(`« ${d.name} » est dans la bibliothèque du studio.`); }
      const out = engine.ctx.createBuffer(2, buf.length - skip, rate);
      part.forEach((c, i) => out.copyToChannel(c.slice(skip), i));
      const id = `made-${crypto.randomUUID()}`;
      setTracks((all) => [...all.map((t) => (w.redo.includes(t.id) ? { ...t, mute: true, redo: false } : t)), track(id, d.name, d.plan.engine === "ace" ? 330 : 100, out, w.at, { gain, free: true })]);
      stop(); setSay(w.redo.length ? "Nouvelle piste ajoutée ; l'original est coupé (M) : compare avec les boutons M." : "Nouvelle piste ajoutée : glisse-la pour la placer.");
    } catch (e) { setSay(why(e, "Le son créé ne se lit pas.")); }
  };
  const gen = useMusicGen("acemusic", (d) => void landed(d));

  // ---- the beats of the open song, and what can be undone
  const place = useCallback((now?: number) => (player.playing ? player.position(now) : heads.current), [player]), grids = useRef<{ of: AudioBuffer | null; grid: { beat: number; phase: number } }>({ of: null, grid: { beat: 0.5, phase: 0 } });
  const grid = useCallback(() => { const b = sound.current; if (b && grids.current.of !== b) grids.current = { of: b, grid: beatGrid(b.getChannelData(0), b.sampleRate, bpm) }; return b ? grids.current.grid : { beat: 60 / (bpm || 124), phase: 0 }; }, [bpm]);
  const keepPast = () => { if (song) setPast((l) => [...l.filter((x) => x.song === song.id), { song: song.id, tracks }].slice(-4)); }; // ponytail: four steps, each holds its sounds in memory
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
      const whole = tracks.every((t) => !t.free && !t.mute && !t.solo && t.gain === 1); // untouched stems are the song itself
      if (!whole) {
        setBusy("Enregistrement du mixage…");
        try { on = await addSong(wavOf(mix(tracks), rate), { title: `${song.title} · mixage`, op: "stems", parent: song.id, style: song.style, lyrics: song.lyrics, language: song.language, bpm: song.bpm, key: song.key }); await refresh(); setBusy(""); await open(on); } catch (e) { setBusy(""); return setSay(why(e, "Enregistrement impossible.")); }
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
    if (a.do === "undo") { const last = past.findLast((x) => x.song === song?.id); if (last) { setPast((l) => l.filter((x) => x !== last)); put(last.tracks); setSay("Changement annulé."); } return; }
    if (a.do === "fx") { // heard at once, even while it plays
      const g = grid(), from = cycle?.a ?? 0, to = cycle?.b ?? total, on = a.ids.length ? a.ids : tracks.map((t) => t.id);
      keepPast();
      put(tracks.map((t) => { const x = Math.round((from - t.start) * rate), y = Math.round((to - t.start) * rate); if (!on.includes(t.id) || y <= 0 || x >= t.buf.length) return t; const first = t.start + Math.max(0, x) / rate; return { ...t, rack: undefined, roll: undefined, buf: bufferOf(onPassage(stereo(t.buf), x, y, (p) => applyFx(p, a.kind, a.amount, rate, { beat: g.beat, phase: (((g.phase - first) % (4 * g.beat)) + 4 * g.beat) % (4 * g.beat) - 4 * g.beat }), rate)) }; }));
      return setSay(`${FX.find(([k]) => k === a.kind)![1]} appliqué.`);
    }
    if (playing) stop();
    if (a.do === "studio") return void studio(a.plan);
    if (!song) return;
    if (a.do === "separate") { if (await stemsOf(a.six, pass.a, pass.b)) setSay(stemsReady.length ? "Stems déjà prêts : rien n'a été recalculé." : "Règle chaque piste, ou refais-en une dans un autre style."); return; }
    if (a.do === "remake") {
      const len = Math.min(REMAKE_MAX, Math.floor(pass.b - pass.a)), list = a.parts.length ? await partsOf(a.parts, pass.a, len) : tracks;
      if (!list) return;
      setPlace({ song: song.id, at: pass.a, trim: 0, redo: list.map((t) => t.id) });
      return void create("acemusic", `Refait · ${a.name}`, { engine: "ace", prompt: a.style, lyrics: "", language: "unknown", bpm: song.bpm, key: song.key, seconds: len, strength: a.near }, wavOf(mixdown(list.map((t) => ({ buf: t.buf, start: t.start, gain: a.parts.length ? t.gain : heard(t, list) })), pass.a, pass.a + len, rate), rate));
    }
    if (a.do === "inspire") { // a new song from the open one, or from some of its stems
      const names = Object.keys(a.use), kept = names.filter((n) => a.use[n] === "keep"), all = names.every((n) => a.use[n] === "in"), list = all ? tracks : await partsOf(names.filter((n) => a.use[n] !== "out"), pass.a, a.plan.seconds);
      if (!list) return;
      const isKept = (t: Track) => kept.includes(t.id) || (kept.includes("other") && (t.id === "guitar" || t.id === "piano")), some = (l: Track[]) => mixdown(l.map((t) => ({ buf: t.buf, start: t.start, gain: all ? heard(t, list) : 1 })), pass.a, pass.a + a.plan.seconds, rate);
      setPlace({ song: "", from: song.id, keep: kept.length ? some(list.filter(isKept)) : undefined, at: 0, trim: 0, redo: [] });
      return void create("acemusic", a.title || `${song.title} · inspirée`, a.plan, wavOf(some(list.filter((t) => !isKept(t))), rate));
    }
    if (a.do === "melody") {
      const bar = bpm > 0 ? 240 / bpm : 2, at = cycle ? cycle.a : snap(head, bpm / 4), len = cycle ? cycle.b - cycle.a : Math.min(8 * bar, Math.max(bar, total - at));
      const s = writeMelody(a.play, a.voice, song.key, bpm, len, crypto.getRandomValues(new Uint32Array(1))[0], rate), buf = engine.ctx.createBuffer(2, s[0].length, rate);
      s.forEach((c, i) => buf.copyToChannel(c as Float32Array<ArrayBuffer>, i));
      setTracks((l) => [...l, track(`made-${crypto.randomUUID()}`, a.name, 190, buf, at, { gain: 0.8, free: true })]);
      return setSay("Nouvelle piste ajoutée : glisse-la pour la placer.");
    }
    if (a.do === "loop") {
      const after = a.follow ? Math.min(10, head) : 0;
      setPlace({ song: song.id, at: head, trim: after, redo: [] });
      return void create("acemusic", a.follow ? "Suite · AudioCraft" : a.name, { engine: "musicgen", prompt: a.prompt, lyrics: "", language: "unknown", bpm: song.bpm, key: song.key, seconds: a.seconds, strength: 0 }, a.follow ? wavOf(mix(tracks, head - after, head), rate) : null);
    }
    // what needs no engine: the mix as a new song, the passage alone, the song without it
    setBusy("Enregistrement…");
    try {
      const all = mix(tracks), sound = a.do === "bounce" ? all : a.do === "crop" ? mix(tracks, pass.a, pass.b) : (a.do === "twice" ? twice : without)(all, Math.round(pass.a * rate), Math.round(pass.b * rate));
      const s = await addSong(wavOf(sound, rate), { title: `${song.title} · ${a.do === "bounce" ? "mixage" : a.do === "crop" ? "extrait" : a.do === "twice" ? "doublé" : "coupé"}`, op: a.do === "bounce" ? "stems" : a.do === "crop" ? "crop" : "cut", parent: song.id, style: song.style, lyrics: song.lyrics, language: song.language, bpm: song.bpm, key: song.key, ...(a.do === "crop" ? { sources: [...new Set([...stemsReady.map((x) => x.hash), ...(song.sources ?? [])])], sourceAt: (song.sourceAt ?? 0) + pass.a } : {}) });
      await refresh(); setBusy(""); await open(s);
    } catch (e) { setBusy(""); setSay(why(e, "Enregistrement impossible.")); }
  };

  // ---- the mix goes out
  const send = async (where: "A" | "B" | "lib" | "wav" | "mp3" | "atelier") => {
    if (!song) return;
    const name = song.title, wav = wavOf(mix(tracks), rate);
    if (playing) stop();
    try {
      if (where === "wav") return downloadBlob(wav, `${name}.wav`);
      if (where === "atelier") return onOpen(name, await engine.ctx.decodeAudioData(await wav.arrayBuffer()), song.bpm);
      if (where === "lib") { await addLocalTrack(wav, name, { group: "ACE Music Studio" }); onLibraryChange(); return setSay("Rangé dans ta bibliothèque DJSynth, groupe « ACE Music Studio »."); }
      if (where === "mp3") { setBusy("Encodage MP3…"); const r = await fetch("/api/audio/mp3", { method: "POST", body: wav }); if (!r.ok) throw new Error("Export MP3 impossible."); return downloadBlob(await r.blob(), `${name}.mp3`); }
      const deck = where === "A" ? engine.deckA : engine.deckB;
      if (deck.playing) return setSay(`Le deck ${where} joue : mets-le en pause d'abord.`);
      await deck.load(await wav.arrayBuffer(), name); setSay(`Posé sur le deck ${where}.`);
    } catch (e) { setSay(why(e, "Export impossible.")); } finally { setBusy(""); }
  };

  const parent = songs.find((s) => s.id === song?.parent), child = songs.find((s) => s.parent === song?.id), bar = bpm > 0 ? (head * bpm) / 60 : 0, q = find.trim().toLowerCase();
  const list = songs.filter((s) => (!liked || s.liked) && (!q || `${s.title} ${s.style} ${s.lyrics}`.toLowerCase().includes(q))), library = useMemo(() => (real ? loadLibrary().tracks : []), [real]), found = real ? searchTracks(library, find).slice(0, 60) : [];
  const state = gen.mine ? (gen.waits ? "En attente : un autre calcul se termine…" : gen.pct ? `${gen.name} : ${gen.pct} %` : "Le moteur se prépare…") : busy || gen.msg || say || (gen.busy ? "Une création est déjà en cours." : song ? "Glisse sur la règle pour choisir un passage." : "Crée une chanson, ou ouvre un morceau.");

  return (
    <div className="lg" role="region" aria-label="ACE Music Studio">
      <header className="lg-bar hw-plate">
        <strong className="lg-name">ACE Music Studio</strong>
        <div className="lg-transport" role="group" aria-label="Lecture">
          <button type="button" className="hw-btn" aria-label="Retour au début" title="Retour au début" onClick={() => seek(0)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h2.5v14H6zM19 5v14L9.5 12z" /></svg></button>
          <button type="button" className="hw-btn lg-play" aria-pressed={playing} aria-label={playing ? "Arrêter" : "Lire"} disabled={!tracks.length} onClick={toggle}><svg viewBox="0 0 24 24" aria-hidden="true">{playing ? <path d="M6 6h12v12H6z" /> : <path d="M7 4v16l13-8z" />}</svg></button>
          <button type="button" className="hw-btn lg-loop" aria-pressed={looping} aria-label="Lire le passage en boucle" title="Lire le passage en boucle" disabled={!cycle} onClick={() => { setLooping(!looping); if (playing) start(player.position(), tracks, looping ? null : cycle); }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h9V4l5 4.5L16 13v-3H7v4H4v-4a3 3 0 0 1 3-3zm10 10H8v3l-5-4.5L8 11v3h9v-4h3v4a3 3 0 0 1-3 3z" /></svg></button>
        </div>
        <div className="lg-lcd" aria-label="Position, tempo et tonalité">
          <span><b>{clock(head)}</b><small>temps</small></span><span><b>{bpm > 0 ? `${Math.floor(bar / 4) + 1}.${Math.floor(bar % 4) + 1}` : "—"}</b><small>mesure</small></span><span><b>{bpm || "—"}</b><small>tempo</small></span><span><b>{song?.key ? song.key.replace(" minor", "m").replace(" major", "") : "—"}</b><small>tonalité</small></span>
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
                {parent && <button type="button" className="hw-btn lg-key" title="Au même endroit, pour comparer" onClick={() => void open(parent, true)}>Écouter l&apos;original</button>}
                {child && <button type="button" className="hw-btn lg-key" title="Au même endroit, pour comparer" onClick={() => void open(child, true)}>Écouter la nouvelle version</button>}
                {cycle && <button type="button" className="hw-btn hw-btn-on lg-key" title="Oublier ce passage" onClick={() => { setCycle(null); setLooping(false); }}>Passage {clock(cycle.a)} – {clock(cycle.b)} ×</button>}
                <label className="lg-zoom">Zoom <input type="range" min={1} max={8} step={0.5} value={zoom} onChange={(e) => setZoom(+e.target.value)} /></label>
              </div>
              <StudioTimeline tracks={tracks} total={total} bpm={bpm} zoom={zoom} cycle={cycle} position={place} onSeek={seek} onCycle={setCycle} onTrack={(id, p) => put(tracks.map((t) => (t.id === id ? { ...t, ...p } : t)))} onRemove={(id) => put(tracks.filter((t) => t.id !== id))} onPattern={(t) => setPattern({ id: t.id, of: { rack: t.rack, roll: t.roll } })} />
              <StudioDesk ctx={engine.ctx} out={engine.masterIn} tracks={tracks} grid={grid} position={place} playing={playing} songKey={song.key} stems={stemsReady} sourceAt={song.sourceAt ?? 0} first={first} edit={pattern} heard={(t) => (playing ? level(t, tracks) : 0)} busy={!!busy} from={cycle ? cycle.a : null} onTrack={(id, p) => put(tracks.map((t) => (t.id === id ? { ...t, ...p, name: p.name ? nameFor(p.name, id) : t.name } : t)))} onHush={setHush} onLay={lay} />
              <div className="lg-row lg-out" role="group" aria-label="Envoyer le mixage">
                <b>Envoyer</b>
                {([["A", "Deck A"], ["B", "Deck B"], ["lib", "Bibliothèque DJSynth"], ["atelier", "Atelier"], ["wav", "WAV"], ["mp3", "MP3"]] as const).map(([k, l]) => <button key={k} type="button" className="hw-btn lg-key" disabled={!!busy} onClick={() => void send(k)}>{l}</button>)}
                <button type="button" className="hw-btn lg-key ml-auto" data-danger onBlur={() => setSure("")} onClick={() => void erase(song)}>{sure === song.id ? "Effacer pour de bon ?" : "Effacer"}</button>
              </div>
            </>
          ) : (
            <div className="lg-empty"><h3>Ta table est vide</h3><p>À droite, décris une chanson et lance « Créer ». Ou prends un vrai morceau, à gauche, pour travailler ses stems.</p><button type="button" className="hw-btn lg-key" onClick={() => setReal(true)}>Ouvrir un vrai morceau</button></div>
          )}
        </main>

        <StudioInspector key={song?.id ?? "none"} song={song} tracks={tracks} total={total} head={head} cycle={cycle} encoder={encoder} stems={stemsReady.map((s) => s.model === "htdemucs_6s")} busy={!!busy || gen.busy} canUndo={past.some((x) => x.song === song?.id)} live={live} installed={gen.installed} onAct={(a) => void act(a)} onLevels={(g) => put(tracks.map((t, i) => ({ ...t, gain: g[i] ?? t.gain })))} onRedo={(ids) => setTracks((l) => l.map((t) => ({ ...t, redo: ids.includes(t.id) })))} onWords={(p) => { if (song) void edit(song, p); }} />
      </div>
    </div>
  );
}
