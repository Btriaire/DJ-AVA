"use client";
// « Composer » in AVA Studio: a style lays a whole band on the song of the table, or on a new song; then one part at a time is changed. What was laid is kept with the song and played again when it is opened.
import { useCallback, useEffect, useRef, useState } from "react";
import type { DJEngine } from "@/lib/audio/engine";
import { bankOf, songRef, type BankKind, type SongRef } from "@/lib/audio/vstCuts";
import { idbDelBlob, idbGetBlob, idbPutBlob } from "@/lib/library";
import { newId, type Clip } from "@/lib/studioClips";
import { addSong, wavOf } from "@/lib/studioClient";
import type { Song, Stereo } from "@/lib/studioSong";
import { rootOf } from "@/lib/studioMelody";
import { PATTERNS, renderRack, type Rack } from "@/lib/studioRack";
import { composeMelody, partOf, STYLES, type RoleId, type Style } from "@/lib/studioCompose";
import { renderLayer, type Layer, type SongRead } from "@/lib/studioVstRender";
import { type VstKind } from "@/lib/vstPresets";
import type { BandPart, ComposeProps } from "./ComposeDesk";
import { clipsOf, DRUMS_OF_FILES, fetchSounds, notesOfRack, playClips, saveSounds, strike, type Beats } from "./clipSound";
import type { Insert } from "@/lib/fxPlugs";
import type { VersionInfo } from "./StudioVersions";
import type { Track } from "./track";

interface Table { song: Song; beat: number; phase: number; end: number; notes: boolean } // the song everything is laid on
interface Deps {
  master: Insert[]; onMaster: (l: Insert[]) => void; engine: DJEngine; rate: number; song: Song | null; opening: number; tracks: Track[]; hasNotes: boolean; busy: boolean;
  grid: () => { beat: number; phase: number }; songEnd: () => number; readSong: (from: Layer["from"]) => Promise<SongRead | null>;
  setTracks: (f: (l: Track[]) => Track[]) => void; beats: () => Beats; tempo: (bpm: number) => void; lost: (src: string) => Promise<AudioBuffer | null>; onMidi: (f: File) => void; onInstrument: (v: VstKind) => void; keepPast: () => void; lay: (made: Track[], play: boolean) => void; bufferOf: (s: Stereo) => AudioBuffer;
  setBusy: (s: string) => void; say: (s: string) => void; openSong: (s: Song) => Promise<void>; refresh: () => Promise<unknown>; plug: (id: string) => void; select: (id: string) => void;
}
const BANK: Record<RoleId, BankKind> = { drums: "note", bass: "bass", chords: "held", pad: "held", melody: "note", arp: "note", voice: "voice", guitar: "note" };
const everyClip = (s: Pick<Saved, "tracks" | "versions">): Clip[] => [...s.tracks, ...(s.versions ?? []).flatMap((v) => v.tracks)].flatMap((t) => t.clips ?? []);
const HUE: Record<RoleId, number> = { drums: 35, bass: 140, chords: 205, pad: 230, melody: 85, arp: 170, voice: 20, guitar: 60 };
const BARS = 32, GAIN: Record<RoleId, number> = { drums: 0.9, bass: 0.8, chords: 0.5, pad: 0.42, melody: 0.6, arp: 0.42, voice: 0.45, guitar: 0.5 };
const KEEP = (id: string) => `studio-composition:${id}`;
type Kept = Omit<Track, "buf"> & { sec: number };
interface Version { id: string; name: string; when: number; bpm: number; tracks: Kept[]; master?: Insert[] }
interface Saved { bpm: number; tracks: Kept[]; master?: Insert[]; versions?: Version[] }
const forgotten = new Set<string>(); // songs that were erased: a late save must not bring them back
const hits = (engine: DJEngine, l: NonNullable<Track["hits"]>, sec: number, rate: number) => strike(engine, DRUMS_OF_FILES, l.map((h) => ({ at: h.at, len: 0.25, midi: h.ch, vel: h.v })), 1, sec, rate);

export function useCompose(x: Deps) {
  const [styleId, setStyle] = useState(STYLES[0].id), [idea, setIdea] = useState<Partial<Record<RoleId, number>>>({}), [prog, setProg] = useState(0), [real, setReal] = useState<{ id: string; ref: SongRef } | null>(null);
  const [versions, setVersions] = useState<Version[]>([]), older = useRef(versions), live = useRef(x); useEffect(() => { live.current = x; older.current = versions; });
  const style = STYLES.find((s) => s.id === styleId) ?? STYLES[0];
  const table = (): Table | null => (x.song ? { song: x.song, ...x.grid(), end: x.songEnd(), notes: x.hasNotes } : null);
  const blank = async (title: string, bpm: number, key: string, sec: number): Promise<Table> => { // a new song: silence of the right length, at the right tempo
    const n = Math.round(sec * 44100), s = await addSong(wavOf([new Float32Array(n), new Float32Array(n)], 44100), { title, op: "new", bpm: Math.round(bpm * 100) / 100, key });
    await x.refresh(); await x.openSong(s);
    return { song: s, beat: 60 / bpm, phase: 0, end: sec, notes: false };
  };
  const sound = async (t: Pick<Track, "layer" | "rack" | "hits">, at: Table, start: number, sec: number): Promise<Stereo> => {
    if (t.rack) return renderRack(t.rack, at.beat, Math.max(1, Math.ceil(sec / (4 * at.beat) - 0.01)), x.rate, rootOf(at.song.key).hz);
    if (t.hits) return hits(x.engine, t.hits, sec, x.rate);
    const r = t.layer!, s = await renderLayer(r, at.notes ? await x.readSong(r.from) : null, { at: start, sec, end: at.end, beat: at.beat, phase: at.phase, key: at.song.key, shift: at.song.sourceAt ?? 0 }, x.rate);
    return s ?? [new Float32Array(Math.round(sec * x.rate)), new Float32Array(Math.round(sec * x.rate))];
  };
  const cut = (s: Stereo, sec: number) => x.bufferOf(s.map((c) => c.subarray(0, Math.max(1, Math.round(sec * x.rate)))) as Stereo);
  const made = async (role: RoleId, name: string, at: Table, what: Pick<Track, "layer" | "rack" | "hits">, was?: Track): Promise<Track> => {
    if (what.rack) { // the drums are a block of notes, played by a kit
      const { kit, notes } = notesOfRack(what.rack), g = x.beats(), len = Math.max(4, Math.round((at.end - g.origin) / g.beat)), clip: Clip = { id: newId(), at: 0, len, turn: 4, name, notes }, t: Track = { id: was?.id ?? `made-${crypto.randomUUID()}`, name, hue: HUE[role], start: 0, gain: was?.gain ?? GAIN[role], mute: was?.mute ?? false, solo: was?.solo ?? false, strip: was?.strip, redo: false, stem: false, free: true, kind: "drums", role, kit: was?.kit ?? kit, clips: [clip], buf: x.engine.ctx.createBuffer(2, 1, x.rate) };
      return { ...t, ...(await playClips(x.engine, t, g)) };
    }
    const start = at.phase % (4 * at.beat), sec = Math.max(1, at.end - start);
    return { id: was?.id ?? `made-${crypto.randomUUID()}`, name, hue: HUE[role], start, gain: was?.gain ?? GAIN[role], mute: was?.mute ?? false, solo: was?.solo ?? false, strip: was?.strip, redo: false, stem: false, free: true, kind: role === "drums" ? "drums" : "vst", role, ...what, buf: cut(await sound(what, at, start, sec), sec) };
  };
  const plan = (role: RoleId, n: number, p: number, at: Table, st: Style, band: boolean, ref = real?.ref): { name: string; what: Pick<Track, "layer" | "rack"> } => {
    const own = { ...st, key: at.song.key || st.key }, part = partOf(own, role, n, p, at.notes);
    if (role === "drums") { const names = PATTERNS.map(([k]) => k).filter((k) => k !== "Vide"), first = Math.max(0, names.indexOf(st.drums ?? "Dub")), name = names[(first + n) % names.length], rack: Rack = structuredClone(PATTERNS.find(([k]) => k === name)![1]); if (band) rack.steps.bass.fill(false); return { name: `Batterie · ${name}`, what: { rack } }; } // the band has its own bass
    const tune = !at.notes && (role === "bass" || role === "melody") && { from: "midi" as const, play: "note" as const, midi: composeMelody(own, n, p, role === "bass" ? "bass" : "lead") };
    return { name: part.name, what: { layer: { ...part.layer!, ...(tune || {}), ...(ref && { sound: { ref, bank: BANK[role], morphs: [] } }) } } };
  };
  const work = async (f: () => Promise<void>) => { try { await f(); } catch (e) { x.say(e instanceof Error && e.message ? e.message : "Les instruments n'ont pas pu jouer."); } finally { x.setBusy(""); } };
  const mine = (role: RoleId) => x.tracks.find((t) => t.role === role);
  // the band, or the parts already there, played again: with other sounds, other chords, the notes of a real song
  const play = (roles: RoleId[], ideas = idea, p = prog, st = style, on = table(), ref: SongRef | null | undefined = real?.ref) => work(async () => {
    x.setBusy("Le groupe se met en place…");
    const at = on ?? (await blank(st.label, st.bpm, st.key, (BARS * 240) / st.bpm)), out: Track[] = [], bass = roles.includes("bass") || !!mine("bass");
    if (on) x.keepPast();
    for (const role of roles) { const { name, what } = plan(role, ideas[role] ?? 0, p, at, st, bass, ref ?? undefined); x.setBusy(`${name}…`); out.push(await made(role, name, at, what, on ? mine(role) : undefined)); }
    x.lay(out, roles.length > 1);
    x.say(on && at.notes ? `Le groupe joue les vraies notes de « ${at.song.title} ». Coupe la piste du morceau pour n'entendre que lui.` : "C'est prêt. Change un musicien, ses notes ou son son quand tu veux.");
  });
  const props: Omit<ComposeProps, "busy"> = {
    parts: x.tracks.flatMap((t): BandPart[] => (t.role ? [{ id: t.id, role: t.role, name: t.name, vst: t.layer?.vst ?? null, gain: t.gain, mute: t.mute, real: !!t.layer?.sound }] : [])),
    songName: x.song?.title ?? null, hasNotes: x.hasNotes, styleId, realOf: real?.id ?? null,
    onStyle: setStyle,
    onCompose: () => void play(style.start.filter((r) => r !== "drums" || style.drums)),
    onIdea: (role) => { const roles = role ? [role] : x.tracks.flatMap((t) => (t.role ? [t.role] : [])), next = { ...idea }; for (const r of roles) next[r] = (next[r] ?? 0) + 1; setIdea(next); if (roles.length) void play(roles, next); },
    onChords: () => { setProg(prog + 1); const roles = x.tracks.flatMap((t) => (t.role && t.role !== "drums" ? [t.role] : [])); if (roles.length) void play(roles, idea, prog + 1); },
    onRole: (role) => void play([role]),
    onOpen: (id) => { x.select(id); x.plug(id); },
    onGain: (id, gain) => x.setTracks((l) => l.map((t) => (t.id === id ? { ...t, gain } : t))),
    onMute: (id) => x.setTracks((l) => l.map((t) => (t.id === id ? { ...t, mute: !t.mute } : t))),
    onNew: () => void play(style.start.filter((r) => r !== "drums" || style.drums), idea, prog, style, null),
    onInstrument: x.onInstrument,
    onReal: (id, song) => void work(async () => {
      const ref = id && song ? await songRef(song) : null; if (id && !ref) return x.say("Les stems de ce morceau ne sont plus là : prépare-le dans Préparation.");
      setReal(ref && id ? { id, ref } : null); const l = x.tracks.filter((t) => t.layer && t.role), at = table(); if (!at || !l.length) return x.say(ref ? `Le prochain groupe jouera avec les vrais sons de « ${ref.name} ».` : "Les synthés sont de retour.");
      x.keepPast(); const out: Track[] = [], none: string[] = [];
      for (const t of l) {
        x.setBusy(ref ? `Je découpe les notes de « ${ref.name} »…` : `${t.name}…`); const bank = BANK[t.role!]; if (ref && !(await bankOf(ref, bank).catch(() => null))) { none.push(t.name); continue; }
        out.push(await made(t.role!, t.name, at, { layer: { ...t.layer!, params: undefined, sound: ref ? { ref, bank, morphs: [] } : undefined } }, t));
      }
      x.lay(out, false); x.say(ref ? `Le groupe joue avec les vrais sons de « ${ref.name} ».${none.length ? ` Rien d'assez net pour : ${none.join(", ")}.` : ""}` : "Les synthés sont de retour.");
    }),
    onMidi: x.onMidi,
  };

  // ---- kept with the song
  const here = x.song ? `${x.song.id}:${x.opening}` : "", [back, setBack] = useState("");
  const again = useCallback(async ({ bpm, tracks: l, master }: Omit<Saved, "versions">, whole: boolean, gone: () => boolean) => {
    const d = live.current; if (!d.song) return;
    d.tempo(bpm); const { beat, phase } = d.grid(), g = d.beats(), out: Track[] = [], lost = await fetchSounds(d.engine.ctx, l.flatMap((t) => t.clips ?? []), d.lost);
    for (const { sec, ...t } of l) {
      if (gone()) return; d.setBusy(`${t.name}…`);
      try {
        if (t.clips) { const full: Track = { ...t, buf: d.engine.ctx.createBuffer(2, 1, d.rate) }; out.push({ ...full, ...(await playClips(d.engine, full, g)) }); continue; }
        const s: Stereo | null = t.rack ? renderRack(t.rack, beat, Math.max(1, Math.ceil(sec / (4 * beat) - 0.01)), d.rate, rootOf(d.song.key).hz) : t.hits ? await hits(d.engine, t.hits, sec, d.rate) : t.layer ? await renderLayer(t.layer, d.hasNotes || !["chords", "pattern", "midi"].includes(t.layer.from) ? await live.current.readSong(t.layer.from) : null, { at: t.start, sec, end: d.songEnd(), beat, phase, key: d.song.key, shift: d.song.sourceAt ?? 0 }, d.rate) : null, n = Math.max(1, Math.round(sec * d.rate));
        out.push({ ...t, buf: d.bufferOf(s ? (s.map((c) => c.subarray(0, n)) as Stereo) : [new Float32Array(n), new Float32Array(n)]) });
      } catch { d.say(`« ${t.name} » n'a pas pu être rejouée : son morceau d'origine n'est peut-être plus là.`); out.push({ ...t, buf: d.engine.ctx.createBuffer(2, Math.max(1, Math.round(sec * d.rate)), d.rate) }); }
    }
    if (gone()) return;
    if (master) live.current.onMaster(master);
    d.setTracks((now) => (whole ? out : [...now.map((t) => out.find((o) => o.id === t.id) ?? t), ...out.filter((t) => !now.some((o) => o.id === t.id))])); d.setBusy("");
    if (lost.length) d.say(`${lost.length} son${lost.length > 1 ? "s" : ""} de cette chanson ${lost.length > 1 ? "sont introuvables" : "est introuvable"} : ${lost.length > 1 ? "leurs blocs restent muets" : "son bloc reste muet"}.`);
  }, []);
  const onDisk = useRef(new Set<string>());
  useEffect(() => {
    if (!here) return;
    let left = false; const id = here.split(":")[0]; onDisk.current = new Set();
    void idbGetBlob(KEEP(id)).then(async (b) => {
      const v = b ? (JSON.parse(await b.text()) as Saved | Kept[]) : null, was: Saved | null = Array.isArray(v) ? { bpm: 0, tracks: v } : v; if (left) return; setVersions(was?.versions ?? []); if (!was || !(was.tracks.length || was.versions?.length)) return;
      for (const c of everyClip(was)) if (c.src?.startsWith("aud:")) onDisk.current.add(c.src);
      await again(was, !Array.isArray(v), () => left);
    }).catch(() => undefined).then(() => { if (!left) { setBack(here); live.current.setBusy(""); } });
    return () => { left = true; };
  }, [here, again]);
  const saving = useRef<Promise<unknown>>(Promise.resolve()), pending = useRef<(() => void) | null>(null);
  const onTable = (): Kept[] => { const d = live.current, g = d.beats(); return d.tracks.filter((t) => t.id !== "ghost").map((t): Kept => { const { buf, ...rest } = t; return { ...rest, sec: buf.duration, ...(!t.clips && !t.layer && !t.rack && !t.roll && !t.hits && { clips: clipsOf(t, g) ?? undefined }) }; }); };
  useEffect(() => { // everything that is on the table: the notes, the blocks, the settings, and the sounds that exist nowhere else
    if (!here || back !== here) return;
    const song = here.split(":")[0];
    const save = () => {
      pending.current = null; if (forgotten.has(song)) return;
      const saved: Saved = { bpm: live.current.song?.bpm ?? 0, tracks: onTable(), master: live.current.master, versions: older.current }, disk = onDisk.current;
      saving.current = saving.current.then(async () => { await saveSounds(everyClip(saved), disk); if (!forgotten.has(song)) await idbPutBlob(KEEP(song), new Blob([JSON.stringify(saved)], { type: "application/json" })); }).catch(() => live.current.say("La place manque sur le disque : cette chanson n'est plus sauvegardée."));
    };
    pending.current = save;
    const id = setTimeout(save, 1200);
    return () => clearTimeout(id);
  }, [x.tracks, x.song?.bpm, x.master, versions, here, back]);
  useEffect(() => () => { pending.current?.(); }, [here]); // another song, or the studio closes: what was not saved yet is saved now
  const list = {
    list: versions.map((v): VersionInfo => ({ id: v.id, name: v.name, when: v.when, tracks: v.tracks.length })),
    onKeep: (name: string) => { setVersions([{ id: newId(), name, when: Date.now(), bpm: x.song?.bpm ?? 0, tracks: onTable(), master: x.master }, ...versions]); x.say(`« ${name} » est gardée. Continue sans crainte : tu peux y revenir.`); },
    onOpen: (id: string) => { const v = versions.find((y) => y.id === id); if (!v) return; const at = here; if (v.bpm && v.bpm !== x.song?.bpm) setVersions([{ id: newId(), name: `Avant « ${v.name} »`, when: Date.now(), bpm: x.song?.bpm ?? 0, tracks: onTable(), master: x.master }, ...versions]); x.keepPast(); /* another tempo: « Annuler » is not enough */ void work(async () => { await again(v, true, () => !live.current.song || `${live.current.song.id}:${live.current.opening}` !== at); live.current.say(`« ${v.name} » est de retour. ${v.bpm && v.bpm !== x.song?.bpm ? "Ce que tu avais est gardé dans Versions." : "Annuler ramène ce que tu avais."}`); }); },
    onRename: (id: string, name: string) => setVersions(versions.map((v) => (v.id === id ? { ...v, name } : v))),
    onDrop: (id: string) => setVersions(versions.filter((v) => v.id !== id)),
  };
  return { props, blank, versions: list };
}
/** What is kept of a song that is erased goes with it. */
export async function forgetSong(id: string): Promise<void> {
  forgotten.add(id); const b = await idbGetBlob(KEEP(id)).catch(() => null); if (!b) return;
  const v = JSON.parse(await b.text()) as Saved | Kept[], l = everyClip(Array.isArray(v) ? { tracks: v } : v);
  await saveSounds([], new Set(l.flatMap((c) => (c.src?.startsWith("aud:") ? [c.src] : [])))); await idbDelBlob(KEEP(id));
}
